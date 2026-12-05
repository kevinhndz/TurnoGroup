#!/usr/bin/env bash
set -euo pipefail

# Ejecuto desde la raíz para que la API resuelva sus módulos y migraciones.
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RAIZ"

# Verifico configuración e identidad efectiva antes de abrir el servidor.
unset DATABASE_URL
./venv/bin/python loadtests/check_target.py

# Evito sustituir por accidente una API que ya ocupe el puerto reservado.
./venv/bin/python - <<'PY'
import socket

with socket.socket() as servidor:
    servidor.bind(("127.0.0.1", 18033))
PY

# Fijo la configuración dedicada; esta API no comparte el puerto 8000 normal.
export TURNO_ENV="loadtests/.env.loadtest"
export AUDITORIA_ARCHIVO="loadtests/.auditoria.log"
export TURNO_LOADTEST_POOL_ENABLED=1
export TURNO_LOADTEST_POOL_SIZE=8
export TURNO_LOADTEST_MAX_OVERFLOW=12
export PYTHONPATH="$RAIZ/loadtests${PYTHONPATH:+:$PYTHONPATH}"
exec ./venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 18033 --workers 4
