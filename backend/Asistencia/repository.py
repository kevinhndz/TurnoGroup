from backend.Asistencia.tabla import (
    HorariosLaborales,
    MarcasLaborales,
    PoliticasAsistencia,
)
from backend.Usuarios.tabla import Usuarios
from backend.VinculosLaborales.tabla import AsignacionesSucursales, VinculosLaborales


class AsistenciaRepository:
    @staticmethod
    def politica(db, id_empresa):
        return db.get(PoliticasAsistencia, id_empresa)

    @staticmethod
    def horario(db, id_empresa, id_vinculo):
        return (
            db.query(HorariosLaborales)
            .filter_by(id_empresa=id_empresa, id_vinculo=id_vinculo)
            .first()
        )

    @staticmethod
    def empleado(db, id_empresa, id_vinculo):
        return (
            db.query(VinculosLaborales)
            .filter_by(id=id_vinculo, id_empresa=id_empresa, activo=True)
            .first()
        )

    @staticmethod
    def asignado(db, id_vinculo, id_sucursal):
        return (
            db.query(AsignacionesSucursales)
            .filter_by(id_vinculo_laboral=id_vinculo, id_sucursal=id_sucursal)
            .first()
        )

    @staticmethod
    def horarios(db, id_empresa):
        return (
            db.query(HorariosLaborales, VinculosLaborales, Usuarios)
            .join(
                VinculosLaborales, HorariosLaborales.id_vinculo == VinculosLaborales.id
            )
            .join(Usuarios, VinculosLaborales.id_usuario == Usuarios.id)
            .filter(HorariosLaborales.id_empresa == id_empresa)
            .order_by(Usuarios.nombre)
            .all()
        )

    @staticmethod
    def bloquear_empleado(db, id_empresa, id_vinculo):
        return (
            db.query(VinculosLaborales)
            .filter_by(id=id_vinculo, id_empresa=id_empresa, activo=True)
            .with_for_update()
            .first()
        )

    @staticmethod
    def marcas_turno(db, id_empresa, id_vinculo, id_sucursal, inicio):
        return (
            db.query(MarcasLaborales)
            .filter_by(
                id_empresa=id_empresa,
                id_vinculo=id_vinculo,
                id_sucursal=id_sucursal,
                inicio_programado=inicio,
            )
            .order_by(MarcasLaborales.id.desc())
            .all()
        )

    @staticmethod
    def eventos(db, id_empresa):
        from sqlalchemy import DateTime, func, type_coerce

        secuencia = (
            db.query(
                MarcasLaborales.id.label("id"),
                type_coerce(
                    func.lead(MarcasLaborales.fecha).over(
                        partition_by=(
                            MarcasLaborales.id_vinculo,
                            MarcasLaborales.id_sucursal,
                            MarcasLaborales.inicio_programado,
                        ),
                        order_by=MarcasLaborales.id,
                    ),
                    DateTime(),
                ).label("siguiente"),
            )
            .filter(MarcasLaborales.id_empresa == id_empresa)
            .subquery()
        )
        return (
            db.query(MarcasLaborales, Usuarios, secuencia.c.siguiente)
            .join(secuencia, secuencia.c.id == MarcasLaborales.id)
            .join(VinculosLaborales, VinculosLaborales.id == MarcasLaborales.id_vinculo)
            .join(Usuarios, Usuarios.id == VinculosLaborales.id_usuario)
            .filter(MarcasLaborales.id_empresa == id_empresa)
        )

    @staticmethod
    def historial(
        db, id_empresa, inicio, fin, pagina, por_pagina, empleado, estado, sucursal
    ):
        consulta = AsistenciaRepository.eventos(db, id_empresa).filter(
            MarcasLaborales.fecha >= inicio,
            MarcasLaborales.fecha < fin,
        )
        if empleado:
            consulta = consulta.filter(MarcasLaborales.id_vinculo == empleado)
        if estado:
            consulta = consulta.filter(MarcasLaborales.tipo == estado)
        if sucursal:
            consulta = consulta.filter(MarcasLaborales.id_sucursal == sucursal)
        total = consulta.count()
        filas = (
            consulta.order_by(MarcasLaborales.id.desc())
            .offset((pagina - 1) * por_pagina)
            .limit(por_pagina)
            .all()
        )
        return filas, total

    @staticmethod
    def actuales(db, id_empresa, ahora, sucursal):
        from sqlalchemy import func

        ultimas = (
            db.query(func.max(MarcasLaborales.id).label("id"))
            .filter(
                MarcasLaborales.id_empresa == id_empresa, MarcasLaborales.fecha <= ahora
            )
            .group_by(MarcasLaborales.id_vinculo)
            .subquery()
        )
        consulta = (
            AsistenciaRepository.eventos(db, id_empresa)
            .join(ultimas, ultimas.c.id == MarcasLaborales.id)
            .filter(
                MarcasLaborales.tipo != "Salida",
                MarcasLaborales.fin_programado > ahora,
            )
        )
        if sucursal:
            consulta = consulta.filter(MarcasLaborales.id_sucursal == sucursal)
        return consulta.all()

    @staticmethod
    def resumen(db, id_empresa, inicio, fin, empleado, sucursal):
        from sqlalchemy import case, func

        consulta = db.query(
            func.count(MarcasLaborales.id),
            func.sum(
                case(
                    (MarcasLaborales.fecha > MarcasLaborales.inicio_programado, 1),
                    else_=0,
                )
            ),
        ).filter(
            MarcasLaborales.id_empresa == id_empresa,
            MarcasLaborales.tipo == "Entrada",
            MarcasLaborales.fecha >= inicio,
            MarcasLaborales.fecha < fin,
        )
        if empleado:
            consulta = consulta.filter(MarcasLaborales.id_vinculo == empleado)
        if sucursal:
            consulta = consulta.filter(MarcasLaborales.id_sucursal == sucursal)
        entradas, tarde = consulta.one()
        return {
            "entradas": entradas,
            "tarde": tarde or 0,
            "a_tiempo": entradas - (tarde or 0),
        }
