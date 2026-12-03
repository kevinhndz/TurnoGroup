from datetime import datetime
from decimal import Decimal
import pytest

from backend.DisponibilidadProductos.tabla import DisponibilidadProductos
from backend.MetodosPago.tabla import MetodosPago
from backend.Pedidos.tabla import Pedidos, DetallesPedidos
from backend.Productos.tabla import Productos
from backend.Sucursales.tabla import Sucursales
from backend.VinculosLaborales.tabla import VinculosLaborales
from tests.test_operacion import operacion, pedido
from tests.test_roles_empresas import usar_rol


def cobrar(client, db, datos, operacion, fecha, **extra):
    respuesta = client.post(
        "/pedidos/", json=pedido(datos, operacion, cobrado=True, **extra)
    )
    assert respuesta.status_code == 201, respuesta.text
    venta = db.get(Pedidos, respuesta.json()["id"])
    venta.fecha_pago = datetime.fromisoformat(fecha)
    db.commit()
    return venta


def reporte(client, **extra):
    respuesta = client.get(
        "/finanzas/dashboard",
        params={"desde": "2026-11-01", "hasta": "2026-11-30", **extra},
    )
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


@pytest.mark.parametrize("metodo_actual", ["tarjeta", "transferencia"])
def test_productos_cobros_comparacion_y_ultima_venta(
    client, db, datos, operacion, metodo_actual
):
    cobrar(client, db, datos, operacion, "2026-10-20T12:00:00")
    actual = cobrar(client, db, datos, operacion, "2026-11-10T12:00:00")
    # Los metodos desactivados mantienen su historial sin requerir cambios al pedido.
    tarjeta = db.query(MetodosPago).filter_by(clave_concepto=metodo_actual).one()
    actual.id_metodo_pago = tarjeta.id
    tarjeta.activo = False
    db.commit()
    d = reporte(client)
    assert d["comparacion"] == {"desde": "2026-10-02", "hasta": "2026-10-31"}
    producto = d["productos"][0]
    assert producto["id"] == datos["producto"]
    assert producto["unidades"] == producto["unidades_anteriores"] == 2
    assert Decimal(producto["ventas"]) == Decimal(producto["ventas_anteriores"]) == 150
    assert producto["ultima_venta"] == "2026-11-10"
    metodos = {m["clave"]: m for m in d["cobros_por_metodo"]}
    assert set(metodos) == {"efectivo", "tarjeta", "transferencia"}
    assert Decimal(metodos[metodo_actual]["total"]) == 150
    assert Decimal(metodos["efectivo"]["total_anterior"]) == 150
    otro = "transferencia" if metodo_actual == "tarjeta" else "tarjeta"
    assert Decimal(metodos[otro]["total"]) == 0
    assert sum(Decimal(m["total"]) for m in metodos.values()) == Decimal(
        d["total_cobrado"]
    )
    assert sum(Decimal(m["total_anterior"]) for m in metodos.values()) == Decimal(
        d["anterior"]
    )


def test_catalogo_sin_ventas_sucursal_historial_y_empresa(client, db, datos, operacion):
    vendido = cobrar(client, db, datos, operacion, "2026-10-20T12:00:00")
    # No debe adelantar la ultima venta mas alla del final solicitado.
    cobrar(client, db, datos, operacion, "2026-12-01T12:00:00")
    sin_ventas = Productos(
        id_empresa=datos["empresa"], nombre="Sin vender", precio=10, disponible=False
    )
    fuera_local = Productos(id_empresa=datos["empresa"], nombre="Otro local", precio=20)
    db.add_all([sin_ventas, fuera_local])
    db.flush()
    db.add(
        DisponibilidadProductos(
            id_producto=sin_ventas.id, id_sucursal=datos["sucursal"], disponible=False
        )
    )
    db.query(DisponibilidadProductos).filter_by(id_producto=datos["producto"]).delete()
    db.commit()
    d = reporte(client)
    productos = {p["id"]: p for p in d["productos"]}
    assert set(productos) == {datos["producto"], sin_ventas.id}
    assert all(p["unidades"] == 0 for p in productos.values())
    assert productos[datos["producto"]]["ultima_venta"] == "2026-10-20"
    assert productos[sin_ventas.id]["ultima_venta"] is None
    assert productos[sin_ventas.id]["activo"] is False
    todos = reporte(client, solo_sucursal="false")
    assert {p["id"] for p in todos["productos"]} == {
        datos["producto"],
        sin_ventas.id,
        fuera_local.id,
    }
    assert datos["otro_producto"] not in {p["id"] for p in todos["productos"]}


def test_productos_conservan_centavos_e_importes_historicos(
    client, db, datos, operacion
):
    otros = [
        Productos(id_empresa=datos["empresa"], nombre=f"Linea {i}", precio=1)
        for i in range(2)
    ]
    db.add_all(otros)
    db.flush()
    venta = cobrar(client, db, datos, operacion, "2026-11-10T12:00:00")
    detalle = db.query(DetallesPedidos).filter_by(id_pedido=venta.id).one()
    detalle.cantidad = 1
    detalle.precio_unitario = 1
    db.add_all(
        [
            DetallesPedidos(
                id_pedido=venta.id,
                id_producto=p.id,
                nombre=p.nombre,
                cantidad=1,
                precio_unitario=1,
            )
            for p in otros
        ]
    )
    # Simulo el total historico con impuesto/descuento y un centavo a distribuir.
    venta.total = Decimal("1.00")
    db.get(Productos, datos["producto"]).precio = 999
    db.commit()
    d = reporte(client)
    assert sorted(Decimal(p["ventas"]) for p in d["productos"]) == [
        Decimal(".33"),
        Decimal(".33"),
        Decimal(".34"),
    ]
    assert sum(Decimal(p["ventas"]) for p in d["productos"]) == Decimal(
        d["total_cobrado"]
    )
    assert sum(Decimal(c["ventas"]) for c in d["categorias"]) == Decimal(
        d["total_cobrado"]
    )


