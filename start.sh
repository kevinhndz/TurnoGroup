#!/bin/bash
set -e

if [ "$#" -gt 1 ] || { [ "$#" -eq 1 ] && [ "$1" != "--dev" ]; }; then
  echo "Uso: ./start.sh [--dev]"
  exit 1
fi

export BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:8000}"
export PUBLIC_ORIGIN="http://localhost:3000"
export TURNO_LOCAL="true"
export TRUST_REVERSE_PROXY="false"
export TURNO_NEXT_DIR=".next-local"
cd "$(dirname "$0")/frontend"

echo "Comprobando backend en $BACKEND_URL..."
if ! BACKEND_URL="$BACKEND_URL" node --input-type=module -e '
import { setTimeout as esperar } from "node:timers/promises";

const url = new URL("/salud", process.env.BACKEND_URL);
const limite = Date.now() + 30000;
let disponible = false;
let motivo = "";
while (Date.now() < limite) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(Math.min(10000, limite - Date.now())),
    });
    const status = await response.json().catch(() => null);
    if (response.ok) {
      if (status?.contrato_pedidos !== "correo-cliente-encuestas-v1") {
        motivo = "La API responde, pero es de una version incompatible con este frontend.";
        break;
      }
      disponible = true;
      break;
    }
    motivo = "La API responde HTTP " + response.status + "; /salud no confirma acceso a la base de datos y al esquema requerido.";
  } catch (error) {
    motivo = ["TimeoutError", "AbortError"].includes(error.name)
      ? "La comprobacion de la API y su base de datos tarda demasiado."
      : "No se pudo conectar con la API en " + url.origin + ".";
  }
  if (Date.now() >= limite) break;
  console.log("Esperando a que la API y la base de datos esten listas...");
  await esperar(Math.min(1000, limite - Date.now()));
}
if (!disponible) {
  console.error(motivo);
  process.exitCode = 1;
}
'; then
  echo "Revisa la terminal del backend. Si usa otro puerto, ejecuta BACKEND_URL=http://127.0.0.1:PUERTO ./start.sh."
  exit 1
fi

echo "Ejecutando frontend solo en esta computadora: http://localhost:3000"
if [ "${1:-}" = "--dev" ]; then
  exec npm run dev -- --hostname 127.0.0.1 --port 3000
fi

if ! node --input-type=module -e '
import net from "node:net";
const servidor = net.createServer();
servidor.once("error", () => {
  console.error("El puerto 3000 ya esta en uso. Deten el frontend anterior antes de volver a ejecutar ./start.sh.");
  process.exitCode = 1;
});
servidor.listen(3000, "127.0.0.1", () => servidor.close());
'; then
  exit 1
fi

echo "Compilando las paginas antes de abrir el sistema..."
npm run build
exec npm start -- --hostname 127.0.0.1 --port 3000
