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
        if desde <= instante < hasta:
            return desde, hasta
    return None


def validar_entrada(db, vinculo, id_sucursal):
    if not aplica(db, vinculo, id_sucursal):
        return None
    turno = intervalo(db, vinculo, id_sucursal)
    if not turno:
        raise SolicitudError(
            403, "Fuera de tu turno asignado. Consulta tu horario con el gerente"
        )
    return turno


def validar_sesion(db, sesion, vinculo):
    if not aplica(db, vinculo, sesion.id_sucursal):
        return
    turno = intervalo(db, vinculo, sesion.id_sucursal)
    if not turno:
        raise SolicitudError(401, "Tu turno terminó o no tienes horario asignado")
    if sesion.fecha_inicio < turno[0]:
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


def iniciar_turno(db, vinculo, sesion, turno):
    """Un nuevo login recupera el punch de la jornada, sin reiniciar la pausa."""
    repo.bloquear_empleado(db, vinculo.id_empresa, vinculo.id)
    marcas = repo.marcas_turno(
        db, vinculo.id_empresa, vinculo.id, sesion.id_sucursal, turno[0]
    )
    if not marcas or marcas[0].tipo == "Salida":
        marca(db, vinculo, sesion, "Entrada", turno)


def mi_estado(db, ctx):
    from core.operaciones import exigir

    exigir(
        aplica(db, ctx["vinculo"], ctx["id_sucursal"]), "Asistencia no habilitada", 403
    )
    turno = intervalo(db, ctx["vinculo"], ctx["id_sucursal"])
    exigir(turno is not None, "No hay un turno activo", 403)
    marcas = repo.marcas_turno(
        db, ctx["id_empresa"], ctx["vinculo"].id, ctx["id_sucursal"], turno[0]
    )
    ultima = marcas[0] if marcas else None
    politica = repo.politica(db, ctx["id_empresa"])
    ahora = utc_ahora()
    historial = []
    fin = min(ahora, turno[1])
    for evento in marcas:
        historial.append(
            {
                "id": evento.id,
                "tipo": evento.tipo,
                "fecha": evento.fecha,
                "segundos": (
                    max(0, int((fin - evento.fecha).total_seconds()))
                    if evento.tipo != "Salida"
                    else 0
                ),
            }
        )
        fin = evento.fecha
    return {
        "estado": (
            ("En linea" if ultima.tipo == "Entrada" else ultima.tipo)
            if ultima
            else "Sin marca"
        ),
        "desde": ultima.fecha if ultima else None,
        "limite_minutos": ultima.limite_minutos if ultima else None,
        "fin_programado": turno[1],
        "ahora": ahora,
        "zona_horaria": db.get(Empresas, ctx["id_empresa"]).zona_horaria,
        "pausas": politica.pausas if politica else {},
        "historial": historial,
    }


def cambiar_estado(db, ctx, datos, id_vinculo=None):
    from core.operaciones import exigir
    from types import SimpleNamespace

    administrador = id_vinculo is not None
    if administrador:
        exigir_gerente(ctx)
        vinculo = repo.empleado(db, ctx["id_empresa"], id_vinculo)
        exigir(
            vinculo and vinculo.rol in ("Administrador", "Mesero"),
            "Empleado no disponible",
            404,
        )
        horario = repo.horario(db, ctx["id_empresa"], id_vinculo)
        exigir(horario is not None, "El empleado no tiene horario", 409)
        id_sucursal = horario.id_sucursal
        sesion = SimpleNamespace(id=ctx["sesion"].id, id_sucursal=id_sucursal)
    else:
        vinculo, id_sucursal, sesion = ctx["vinculo"], ctx["id_sucursal"], ctx["sesion"]
    exigir(aplica(db, vinculo, id_sucursal), "Asistencia no habilitada", 403)
    repo.bloquear_empleado(db, ctx["id_empresa"], vinculo.id)
    turno = intervalo(db, vinculo, id_sucursal)
    exigir(turno is not None, "No hay un turno activo", 409)
    marcas = repo.marcas_turno(db, ctx["id_empresa"], vinculo.id, id_sucursal, turno[0])
    ultima = marcas[0] if marcas else None
    exigir(
        ultima is not None and ultima.tipo != "Salida",
        "No hay una jornada iniciada",
        409,
    )
    politica = repo.politica(db, ctx["id_empresa"])
    pausas = politica.pausas if politica else {}
    exigir(
        datos.estado in ("En linea", "Salida") or datos.estado in pausas,
        "Estado no permitido",
        422,
    )
    exigir(
        ("En linea" if ultima.tipo == "Entrada" else ultima.tipo) != datos.estado,
        "Ya tienes ese estado",
        409,
    )
    nueva = marca(
        db,
        vinculo,
        sesion,
        datos.estado,
        turno,
        limite_minutos=pausas.get(datos.estado),
    )
    db.commit()
    return {"estado": nueva.tipo, "desde": nueva.fecha}


