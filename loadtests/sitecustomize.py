"""Ajusta el pool solo en la API aislada de pruebas de carga.

Este modulo se carga al iniciar Python porque iniciar_api.sh agrega loadtests/
al PYTHONPATH. No modifica el codigo de la aplicacion y rechaza cualquier URL
que no apunte a la base turno_loadtest.
"""

from __future__ import annotations

import os
import sys


if os.environ.get("TURNO_LOADTEST_POOL_ENABLED") == "1":
    import sqlalchemy
    from sqlalchemy.engine import make_url

    POOL_SIZE = int(os.environ.get("TURNO_LOADTEST_POOL_SIZE", "0"))
    MAX_OVERFLOW = int(os.environ.get("TURNO_LOADTEST_MAX_OVERFLOW", "-1"))
    CREAR_MOTOR_ORIGINAL = sqlalchemy.create_engine

    if (POOL_SIZE, MAX_OVERFLOW) != (8, 12):
        raise RuntimeError("El pool de carga debe ser exactamente 8 + 12")

    def crear_motor_de_carga(url, *args, **kwargs):
        destino = make_url(url)
        if (
            destino.get_backend_name() != "postgresql"
            or destino.host != "127.0.0.1"
            or destino.port != 55433
            or destino.database != "turno_loadtest"
        ):
            raise RuntimeError(
                "El pool ampliado solo se permite para turno_loadtest en 127.0.0.1:55433"
            )

        kwargs["pool_size"] = POOL_SIZE
        kwargs["max_overflow"] = MAX_OVERFLOW
        motor = CREAR_MOTOR_ORIGINAL(url, *args, **kwargs)
        sys.stderr.write(
            f"Loadtest pool: pid={os.getpid()} pool_size={POOL_SIZE} "
            f"max_overflow={MAX_OVERFLOW} max={POOL_SIZE + MAX_OVERFLOW}\n"
        )
        return motor

    sqlalchemy.create_engine = crear_motor_de_carga
