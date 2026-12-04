from sqlalchemy import and_, case, func, or_

from backend.Categorias.tabla import Categorias
from backend.DisponibilidadProductos.tabla import DisponibilidadProductos
from backend.MetodosPago.tabla import MetodosPago
from backend.Empresas.tabla import Empresas
from backend.Pedidos.tabla import DetallesPedidos, Pedidos
from backend.Productos.tabla import Productos
from backend.Sucursales.tabla import Sucursales


class FinanzasRepository:
    @staticmethod
    def totales_periodos(db, id_empresa, id_sucursal, periodos):
        columnas = []

        for clave_actual, (inicio_actual, fin_actual) in periodos.items():
            columnas.append(
                func.coalesce(
                    func.sum(
                        case(
                            (
                                and_(
                                    Pedidos.fecha_pago >= inicio_actual,
                                    Pedidos.fecha_pago < fin_actual,
                                ),
                                Pedidos.total,
                            ),
                            else_=0,
                        )
                    ),
                    0,
                ).label(clave_actual)
            )
        consulta = db.query(*columnas).filter(
            Pedidos.id_empresa == id_empresa,
            Pedidos.estado != "Cancelado",
            Pedidos.fecha_pago.is_not(None),
        )

        if id_sucursal:
            consulta = consulta.filter(Pedidos.id_sucursal == id_sucursal)

        return dict(consulta.one()._mapping)

    @staticmethod
    def detalles_ventas(db, id_empresa, inicio, fin, id_sucursal):
        consulta = (
            db.query(DetallesPedidos, Categorias.nombre)
            .join(Pedidos, Pedidos.id == DetallesPedidos.id_pedido)
            .join(Productos, Productos.id == DetallesPedidos.id_producto)
            .outerjoin(Categorias, Categorias.id == Productos.id_categoria)
            .filter(
                Pedidos.id_empresa == id_empresa,
                Productos.id_empresa == id_empresa,
                Pedidos.fecha_pago >= inicio,
                Pedidos.fecha_pago < fin,
                Pedidos.estado != "Cancelado",
            )
        )

        if id_sucursal:
            consulta = consulta.filter(Pedidos.id_sucursal == id_sucursal)

        return consulta.order_by(DetallesPedidos.id).all()

    @staticmethod
    def sucursales(db, id_empresa):
        return db.query(Sucursales).filter(Sucursales.id_empresa == id_empresa).all()

    @staticmethod
    def empresa(db, id_empresa):
        return db.get(Empresas, id_empresa)

    @staticmethod
    def ventas(db, id_empresa, inicio, fin, id_sucursal):
        consulta = db.query(Pedidos).filter(
            Pedidos.id_empresa == id_empresa,
            Pedidos.fecha_pago >= inicio,
            Pedidos.fecha_pago < fin,
            Pedidos.estado != "Cancelado",
        )

        if id_sucursal:
            consulta = consulta.filter(Pedidos.id_sucursal == id_sucursal)

        return consulta.order_by(Pedidos.fecha_pago).all()

    @staticmethod
    def metodos_pago(db):
        # Incluyo metodos desactivados porque sus cobros siguen siendo historicos.
        return db.query(MetodosPago).all()

    @staticmethod
    def productos_reporte(db, id_empresa, fin, id_sucursal):
        ventas = (
            db.query(
                DetallesPedidos.id_producto.label("id_producto"),
                func.max(Pedidos.fecha_pago).label("ultima_venta"),
            )
            .join(Pedidos, Pedidos.id == DetallesPedidos.id_pedido)
            .filter(
                Pedidos.id_empresa == id_empresa,
                Pedidos.fecha_pago < fin,
                Pedidos.estado != "Cancelado",
            )
        )
        if id_sucursal:
            ventas = ventas.filter(Pedidos.id_sucursal == id_sucursal)
        ultimas = ventas.group_by(DetallesPedidos.id_producto).subquery()
        consulta = (
            db.query(Productos, ultimas.c.ultima_venta)
            .outerjoin(ultimas, ultimas.c.id_producto == Productos.id)
            .filter(Productos.id_empresa == id_empresa)
        )
        if id_sucursal:
            asignado = (
                db.query(DisponibilidadProductos.id_producto)
                .filter(
                    DisponibilidadProductos.id_producto == Productos.id,
                    DisponibilidadProductos.id_sucursal == id_sucursal,
                )
                .exists()
            )
            # Tambien conservo productos que se vendieron aqui aunque ya no se ofrezcan.
            consulta = consulta.filter(
                or_(asignado, ultimas.c.ultima_venta.is_not(None))
            )
        return consulta.order_by(Productos.nombre, Productos.id).all()
