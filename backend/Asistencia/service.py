"""Horarios y marcas del personal operativo, siempre con hora del negocio."""

from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from backend.Asistencia.tabla import (
    HorariosLaborales,
    MarcasLaborales,
    PoliticasAsistencia,
)
from backend.Asistencia.repository import AsistenciaRepository as repo
from backend.Empresas.tabla import Empresas
from backend.Sesiones.tabla import Sesiones
from backend.Sucursales.tabla import Sucursales
from core.capacidades import modulos_efectivos
from core.exceptions import SolicitudError


def utc_ahora():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def aplica(db, vinculo, id_sucursal):
    if not vinculo or vinculo.rol not in ("Administrador", "Mesero") or not id_sucursal:
        return False
    empresa = db.get(Empresas, vinculo.id_empresa)
    sucursal = db.get(Sucursales, id_sucursal)
    return bool(
        empresa
        and sucursal
        and sucursal.id_empresa == vinculo.id_empresa
        and modulos_efectivos(empresa, sucursal)["asistencia"]
    )


def intervalo(db, vinculo, id_sucursal, instante=None):
    """Turno de hoy o de ayer si cruza medianoche; devuelve horas UTC naive."""
    instante = instante or utc_ahora()
    horario = repo.horario(db, vinculo.id_empresa, vinculo.id)
    if horario and horario.id_sucursal != id_sucursal:
        return None
    if not horario:
        return None
    empresa = db.get(Empresas, vinculo.id_empresa)
    zona = ZoneInfo(empresa.zona_horaria)
    local = instante.replace(tzinfo=timezone.utc).astimezone(zona)
    for fecha in (local.date(), local.date() - timedelta(days=1)):
        tramo = horario.dias.get(str(fecha.weekday()))
        if not tramo:
            continue
        inicio = datetime.combine(fecha, time.fromisoformat(tramo["inicio"]), zona)
        fin = datetime.combine(fecha, time.fromisoformat(tramo["fin"]), zona)
        if fin <= inicio:
            fin += timedelta(days=1)
        desde = inicio.astimezone(timezone.utc).replace(tzinfo=None)
        hasta = fin.astimezone(timezone.utc).replace(tzinfo=None)
        if desde - timedelta(minutes=5) <= instante < hasta + timedelta(minutes=5):
            return desde, hasta
    return None


def validar_entrada(db, vinculo, id_sucursal):
    if not aplica(db, vinculo, id_sucursal):
        return None
    turno = intervalo(db, vinculo, id_sucursal)
    if not turno or utc_ahora() > turno[0] + timedelta(minutes=5):
        raise SolicitudError(
            403, "Fuera del horario de entrada. Consulta tu turno con el gerente"
        )
    return turno


def validar_sesion(db, sesion, vinculo):
    if not aplica(db, vinculo, sesion.id_sucursal):
        return
    turno = intervalo(db, vinculo, sesion.id_sucursal)
    if not turno:
        raise SolicitudError(401, "Tu turno terminó o no tienes horario asignado")
    if sesion.fecha_inicio < turno[0] - timedelta(minutes=5):
        raise SolicitudError(401, "Tu sesión fue iniciada antes del turno")


def marca(db, vinculo, sesion, tipo, turno=None, limite_minutos=None):
    turno = turno or intervalo(db, vinculo, sesion.id_sucursal)
    if not turno:
        raise SolicitudError(403, "No hay un turno activo")
    nueva = MarcasLaborales(
        id_empresa=vinculo.id_empresa,
        id_sucursal=sesion.id_sucursal,
        id_vinculo=vinculo.id,
        id_sesion=sesion.id,
        fecha=utc_ahora(),
        tipo=tipo,
        limite_minutos=limite_minutos,
        inicio_programado=turno[0],
        fin_programado=turno[1],
    )
    db.add(nueva)
    db.flush()
    return nueva


def exigir_gerente(ctx):
    from core.operaciones import exigir

    exigir(
        ctx["rol"] == "Gerente" and ctx["id_empresa"],
        "Solo el gerente puede consultar asistencia",
        403,
    )


def obtener_politica(db, ctx):
    from backend.Asistencia.repository import AsistenciaRepository as repo

    exigir_gerente(ctx)
    politica = repo.politica(db, ctx["id_empresa"])
    zona = ZoneInfo(db.get(Empresas, ctx["id_empresa"]).zona_horaria)
    return {
        "pausas": politica.pausas if politica else {},
        "hoy": datetime.now(zona).date(),
    }


def guardar_politica(db, ctx, datos):
    from backend.Asistencia.repository import AsistenciaRepository as repo

    exigir_gerente(ctx)
    politica = repo.politica(db, ctx["id_empresa"])
    if not politica:
        politica = PoliticasAsistencia(id_empresa=ctx["id_empresa"])
        db.add(politica)
    politica.pausas = datos.pausas
    db.commit()
    return {"pausas": politica.pausas}


def obtener_horarios(db, ctx):
    from backend.Asistencia.repository import AsistenciaRepository as repo

    exigir_gerente(ctx)
    return [
        {
            "id_vinculo": h.id_vinculo,
            "id_sucursal": h.id_sucursal,
            "nombre": u.nombre,
            "rol": v.rol,
            "dias": h.dias,
        }
        for h, v, u in repo.horarios(db, ctx["id_empresa"])
    ]


