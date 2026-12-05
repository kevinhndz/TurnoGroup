# Pruebas de carga locales con Locust

Esta carpeta contiene una herramienta separada para aprender a medir la API. Locust crea usuarios virtuales que hacen solicitudes HTTP; no crea capacidad real adicional. La API de carga usa PostgreSQL independiente en `127.0.0.1:55433`, la base `turno_loadtest`, y el puerto API `127.0.0.1:18033`. El servidor normal en `8000`, el frontend en `3000`, y las configuraciones `.env`, `.env.migraciones` y `.env.pruebas` no participan.

El chequeo de destino es obligatorio antes de migrar, sembrar, iniciar la API y comenzar cada prueba. Solo se permiten el host `127.0.0.1`, el puerto `55433` y la base `turno_loadtest`. Si cualquiera no coincide, el proceso se detiene. No copies datos de empresas reales a esta base.

## 1. Preparación inicial

Se usa el PostgreSQL local ya disponible en este equipo. La primera preparación creó un clúster separado en `~/.local/share/turnogroup-loadtest`; no reutiliza el directorio de datos de `turnogroup_pruebas`.

Desde la raíz del proyecto, estos comandos crean únicamente el esquema y los datos sintéticos de esta base:

```bash
./venv/bin/python loadtests/check_target.py
env -u DATABASE_URL TURNO_ENV=loadtests/.env.loadtest ./venv/bin/alembic upgrade head
env -u DATABASE_URL TURNO_ENV=loadtests/.env.loadtest ./venv/bin/python loadtests/seed.py
```

- `check_target.py` lee `loadtests/.env.loadtest` y consulta la identidad que informa PostgreSQL. No imprime credenciales.
- `alembic upgrade head` aplica el esquema del proyecto a la base aislada. La variable `TURNO_ENV` selecciona una configuración nueva; `env -u DATABASE_URL` evita que una variable heredada la reemplace.
- `seed.py` inserta un gerente, una sucursal, 100 productos y 15 mesas sintéticas. Rechaza bases con datos de negocio existentes. No borra, trunca ni actualiza filas. Las credenciales se guardan con permisos privados en `loadtests/.env.loadtest`.

El seed se ejecuta una sola vez. Si indica que la base ya tiene negocio, no intentes vaciarla: conserva el estado y revisa el mensaje antes de decidir el siguiente paso.

## 2. Instalar Locust

El entorno virtual está dentro de esta carpeta para no cambiar las dependencias de la aplicación:

```bash
./venv/bin/python -m venv loadtests/.venv
loadtests/.venv/bin/python -m pip install -r loadtests/requirements.txt
```

La primera orden crea el entorno. La segunda instala Locust y el driver PostgreSQL que usa el chequeo previo. `requirements.txt` fija las versiones para repetir el mismo ejercicio.

## 3. Iniciar Locust con un comando

Desde la raíz del proyecto ejecuta:

```bash
./loadtests/iniciar_locust.sh
```

El comando inicia el PostgreSQL separado de pruebas si está apagado, confirma que la base real es `turno_loadtest` en `127.0.0.1:55433`, levanta la API con cuatro workers solo en `127.0.0.1:18033` y abre Locust solo en localhost. Para esta prueba, el pool aislado queda en `pool_size=8` y `max_overflow=12` por worker: un máximo de 80 conexiones. El chequeo lee el límite real de PostgreSQL y aborta si 80 conexiones más las conexiones existentes no caben. Si algún puerto está ocupado, se detiene sin reemplazar ese servicio. No utiliza ni modifica los `.env` normales.

Abre en el navegador:

<http://localhost:8089>

En la pantalla inicial:

1. En **Number of users**, escribe el nivel que vas a probar, por ejemplo `10`.
2. En **Ramp up**, escribe cuántos usuarios nuevos iniciar por segundo. Empieza con `1` o `2`.
3. En **Host**, deja `http://127.0.0.1:18033`. El código cancela la prueba si se cambia.
4. Pulsa **Start**. No uses **Reset** entre niveles hasta haber anotado los resultados.
5. Para detener una prueba, pulsa **Stop** en Locust. Para cerrar todo, vuelve a la terminal y presiona `Ctrl+C`; se cerrarán Locust y la API. PostgreSQL se detendrá solo si el comando lo inició, y dejará intacto el clúster si ya estaba encendido.

El evento de inicio vuelve a comprobar la identidad de la base y de la API. Después inicia sesión **una sola vez** con la cuenta sintética. Los usuarios virtuales reutilizan esa cookie; las llamadas de preparación no cuentan como solicitudes del escenario. El límite de intentos de login de la aplicación permanece activo e intacto. Espera al menos 60 segundos antes de repetir rápidamente el inicio de sesión de preparación si el límite de login se alcanza.

Los escenarios son de lectura: salud, catálogo, pedidos paginados, finanzas y plano del salón. No crean, cobran, cancelan ni editan pedidos durante la carga.

## Prueba controlada de creación de pedidos

Para probar 300 usuarios virtuales creando pedidos con cuatro workers, rampa de 10 usuarios/s, un minuto de calentamiento y medición de los siguientes tres minutos, ejecuta desde la raíz:

```bash
./loadtests/.venv/bin/python loadtests/experimento_escalonado.py
```