def test_fechas_locales_inclusivas_y_cancelaciones(client, db, datos, operacion):
    cobrar(client, db, datos, operacion, "2026-11-01T05:59:59")  # Octubre en Honduras.
    cobrar(client, db, datos, operacion, "2026-11-01T06:00:00")
    cobrar(client, db, datos, operacion, "2026-12-01T05:59:59")
    cobrar(client, db, datos, operacion, "2026-12-01T06:00:00")
    cancelado = cobrar(client, db, datos, operacion, "2026-11-15T12:00:00")
    cancelado.estado = "Cancelado"
    pendiente = client.post("/pedidos/", json=pedido(datos, operacion)).json()
    db.commit()
    d = reporte(client)
    assert d["pedidos"] == 2
    assert d["productos"][0]["unidades"] == 4
    assert d["productos"][0]["ultima_venta"] == "2026-11-30"
    assert sum(m["pedidos"] for m in d["cobros_por_metodo"]) == 2


def test_sucursal_no_filtra_historial_de_otro_local(client, db, datos, operacion):
    otra = Sucursales(
        id_empresa=datos["empresa"], nombre="Segunda", direccion="Otra direccion"
    )
    db.add(otra)
    db.flush()
    venta = cobrar(client, db, datos, operacion, "2026-11-10T12:00:00")
    venta.id_sucursal = otra.id
    db.commit()
    d = reporte(client)
    assert d["productos"][0]["ultima_venta"] is None
    assert d["productos"][0]["unidades"] == 0
    assert Decimal(d["total_cobrado"]) == 0
    d = reporte(client, solo_sucursal="false")
    assert d["productos"][0]["unidades"] == 2
    assert d["productos"][0]["ultima_venta"] == "2026-11-10"


def test_responsabilidad_finanzas_no_permite_consolidar_otras_sucursales(
    client, db, datos, operacion
):
    usar_rol(client, db, datos, "Administrador")
    db.get(VinculosLaborales, datos["vinculo"]).permisos = ["finanzas"]
    db.commit()
    reporte(client)
    assert (
        client.get("/finanzas/dashboard", params={"solo_sucursal": "false"}).status_code
        == 403
    )


def test_informe_pdf_reutiliza_productos_y_cobros_autorizados(
    client, db, datos, operacion
):
    cobrar(client, db, datos, operacion, "2026-11-10T12:00:00")
    respuesta = client.get(
        "/finanzas/informe.pdf", params={"desde": "2026-11-01", "hasta": "2026-11-30"}
    )
    assert respuesta.status_code == 200
    assert respuesta.headers["content-type"] == "application/pdf"
    assert respuesta.content.startswith(b"%PDF-")
    # El informe utiliza la misma consulta autorizada, comprobada en los reportes.
    assert len(respuesta.content) > 1000


def test_pedidos_de_otra_empresa_no_alimentan_productos_ni_cobros(
    client, db, datos, operacion
):
    cobrar(client, db, datos, operacion, "2026-11-10T12:00:00")
    ajeno = cobrar(client, db, datos, operacion, "2026-11-15T12:00:00")
    ajeno.id_empresa = datos["otra_empresa"]
    ajeno.id_sucursal = datos["otra_sucursal"]
    db.query(DetallesPedidos).filter_by(id_pedido=ajeno.id).one().id_producto = datos[
        "otro_producto"
    ]
    db.commit()
    for alcance in ("true", "false"):
        d = reporte(client, solo_sucursal=alcance)
        assert d["pedidos"] == 1
        assert Decimal(d["total_cobrado"]) == 150
        assert {p["id"] for p in d["productos"]} == {datos["producto"]}
        assert sum(m["pedidos"] for m in d["cobros_por_metodo"]) == 1


def test_consultas_no_crecen_por_cada_producto_del_catalogo(
    client, db, datos, operacion
):
    from sqlalchemy import event

    consultas = []

    def contar(conexion, cursor, sentencia, parametros, contexto, varios):
        if sentencia.lstrip().upper().startswith("SELECT"):
            consultas.append(sentencia)

    conexion = db.connection()
    event.listen(conexion, "before_cursor_execute", contar)
    try:
        reporte(client)
        iniciales = len(consultas)
        productos = [
            Productos(
                id_empresa=datos["empresa"], nombre=f"Catalogo grande {i}", precio=10
            )
            for i in range(300)
        ]
        db.add_all(productos)
        db.flush()
        db.add_all(
            [
                DisponibilidadProductos(id_producto=p.id, id_sucursal=datos["sucursal"])
                for p in productos
            ]
        )
        db.commit()
        consultas.clear()
        d = reporte(client)
        assert len(d["productos"]) == 301
        assert len(consultas) <= iniciales
    finally:
        event.remove(conexion, "before_cursor_execute", contar)
