from core.capacidades import permisos_efectivos, modulos_efectivos
from datetime import datetime, timedelta, timezone

from sqlalchemy.exc import SQLAlchemyError
import jwt
from jwt import PyJWKClient

from backend.Sesiones.repository import SesionRepository as repo
from backend.Sesiones.tabla import Sesiones
from backend.Asistencia import service as asistencia
from backend.Suscripciones.repository import SuscripcionRepository
from backend.Suscripciones.service import SuscripcionService
from core.config import revision
from core.exceptions import SolicitudError
from utils.hash import encriptar_contrasena, verificar_contrasena
from utils.mfa import verificar_segundo_factor
from utils.rate_limiting import limitar_por_cuenta
from utils.token import crear_token_sesion, proteger_token_sesion

_hash_sin_usuario = encriptar_contrasena(crear_token_sesion())
_claves_google = PyJWKClient("https://www.googleapis.com/oauth2/v3/certs", timeout=5)


class SesionService:
    @staticmethod
    def iniciar_google_service(credential, db):
        if not revision.GOOGLE_CLIENT_ID:
            raise SolicitudError(503, "El acceso con Google aun no esta configurado")
        try:
            clave = _claves_google.get_signing_key_from_jwt(credential)
            identidad = jwt.decode(
                credential,
                clave.key,
                algorithms=["RS256"],
                audience=revision.GOOGLE_CLIENT_ID,
                issuer=["https://accounts.google.com", "accounts.google.com"],
                options={"require": ["exp", "iat", "sub", "email", "email_verified"]},
            )
        except (jwt.PyJWTError, ValueError, OSError):
            raise SolicitudError(
                401, "No se pudo verificar la cuenta de Google"
            ) from None
        if identidad.get("email_verified") is not True:
            raise SolicitudError(401, "Google no verifico este correo")
        correo = str(identidad["email"]).strip().lower()
        if not correo or len(correo) > 254:
            raise SolicitudError(401, "No se pudo verificar el correo de Google")
        try:
            limitar_por_cuenta(correo)
            usuario = repo.buscar_usuario_para_sesion(db, correo)
            if not usuario or not usuario.estado:
                raise SolicitudError(
                    401,
                    "No existe una cuenta activa con ese correo. Crea tu cuenta primero",
                )
            if usuario.mfa_secreto_cifrado:
                raise SolicitudError(
                    403, "Esta cuenta usa autenticador. Ingresa con correo y contrasena"
                )
            return SesionService._crear_sesion(db, usuario)
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def _crear_sesion(db, usuario):
        token = crear_token_sesion()
        ahora = datetime.now(timezone.utc).replace(tzinfo=None)
        nueva_sesion = Sesiones(
            id_usuario=usuario.id,
            token_protegido=proteger_token_sesion(token),
            fecha_inicio=ahora,
            vencimiento=ahora + timedelta(hours=revision.SESION_HORAS),
        )
        turno = None
        vinculo = None
        if usuario.rol_plataforma != "Superadministrador":
            vinculo = repo.buscar_vinculo_autorizado(db, usuario.id)
            if vinculo:
                nueva_sesion.id_vinculo_laboral = vinculo.id
                sucursal = repo.buscar_sucursal_autorizada(db, vinculo)
                nueva_sesion.id_sucursal = sucursal.id if sucursal else None
                turno = asistencia.validar_entrada(
                    db, vinculo, nueva_sesion.id_sucursal
                )
        sesion = repo.guardar_nueva_sesion(db, nueva_sesion)
        if turno:
            asistencia.marca(db, vinculo, sesion, "Entrada", turno)
        repo.guardar_cambios(db)
        db.commit()
        repo.actualizar(db, sesion)
        return sesion, usuario, token

    @staticmethod
    def iniciar_sesion_service(json, db):
        try:
            limitar_por_cuenta(str(json.correo))
            look_up = repo.buscar_usuario_para_sesion(db, str(json.correo).lower())
            hash_guardado = (
                look_up.clave_protegida
                if look_up and look_up.clave_protegida
                else _hash_sin_usuario
            )
            correcta = verificar_contrasena(
                json.clave.get_secret_value(), hash_guardado
            )

            if not look_up or not look_up.clave_protegida or not correcta:
                raise SolicitudError(401, "Correo o clave incorrectos")

            codigo = json.codigo_mfa.get_secret_value() if json.codigo_mfa else None
            respaldo = (
                json.codigo_recuperacion_mfa.get_secret_value()
                if json.codigo_recuperacion_mfa
                else None
            )
            verificar_segundo_factor(look_up, codigo, respaldo, db)

            if not look_up.estado:
                if not look_up.fecha_desactivacion_voluntaria:
                    raise SolicitudError(401, "Correo o clave incorrectos")

                if not json.reactivar:
                    raise SolicitudError(
                        409,
                        {
                            "codigo": "CUENTA_DESACTIVADA",
                            "mensaje": "Tu cuenta esta desactivada. Puedes reactivarla para recuperar el acceso.",
                        },
                    )
                look_up.estado = True
                look_up.fecha_desactivacion_voluntaria = None

            return SesionService._crear_sesion(db, look_up)
        except SQLAlchemyError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def consultar_sesion_service(token, db):
        if not token or len(token) > 128:
            raise SolicitudError(401, "Debes iniciar sesion")

        look_up = repo.buscar_sesion_con_usuario(db, proteger_token_sesion(token))
        ahora = datetime.now(timezone.utc).replace(tzinfo=None)

        if not look_up:
            raise SolicitudError(401, "La sesion no esta vigente")
        sesion, usuario, vinculo, empresa, sucursal, asignacion, suscripcion = look_up

        if sesion.fecha_revocacion or sesion.vencimiento <= ahora or not usuario.estado:
            raise SolicitudError(401, "La sesion no esta vigente")

        asistencia.validar_sesion(db, sesion, vinculo)

        db.info["contexto_sesion_anticipado"] = (
            sesion.id,
            vinculo,
            empresa,
            sucursal,
            asignacion,
            suscripcion,
        )
        return sesion, usuario

    @staticmethod
    def renovar_sesion_service(sesion, db):
        try:
            if sesion.id_vinculo_laboral:
                vinculo = repo.buscar_vinculo_autorizado(
                    db, sesion.id_usuario, sesion.id_vinculo_laboral
                )
                asistencia.validar_sesion(db, sesion, vinculo)
            token = crear_token_sesion()
            ahora = datetime.now(timezone.utc).replace(tzinfo=None)
            editados = repo.renovar_sesion(
                db,
                sesion.id,
                sesion.token_protegido,
                proteger_token_sesion(token),
                ahora,
            )

            if editados != 1:
                raise SolicitudError(401, "La sesion no esta vigente")
            repo.guardar_cambios(db)
            db.commit()
            repo.actualizar(db, sesion)

            return token
        except SQLAlchemyError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def cerrar_sesion_service(token, db):
        try:
            if token and len(token) <= 128:
                look_up = repo.buscar_sesion(db, proteger_token_sesion(token))

                if look_up and not look_up.fecha_revocacion:
                    if look_up.id_vinculo_laboral:
                        vinculo = repo.buscar_vinculo_autorizado(
                            db, look_up.id_usuario, look_up.id_vinculo_laboral
                        )
                        if asistencia.aplica(db, vinculo, look_up.id_sucursal):
                            turno = asistencia.intervalo(
                                db, vinculo, look_up.id_sucursal
                            )
                            if turno:
                                asistencia.marca(db, vinculo, look_up, "Salida", turno)
                    look_up.fecha_revocacion = datetime.now(timezone.utc).replace(
                        tzinfo=None
                    )
                    repo.guardar_cambios(db)
                    db.commit()
        except SQLAlchemyError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def revocar_sesiones_service(id_usuario, db):
        try:
            ahora = datetime.now(timezone.utc).replace(tzinfo=None)
            repo.revocar_sesiones(db, id_usuario, ahora)
            repo.guardar_cambios(db)
            db.commit()
        except SQLAlchemyError:
            db.rollback()
            raise
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def obtener_contexto_service(sesion, usuario, db):
        contexto = {
            "sesion": sesion,
            "usuario": usuario,
            "vinculo": None,
            "id_empresa": None,
            "id_sucursal": None,
            "rol": None,
            "rol_plataforma": usuario.rol_plataforma,
        }

        if usuario.rol_plataforma == "Superadministrador":
            return contexto

        if sesion.id_vinculo_laboral is None:
            return contexto
        anticipado = db.info.get("contexto_sesion_anticipado")
        if anticipado and anticipado[0] == sesion.id:
            _, vinculo, empresa, sucursal, asignacion, _ = anticipado
            if not empresa or empresa.estado not in ("En Prueba", "Activa"):
                vinculo = None
        else:
            vinculo = repo.buscar_vinculo_autorizado(
                db, usuario.id, sesion.id_vinculo_laboral
            )

        if not vinculo or vinculo.rol not in ("Gerente", "Administrador", "Mesero"):
            raise SolicitudError(403, "El vinculo no esta autorizado")
        contexto.update(vinculo=vinculo, id_empresa=vinculo.id_empresa, rol=vinculo.rol)

        if sesion.id_sucursal is not None:
            if anticipado and anticipado[0] == sesion.id:
                if vinculo.rol != "Gerente" and not asignacion:
                    sucursal = None
            else:
                sucursal = repo.buscar_sucursal_autorizada(
                    db, vinculo, sesion.id_sucursal
                )

            if not sucursal:
                raise SolicitudError(403, "La sucursal no esta autorizada")
            contexto["id_sucursal"] = sucursal.id

        contexto["permisos"] = permisos_efectivos(vinculo)
        if not (anticipado and anticipado[0] == sesion.id):
            from backend.Empresas.tabla import Empresas

            empresa = db.get(Empresas, vinculo.id_empresa)
        contexto["modulos"] = modulos_efectivos(
            empresa, sucursal if sesion.id_sucursal else None
        )
        contexto["venta_rapida"] = bool(sesion.id_sucursal and sucursal.venta_rapida)
        return contexto

    @staticmethod
    def seleccionar_contexto_service(json, sesion, usuario, db):
        if usuario.rol_plataforma == "Superadministrador":
            raise SolicitudError(403, "La plataforma no opera empresas de clientes")
        vinculo = repo.buscar_vinculo_autorizado(
            db, usuario.id, json.id_vinculo_laboral
        )

        if not vinculo:
            raise SolicitudError(403, "El vinculo no esta autorizado")

        if sesion.id_vinculo_laboral and sesion.id_vinculo_laboral != vinculo.id:
            raise SolicitudError(403, "La sesion pertenece a una sola empresa")

        if vinculo.rol != "Gerente":
            asignada = repo.buscar_sucursal_autorizada(db, vinculo)
            id_asignada = sesion.id_sucursal or (asignada.id if asignada else None)

            if json.id_sucursal != id_asignada:
                raise SolicitudError(403, "Solo el gerente puede cambiar de sucursal")
        sucursal = repo.buscar_sucursal_autorizada(db, vinculo, json.id_sucursal)

        if json.id_sucursal is not None and not sucursal:
            raise SolicitudError(403, "La sucursal no esta autorizada")

        if vinculo.rol != "Gerente" and not sucursal:
            raise SolicitudError(403, "Debes tener una sucursal asignada")
        sesion.id_vinculo_laboral = vinculo.id
        sesion.id_sucursal = sucursal.id if sucursal else None
        db.info.pop("contexto_sesion_anticipado", None)
        token = SesionService.renovar_sesion_service(sesion, db)

        return token

    @staticmethod
    def respuesta_sesion_service(sesion, usuario, db):
        contexto = SesionService.obtener_contexto_service(sesion, usuario, db)

        servicio = (
            repo.buscar_servicio_con_mesas(db, contexto)
            if contexto["id_sucursal"]
            else None
        )
        anticipado = db.info.get("contexto_sesion_anticipado")
        suscripcion = (
            anticipado[5]
            if anticipado and anticipado[0] == sesion.id
            else (
                SuscripcionRepository.buscar_suscripcion(db, contexto["id_empresa"])
                if contexto["id_empresa"]
                else None
            )
        )

        return {
            "usuario": usuario,
            "vencimiento": sesion.vencimiento,
            "id_empresa": contexto["id_empresa"],
            "id_sucursal": contexto["id_sucursal"],
            "rol_empresa": contexto["rol"],
            "permisos": contexto.get("permisos", []),
            "modulos": contexto.get("modulos", {}),
            "venta_rapida": contexto.get("venta_rapida", False),
            "mesas_habilitadas": bool(
                servicio and contexto.get("modulos", {}).get("mesas", True)
            ),
            "reservas_habilitadas": bool(
                servicio
                and servicio.reservas_habilitadas
                and contexto.get("modulos", {}).get("reservas", True)
                and contexto.get("modulos", {}).get("mesas", True)
            ),
            "finanzas_habilitadas": bool(
                contexto.get("modulos", {}).get("finanzas", True)
                and suscripcion
                and suscripcion.finanzas_habilitadas
                and SuscripcionService.vigente(suscripcion)
            ),
        }
