#!/usr/bin/env bash
set -Eeuo pipefail

# Inicio toda la herramienta desde la raiz del proyecto con un solo comando.
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"

PG_CTL="$HOME/.local/share/turnogroup-postgres/binarios/usr/lib/postgresql/18/bin/pg_ctl"
PG_DATA="$HOME/.local/share/turnogroup-loadtest/datos"
PG_LOG="$HOME/.local/share/turnogroup-loadtest/logs/postgres.log"
API_LOG="$RAIZ/loadtests/api-loadtest.log"
PG_INICIADO_POR_SCRIPT=0
API_PID=""

limpiar() {
  # Solo detengo los procesos que este mismo comando inicio.
  if [[ -n "$API_PID" ]] && kill -0 "$API_PID" 2>/dev/null; then
    kill "$API_PID" 2>/dev/null || true
    wait "$API_PID" 2>/dev/null || true
  fi
  if [[ "$PG_INICIADO_POR_SCRIPT" == 1 ]]; then
    "$PG_CTL" -D "$PG_DATA" -m fast -w stop >/dev/null
  fi
}
trap limpiar EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Compruebo las herramientas antes de arrancar servicios.
for archivo in ./venv/bin/python loadtests/.venv/bin/locust; do
  if [[ ! -x "$archivo" ]]; then
    echo "Falta $archivo. Revisa la preparacion inicial en loadtests/README.md."
    exit 1
  fi
done
if [[ ! -f loadtests/check_target.py ]]; then
  echo "Falta loadtests/check_target.py. Revisa loadtests/README.md."
  exit 1
fi
if [[ ! -x "$PG_CTL" || ! -f "$PG_DATA/postgresql.conf" ]]; then
  echo "No encuentro el PostgreSQL local separado de carga. Revisa loadtests/README.md."
  exit 1
fi

# Inicio unicamente el cluster dedicado de carga si esta apagado.
mkdir -p "$(dirname "$PG_LOG")"
if ! "$PG_CTL" -D "$PG_DATA" status >/dev/null 2>&1; then
  echo "Iniciando PostgreSQL aislado de pruebas..."
  "$PG_CTL" -D "$PG_DATA" -l "$PG_LOG" \
    -o "-h 127.0.0.1 -p 55433 -k /tmp" -w start >/dev/null
  PG_INICIADO_POR_SCRIPT=1
fi

# Verifico host, puerto y nombre real de la base antes de iniciar la API.
unset DATABASE_URL
./venv/bin/python loadtests/check_target.py

# No reemplazo servicios que ya esten usando los puertos reservados.
./venv/bin/python - <<'PY'
import socket

for port in (18033, 8089):
    with socket.socket() as sock:
        try:
            sock.bind(("127.0.0.1", port))
        except OSError:
            raise SystemExit(f"El puerto {port} ya esta ocupado; no inicie otro servicio.")
PY

# Arranco la API aislada con cuatro workers y un pool maximo de 20 por worker.
# La barrera previa verifica que esas 80 conexiones caben en la DB de carga.
export TURNO_ENV="loadtests/.env.loadtest"
export AUDITORIA_ARCHIVO="loadtests/.auditoria.log"
export TURNO_LOADTEST_POOL_ENABLED=1
export TURNO_LOADTEST_POOL_SIZE=8
export TURNO_LOADTEST_MAX_OVERFLOW=12
export PYTHONPATH="$RAIZ/loadtests${PYTHONPATH:+:$PYTHONPATH}"
./venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 18033 --workers 4 \
  >"$API_LOG" 2>&1 &
API_PID=$!

# Espero a que la API escuche y compruebo que el proceso siga vivo.
listo=0
for _ in {1..30}; do
  if ! kill -0 "$API_PID" 2>/dev/null; then
    echo "La API de carga no pudo iniciar. Revisa $API_LOG."
    exit 1
  fi
  if ./venv/bin/python - <<'PY' >/dev/null 2>&1
import socket
with socket.create_connection(("127.0.0.1", 18033), timeout=0.3):
    pass
PY
  then
    listo=1
    break
  fi
  sleep 1
done
if [[ "$listo" != 1 ]]; then
  echo "La API no abrio el puerto 18033. Revisa $API_LOG."
  exit 1
fi
./loadtests/.venv/bin/python loadtests/check_target.py --api

echo "Listo. Abre http://localhost:8089 y configura usuarios y subida."
echo "Para terminar, presiona Ctrl+C aqui. Locust y la API se cerraran; PostgreSQL se apagara solo si este comando lo inicio."

# Locust vuelve a validar el destino y solo puede enviar trafico a la API aislada.
cd loadtests
.venv/bin/locust -f locustfile.py \
  --host http://127.0.0.1:18033 \
  --web-host 127.0.0.1 \
  --web-port 8089
