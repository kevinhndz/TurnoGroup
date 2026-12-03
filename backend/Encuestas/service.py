import hashlib
import json
import secrets
from datetime import date, datetime, time, timedelta

from backend.Correos.service import encolar_correo
from backend.Encuestas.schema import RespuestaEncuestaCliente
from backend.Encuestas.tabla import Encuesta
from backend.Empresas.tabla import Empresas
from backend.Pedidos.tabla import Pedidos
from backend.Sucursales.tabla import Sucursales
from core.exceptions import SolicitudError

MOTIVOS = {
    "Espera larga",
    "Atención",
    "Calidad",
    "Pedido incorrecto",
    "Precio",
    "Otro",
    "Todo bien",
    "Sabor",
    "Rapidez",
    "Amabilidad",
    "Ambiente",
}


class EncuestaService:
    @staticmethod
    def preparar_invitacion(db, pedido):
        if not pedido.correo_cliente or not pedido.fecha_pago:
            return None
        from core.capacidades import modulos_efectivos

        if not modulos_efectivos(
            db.get(Empresas, pedido.id_empresa), db.get(Sucursales, pedido.id_sucursal)
        )["encuestas"]:
            return None
        db.flush()
        if db.query(Encuesta.id).filter_by(id_pedido=pedido.id).first():
            return None
        token = secrets.token_urlsafe(32)
        momento = datetime.utcnow()
        db.add(
            Encuesta(
                id_empresa=pedido.id_empresa,
                id_sucursal=pedido.id_sucursal,
                id_pedido=pedido.id,
                token_hash=hashlib.sha256(token.encode()).hexdigest(),
                fecha_invitacion=momento,
                vence_en=momento + timedelta(days=30),
            )
        )
        return encolar_correo(
            db, "encuesta", pedido.correo_cliente, token, momento + timedelta(days=2)
        )

    @staticmethod
    def invitacion(db, token):
        if len(token) > 128:
            raise SolicitudError(404, "No se encontro la encuesta")
        registro = (
            db.query(Encuesta)
            .filter_by(token_hash=hashlib.sha256(token.encode()).hexdigest())
            .first()
        )
        if not registro or registro.vence_en < datetime.utcnow():
            raise SolicitudError(404, "La encuesta no existe o vencio")
        empresa = db.query(Empresas).filter_by(id=registro.id_empresa).first()
        sucursal = db.query(Sucursales).filter_by(id=registro.id_sucursal).first()
        return registro, empresa, sucursal

    @staticmethod
    def ver_invitacion(db, token):
        registro, empresa, sucursal = EncuestaService.invitacion(db, token)
        return {
            "empresa": empresa.nombre,
            "sucursal": sucursal.nombre,
            "respondida": registro.fecha_respuesta is not None,
        }

    @staticmethod
    def responder(db, token, datos: RespuestaEncuestaCliente):
        try:
            registro, _, _ = EncuestaService.invitacion(db, token)
            registro = (
                db.query(Encuesta).filter_by(id=registro.id).with_for_update().one()
            )
            if registro.fecha_respuesta:
                raise SolicitudError(409, "Esta encuesta ya fue respondida")
            if any(motivo not in MOTIVOS for motivo in datos.motivos):
                raise SolicitudError(422, "Selecciona motivos validos")
            registro.calificacion = datos.calificacion
            registro.motivos = json.dumps(
                list(dict.fromkeys(datos.motivos)), ensure_ascii=False
            )
            registro.comentario = datos.comentario.strip()
            registro.fecha_respuesta = datetime.utcnow()
            db.commit()
            return {"recibida": True}
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def listar(
        db,
        empresa,
        sucursal,
        calificacion,
        desde: date | None,
        hasta: date | None,
        pagina,
        limite,
    ):
        consulta = (
            db.query(Encuesta, Pedidos.cliente, Sucursales.nombre)
            .join(Pedidos, Pedidos.id == Encuesta.id_pedido)
            .join(Sucursales, Sucursales.id == Encuesta.id_sucursal)
            .filter(
                Encuesta.id_empresa == empresa, Encuesta.fecha_respuesta.is_not(None)
            )
        )
        if sucursal:
            consulta = consulta.filter(Encuesta.id_sucursal == sucursal)
        if calificacion:
            consulta = consulta.filter(Encuesta.calificacion == calificacion)
        if desde:
            consulta = consulta.filter(
                Encuesta.fecha_respuesta >= datetime.combine(desde, time.min)
            )
        if hasta:
            consulta = consulta.filter(
                Encuesta.fecha_respuesta
                < datetime.combine(hasta + timedelta(days=1), time.min)
            )
        total = consulta.count()
        filas = (
            consulta.order_by(Encuesta.fecha_respuesta.desc())
            .offset((pagina - 1) * limite)
            .limit(limite)
            .all()
        )
        return {
            "total": total,
            "pagina_actual": pagina,
            "limite": limite,
            "total_paginas": (total + limite - 1) // limite,
            "data": [
                {
                    "id": registro.id,
                    "id_pedido": registro.id_pedido,
                    "id_sucursal": registro.id_sucursal,
                    "sucursal": nombre_sucursal,
                    "cliente": cliente,
                    "calificacion": registro.calificacion,
                    "motivos": json.loads(registro.motivos or "[]"),
                    "comentario": registro.comentario,
                    "fecha_respuesta": registro.fecha_respuesta,
                }
                for registro, cliente, nombre_sucursal in filas
            ],
        }