def guardar_horario(db, ctx, id_vinculo, datos):
    from backend.Asistencia.repository import AsistenciaRepository as repo
    from core.operaciones import exigir

    exigir_gerente(ctx)
    vinculo = repo.empleado(db, ctx["id_empresa"], id_vinculo)
    exigir(
        vinculo and vinculo.rol in ("Administrador", "Mesero"),
        "Empleado no disponible",
        404,
    )
    exigir(
        repo.asignado(db, id_vinculo, datos.id_sucursal),
        "El empleado no pertenece a esta sucursal",
        403,
    )
    horario = repo.horario(db, ctx["id_empresa"], id_vinculo)
    if not horario:
        horario = HorariosLaborales(id_empresa=ctx["id_empresa"], id_vinculo=id_vinculo)
        db.add(horario)
    horario.id_sucursal = datos.id_sucursal
    horario.dias = {
        str(dia): {
            "inicio": tramo.inicio.strftime("%H:%M"),
            "fin": tramo.fin.strftime("%H:%M"),
        }
        for dia, tramo in datos.dias.items()
    }
    db.commit()
    return {"guardado": True}


def mi_estado(db, ctx):
    from backend.Asistencia.repository import AsistenciaRepository as repo
    from core.operaciones import exigir

    exigir(
        aplica(db, ctx["vinculo"], ctx["id_sucursal"]), "Asistencia no habilitada", 403
    )
    ultima = repo.ultima_marca(db, ctx["sesion"].id)
    politica = repo.politica(db, ctx["id_empresa"])
    return {
        "estado": (
            ("En linea" if ultima.tipo == "Entrada" else ultima.tipo)
            if ultima
            else "Sin marca"
        ),
        "desde": ultima.fecha if ultima else None,
        "pausas": politica.pausas if politica else {},
    }


def cambiar_estado(db, ctx, datos):
    from backend.Asistencia.repository import AsistenciaRepository as repo
    from core.operaciones import exigir

    exigir(
        aplica(db, ctx["vinculo"], ctx["id_sucursal"]), "Asistencia no habilitada", 403
    )
    # Serializa cambios del mismo turno para no duplicar marcas simultaneas.
    db.query(Sesiones).filter_by(id=ctx["sesion"].id).with_for_update().one()
    ultima = repo.ultima_marca(db, ctx["sesion"].id)
    exigir(ultima is not None, "No hay entrada registrada", 409)
    politica = repo.politica(db, ctx["id_empresa"])
    pausas = politica.pausas if politica else {}
    exigir(
        datos.estado == "En linea" or datos.estado in pausas, "Pausa no permitida", 422
    )
    exigir(
        ("En linea" if ultima.tipo == "Entrada" else ultima.tipo) != datos.estado,
        "Ya tienes ese estado",
        409,
    )
    nueva = marca(
        db,
        ctx["vinculo"],
        ctx["sesion"],
        datos.estado,
        limite_minutos=pausas.get(datos.estado),
    )
    db.commit()
    return {"estado": nueva.tipo, "desde": nueva.fecha}


def panel(db, ctx, desde=None, hasta=None):
    from backend.Asistencia.repository import AsistenciaRepository as repo
    from core.operaciones import exigir

    exigir_gerente(ctx)
    exigir(ctx["modulos"]["asistencia"], "Asistencia no habilitada", 403)
    zona = ZoneInfo(db.get(Empresas, ctx["id_empresa"]).zona_horaria)
    hoy = datetime.now(zona).date()
    desde = desde or hoy - timedelta(days=7)
    hasta = hasta or hoy
    exigir(desde <= hasta and (hasta - desde).days <= 90, "Rango maximo de 90 dias")
    inicio_utc = (
        datetime.combine(desde, time.min, zona)
        .astimezone(timezone.utc)
        .replace(tzinfo=None)
    )
    fin_utc = (
        datetime.combine(hasta + timedelta(days=1), time.min, zona)
        .astimezone(timezone.utc)
        .replace(tzinfo=None)
    )
    filas = repo.marcas(db, ctx["id_empresa"], inicio_utc, fin_utc)
    sesiones = repo.sesiones(db, [marca.id_sesion for marca, _ in filas])
    ahora = utc_ahora()
    resultado = []
    siguiente_por_sesion = {}
    for marca_actual, usuario in filas:
        sesion = sesiones.get(marca_actual.id_sesion)
        activa = bool(
            sesion
            and not sesion.fecha_revocacion
            and sesion.vencimiento > ahora
            and marca_actual.fin_programado + timedelta(minutes=5) > ahora
        )
        siguiente = siguiente_por_sesion.get(marca_actual.id_sesion)
        duracion = None
        if marca_actual.limite_minutos is not None and (siguiente or activa):
            duracion = max(
                0,
                int(((siguiente or ahora) - marca_actual.fecha).total_seconds() // 60),
            )
        resultado.append(
            {
                "id": marca_actual.id,
                "nombre": usuario.nombre,
                "id_vinculo": marca_actual.id_vinculo,
                "id_sucursal": marca_actual.id_sucursal,
                "id_sesion": marca_actual.id_sesion,
                "fecha": marca_actual.fecha,
                "tipo": marca_actual.tipo,
                "inicio_programado": marca_actual.inicio_programado,
                "fin_programado": marca_actual.fin_programado,
                "tarde": marca_actual.tipo == "Entrada"
                and marca_actual.fecha > marca_actual.inicio_programado,
                "sesion_activa": activa,
                "limite_minutos": marca_actual.limite_minutos,
                "duracion_minutos": duracion,
                "exceso": duracion is not None
                and duracion > marca_actual.limite_minutos,
            }
        )
        siguiente_por_sesion[marca_actual.id_sesion] = marca_actual.fecha
    return resultado
