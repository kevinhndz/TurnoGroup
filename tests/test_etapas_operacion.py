from datetime import datetime, timedelta, timezone

import pytest

from backend.Empresas.tabla import Empresas
from backend.Pedidos.tabla import Pedidos
from backend.Sucursales.tabla import Sucursales
from backend.VinculosLaborales.tabla import VinculosLaborales
from tests.test_operacion import operacion, pedido
from tests.test_roles_empresas import usar_rol


def configurar_rapida(client):
    r = client.patch("/operacion/sucursal", json={"modulos": {}, "venta_rapida": True})
    assert r.status_code == 200, r.text


def responsabilidades(db, datos, permisos):
    db.get(VinculosLaborales, datos["vinculo"]).permisos = permisos
    db.commit()


@pytest.mark.parametrize("rol", ["Administrador", "Mesero", "Superadministrador"])
def test_solo_gerente_configura_modulos(client, db, datos, rol):
    usar_rol(client, db, datos, rol)
    assert (
        client.patch(
            "/operacion/empresa", json={"modulos": {"ventas": False}}
        ).status_code
        == 403
    )
    assert (
        client.patch(
            "/operacion/sucursal", json={"modulos": {}, "venta_rapida": True}
        ).status_code
        == 403
    )


def test_configuracion_no_acepta_empresa_ni_sucursal_ajena(client, db, datos):
    assert (
        client.patch(
            "/operacion/sucursal",
            json={
                "modulos": {},
                "venta_rapida": True,
                "id_sucursal": datos["otra_sucursal"],
            },
        ).status_code
        == 422
    )
    assert (
        client.patch(
            "/operacion/empresa?id_empresa=" + str(datos["otra_empresa"]),
            json={"modulos": {"ventas": False}},
        ).status_code
        == 403
    )
    assert db.get(Empresas, datos["otra_empresa"]).modulos is None
    assert db.get(Sucursales, datos["otra_sucursal"]).venta_rapida is False


@pytest.mark.parametrize(
    "modulos", [{"inventario": True}, {"ventas": "false"}, {"ventas": None}]
)
def test_configuracion_valida_funciones_y_booleanos(client, modulos):
    assert (
        client.patch("/operacion/empresa", json={"modulos": modulos}).status_code == 422
    )


def test_sucursal_no_reactiva_funcion_prohibida_por_empresa(
    client, db, datos, operacion
):
    p = client.post("/pedidos/", json=pedido(datos, operacion)).json()
    assert (
        client.patch(
            "/operacion/empresa", json={"modulos": {"ventas": False}}
        ).status_code
        == 200
    )
    assert (
        client.patch(
            "/operacion/sucursal",
            json={"modulos": {"ventas": True}, "venta_rapida": True},
        ).status_code
        == 200
    )
    assert client.get("/operacion/actual").json()["efectivos"]["ventas"] is False
    assert client.get("/pedidos/").status_code == 403
    assert db.get(Pedidos, p["id"]) is not None
    client.patch("/operacion/empresa", json={"modulos": {"ventas": True}})
    assert client.get("/pedidos/" + str(p["id"])).status_code == 200


def test_configuracion_por_sucursal_no_afecta_otra(client, db, datos):
    segundo = Sucursales(
        id_empresa=datos["empresa"], nombre="Segundo", direccion="Direccion segundo"
    )
    db.add(segundo)
    db.commit()
    configurar_rapida(client)
    assert db.get(Sucursales, segundo.id).venta_rapida is False
    assert db.get(Sucursales, datos["otra_sucursal"]).venta_rapida is False


@pytest.mark.parametrize(
    "ruta,modulo",
    [
        ("/reservas/", "reservas"),
        ("/pedidos/mesas", "mesas"),
        ("/cajas/actual", "caja"),
        ("/finanzas/dashboard", "finanzas"),
        ("/encuestas/", "encuestas"),
    ],
)
def test_modulos_desactivados_se_validan_en_servidor(client, operacion, ruta, modulo):
    client.patch(
        "/operacion/sucursal", json={"modulos": {modulo: False}, "venta_rapida": False}
    )
    assert client.get(ruta).status_code == 403


def test_cajero_y_mesero_tienen_responsabilidades_distintas(
    client, db, datos, operacion
):
    usar_rol(client, db, datos, "Mesero")
    responsabilidades(db, datos, ["vender", "entregar"])
    p = client.post("/pedidos/", json=pedido(datos, operacion)).json()
    assert (
        client.post(
            "/pedidos/", json=pedido(datos, operacion, cobrado=True)
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/pedidos/{p['id']}/cobrar", json={"id_metodo_pago": operacion["pago"]}
        ).status_code
        == 403
    )
    responsabilidades(db, datos, ["cobrar"])
    assert client.get(f"/pedidos/{p['id']}").status_code == 200
    assert client.post("/pedidos/", json=pedido(datos, operacion)).status_code == 403
    assert client.post(f"/pedidos/{p['id']}/entregar").status_code == 403
    assert (
        client.post(
            f"/pedidos/{p['id']}/cobrar", json={"id_metodo_pago": operacion["pago"]}
        ).status_code
        == 200
    )


