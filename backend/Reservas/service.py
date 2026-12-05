from sqlalchemy.exc import SQLAlchemyError

from backend.Cajas.repository import CajaRepository
from backend.Reservas.repository import ReservaRepository as repo
from backend.Reservas.tabla import Reservas
from core.operaciones import ahora, alcance, exigir, paginar
from backend.Salon import service as salon
from backend.Salon.tabla import ReservaMesas
from backend.Salon.schema import Entrada


class ReservaService:
    @staticmethod
    def respuesta(reserva):
        campos = {}

        for campo_actual in [
            "id",
            "id_mesa",
            "cliente",
            "telefono",
            "personas",
            "inicio",
            "fin",
            "estado",
            "nota",
            "id_usuario",
            "origen",
        ]:
            campos[campo_actual] = getattr(reserva, campo_actual)

        return campos

    @staticmethod
    def guardar_service(json, db, contexto, id=None):
        try:
            empresa, sucursal = alcance(contexto)
            CajaRepository.bloquear_sucursal(db, empresa, sucursal)
            exigir(
                repo.habilitado(db, sucursal),
                "Las reservas no estan habilitadas en esta sucursal",
                403,
            )
            exigir(json.inicio > ahora(), "La reserva debe comenzar en el futuro")
            mesas = salon.grupo(db, sucursal, json.id_mesa)
            salon.validar_reserva(db, mesas, json.inicio, json.fin, json.personas, id)
            look_up = repo.buscar(db, id, empresa, sucursal) if id else None

            if id:
                exigir(look_up is not None, "No se encontro la reserva", 404)
                exigir(
                    look_up.estado == "Confirmada",
                    "Esta reserva ya fue atendida o cancelada",
                    409,
                )

            cambios = [
                k
                for k, v in json.model_dump().items()
                if look_up and getattr(look_up, k) != v
            ]
            nombres_cambios = {
                "id_mesa": "mesa",
                "cliente": "cliente",
                "telefono": "telefono",
                "personas": "cantidad de personas",
                "inicio": "hora de inicio",
                "fin": "hora de fin",
                "estado": "estado",
                "nota": "nota",
            }
            if look_up:
                for campo, valor in json.model_dump().items():
                    setattr(look_up, campo, valor)
            else:
                look_up = Reservas(
                    id_empresa=empresa,
                    id_sucursal=sucursal,
                    id_usuario=contexto["usuario"].id,
                    **json.model_dump(),
                )
                repo.agregar(db, look_up)
            repo.guardar_cambios(db)
            db.query(ReservaMesas).filter_by(id_reserva=look_up.id).delete()
            db.add_all(
                [ReservaMesas(id_reserva=look_up.id, id_mesa=m.id) for m in mesas]
            )
            salon.evento(
                db,
                contexto,
                "Reserva editada" if id else "Reserva creada",
                (
                    f"{look_up.cliente}; mesa(s): {', '.join(m.nombre for m in mesas)}; "
                    f"{json.inicio.isoformat()} - {json.fin.isoformat()}; "
                    f"{json.personas} personas"
                    + (
                        "; cambios: "
                        + ", ".join(nombres_cambios.get(c, c) for c in cambios)
                        if cambios
                        else ""
                    )
                ),
                json.id_mesa,
                look_up.id,
            )
            respuesta = ReservaService.respuesta(look_up)
            repo.guardar_cambios(db)
            db.commit()

            return respuesta
        except SQLAlchemyError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def accion_service(id, estado, db, contexto):
        try:
            empresa, sucursal = alcance(contexto)
            salon.bloquear(db, contexto)
            look_up = repo.buscar(db, id, empresa, sucursal)
            exigir(look_up is not None, "No se encontro la reserva", 404)
            exigir(
                look_up.estado == "Confirmada", "La reserva ya no esta confirmada", 409
            )
            if estado == "Atendida":
                salon.entrada(
                    db,
                    contexto,
                    Entrada(
                        id_mesa=look_up.id_mesa,
                        personas=look_up.personas,
                        id_reserva=look_up.id,
                    ),
                    confirmar=False,
                )
            if estado == "Ausente":
                exigir(
                    ahora() >= look_up.inicio,
                    "Todavia no ha comenzado el horario de la reserva",
                    409,
                )
            look_up.estado = estado
            salon.evento(
                db,
                contexto,
                "Reserva " + estado,
                f"Mesa {look_up.id_mesa}",
                look_up.id_mesa,
                look_up.id,
            )
            respuesta = ReservaService.respuesta(look_up)
            repo.guardar_cambios(db)
            db.commit()

            return respuesta
        except SQLAlchemyError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def listar_service(db, contexto, pagina, limite, estado, filtros=None):
        empresa, sucursal = alcance(contexto)
        exigir(
            repo.habilitado(db, sucursal),
            "Las reservas no estan habilitadas en esta sucursal",
            403,
        )

        return paginar(
            repo.listar(db, empresa, sucursal, estado, filtros),
            pagina,
            limite,
            ReservaService.respuesta,
        )

    @staticmethod
    def ver_service(id, db, contexto):
        empresa, sucursal = alcance(contexto)
        look_up = repo.buscar(db, id, empresa, sucursal)
        exigir(look_up is not None, "No se encontro la reserva", 404)

        return ReservaService.respuesta(look_up)
