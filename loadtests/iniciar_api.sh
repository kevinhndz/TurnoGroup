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
exec ./venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 18033
