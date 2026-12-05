"""Experimento controlado del pool aislado con Locust, sin tocar la app."""

from gevent import monkey

monkey.patch_all()

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import time
from urllib.parse import unquote, urlsplit

import gevent
import psutil
import psycopg
from locust import events
from locust.env import Environment


ROOT = Path(__file__).resolve().parents[1]
LOADTESTS = ROOT / "loadtests"
PYTHON = ROOT / "venv" / "bin" / "python"
LOCUST_PYTHON = LOADTESTS / ".venv" / "bin" / "python"
API_LOG = LOADTESTS / "api-pool80.log"
API_HOST = "127.0.0.1"
API_PORT = 18033
DB_HOST = "127.0.0.1"
DB_PORT = 55433
DB_NAME = "turno_loadtest"
POOL_SIZE = 8
MAX_OVERFLOW = 12
POOL_PER_WORKER = POOL_SIZE + MAX_OVERFLOW
WORKERS = 4
TARGETS = (300,)
SPAWN_RATE = 10
WARMUP_SECONDS = 60
MEASURE_SECONDS = 180

sys.path.insert(0, str(LOADTESTS))
from check_target import cargar_configuracion, verificar_base, verificar_api  # noqa: E402


def abrir_conexion_configurada():
    """Lee las credenciales privadas solo en memoria y abre la DB ya validada."""
    config = cargar_configuracion()
    url = urlsplit(config["DATABASE_URL"])
    return psycopg.connect(
        host=url.hostname,
        port=url.port,
        dbname=unquote(url.path.lstrip("/")),
        user=unquote(url.username),
        password=unquote(url.password),
        connect_timeout=3,
        application_name="turno_loadtest_observer",
        autocommit=True,
    )


def verificar_capacidad_postgres():
    """Comprueba el límite real y deja espacio para el resto del servidor."""
    verificar_base()
    with abrir_conexion_configurada() as conexion:
        maximo = int(conexion.execute("SHOW max_connections").fetchone()[0])
        reserva_superusuario = int(
            conexion.execute("SHOW superuser_reserved_connections").fetchone()[0]
        )
        reserva_general = int(
            conexion.execute("SHOW reserved_connections").fetchone()[0]
        )
        disponibles = maximo - reserva_superusuario - reserva_general
        otros_clientes = int(
            conexion.execute(
                "SELECT count(*) FROM pg_stat_activity "
                "WHERE backend_type = 'client backend' AND pid <> pg_backend_pid()"
            ).fetchone()[0]
        )
    if POOL_PER_WORKER * WORKERS >= disponibles:
        raise RuntimeError(
            f"80 conexiones no caben en las {disponibles} conexiones ordinarias"
        )
    if otros_clientes + POOL_PER_WORKER * WORKERS > disponibles:
        raise RuntimeError(
            "La suma de conexiones actuales y el pool de 80 excede el margen ordinario"
        )
    print(
        f"PostgreSQL aprobado: max_connections={maximo}, reservas="
        f"{reserva_superusuario + reserva_general}, disponibles={disponibles}; "
        f"80 del pool + {otros_clientes} conexiones existentes dejan "
        f"{disponibles - otros_clientes - 80} espacios libres."
    )


def puerto_libre(puerto: int):
    with socket.socket() as sock:
        # Permite reusar conexiones en TIME_WAIT; una API escuchando aún bloquea bind.
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind((API_HOST, puerto))
        except OSError as exc:
            raise RuntimeError(f"El puerto aislado {puerto} ya esta ocupado") from exc


def iniciar_api():
    """Inicia cuatro workers solo contra la configuración de loadtests/."""
    verificar_capacidad_postgres()
    puerto_libre(API_PORT)
    entorno = os.environ.copy()
    entorno.pop("DATABASE_URL", None)
    entorno.update(
        {
            "TURNO_ENV": "loadtests/.env.loadtest",
            "AUDITORIA_ARCHIVO": "loadtests/.auditoria.log",
            "TURNO_LOADTEST_POOL_ENABLED": "1",
            "TURNO_LOADTEST_POOL_SIZE": str(POOL_SIZE),
            "TURNO_LOADTEST_MAX_OVERFLOW": str(MAX_OVERFLOW),
            "PYTHONPATH": f"{LOADTESTS}{os.pathsep}{entorno.get('PYTHONPATH', '')}".rstrip(
                os.pathsep
            ),
        }
    )
    archivo_log = API_LOG.open("w", encoding="utf-8")
    proceso = subprocess.Popen(
        [
            str(PYTHON),
            "-m",
            "uvicorn",
            "main:app",
            "--host",
            API_HOST,
            "--port",
            str(API_PORT),
            "--workers",
            str(WORKERS),
        ],
        cwd=ROOT,
        env=entorno,
        stdout=archivo_log,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )

    try:
        for _ in range(60):
            if proceso.poll() is not None:
                raise RuntimeError(f"La API termino al iniciar; revisa {API_LOG}")
            try:
                with socket.create_connection((API_HOST, API_PORT), timeout=0.3):
                    break
            except OSError:
                time.sleep(1)
        else:
            raise RuntimeError(f"La API no abrio el puerto {API_PORT}")

        verificar_api()
        for _ in range(20):
            if proceso.poll() is not None:
                raise RuntimeError(f"La API termino al iniciar; revisa {API_LOG}")
            texto = API_LOG.read_text(errors="replace")
            if texto.count("Loadtest pool:") >= WORKERS:
                break
            time.sleep(0.5)
        else:
            raise RuntimeError("No vi los cuatro pools 8+12 en el log de la API")

        lineas_pool = [
            linea
            for linea in API_LOG.read_text(errors="replace").splitlines()
            if "Loadtest pool:" in linea
        ]
        if len(lineas_pool) != WORKERS or any(
            "pool_size=8 max_overflow=12 max=20" not in linea
            for linea in lineas_pool
        ):
            raise RuntimeError("La API no confirmo un pool 8+12 en cada worker")
        print(f"API aprobada: cuatro workers, pool 8+12 en cada uno; log {API_LOG}")
        return proceso, archivo_log
    except Exception:
        detener_api(proceso)
        archivo_log.close()
        raise