El script vuelve a validar `turno_loadtest`, el puerto `55433`, los workers de la API y el margen de conexiones; configura el pool solo en el proceso aislado mediante `loadtests/sitecustomize.py`. Cada usuario usa una sola sesión de preparación compartida y crea pedidos sintéticos cada 20–40 segundos, sin cobrarlos ni enviar correos. Los registros quedan únicamente en `turno_loadtest`. El script se detiene ante el primer fallo, confirma cero usuarios y guarda métricas en `loadtests/resultados_post_pedidos_300.json` y el log de API en `loadtests/api-pool80.log`; estos archivos locales están ignorados por Git. No lo ejecutes mientras otra API ocupe `18033`.

## 4. Qué significa cada dato

- **Users**: usuarios virtuales activos. No son personas reales ni procesos independientes.
- **RPS**: solicitudes que Locust completa por segundo. Puede bajar aunque los usuarios sigan activos si las respuestas se alargan.
- **Median / p50**: la mitad de respuestas terminó en ese tiempo o menos.
- **p95**: 95 de cada 100 respuestas tardó ese tiempo o menos. Muestra mejor las demoras que sufren algunos usuarios.
- **Failures**: número y porcentaje de solicitudes fallidas, incluidas respuestas HTTP distintas de `200`, JSON inválido y errores de conexión.
- **Response time**: duración de cada solicitud. Revisa percentiles y la tabla por endpoint; un promedio puede ocultar retrasos extremos.
- **Charts**: muestran cómo cambian usuarios, RPS, fallos y tiempos durante la prueba. Un RPS que deja de subir mientras p95 y errores aumentan suele indicar saturación.

## 5. Buscar el límite gradualmente

Haz un nivel por vez. Mantén cada escalón el tiempo indicado después de alcanzar el total de usuarios y descansa dos minutos entre escalones. Si aparece un fallo claro, pulsa **Stop** y no subas al siguiente nivel.

| Usuarios | Ramp up inicial | Tiempo estable | Qué observar |
|---:|---:|---:|---|
| 10 | 2 usuarios/s | 3 min | Línea base y errores de configuración |
| 50 | 2 usuarios/s | 5 min | p95 y consultas lentas |
| 100 | 2 usuarios/s | 5 min | CPU, memoria y conexiones |
| 200 | 2 usuarios/s | 5 min | Si el RPS sigue creciendo |
| 300 | 2 usuarios/s | 5 min | Errores, pausas y espera de DB |
| 500 | 2 usuarios/s | 5 min | Solo si el nivel anterior fue estable |

Registra una fila por nivel:

| Usuarios | Ramp up | Duración | RPS | Mediana | p95 | Fallos (%) | CPU/RAM | Conexiones DB | Observaciones |
|---:|---:|---:|---:|---:|---:|---:|---|---:|---|
| | | | | | | | | | |

Considera que encontraste un punto de quiebre cuando los tiempos suben de forma sostenida (por ejemplo, p95 se duplica respecto al nivel anterior), aparecen `500`, `429`, timeouts o errores de conexión, o el RPS se estanca mientras el número de usuarios aumenta. Un `429` en login no es un límite de capacidad: es la protección de intentos que dejamos activa. En este escenario el login se ejecuta una sola vez.

## 6. Diagnóstico en paralelo

- **Terminal de API**: busca trazas, `500`, errores de timeout y mensajes de SQLAlchemy. Distingue error de aplicación de saturación de PostgreSQL.
- **Log de PostgreSQL**: `tail -f ~/.local/share/turnogroup-loadtest/logs/postgres.log`. Busca rechazos de conexión, falta de recursos y consultas que excedan límites.
- **CPU y memoria**: `htop` o `vmstat 1`; usa `free -h` para memoria disponible. Para procesos: `ps -C python -o pid,%cpu,%mem,rss,cmd`.
- **Conexiones de la base**: conecta con `loadtests/.env.loadtest` y consulta `SELECT state, count(*) FROM pg_stat_activity WHERE datname = 'turno_loadtest' GROUP BY state;`.
- **Consulta lenta**: identifica primero el endpoint que se demora y revisa el log de PostgreSQL. No habilites extensiones ni cambies parámetros globales durante una serie de mediciones; eso altera la comparación.

| Síntoma | Causa probable | Qué revisar después |
|---|---|---|
| p95 crece y CPU llega al máximo | aplicación o Locust compiten por CPU | repite con menos usuarios y observa por proceso |
| p95 crece y hay poca CPU libre de DB, pool agotado | demasiadas conexiones o consultas bloqueadas | conteo de `pg_stat_activity`, locks y sesiones del backend |
| solo finanzas va lento | agregaciones o volumen consultado | SQL del endpoint, índices y `EXPLAIN` en esta base sintética |
| `500` | excepción en código, datos seed insuficientes o consulta | traza exacta de API y endpoint asociado en Locust |
| timeout / connection refused | API detenida, cola llena o PostgreSQL saturado | puerto `18033`, log de API y log PostgreSQL |
| `429` | límite de intentos o protección de solicitudes | confirma que sea login; no cambies el límite de la app |

Si PostgreSQL ya estaba encendido antes de iniciar Locust, puedes apagarlo manualmente cuando termines:

```bash
"$HOME/.local/share/turnogroup-postgres/binarios/usr/lib/postgresql/18/bin/pg_ctl" \
  -D "$HOME/.local/share/turnogroup-loadtest/datos" -m fast -w stop
```

Los resultados son aproximados: Locust, FastAPI y PostgreSQL comparten tu computadora. Sirven para encontrar cuellos de botella y comparar cambios en las mismas condiciones; no representan capacidad exacta de producción.
