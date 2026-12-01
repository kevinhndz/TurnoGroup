from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text

from database.almacen import miclaseBase


class Encuesta(miclaseBase):
    __tablename__ = "encuestas"

    id = Column(Integer, primary_key=True)
    id_empresa = Column(Integer, ForeignKey("empresas.id"), nullable=False, index=True)
    id_sucursal = Column(
        Integer, ForeignKey("sucursales.id"), nullable=False, index=True
    )
    id_pedido = Column(Integer, ForeignKey("pedidos.id"), nullable=False, unique=True)
    token_hash = Column(String(64), nullable=False, unique=True)
    fecha_invitacion = Column(DateTime, nullable=False)
    vence_en = Column(DateTime, nullable=False)
    fecha_respuesta = Column(DateTime)
    calificacion = Column(Integer)
    motivos = Column(Text)
    comentario = Column(String(500))
