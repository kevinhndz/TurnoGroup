#!/bin/bash
set -e

export BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:8000}"
cd "$(dirname "$0")/frontend"

if ! BACKEND_URL="$BACKEND_URL" node --input-type=module -e '
const url = new URL("/salud", process.env.BACKEND_URL);
try {
  const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
  const status = await response.json();
  if (!response.ok || status.contrato_pedidos !== "correo-cliente-encuestas-v1")
    throw new Error("La API en " + process.env.BACKEND_URL + " es de otra versión o no tiene la migración necesaria.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
'; then
  echo "Inicia el backend de esta rama y vuelve a ejecutar ./start.sh con BACKEND_URL apuntando a su puerto."
  exit 1
fi

echo "Ejecutando frontend solo en esta computadora: http://localhost:3000"
exec npm run dev -- --hostname 127.0.0.1 --port 3000
