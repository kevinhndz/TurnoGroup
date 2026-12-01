import smtplib
import ssl
from email.message import EmailMessage
from core.config import revision


def enviar_recuperacion(correo: str, codigo: str) -> bool:
    mensaje = EmailMessage()
    mensaje["From"] = revision.SMTP_REMITENTE
    mensaje["To"] = correo
    mensaje["Subject"] = "Recuperar clave de Turno Group"
    mensaje.set_content(
        "Tu codigo de recuperacion es: "
        + codigo
        + "\nVence en 15 minutos y solo se puede usar una vez. "
        "Si no lo solicitaste, ignora este mensaje."
    )

    try:
        with smtplib.SMTP(
            revision.SMTP_SERVIDOR, revision.SMTP_PUERTO, timeout=10
        ) as servidor:
            servidor.starttls(context=ssl.create_default_context())
            servidor.login(revision.SMTP_USUARIO, revision.SMTP_CLAVE)
            servidor.send_message(mensaje)
        return True
    except (OSError, smtplib.SMTPException):
        # No imprimir errores SMTP que puedan incluir secretos.
        return False


def enviar_invitacion(correo: str, codigo: str) -> bool:
    mensaje = EmailMessage()
    mensaje["From"] = revision.SMTP_REMITENTE
    mensaje["To"] = correo
    mensaje["Subject"] = "Invitacion laboral de Turno Group"
    mensaje.set_content(
        "Abre la pagina de invitacion de Turno Group. Si no tienes cuenta, crea tu acceso alli; si ya tienes cuenta, inicia sesion. Usa este codigo: "
        + codigo
        + "\nVence en 48 horas y solo puede usarse una vez. Si no la esperabas, ignorala."
    )
    from html import escape
    from urllib.parse import quote

    enlace = (
        revision.URL_FRONTEND.rstrip("/")
        + "/invitacion#codigo="
        + quote(codigo, safe="")
    )
    mensaje.add_alternative(
        '<html><body><h2>Te invitaron a Turno Group</h2><p>Crea tu acceso o inicia sesion para unirte al equipo.</p><p><a href="'
        + escape(enlace, quote=True)
        + '">Aceptar invitacion</a></p><p>La invitacion vence en 48 horas. Si no la esperabas, ignorala.</p></body></html>',
        subtype="html",
    )
    try:
        with smtplib.SMTP(
            revision.SMTP_SERVIDOR, revision.SMTP_PUERTO, timeout=10
        ) as servidor:
            servidor.starttls(context=ssl.create_default_context())
            servidor.login(revision.SMTP_USUARIO, revision.SMTP_CLAVE)
            servidor.send_message(mensaje)
        return True
    except (OSError, smtplib.SMTPException):
        return False


def enviar_cambio_correo(correo: str, codigo: str) -> bool:
    return enviar_mensaje(
        correo,
        "Confirma tu correo de Turno Group",
        "Introduce este codigo en Mi cuenta: "
        + codigo
        + "\nVence en 15 minutos. Si no lo solicitaste, ignora este mensaje.",
    )


def enviar_mensaje(correo: str, asunto: str, texto: str) -> bool:
    mensaje = EmailMessage()
    mensaje["From"] = revision.SMTP_REMITENTE
    mensaje["To"] = correo
    mensaje["Subject"] = asunto
    mensaje.set_content(texto)
    try:
        with smtplib.SMTP(
            revision.SMTP_SERVIDOR, revision.SMTP_PUERTO, timeout=10
        ) as servidor:
            servidor.starttls(context=ssl.create_default_context())
            servidor.login(revision.SMTP_USUARIO, revision.SMTP_CLAVE)
            servidor.send_message(mensaje)
        return True
    except (OSError, smtplib.SMTPException):
        return False


def enviar_aviso_correo(correo: str, texto: str) -> bool:
    return enviar_mensaje(correo, "Cambio de correo en Turno Group", texto)


def enviar_encuesta(correo: str, token: str) -> bool:
    from urllib.parse import quote

    enlace = (
        revision.URL_FRONTEND.rstrip("/") + "/encuesta?token=" + quote(token, safe="")
    )
    return enviar_mensaje(
        correo,
        "¿Cómo fue tu visita? Cuéntanos tu experiencia",
        "Gracias por tu compra. Si quieres, comparte tu experiencia en esta encuesta: "
        + enlace
        + "\nEl enlace vence en 30 días y solo se puede responder una vez. "
        "Si no reconoces esta compra, ignora el mensaje.",
    )


def enviar_verificacion(correo: str, codigo: str) -> bool:
    return enviar_mensaje(
        correo,
        "Verifica tu correo de Turno Group",
        "Copia este codigo para continuar el registro: "
        + codigo
        + "\nVence en 15 minutos. Si no lo solicitaste, ignora este mensaje.",
    )
