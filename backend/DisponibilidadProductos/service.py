from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from backend.DisponibilidadProductos.repository import (
    DisponibilidadProductoRepository as repo,
)
from backend.DisponibilidadProductos.schema import (
    Revisar_Json_Crear_Disponibilidad_Producto,
    Revisar_Json_Editar_Disponibilidad_Producto,
)
from backend.DisponibilidadProductos.tabla import DisponibilidadProductos
from backend.Productos.repository import ProductoRepository as repo_producto
from backend.Sucursales.repository import SucursalRespository as repo_sucursal
from core.exceptions import (
    RecursoDuplicadoError,
    RecursoNoEncontradoError,
    SolicitudError,
)


class DisponibilidadProductoService:
    @staticmethod
    def copiar_disponibilidad_service(
        id_origen: int, id_destino: int, id_empresa: int, db: Session
    ):
        if id_origen == id_destino:
            raise SolicitudError(422, "Elige otra sucursal como origen")
        try:
            origen = repo_sucursal.buscar_sucursal_por_id(db, id_origen, id_empresa)
            destino = repo.bloquear_sucursal_destino(db, id_empresa, id_destino)
            if not origen or not destino or not origen.activo or not destino.activo:
                raise RecursoNoEncontradoError("No se encontro la sucursal")

            origen_asignaciones = repo.asignaciones_para_copia(
                db, id_empresa, id_origen
            )
            destino_asignaciones = repo.asignaciones_para_copia(
                db, id_empresa, id_destino
            )
            existentes = {item.id_producto for item in destino_asignaciones}
            agregados = 0
            repetidos = 0
            for item in origen_asignaciones:
                if item.id_producto in existentes:
                    repetidos += 1
                    continue
                db.add(
                    DisponibilidadProductos(
                        id_producto=item.id_producto,
                        id_sucursal=id_destino,
                        disponible=item.disponible,
                    )
                )
                agregados += 1
            db.commit()
            return {
                "agregados": agregados,
                "existentes": repetidos,
                "total_origen": len(origen_asignaciones),
            }
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def crear_disponibilidad_producto_service(
        json: Revisar_Json_Crear_Disponibilidad_Producto,
        id_empresa: int,
        db: Session,
        id_sucursal: int,
    ):
        try:
            sucursal = repo_sucursal.buscar_sucursal_por_id(db, id_sucursal, id_empresa)

            if sucursal is None:
                raise RecursoNoEncontradoError("No se encontro el recurso")
            producto = repo_producto.buscar_producto_por_id(
                db, json.id_producto, id_empresa
            )

            if producto is None:
                raise RecursoNoEncontradoError("No se encontro el recurso")

            look_up = repo.buscar_disponibilidad_producto(
                db, json.id_producto, id_sucursal
            )

            if look_up is not None:
                raise RecursoDuplicadoError(
                    "Ya existe esta asignacion de producto y sucursal"
                )

            nueva_disponibilidad_producto = DisponibilidadProductos(
                id_producto=json.id_producto,
                id_sucursal=id_sucursal,
                disponible=json.disponible,
            )
            resultado = repo.guardar_nueva_disponibilidad_producto(
                db, nueva_disponibilidad_producto
            )
            repo.guardar_cambios(db)
            db.commit()
            repo.actualizar(db, resultado)

            return resultado
        except SQLAlchemyError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def listar_disponibilidad_productos_service(
        id_sucursal: int, id_empresa: int, pagina_actual: int, limite: int, db: Session
    ):
        sucursal = repo_sucursal.buscar_sucursal_por_id(db, id_sucursal, id_empresa)

        if sucursal is None:
            raise RecursoNoEncontradoError("No se encontro el recurso")

        total, lista_disponibilidad_productos = repo.listar_disponibilidad_productos(
            db, id_sucursal, id_empresa, pagina_actual, limite
        )
        total_paginas = (total + limite - 1) // limite

        return {
            "total": total,
            "pagina_actual": pagina_actual,
            "limite": limite,
            "total_paginas": total_paginas,
            "data": lista_disponibilidad_productos,
        }

    @staticmethod
    def ver_disponibilidad_producto_service(
        id_producto: int, id_sucursal: int, id_empresa: int, db: Session
    ):
        sucursal = repo_sucursal.buscar_sucursal_por_id(db, id_sucursal, id_empresa)

        if sucursal is None:
            raise RecursoNoEncontradoError("No se encontro el recurso")
        producto = repo_producto.buscar_producto_por_id(db, id_producto, id_empresa)

        if producto is None:
            raise RecursoNoEncontradoError("No se encontro el recurso")
        look_up = repo.buscar_disponibilidad_producto(db, id_producto, id_sucursal)

        if look_up is None:
            raise RecursoNoEncontradoError("No se encontro el recurso")

        return look_up

    @staticmethod
    def editar_disponibilidad_producto_service(
        json: Revisar_Json_Editar_Disponibilidad_Producto,
        id_producto: int,
        id_sucursal: int,
        id_empresa: int,
        db: Session,
    ):
        try:
            sucursal = repo_sucursal.buscar_sucursal_por_id(db, id_sucursal, id_empresa)

            if sucursal is None:
                raise RecursoNoEncontradoError("No se encontro el recurso")
            producto = repo_producto.buscar_producto_por_id(db, id_producto, id_empresa)

            if producto is None:
                raise RecursoNoEncontradoError("No se encontro el recurso")
            look_up = repo.buscar_disponibilidad_producto(db, id_producto, id_sucursal)

            if look_up is None:
                raise RecursoNoEncontradoError("No se encontro el recurso")

            cambios = json.model_dump(exclude_unset=True)

            if not cambios:
                raise SolicitudError(
                    status_code=422, detail="Debes enviar al menos un campo para editar"
                )

            if "disponible" in cambios and cambios["disponible"] is None:
                raise SolicitudError(
                    status_code=422, detail="El campo disponible no acepta null"
                )

            for campo, valor in cambios.items():
                setattr(look_up, campo, valor)
            repo.guardar_cambios(db)
            db.commit()
            repo.actualizar(db, look_up)

            return look_up
        except SQLAlchemyError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def retirar_disponibilidad_producto_service(
        id_producto: int, id_sucursal: int, id_empresa: int, db: Session
    ):
        try:
            sucursal = repo_sucursal.buscar_sucursal_por_id(db, id_sucursal, id_empresa)

            if sucursal is None:
                raise RecursoNoEncontradoError("No se encontro el recurso")
            producto = repo_producto.buscar_producto_por_id(db, id_producto, id_empresa)

            if producto is None:
                raise RecursoNoEncontradoError("No se encontro el recurso")
            look_up = repo.buscar_disponibilidad_producto(db, id_producto, id_sucursal)

            if look_up is None:
                raise RecursoNoEncontradoError("No se encontro el recurso")

            repo.retirar_disponibilidad_producto(db, look_up)
            repo.guardar_cambios(db)
            db.commit()
        except SQLAlchemyError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            raise
