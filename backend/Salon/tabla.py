from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    CheckConstraint,
)
from database.almacen import miclaseBase


class ConfiguracionSalon(miclaseBase):
    __tablename__ = "configuracion_salon"
    __table_args__ = (
        CheckConstraint(
            "apertura >= 0 AND cierre <= 1440 AND cierre > apertura AND duracion >= 15 AND limpieza >= 0",
            name="ck_salon_horario",
        ),
    )
    id_sucursal = Column(Integer, ForeignKey("sucursales.id"), primary_key=True)
    codigo = Column(String(64), unique=True, nullable=False)
    publica = Column(Boolean, default=False, nullable=False)
    apertura = Column(Integer, default=600, nullable=False)
    cierre = Column(Integer, default=1320, nullable=False)
    duracion = Column(Integer, default=90, nullable=False)
    limpieza = Column(Integer, default=15, nullable=False)


class OcupacionesSalon(miclaseBase):
    __tablename__ = "ocupaciones_salon"
    id = Column(Integer, primary_key=True)
    id_sucursal = Column(
        Integer, ForeignKey("sucursales.id"), nullable=False, index=True
    )
    id_reserva = Column(Integer, ForeignKey("reservas.id"), nullable=True)
    id_usuario = Column(Integer, ForeignKey("usuarios.id"), nullable=False)
    inicio = Column(DateTime, nullable=False)
    fin_estimado = Column(DateTime, nullable=False)
    salida = Column(DateTime, nullable=True)
    personas = Column(Integer, nullable=False)


class OcupacionMesas(miclaseBase):
    __tablename__ = "ocupacion_mesas"
    id_ocupacion = Column(Integer, ForeignKey("ocupaciones_salon.id"), primary_key=True)
    id_mesa = Column(Integer, ForeignKey("mesas.id"), primary_key=True)


class ReservaMesas(miclaseBase):
    __tablename__ = "reserva_mesas"
    id_reserva = Column(Integer, ForeignKey("reservas.id"), primary_key=True)
    id_mesa = Column(Integer, ForeignKey("mesas.id"), primary_key=True)


class EventosSalon(miclaseBase):
    __tablename__ = "eventos_salon"
    id = Column(Integer, primary_key=True)
    id_sucursal = Column(
        Integer, ForeignKey("sucursales.id"), nullable=False, index=True
    )
    id_usuario = Column(Integer, ForeignKey("usuarios.id"), nullable=True)
    id_reserva = Column(Integer, ForeignKey("reservas.id"), nullable=True, index=True)
    id_mesa = Column(Integer, ForeignKey("mesas.id"), nullable=True)
    fecha = Column(DateTime, nullable=False)
    accion = Column(String(60), nullable=False)
    detalle = Column(String(1000), nullable=False)


class ListaEspera(miclaseBase):
    __tablename__ = "lista_espera_salon"
    id = Column(Integer, primary_key=True)
    id_sucursal = Column(
        Integer, ForeignKey("sucursales.id"), nullable=False, index=True
    )
    cliente = Column(String(100), nullable=False)
    telefono = Column(String(30), nullable=True)
    personas = Column(Integer, nullable=False)
    fecha = Column(DateTime, nullable=False)
    estado = Column(String(15), nullable=False, default="Esperando")
    id_ocupacion = Column(Integer, ForeignKey("ocupaciones_salon.id"), nullable=True)