def detener_api(proceso):
    if proceso.poll() is not None:
        return
    try:
        os.killpg(proceso.pid, signal.SIGTERM)
    except ProcessLookupError:
        pass
    try:
        proceso.wait(timeout=15)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proceso.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        proceso.wait(timeout=5)


def muestra_sistema(proceso_api):
    """Mide CPU y memoria del equipo y del proceso API sin instalar nada."""
    api = psutil.Process(proceso_api.pid)
    procesos = [api, *api.children(recursive=True)]
    api_cpu = 0.0
    api_rss = 0
    for proceso in procesos:
        try:
            api_cpu += proceso.cpu_percent(interval=None)
            api_rss += proceso.memory_info().rss
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    memoria = psutil.virtual_memory()
    intercambio = psutil.swap_memory()
    return {
        "cpu_equipo_pct": psutil.cpu_percent(interval=None),
        "memoria_equipo_pct": memoria.percent,
        "memoria_equipo_mb": memoria.used / (1024 * 1024),
        "swap_pct": intercambio.percent,
        "cpu_api_pct_un_nucleo_100": api_cpu,
        "memoria_api_mb": api_rss / (1024 * 1024),
    }


def tomar_muestra_db(conexion):
    return conexion.execute(
        "SELECT "
        "count(*) FILTER (WHERE state = 'active'), "
        "count(*) FILTER (WHERE state = 'idle'), "
        "count(*) FILTER (WHERE state = 'idle in transaction'), "
        "count(*) "
        "FROM pg_stat_activity "
        "WHERE datname = current_database() "
        "AND backend_type = 'client backend' "
        "AND pid <> pg_backend_pid()"
    ).fetchone()


def hay_fallos(runner):
    return runner.stats.total.num_failures > 0


def detener_carga(runner, module, reason):
    runner.stop()
    module.cerrar_sesion_de_preparacion(runner.environment)
    if runner.user_count != 0:
        raise RuntimeError("Locust no quedo en cero usuarios tras detener la carga")
    print(f"Locust detenido: usuarios=0 ({reason})")


def crear_entorno_locust():
    """Usa la misma clase y reglas de autenticación descritas en locustfile.py."""
    import locustfile

    entorno = Environment(
        user_classes=[locustfile.PedidosPostLoadUser],
        events=events,
        host=locustfile.API_HOST,
        stop_timeout=5,
    )
    runner = entorno.create_local_runner()
    return entorno, runner, locustfile