def presentar_evento(evento, usuario, siguiente, ahora):
    activa = (
        siguiente is None and evento.tipo != "Salida" and evento.fin_programado > ahora
    )
    fin = min(siguiente or ahora, evento.fin_programado)
    duracion = (
        max(0, int((fin - evento.fecha).total_seconds() // 60))
        if evento.tipo != "Salida"
        else 0
    )
    return {
        "id": evento.id,
        "nombre": usuario.nombre,
        "id_vinculo": evento.id_vinculo,
        "id_sucursal": evento.id_sucursal,
        "id_sesion": evento.id_sesion,
        "fecha": evento.fecha,
        "tipo": evento.tipo,
        "inicio_programado": evento.inicio_programado,
        "fin_programado": evento.fin_programado,
        "tarde": evento.tipo == "Entrada" and evento.fecha > evento.inicio_programado,
        "turno_activo": activa,
        "limite_minutos": evento.limite_minutos,
        "duracion_minutos": duracion,
        "exceso": evento.limite_minutos is not None
        and duracion > evento.limite_minutos,
    }


def panel(
    db, ctx, desde=None, hasta=None, pagina=1, por_pagina=10, empleado=None, estado=None
):
    from core.operaciones import exigir

    exigir_gerente(ctx)
    exigir(
        ctx["modulos"].get("asistencia") or ctx["modulos"].get("bitacora"),
        "Asistencia y bitacora no habilitadas",
        403,
    )
    ahora = utc_ahora()
    zona = ZoneInfo(db.get(Empresas, ctx["id_empresa"]).zona_horaria)
    hoy = ahora.replace(tzinfo=timezone.utc).astimezone(zona).date()
    desde, hasta = desde or hoy, hasta or hoy
    exigir(desde <= hasta and (hasta - desde).days <= 90, "Rango maximo de 90 dias")
    inicio = (
        datetime.combine(desde, time.min, zona)
        .astimezone(timezone.utc)
        .replace(tzinfo=None)
    )
    fin = (
        datetime.combine(hasta + timedelta(days=1), time.min, zona)
        .astimezone(timezone.utc)
        .replace(tzinfo=None)
    )
    sucursal = ctx.get("id_sucursal")
    bitacora = ctx["modulos"].get("bitacora", False)
    filas, total = (
        repo.historial(
            db,
            ctx["id_empresa"],
            inicio,
            fin,
            pagina,
            por_pagina,
            empleado,
            estado,
            sucursal,
        )
        if bitacora
        else ([], 0)
    )
    return {
        "zona_horaria": str(zona),
        "bitacora_habilitada": bitacora,
        "items": [
            presentar_evento(m, u, siguiente, ahora) for m, u, siguiente in filas
        ],
        "total": total,
        "pagina": pagina,
        "por_pagina": por_pagina,
        "actuales": [
            presentar_evento(m, u, siguiente, ahora)
            for m, u, siguiente in (
                repo.actuales(db, ctx["id_empresa"], ahora, sucursal)
                if ctx["modulos"].get("asistencia")
                else []
            )
        ],
        "resumen": (
            repo.resumen(db, ctx["id_empresa"], inicio, fin, empleado, sucursal)
            if bitacora
            else {"entradas": 0, "tarde": 0, "a_tiempo": 0}
        ),
    }
