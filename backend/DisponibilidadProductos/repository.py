from sqlalchemy.orm import Session

from backend.DisponibilidadProductos.tabla import DisponibilidadProductos
from backend.Productos.tabla import Productos
from backend.Sucursales.tabla import Sucursales


class DisponibilidadProductoRepository:
    @staticmethod
    def bloquear_sucursal_destino(db: Session, id_empresa: int, id_sucursal: int):
        return (
            db.query(Sucursales)
            .filter(Sucursales.id_empresa == id_empresa, Sucursales.id == id_sucursal)
            .with_for_update()
            .first()
        )

    @staticmethod
    def asignaciones_para_copia(db: Session, id_empresa: int, id_sucursal: int):
        return (
            db.query(DisponibilidadProductos)
            .join(Productos, DisponibilidadProductos.id_producto == Productos.id)
            .filter(
                DisponibilidadProductos.id_sucursal == id_sucursal,
                Productos.id_empresa == id_empresa,
            )
            .all()
        )

    @staticmethod
    def buscar_disponibilidad_producto(db: Session, id_producto: int, id_sucursal: int):
        return (
            db.query(DisponibilidadProductos)
            .filter(
                DisponibilidadProductos.id_producto == id_producto,
                DisponibilidadProductos.id_sucursal == id_sucursal,
            )
            .first()
        )

    @staticmethod
    def guardar_nueva_disponibilidad_producto(
        db: Session, nueva_disponibilidad_producto: DisponibilidadProductos
    ):
        db.add(nueva_disponibilidad_producto)
        db.flush()

        return nueva_disponibilidad_producto

    @staticmethod
    def listar_disponibilidad_productos(
        db: Session, id_sucursal: int, id_empresa: int, pagina_actual: int, limite: int
    ):
        salto = (pagina_actual - 1) * limite
        consulta = (
            db.query(DisponibilidadProductos)
            .join(Productos, DisponibilidadProductos.id_producto == Productos.id)
            .filter(
                DisponibilidadProductos.id_sucursal == id_sucursal,
                Productos.id_empresa == id_empresa,
            )
        )
        total = consulta.count()
        lista_disponibilidad_productos = (
            consulta.order_by(DisponibilidadProductos.id_producto)
            .offset(salto)
            .limit(limite)
            .all()
        )

        return total, lista_disponibilidad_productos

    @staticmethod
    def retirar_disponibilidad_producto(db: Session, look_up: DisponibilidadProductos):
        db.delete(look_up)
        db.flush()

    @staticmethod
    def guardar_cambios(db):
        db.flush()

    @staticmethod
    def actualizar(db, registro):
        db.refresh(registro)

        return registro
