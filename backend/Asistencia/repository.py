from backend.Asistencia.tabla import (
    HorariosLaborales,
    MarcasLaborales,
    PoliticasAsistencia,
)
from backend.Sesiones.tabla import Sesiones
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
    def ultima_marca(db, id_sesion):
        return (
            db.query(MarcasLaborales)
            .filter_by(id_sesion=id_sesion)
            .order_by(MarcasLaborales.id.desc())
            .first()
        )

    @staticmethod
    def marcas(db, id_empresa, inicio_utc, fin_utc):
        return (
            db.query(MarcasLaborales, Usuarios)
            .join(VinculosLaborales, MarcasLaborales.id_vinculo == VinculosLaborales.id)
            .join(Usuarios, VinculosLaborales.id_usuario == Usuarios.id)
            .filter(
                MarcasLaborales.id_empresa == id_empresa,
                MarcasLaborales.fecha >= inicio_utc,
                MarcasLaborales.fecha < fin_utc,
            )
            .order_by(MarcasLaborales.id.desc())
            .limit(2000)
            .all()
        )

    @staticmethod
    def sesiones(db, ids):
        return {s.id: s for s in db.query(Sesiones).filter(Sesiones.id.in_(ids)).all()}
