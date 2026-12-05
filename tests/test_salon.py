from datetime import datetime, timedelta, timezone
from uuid import uuid4
import pytest
from backend.Mesas.tabla import Mesas
from backend.Pedidos.tabla import Pedidos
from backend.Reservas.tabla import Reservas
from backend.Salon.tabla import (
    OcupacionesSalon,
    ReservaMesas,
    OcupacionMesas,
    ConfiguracionSalon,
)
from backend.Empresas.tabla import Empresas
from tests.test_operacion import operacion, pedido
from tests.test_roles_empresas import usar_rol
from core.operaciones import ahora


def entrada(client, operacion, **extra):
    r = client.post(
        "/salon/llegadas",
        json={"id_mesa": operacion["mesa"], "personas": 2, "minutos": 60, **extra},
    )
    assert r.status_code == 201, r.text
    return r.json()


def plano(client, fecha=None, **extra):
    r = client.get(
        "/salon/plano",
        params={
            "fecha": fecha
            or (datetime.now(timezone.utc) - timedelta(hours=6)).date().isoformat(),
            **extra,
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


def publicar(client, db, datos, operacion):
    mesa = db.get(Mesas, operacion["mesa"])
    mesa.publica = True
    db.commit()
    r = client.patch(
        "/salon/configuracion",
        json={
            "publica": True,
            "apertura": 0,
            "cierre": 1440,
            "duracion": 60,
            "limpieza": 15,
        },
    )
    assert r.status_code == 200, r.text
    return r.json()["codigo"]


def reserva(client, operacion, inicio=None, **extra):
    inicio = inicio or datetime.now(timezone.utc) + timedelta(days=1)
    body = {
        "id_mesa": operacion["mesa"],
        "cliente": "Cliente reservado",
        "personas": 2,
        "inicio": inicio.isoformat(),
        "fin": (inicio + timedelta(hours=1)).isoformat(),
        **extra,
    }
    r = client.post("/reservas/", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def test_cobrar_no_libera_la_mesa_y_salida_exige_pagos(client, db, datos, operacion):
    v = entrada(client, operacion)
    r = client.post(
        "/pedidos/",
        json=pedido(datos, operacion, id_mesa=operacion["mesa"], id_ocupacion=v["id"]),
    )
    assert r.status_code == 201, r.text
    assert client.post(f"/salon/visitas/{v['id']}/salida").status_code == 409
    assert (
        client.post(
            f"/pedidos/{r.json()['id']}/cobrar",
            json={"id_metodo_pago": operacion["pago"]},
        ).status_code
        == 200
    )
    assert client.get("/pedidos/mesas").json()[0]["estado"] == "Ocupada"
    assert (
        client.post(f"/salon/visitas/{v['id']}/salida").json()["estado"] == "Limpieza"
    )
    assert (
        client.post(
            "/salon/llegadas", json={"id_mesa": operacion["mesa"], "personas": 2}
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/salon/mesas/{operacion['mesa']}/estado",
            json={"estado": "Libre", "motivo": "Limpieza terminada"},
        ).status_code
        == 200
    )
    entrada(client, operacion)


def test_pedido_crea_visita_y_no_se_duplica_al_reintentar(client, db, datos, operacion):
    body = pedido(datos, operacion, id_mesa=operacion["mesa"], cobrado=True)
    r = client.post("/pedidos/", json=body)
    assert r.status_code == 201, r.text
    assert r.json()["id_ocupacion"]
    assert client.post("/pedidos/", json=body).json()["id"] == r.json()["id"]
    assert db.query(OcupacionesSalon).count() == 1
    assert client.get("/pedidos/mesas").json()[0]["estado"] == "Ocupada"


def test_mesa_esta_libre_en_un_horario_y_reservada_en_otro(
    client, db, datos, operacion
):
    inicio = (datetime.now(timezone.utc) + timedelta(days=1)).replace(
        hour=18, minute=0, second=0, microsecond=0
    )
    reserva(client, operacion, inicio)
    fecha = (inicio - timedelta(hours=6)).date().isoformat()
    ocupada = plano(client, fecha, minuto=720, minutos=60)
    assert ocupada["mesas"][0]["disponible"] is False
    libre = plano(client, fecha, minuto=840, minutos=60)
    assert libre["mesas"][0]["disponible"] is True
    assert libre["mesas"][0]["libres"]
    assert len(libre["mesas"][0]["intervalos"]) == 1


def test_fuera_de_servicio_y_estancia_vencida_no_liberan_automaticamente(
    client, db, datos, operacion
):
    v = entrada(client, operacion)
    db.get(OcupacionesSalon, v["id"]).fin_estimado = ahora() - timedelta(minutes=1)
    db.commit()
    assert client.get("/pedidos/mesas").json()[0]["estado"] == "Ocupada"
    d = plano(
        client,
        (datetime.now(timezone.utc) + timedelta(days=1) - timedelta(hours=6))
        .date()
        .isoformat(),
        minuto=720,
    )
    assert d["mesas"][0]["disponible"] is False
    assert d["mesas"][0]["libres"] == []
    assert (
        client.post(
            f"/salon/mesas/{operacion['mesa']}/estado",
            json={"estado": "Libre", "motivo": "Intento de liberar"},
        ).status_code
        == 409
    )
    client.post(f"/salon/visitas/{v['id']}/salida")
    client.post(
        f"/salon/mesas/{operacion['mesa']}/estado",
        json={"estado": "FueraServicio", "motivo": "Pata danada"},
    )
    assert (
        client.post(
            "/salon/llegadas", json={"id_mesa": operacion["mesa"], "personas": 2}
        ).status_code
        == 409
    )


def test_grupos_ocupan_y_reservan_todas_sus_mesas(client, db, datos, operacion):
    m = db.get(Mesas, operacion["mesa"])
    m.grupo = "Grupo A"
    otra = Mesas(
        id_sucursal=datos["sucursal"], nombre="Segunda", capacidad=4, grupo="Grupo A"
    )
    db.add(otra)
    db.commit()
    r = reserva(client, operacion, personas=6)
    assert db.query(ReservaMesas).filter_by(id_reserva=r["id"]).count() == 2
    inicio = datetime.fromisoformat(r["inicio"]).replace(tzinfo=timezone.utc)
    assert (
        client.post(
            "/reservas/",
            json={
                "id_mesa": otra.id,
                "cliente": "Otro",
                "personas": 2,
                "inicio": inicio.isoformat(),
                "fin": (inicio + timedelta(hours=1)).isoformat(),
            },
        ).status_code
        == 409
    )
    client.post(f"/reservas/{r['id']}/cancelar")
    v = entrada(client, operacion, personas=6)
    assert db.query(OcupacionMesas).filter_by(id_ocupacion=v["id"]).count() == 2
    assert (
        client.post(
            "/salon/llegadas", json={"id_mesa": otra.id, "personas": 2}
        ).status_code
        == 409
    )


def test_reserva_llegada_pedido_historial_y_ausencia(client, db, datos, operacion):
    r = reserva(client, operacion)
    fila = db.get(Reservas, r["id"])
    fila.inicio = ahora() - timedelta(minutes=1)
    fila.fin = ahora() + timedelta(hours=1)
    db.commit()
    v = entrada(client, operacion, id_reserva=r["id"])
    assert db.get(Reservas, r["id"]).estado == "Atendida"
    eventos = client.get("/salon/historial", params={"id_reserva": r["id"]}).json()[
        "data"
    ]
    assert {e["accion"] for e in eventos} >= {"Reserva creada", "Llegada registrada"}
    assert client.post(f"/reservas/{r['id']}/ausencia").status_code == 409
    client.post(f"/salon/visitas/{v['id']}/salida")
    client.post(
        f"/salon/mesas/{operacion['mesa']}/estado",
        json={"estado": "Libre", "motivo": "Lista de nuevo"},
    )
    otro = reserva(client, operacion)
    assert client.post(f"/reservas/{otro['id']}/ausencia").status_code == 409
    f = db.get(Reservas, otro["id"])
    f.inicio = ahora() - timedelta(minutes=1)
    db.commit()
    assert client.post(f"/reservas/{otro['id']}/ausencia").json()["estado"] == "Ausente"


def test_espera_asignacion_y_doble_atencion(client, db, datos, operacion):
    r = client.post("/salon/espera", json={"cliente": "En espera", "personas": 2})
    assert r.status_code == 201
    entrada(client, operacion, id_espera=r.json()["id"])
    assert client.get("/salon/espera").json()["data"] == []
    assert client.post(f"/salon/espera/{r.json()['id']}/cancelar").status_code == 409


def test_publica_es_optativa_y_no_expone_clientes(client, db, datos, operacion):
    codigo = publicar(client, db, datos, operacion)
    inicio = (datetime.now(timezone.utc) + timedelta(days=1)).replace(
        hour=18, minute=0, second=0, microsecond=0
    )
    reserva(client, operacion, inicio)
    client.cookies.clear()
    r = client.get(
        f"/reservas-publicas/{codigo}",
        params={
            "fecha": (inicio - timedelta(hours=6)).date().isoformat(),
            "minuto": 720,
        },
    )
    assert r.status_code == 200, r.text
    assert "Cliente reservado" not in r.text
    assert "telefono" not in r.text
    assert r.json()["mesas"][0]["disponible"] is False


def test_reserva_publica_idempotente_y_rechaza_doble_reserva(
    client, db, datos, operacion
):
    codigo = publicar(client, db, datos, operacion)
    inicio = (datetime.now(timezone.utc) + timedelta(days=2)).replace(
        hour=18, minute=0, second=0, microsecond=0
    )
    client.cookies.clear()
    body = {
        "id_mesa": operacion["mesa"],
        "inicio": inicio.isoformat(),
        "cliente": "Publico",
        "personas": 2,
        "clave": str(uuid4()),
    }
    r = client.post(f"/reservas-publicas/{codigo}", json=body)
    assert r.status_code == 201, r.text
    repetida = client.post(f"/reservas-publicas/{codigo}", json=body)
    assert repetida.json()["referencia"] == r.json()["referencia"]
    assert db.query(Reservas).count() == 1
    assert (
        client.post(
            f"/reservas-publicas/{codigo}", json={**body, "clave": str(uuid4())}
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/reservas-publicas/{codigo}", json={**body, "cliente": "Otro nombre"}
        ).status_code
        == 409
    )


def test_plano_estado_y_publica_aislados_por_empresa(client, db, datos, operacion):
    otra = Mesas(
        id_sucursal=datos["otra_sucursal"], nombre="Privada ajena", capacidad=2
    )
    db.add(otra)
    db.commit()
    assert all(m["id"] != otra.id for m in plano(client)["mesas"])
    assert (
        client.post(
            "/salon/llegadas", json={"id_mesa": otra.id, "personas": 2}
        ).status_code
        == 404
    )
    assert (
        client.patch(
            "/salon/plano",
            json={"mesas": [{"id": otra.id, "x": 0, "y": 0, "capacidad": 2}]},
        ).status_code
        == 404
    )
    assert (
        client.get(
            "/salon/plano",
            params={
                "fecha": datetime.now().date().isoformat(),
                "id_sucursal": datos["otra_sucursal"],
            },
        ).status_code
        == 404
    )


def test_modulos_y_permisos_tambien_en_backend(client, db, datos, operacion):
    usar_rol(client, db, datos, "Mesero")
    assert client.patch("/salon/configuracion", json={}).status_code == 403
    assert client.patch("/salon/plano", json={"mesas": []}).status_code in (403, 422)
    db.get(Empresas, datos["empresa"]).modulos = {"mesas": False}
    db.commit()
    assert (
        client.get(
            "/salon/plano", params={"fecha": datetime.now().date().isoformat()}
        ).status_code
        == 403
    )


def test_plano_persistente_y_grupos_bloqueados_con_reservas(
    client, db, datos, operacion
):
    body = {
        "mesas": [
            {
                "id": operacion["mesa"],
                "x": 120,
                "y": 80,
                "zona": "Terraza",
                "capacidad": 4,
                "forma": "redonda",
                "grupo": None,
                "publica": True,
            }
        ]
    }
    assert client.patch("/salon/plano", json=body).status_code == 200
    assert plano(client)["mesas"][0]["zona"] == "Terraza"
    reserva(client, operacion)
    body["mesas"][0]["grupo"] = "Unir mesas"
    assert client.patch("/salon/plano", json=body).status_code == 409


def test_editar_otra_mesa_libre_no_bloquea_el_salon_completo(
    client, db, datos, operacion
):
    entrada(client, operacion)
    otra = Mesas(id_sucursal=datos["sucursal"], nombre="Mesa sin visitas", capacidad=2)
    db.add(otra)
    db.commit()
    r = client.patch(
        "/salon/plano",
        json={
            "mesas": [
                {"id": otra.id, "x": 0, "y": 0, "capacidad": 4, "grupo": "Grupo libre"}
            ]
        },
    )
    assert r.status_code == 200, r.text
    assert (
        client.patch(f"/mesas/{operacion['mesa']}", json={"capacidad": 10}).status_code
        == 409
    )
    assert client.post(f"/mesas/{operacion['mesa']}/desactivar").status_code == 409


def test_selector_de_pedidos_muestra_todas_las_mesas_reservadas_del_grupo(
    client, db, datos, operacion
):
    db.get(Mesas, operacion["mesa"]).grupo = "Familia"
    otra = Mesas(
        id_sucursal=datos["sucursal"],
        nombre="Mesa familiar",
        capacidad=4,
        grupo="Familia",
    )
    db.add(otra)
    db.commit()
    r = reserva(client, operacion)
    fila = db.get(Reservas, r["id"])
    fila.inicio = ahora() - timedelta(minutes=1)
    fila.fin = ahora() + timedelta(hours=1)
    db.commit()
    listado = client.get("/pedidos/mesas").json()
    assert {m["estado"] for m in listado} == {"Reservada"}


def test_desactivar_reservas_no_oculta_horarios_ya_confirmados(
    client, db, datos, operacion
):
    from backend.ServiciosSucursales.tabla import ServiciosSucursales

    inicio = (datetime.now(timezone.utc) + timedelta(days=1)).replace(
        hour=18, minute=0, second=0, microsecond=0
    )
    reserva(client, operacion, inicio)
    db.query(ServiciosSucursales).filter_by(
        id_sucursal=datos["sucursal"]
    ).one().reservas_habilitadas = False
    db.commit()
    d = plano(client, (inicio - timedelta(hours=6)).date().isoformat(), minuto=720)
    assert d["reservas_habilitadas"] is False
    assert d["mesas"][0]["disponible"] is False
    assert d["mesas"][0]["intervalos"]


@pytest.mark.parametrize(
    "capacidad,personas,disponible", [(None, 2, False), (4, 2, True), (2, 4, False)]
)
def test_disponibilidad_interna_respeta_mesas_antiguas_sin_capacidad(
    client, db, datos, operacion, capacidad, personas, disponible
):
    mesa = db.get(Mesas, operacion["mesa"])
    mesa.capacidad = capacidad
    db.commit()
    fecha = (datetime.now(timezone.utc) + timedelta(days=2)).date().isoformat()
    d = plano(client, fecha, minuto=1080, minutos=90, personas=personas)
    m = next(m for m in d["mesas"] if m["id"] == mesa.id)
    assert m["disponible"] is disponible
    assert m["capacidad_grupo"] == capacidad
    if disponible:
        reserva(
            client,
            operacion,
            inicio=datetime.fromisoformat(d["inicio"]).replace(tzinfo=timezone.utc),
            personas=personas,
        )


def test_reserva_publica_no_ofrece_capacidad_desconocida(client, db, datos, operacion):
    codigo = publicar(client, db, datos, operacion)
    mesa = db.get(Mesas, operacion["mesa"])
    mesa.capacidad = None
    db.commit()
    fecha = (datetime.now(timezone.utc) + timedelta(days=2)).date().isoformat()
    r = client.get(
        f"/reservas-publicas/{codigo}",
        params={"fecha": fecha, "minuto": 1080, "personas": 2},
    )
    assert r.status_code == 200, r.text
    m = next(m for m in r.json()["mesas"] if m["id"] == mesa.id)
    assert m["disponible"] is False


def test_editar_plano_conserva_capacidad_desconocida_de_mesa_reservada(
    client, db, datos, operacion
):
    mesa = db.get(Mesas, operacion["mesa"])
    reserva(client, operacion)
    mesa.capacidad = None
    db.commit()
    r = client.patch(
        "/salon/plano",
        json={"mesas": [{"id": mesa.id, "x": 150, "y": 100, "capacidad": None}]},
    )
    assert r.status_code == 200, r.text
    db.refresh(mesa)
    assert mesa.capacidad is None
    assert mesa.plano_x == 150


def test_dos_mesas_de_dos_se_agotan_y_no_permiten_reservas_repetidas(
    client, db, datos, operacion
):
    primera = db.get(Mesas, operacion["mesa"])
    primera.capacidad = 2
    otras = [
        Mesas(id_sucursal=datos["sucursal"], nombre="Segunda pareja", capacidad=2),
        Mesas(id_sucursal=datos["sucursal"], nombre="Mesa de cuatro", capacidad=4),
        Mesas(id_sucursal=datos["sucursal"], nombre="Mesa de seis", capacidad=6),
    ]
    db.add_all(otras)
    db.commit()
    fecha = (ahora() + timedelta(days=3)).date().isoformat()

    def consultar():
        return plano(
            client, fecha, minuto=1080, minutos=90, personas=2, ajuste_exacto=True
        )

    d = consultar()
    assert sum(m["disponible"] for m in d["mesas"]) == 2
    body = {
        "id_mesa": primera.id,
        "cliente": "Pareja",
        "personas": 2,
        "inicio": d["inicio"] + "Z",
        "fin": d["fin"] + "Z",
    }
    assert client.post("/reservas/", json=body).status_code == 201
    assert client.post("/reservas/", json=body).status_code == 409
    d = consultar()
    assert next(m for m in d["mesas"] if m["id"] == primera.id)["disponible"] is False
    assert sum(m["disponible"] for m in d["mesas"]) == 1
    assert (
        client.post("/reservas/", json={**body, "id_mesa": otras[0].id}).status_code
        == 201
    )
    assert sum(m["disponible"] for m in consultar()["mesas"]) == 0
    flexible = plano(client, fecha, minuto=1080, minutos=90, personas=2)
    assert sum(m["disponible"] for m in flexible["mesas"]) == 2
    otro_dia = plano(
        client,
        (ahora() + timedelta(days=4)).date().isoformat(),
        minuto=1080,
        minutos=90,
        personas=2,
        ajuste_exacto=True,
    )
    assert sum(m["disponible"] for m in otro_dia["mesas"]) == 2


def test_capacidad_inicial_respeta_reservas_legacy_y_no_permite_crear_sin_limite(
    client, db, datos, operacion
):
    reserva(client, operacion, personas=2)
    mesa = db.get(Mesas, operacion["mesa"])
    mesa.capacidad = None
    db.commit()
    assert client.patch(f"/mesas/{mesa.id}", json={"capacidad": 1}).status_code == 409
    assert client.patch(f"/mesas/{mesa.id}", json={"capacidad": 2}).status_code == 200
    assert client.post("/mesas/", json={"nombre": "Sin limite"}).status_code == 422
    assert client.post("/mesas/preparar", json={"cantidad": 5}).status_code == 422
