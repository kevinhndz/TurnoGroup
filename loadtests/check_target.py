"""Valida la base local de carga y, si se pide, la API dedicada."""

from __future__ import annotations

import argparse
import ipaddress
import os
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlsplit

import psycopg


ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "loadtests" / ".env.loadtest"
EXPECTED_HOST = "127.0.0.1"
EXPECTED_PORT = 55433
EXPECTED_DATABASE = "turno_loadtest"
API_PORT = 18033


def cargar_configuracion() -> dict[str, str]:
    if not CONFIG.is_file():
        raise RuntimeError("Falta loadtests/.env.loadtest")
    values: dict[str, str] = {}
    for line in CONFIG.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip("\"'")
    return values


def verificar_base() -> None:
    config = cargar_configuracion()
    if config.get("ENTORNO") != "pruebas":
        raise RuntimeError("ENTORNO debe ser pruebas")
    url = urlsplit(config.get("DATABASE_URL", ""))
    database = unquote(url.path.lstrip("/"))
    if (
        url.scheme not in ("postgresql", "postgresql+psycopg")
        or url.hostname != EXPECTED_HOST
        or url.port != EXPECTED_PORT
        or database != EXPECTED_DATABASE
        or not url.username
        or not url.password
        or url.query
    ):
        raise RuntimeError("DATABASE_URL no coincide con el destino de carga permitido")
    with psycopg.connect(
        host=url.hostname,
        port=url.port,
        dbname=database,
        user=unquote(url.username),
        password=unquote(url.password),
        connect_timeout=3,
    ) as connection:
        identity = connection.execute(
            "SELECT current_database(), inet_server_addr()::text, inet_server_port()"
        ).fetchone()
    name, address, port = identity
    if (
        name != EXPECTED_DATABASE
        or ipaddress.ip_interface(address).ip != ipaddress.ip_address(EXPECTED_HOST)
        or port != EXPECTED_PORT
    ):
        raise RuntimeError("La identidad real del servidor PostgreSQL no coincide")
    print(f"Base aprobada: {name} en {EXPECTED_HOST}:{EXPECTED_PORT}")

    # Impido que una variable heredada sustituya el archivo privado al arrancar la API.
    efectiva = os.environ.get("DATABASE_URL")
    if efectiva:
        parsed = urlsplit(efectiva)
        if (
            parsed.hostname != EXPECTED_HOST
            or parsed.port != EXPECTED_PORT
            or unquote(parsed.path.lstrip("/")) != EXPECTED_DATABASE
        ):
            raise RuntimeError("DATABASE_URL heredada apunta fuera de la base de carga")


def verificar_api() -> None:
    salida = subprocess.run(
        ["ss", "-ltnpH"], check=True, capture_output=True, text=True
    ).stdout
    lineas = [line for line in salida.splitlines() if f"127.0.0.1:{API_PORT}" in line]
    pids = {
        int(pid)
        for line in lineas
        for pid in re.findall(r"pid=(\d+)", line)
    }
    if not pids:
        raise RuntimeError("No hay una API identificable en 127.0.0.1:18033")

    procesos = {}
    for pid in pids:
        proceso = Path("/proc") / str(pid)
        try:
            entorno = dict(
                item.split("=", 1)
                for item in (proceso / "environ").read_bytes().decode().split("\0")
                if "=" in item
            )
            argumentos = (proceso / "cmdline").read_bytes().decode().split("\0")
            cwd = Path(os.readlink(proceso / "cwd"))
            padre = int(
                re.search(r"\)\s+\S+\s+(\d+)", (proceso / "stat").read_text()).group(1)
            )
        except (FileNotFoundError, ProcessLookupError, ValueError, AttributeError):
            raise RuntimeError("Un proceso de la API terminó durante la verificación") from None
        procesos[pid] = (entorno, argumentos, cwd, padre)

    supervisores = [
        pid
        for pid, (_, argumentos, _, _) in procesos.items()
        if "uvicorn" in argumentos and "main:app" in argumentos
    ]
    if len(supervisores) != 1:
        raise RuntimeError("No se identificó un único supervisor Uvicorn en 18033")
    pid = supervisores[0]
    _, argumentos, _, _ = procesos[pid]
    opciones = {
        argumentos[indice]: argumentos[indice + 1]
        for indice, argumento in enumerate(argumentos[:-1])
        if argumento.startswith("--")
    }
    if opciones.get("--host") != "127.0.0.1" or opciones.get("--port") != str(API_PORT):
        raise RuntimeError("La API debe escuchar solo en 127.0.0.1:18033")
    tiene_workers = "--workers" in opciones
    cantidad_workers = int(opciones.get("--workers", "1"))
    pids_esperados = cantidad_workers + 1 if tiene_workers else 1
    if cantidad_workers < 1 or len(pids) != pids_esperados:
        raise RuntimeError("Los procesos Uvicorn no coinciden con la cantidad de workers")
    if any(worker != pid and datos[3] != pid for worker, datos in procesos.items()):
        raise RuntimeError("Los workers no pertenecen al supervisor Uvicorn validado")

    for entorno, _, cwd, _ in procesos.values():
        config_activa = Path(entorno.get("TURNO_ENV", ""))
        if not config_activa.is_absolute():
            config_activa = cwd / config_activa
        if (
            config_activa.resolve() != CONFIG.resolve()
            or entorno.get("DATABASE_URL")
            or cwd.resolve() != ROOT.resolve()
        ):
            raise RuntimeError("La API del puerto 18033 no usa la configuración aislada")
    print("API aprobada: 127.0.0.1:18033 usa loadtests/.env.loadtest")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", action="store_true", help="verifica también la API")
    args = parser.parse_args()
    verificar_base()
    if args.api:
        verificar_api()
