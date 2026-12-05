#!/usr/bin/env bash
set -euo pipefail

# Ubico el proyecto y el entorno de Locust sin depender del directorio actual.
CARPETA="$(cd "$(dirname "$0")" && pwd)"
cd "$CARPETA"

# Cada ejecución vuelve a confirmar la base real y la API dedicada.
.venv/bin/python check_target.py --api

# Abro Locust solo en localhost y fijo el único host permitido por el locustfile.
exec .venv/bin/locust -f locustfile.py \
  --host http://127.0.0.1:18033 \
  --web-host 127.0.0.1 \
  --web-port 8089
