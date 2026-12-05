from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    UniqueConstraint,
)

from database.almacen import miclaseBase


class HorariosLaborales(miclaseBase):
    __tablename__ = "horarios_laborales"
    __table_args__ = (UniqueConstraint("id_vinculo", name="uq_horario_vinculo"),)

    id = Column(Integer, primary_key=True)
    id_empresa = Column(Integer, ForeignKey("empresas.id"), nullable=False, index=True)
    id_sucursal = Column(
        Integer, ForeignKey("sucursales.id"), nullable=False, index=True
    )
    id_vinculo = Column(Integer, ForeignKey("vinculos_laborales.id"), nullable=False)
    dias = Column(JSON, nullable=False)


class PoliticasAsistencia(miclaseBase):
    __tablename__ = "politicas_asistencia"
    id_empresa = Column(Integer, ForeignKey("empresas.id"), primary_key=True)
    pausas = Column(JSON, nullable=False)


class MarcasLaborales(miclaseBase):
    __tablename__ = "marcas_laborales"

    id = Column(Integer, primary_key=True)
    id_empresa = Column(Integer, ForeignKey("empresas.id"), nullable=False, index=True)
    id_sucursal = Column(
        Integer, ForeignKey("sucursales.id"), nullable=False, index=True
    )
    id_vinculo = Column(
        Integer, ForeignKey("vinculos_laborales.id"), nullable=False, index=True
    )
    id_sesion = Column(Integer, ForeignKey("sesiones.id"), nullable=False, index=True)
    fecha = Column(DateTime, nullable=False, index=True)
    tipo = Column(String(80), nullable=False)
    limite_minutos = Column(Integer, nullable=True)
    inicio_programado = Column(DateTime, nullable=False)
    fin_programado = Column(DateTime, nullable=False)