def test_gerente_asigna_permisos_sin_elevar_otro_usuario(client, db, datos, operacion):
    # Otro vinculo de la misma empresa, sin modificar al gerente.
    persona = VinculosLaborales(
        id_empresa=datos["empresa"], id_usuario=datos["usuario"], rol="Mesero"
    )
    ajeno = VinculosLaborales(
        id_empresa=datos["otra_empresa"], id_usuario=datos["usuario"], rol="Mesero"
    )
    db.add_all([persona, ajeno])
    db.commit()
    r = client.patch(
        f"/vinculos-laborales/{persona.id}", json={"permisos": ["vender", "cobrar"]}
    )
    assert r.status_code == 200, r.text
    assert r.json()["permisos"] == ["vender", "cobrar"]
    assert (
        client.patch(
            f"/vinculos-laborales/{ajeno.id}", json={"permisos": ["finanzas"]}
        ).status_code
        == 404
    )
    usar_rol(client, db, datos, "Mesero")
    assert (
        client.patch(
            f"/vinculos-laborales/{datos['vinculo']}", json={"permisos": ["finanzas"]}
        ).status_code
        == 403
    )


def test_revocacion_de_permisos_aplica_a_la_sesion_abierta(
    client, db, datos, operacion
):
    usar_rol(client, db, datos, "Mesero")
    assert "vender" in client.get("/sesiones/actual").json()["permisos"]
    responsabilidades(db, datos, [])
    assert client.get("/sesiones/actual").json()["permisos"] == []
    assert client.get("/pedidos/").status_code == 403
    assert client.post("/pedidos/", json=pedido(datos, operacion)).status_code == 403


def test_finanzas_delegadas_solo_sucursal_asignada(client, db, datos, operacion):
    usar_rol(client, db, datos, "Mesero")
    responsabilidades(db, datos, ["finanzas"])
    assert client.get("/finanzas/dashboard").status_code == 200
    assert client.get("/finanzas/dashboard?solo_sucursal=false").status_code == 403
    assert (
        client.get(
            "/finanzas/ventas?desde=2026-12-01&hasta=2026-12-03&solo_sucursal=false"
        ).status_code
        == 403
    )


def test_venta_rapida_sin_cliente_es_idempotente_y_congela_importes(
    client, db, datos, operacion
):
    configurar_rapida(client)
    cuerpo = pedido(
        datos, operacion, venta_rapida=True, cliente=None, telefono=None, cobrado=True
    )
    cotizado = client.post(
        "/pedidos/cotizar",
        json={
            k: v for k, v in cuerpo.items() if k not in ("clave_operacion", "cobrado")
        },
    )
    assert cotizado.status_code == 200, cotizado.text
    cuerpo["total_esperado"] = cotizado.json()["total"]
    primera = client.post("/pedidos/", json=cuerpo)
    segunda = client.post("/pedidos/", json=cuerpo)
    assert primera.status_code == segunda.status_code == 201
    assert primera.json()["id"] == segunda.json()["id"]
    assert primera.json()["venta_rapida"] is True
    assert primera.json()["cliente"] is None
    assert primera.json()["estado"] == "Cerrado"
    assert db.query(Pedidos).count() == 1
    cuerpo["detalles"][0]["cantidad"] = 3
    assert client.post("/pedidos/", json=cuerpo).status_code == 409


def test_venta_normal_conserva_validacion_de_cliente(client, datos, operacion):
    configurar_rapida(client)
    assert (
        client.post(
            "/pedidos/", json=pedido(datos, operacion, cliente=None, telefono=None)
        ).status_code
        == 422
    )


def test_venta_rapida_no_permite_bypass_de_mesas_ni_activacion(
    client, datos, operacion
):
    cuerpo = pedido(datos, operacion, cliente=None, telefono=None, venta_rapida=True)
    assert client.post("/pedidos/", json=cuerpo).status_code == 403
    configurar_rapida(client)
    cuerpo["id_mesa"] = operacion["mesa"]
    assert client.post("/pedidos/", json=cuerpo).status_code == 422


def test_venta_rapida_rechaza_producto_de_otra_empresa(client, datos, operacion):
    configurar_rapida(client)
    cuerpo = pedido(datos, operacion, cliente=None, telefono=None, venta_rapida=True)
    cuerpo["detalles"][0]["id_producto"] = datos["otro_producto"]
    assert client.post("/pedidos/", json=cuerpo).status_code == 409


def test_venta_normal_conserva_huella_anterior(client, db, datos, operacion):
    import hashlib
    import json
    from backend.Pedidos.schema import Revisar_Json_Crear_Pedido

    cuerpo = pedido(datos, operacion)
    anterior = Revisar_Json_Crear_Pedido.model_validate(cuerpo).model_dump(
        mode="json", exclude={"clave_operacion", "venta_rapida", "id_ocupacion"}
    )
    r = client.post("/pedidos/", json=cuerpo)
    assert r.status_code == 201
    guardado = db.get(Pedidos, r.json()["id"])
    assert (
        guardado.huella_solicitud
        == hashlib.sha256(json.dumps(anterior, sort_keys=True).encode()).hexdigest()
    )


def test_catalogo_delegado_no_modifica_datos_globales(client, db, datos, operacion):
    usar_rol(client, db, datos, "Mesero")
    responsabilidades(db, datos, ["catalogo"])
    r = client.patch(
        f"/disponibilidad-productos/{datos['producto']}/{datos['sucursal']}",
        json={"disponible": False},
    )
    assert r.status_code == 200, r.text
    assert (
        client.post(
            "/productos/", json={"nombre": "Producto global", "precio": 1}
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/disponibilidad-productos/{datos['otro_producto']}/{datos['otra_sucursal']}",
            json={"disponible": False},
        ).status_code
        == 404
    )


def test_reservas_requieren_mesas_tambien_en_las_capacidades_efectivas(
    client, operacion
):
    r = client.patch(
        "/operacion/sucursal",
        json={"modulos": {"mesas": False, "reservas": True}, "venta_rapida": False},
    )
    assert r.status_code == 200
    assert client.get("/operacion/actual").json()["efectivos"]["reservas"] is False
    assert client.get("/sesiones/actual").json()["reservas_habilitadas"] is False
    assert client.get("/reservas/").status_code == 403
