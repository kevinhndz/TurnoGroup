#!/bin/bash
set -e

cd "$(dirname "$0")"
export TURNO_ENV="${TURNO_ENV:-.env}"

if [ "$TURNO_ENV" = ".env.pruebas" ]; then
    bash ./iniciar_bd_pruebas.sh
    echo "Ejecutando API con la base local de pruebas en http://localhost:8000/docs"
else
    echo "Ejecutando API con la base configurada en $TURNO_ENV en http://localhost:8000/docs"
fi

exec ./venv/bin/python -m uvicorn main:app --reload --port 8000
