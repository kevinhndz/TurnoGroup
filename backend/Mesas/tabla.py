from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, UniqueConstraint

from database.almacen import miclaseBase
from database.base import PoderAuditor


class Mesas(miclaseBase, PoderAuditor):
    __tablename__ = "mesas"
    __table_args__ = (
        UniqueConstraint("id_sucursal", "nombre", name="uq_mesa_sucursal_nombre"),
    )

    id = Column(Integer, primary_key=True)
    id_sucursal = Column(Integer, ForeignKey("sucursales.id"), nullable=False)
    nombre = Column(String(60), nullable=False)
    capacidad = Column(Integer, nullable=True)
    activo = Column(Boolean, default=True, nullable=False)

    plano_x = Column(Integer, nullable=True)
    plano_y = Column(Integer, nullable=True)
    zona = Column(String(60), nullable=False, default="Salon", server_default="Salon")
    forma = Column(
        String(15), nullable=False, default="cuadrada", server_default="cuadrada"
    )
    grupo = Column(String(60), nullable=True)
    publica = Column(Boolean, nullable=False, default=False, server_default="false")
    estado_salon = Column(
        String(20), nullable=False, default="Libre", server_default="Libre"
    )
