"""Escenarios de lectura autenticada para la API local de carga."""

from __future__ import annotations

import logging
from pathlib import Path
import sys

import requests
from locust import HttpUser, between, events, task
from locust.exception import StopUser


# El host es fijo: el evento de inicio también detiene la prueba si alguien lo cambia en la UI.
API_HOST = "http://127.0.0.1:18033"
sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_target import cargar_configuracion, verificar_api, verificar_base  # noqa: E402

logger = logging.getLogger("locust.loadtests")
COOKIE = ""


def iniciar_sesion_una_vez() -> str:
    """Inicia una sola sesión de la cuenta seed y devuelve su cookie para reutilizarla."""
    config = cargar_configuracion()
    correo = config.get("LOADTEST_EMAIL", "")
    clave = config.get("LOADTEST_PASSWORD", "")
    if not correo or not clave:
        raise RuntimeError("Ejecuta el seed local antes de iniciar Locust")

    sesion_http = requests.Session()
    respuesta = sesion_http.post(
        f"{API_HOST}/sesiones/iniciar",
        json={"correo": correo, "clave": clave},
        headers={"X-Solicitud": "TurnoGroup"},
        timeout=10,
    )
    if respuesta.status_code != 200:
        raise RuntimeError(
            f"El login único de la cuenta seed falló con HTTP {respuesta.status_code}"
        )
    token = sesion_http.cookies.get("sesion_turnogroup")
    if not token:
        raise RuntimeError("El login no devolvió la cookie de sesión esperada")
    return token


@events.test_start.add_listener
def validar_destino_y_autenticar(environment, **kwargs):
    """Antes de cada prueba comprueba DB y API y hace un solo login de preparación."""
    global COOKIE
    try:
        verificar_base()
        verificar_api()
        if environment.host != API_HOST:
            raise RuntimeError("Host rechazado: Locust solo puede usar 127.0.0.1:18033")
        COOKIE = iniciar_sesion_una_vez()
        logger.info("Destino verificado; sesión seed autenticada una vez y reutilizable.")
    except Exception as error:
        logger.error("Prueba cancelada por la barrera de seguridad: %s", error)
        environment.runner.quit()


@events.test_stop.add_listener
def cerrar_sesion_de_preparacion(environment, **kwargs):
    """Revoca la única sesión sintética al terminar, fuera de las métricas de carga."""
    global COOKIE
    if not COOKIE:
        return
    sesion_http = requests.Session()
    sesion_http.cookies.set("sesion_turnogroup", COOKIE, path="/")
    try:
        respuesta = sesion_http.post(
            f"{API_HOST}/sesiones/cerrar",
            headers={"X-Solicitud": "TurnoGroup"},
            timeout=10,
        )
        if respuesta.status_code != 204:
            logger.warning("No se pudo cerrar la sesión sintética: HTTP %s", respuesta.status_code)
    except requests.RequestException:
        logger.warning("No se pudo contactar la API para cerrar la sesión sintética.")
    finally:
        COOKIE = ""


class PersonalTurnoGroup(HttpUser):
    """Simula al personal consultando pantallas comunes del sistema."""

    host = API_HOST
    wait_time = between(1, 3)

    def on_start(self):
        """Cada usuario virtual reutiliza la cookie; no vuelve a llamar al login."""
        if not COOKIE:
            raise StopUser()
        self.client.cookies.set("sesion_turnogroup", COOKIE, path="/")

    def consultar(self, ruta: str, nombre: str):
        """Registra fallos HTTP como fallos de Locust sin guardar respuestas sensibles."""
        with self.client.get(ruta, name=nombre, catch_response=True, timeout=10) as response:
            if response.status_code != 200:
                response.failure(f"HTTP {response.status_code}")
                return
            try:
                response.json()
            except ValueError:
                response.failure("La respuesta no es JSON válido")

    @task(5)
    def salud_de_api_y_base(self):
        """Prueba el chequeo ligero que confirma servicio y consulta a PostgreSQL."""
        self.consultar("/salud", "GET /salud")

    @task(4)
    def consultar_catalogo(self):
        """Simula abrir productos y leer el catálogo asignado a la sucursal."""
        self.consultar("/pedidos/catalogo", "GET /pedidos/catalogo")

    @task(3)
    def consultar_pedidos(self):
        """Simula la lista paginada de pedidos sin crear ni editar registros."""
        self.consultar("/pedidos/?pagina_actual=1&limite=20", "GET /pedidos/")

    @task(2)
    def consultar_finanzas(self):
        """Simula abrir el panel financiero del periodo mensual."""
        self.consultar("/finanzas/dashboard?periodo=mes", "GET /finanzas/dashboard")

    @task(1)
    def consultar_mesas(self):
        """Simula consultar el estado del plano del salón."""
        self.consultar("/salon/plano", "GET /salon/plano")
