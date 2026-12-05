from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier
from uuid import uuid4
import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session
from backend.Mesas.tabla import Mesas
from backend.Usuarios.tabla import Usuarios
from backend.Salon.schema import Entrada, ReservaPublica
from backend.Salon.service import entrada, reservar_publico
from backend.Salon.tabla import ConfiguracionSalon, OcupacionesSalon, ReservaMesas
from backend.Reservas.schema import Revisar_Json_Crear_Reserva
from backend.Reservas.service import ReservaService
from backend.Reservas.tabla import Reservas
from tests.test_concurrencia_postgres import base_concurrente


def test_dos_personas_no_ocupan_a_la_vez_mesas_del_mismo_grupo(base_concurrente):
    motor, ids = base_concurrente
    with Session(motor) as db:
        db.get(Mesas, ids["mesa"]).grupo = "Unidas"
        otra = Mesas(
            id_sucursal=ids["sucursal"], nombre="Mesa 2", capacidad=4, grupo="Unidas"
        )
        db.add(otra)
        db.flush()
        segunda = otra.id
        db.commit()
    barrera = Barrier(2)

    def ocupar(mid):
        with Session(motor) as db:
            ctx = {
                "id_empresa": ids["empresa"],
                "id_sucursal": ids["sucursal"],
                "usuario": db.get(Usuarios, ids["usuario"]),
            }
            barrera.wait(timeout=15)
            try:
                return entrada(db, ctx, Entrada(id_mesa=mid, personas=6))["id"]
            except HTTPException as e:
                db.rollback()
                return e.status_code

    with ThreadPoolExecutor(max_workers=2) as grupo:
        resultados = list(grupo.map(ocupar, [ids["mesa"], segunda]))
    assert sorted(resultados) == [1, 409]
    with Session(motor) as db:
        assert db.query(OcupacionesSalon).count() == 1


def test_reserva_publica_y_personal_compiten_por_el_mismo_horario(base_concurrente):
    motor, ids = base_concurrente
    codigo = uuid4().hex
    inicio = (datetime.now(timezone.utc) + timedelta(days=2)).replace(
        hour=18, minute=0, second=0, microsecond=0
    )
    with Session(motor) as db:
        db.get(Mesas, ids["mesa"]).publica = True
        db.add(
            ConfiguracionSalon(
                id_sucursal=ids["sucursal"],
                codigo=codigo,
                publica=True,
                apertura=0,
                cierre=1440,
                duracion=60,
                limpieza=0,
            )
        )
        db.commit()
    barrera = Barrier(2)

    def reservar(publica):
        with Session(motor) as db:
            ctx = {
                "id_empresa": ids["empresa"],
                "id_sucursal": ids["sucursal"],
                "usuario": db.get(Usuarios, ids["usuario"]),
            }
            barrera.wait(timeout=15)
            try:
                if publica:
                    reservar_publico(
                        db,
                        codigo,
                        ReservaPublica(
                            id_mesa=ids["mesa"],
                            inicio=inicio,
                            cliente="Publica",
                            personas=2,
                            clave=uuid4(),
                        ),
                    )
                else:
                    ReservaService.guardar_service(
                        Revisar_Json_Crear_Reserva(
                            id_mesa=ids["mesa"],
                            inicio=inicio,
                            fin=inicio + timedelta(hours=1),
                            cliente="Personal",
                            personas=2,
                        ),
                        db,
                        ctx,
                    )
                return 201
            except HTTPException as e:
                db.rollback()
                return e.status_code

    with ThreadPoolExecutor(max_workers=2) as grupo:
        resultados = list(grupo.map(reservar, [True, False]))
    assert sorted(resultados) == [201, 409]
    with Session(motor) as db:
        assert db.query(Reservas).count() == 1