def ejecutar_niveles(proceso_api):
    entorno, runner, modulo = crear_entorno_locust()
    resultados = []
    conexion = abrir_conexion_configurada()
    try:
        for objetivo in TARGETS:
            print(
                f"\nNivel {objetivo}: rampa a {SPAWN_RATE} usuarios/s; "
                f"calentamiento {WARMUP_SECONDS}s + medicion {MEASURE_SECONDS}s."
            )
            runner.stats.clear_all()
            runner.start(user_count=objetivo, spawn_rate=SPAWN_RATE, wait=False)
            etapa = "rampa"
            falla_antes_de_medicion = False
            limite_rampa = time.monotonic() + objetivo / SPAWN_RATE + 90
            while runner.user_count < objetivo:
                gevent.sleep(1)
                if hay_fallos(runner):
                    falla_antes_de_medicion = True
                    break
                if runner.state == "stopped" or time.monotonic() > limite_rampa:
                    raise RuntimeError(
                        f"Locust no alcanzo {objetivo} usuarios; estado={runner.state}"
                    )

            if not falla_antes_de_medicion:
                etapa = "calentamiento"
                for _ in range(WARMUP_SECONDS):
                    gevent.sleep(1)
                    if hay_fallos(runner):
                        falla_antes_de_medicion = True
                        break

            if falla_antes_de_medicion:
                errores = runner.stats.total.num_failures
                solicitudes = runner.stats.total.num_requests
                muestra = tomar_muestra_db(conexion)
                resultados.append(
                    {
                        "usuarios_objetivo": objetivo,
                        "fase_del_primer_fallo": etapa,
                        "solicitudes_previas_a_medicion": solicitudes,
                        "fallos_previos_a_medicion": errores,
                        "conexiones_db_en_deteccion": {
                            "active": muestra[0],
                            "idle": muestra[1],
                            "idle_in_transaction": muestra[2],
                            "total": muestra[3],
                        },
                        "medicion_segundos": 0,
                        "estado": "detenido por primer fallo antes de ventana medida",
                    }
                )
                detener_carga(runner, modulo, f"primer fallo durante {etapa}")
                break

            # El calentamiento queda fuera de las estadísticas reportadas.
            runner.stats.reset_all()
            etapa = "medicion"
            inicio = time.monotonic()
            muestras_db = []
            muestras_sistema = []
            primer_fallo = False
            for segundo in range(MEASURE_SECONDS):
                muestras_db.append(tomar_muestra_db(conexion))
                muestras_sistema.append(muestra_sistema(proceso_api))
                if hay_fallos(runner):
                    primer_fallo = True
                    break
                siguiente = inicio + segundo + 1
                gevent.sleep(max(0, siguiente - time.monotonic()))

            duracion = time.monotonic() - inicio
            total = runner.stats.total
            solicitudes = total.num_requests
            fallos = total.num_failures
            estado = "primer fallo; no se escala al siguiente nivel" if primer_fallo else "sin fallos"
            if muestras_db:
                max_db = {
                    "active": max(m[0] for m in muestras_db),
                    "idle": max(m[1] for m in muestras_db),
                    "idle_in_transaction": max(m[2] for m in muestras_db),
                    "total": max(m[3] for m in muestras_db),
                }
            else:
                max_db = {}
            if muestras_sistema:
                max_sistema = {
                    clave: round(max(m[clave] for m in muestras_sistema), 2)
                    for clave in muestras_sistema[0]
                }
            else:
                max_sistema = {}
            resultado = {
                "usuarios_objetivo": objetivo,
                "fase_del_primer_fallo": etapa if primer_fallo else None,
                "ventana_medida_segundos": round(duracion, 2),
                "solicitudes": solicitudes,
                "fallos": fallos,
                "rps": round(solicitudes / duracion, 2) if duracion else 0,
                "mediana_segundos": round(total.median_response_time / 1000, 3)
                if total.num_requests
                else None,
                "p95_segundos": round(total.get_response_time_percentile(0.95) / 1000, 3)
                if total.num_requests
                else None,
                "max_conexiones_db_en_muestra": max_db,
                "max_recursos": max_sistema,
                "estado": estado,
            }
            resultados.append(resultado)
            print(json.dumps(resultado, ensure_ascii=False))
            if primer_fallo:
                detener_carga(runner, modulo, "primer fallo dentro de la ventana medida")
                break

        if runner.user_count != 0:
            detener_carga(runner, modulo, "fin del experimento")
        else:
            # La sesión de preparación se revoca incluso si el runner ya se detuvo.
            modulo.cerrar_sesion_de_preparacion(entorno)
        return resultados
    finally:
        if runner.user_count != 0:
            runner.stop()
        if runner.user_count != 0:
            raise RuntimeError("Verificacion final fallida: Locust aun tiene usuarios")
        conexion.close()


def main():
    api = None
    archivo_log = None
    try:
        api, archivo_log = iniciar_api()
        resultados = ejecutar_niveles(api)
        ruta_resultados = LOADTESTS / "resultados_post_pedidos_300.json"
        ruta_resultados.write_text(
            json.dumps(
                {
                    "capturado_utc": datetime.now(timezone.utc).isoformat(),
                    "base": f"{DB_HOST}:{DB_PORT}/{DB_NAME}",
                    "workers": WORKERS,
                    "pool_por_worker": {
                        "pool_size": POOL_SIZE,
                        "max_overflow": MAX_OVERFLOW,
                        "maximo": POOL_PER_WORKER,
                    },
                    "ventana_medida_segundos": MEASURE_SECONDS,
                    "resultados": resultados,
                },
                indent=2,
                ensure_ascii=False,
            )
            + "\n",
            encoding="utf-8",
        )
        print(f"Resultados de POST pedidos guardados en {ruta_resultados}")
        print("Verificacion final Locust: usuarios=0")
    finally:
        if api is not None:
            detener_api(api)
        if archivo_log is not None:
            archivo_log.close()


if __name__ == "__main__":
    main()
