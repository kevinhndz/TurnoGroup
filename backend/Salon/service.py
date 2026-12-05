"""Disponibilidad del salon: los cobros no liberan una visita."""

from collections import defaultdict
from datetime import datetime, time, timedelta, timezone
from secrets import token_urlsafe
from zoneinfo import ZoneInfo
from sqlalchemy import or_

from backend.Cajas.repository import CajaRepository
from backend.Empresas.tabla import Empresas
from backend.Mesas.tabla import Mesas
from backend.Pedidos.tabla import Pedidos
from backend.Reservas.tabla import Reservas
from backend.Reservas.repository import ReservaRepository
from backend.Sucursales.tabla import Sucursales
from backend.ServiciosSucursales.tabla import ServiciosSucursales
from backend.TiposServicio.tabla import TiposServicio
from backend.Salon.tabla import (
    ConfiguracionSalon,
    OcupacionesSalon,
    OcupacionMesas,
    ReservaMesas,
    EventosSalon,
    ListaEspera,
)
from core.capacidades import modulos_efectivos
from core.operaciones import ahora, exigir


def configuracion(db, sucursal):
    return db.get(ConfiguracionSalon, sucursal) or ConfiguracionSalon(
        id_sucursal=sucursal,
        codigo=token_urlsafe(24),
        publica=False,
        apertura=600,
        cierre=1320,
        duracion=90,
        limpieza=0,
    )


def mesas_habilitadas(db, sucursal):
    return (
        db.query(ServiciosSucursales)
        .join(TiposServicio, TiposServicio.id == ServiciosSucursales.id_tipo_servicio)
        .filter(
            ServiciosSucursales.id_sucursal == sucursal,
            ServiciosSucursales.habilitado.is_(True),
            ServiciosSucursales.mesas_habilitadas.is_(True),
            TiposServicio.clave_concepto == "comer_aqui",
        )
        .first()
        is not None
    )


def proteger_mesa(db, mesa):
    exigir(
        not any(mid == mesa.id for mid, v in visitas(db, mesa.id_sucursal)),
        "La mesa tiene una visita activa",
        409,
    )
    reservas = (
        db.query(Reservas.id)
        .filter(
            Reservas.id_sucursal == mesa.id_sucursal,
            Reservas.estado == "Confirmada",
            Reservas.fin > ahora(),
            or_(
                Reservas.id_mesa == mesa.id,
                Reservas.id.in_(
                    db.query(ReservaMesas.id_reserva).filter_by(id_mesa=mesa.id)
                ),
            ),
        )
        .first()
    )
    exigir(
        not reservas,
        "La mesa tiene reservas futuras; reasignalas antes de cambiarla",
        409,
    )


def proteger_capacidad(db, mesa, capacidad):
    if mesa.capacidad is None and capacidad and not mesa.grupo:
        futuras = (
            db.query(Reservas)
            .filter(
                Reservas.id_sucursal == mesa.id_sucursal,
                Reservas.estado == "Confirmada",
                Reservas.fin > ahora(),
                or_(
                    Reservas.id_mesa == mesa.id,
                    Reservas.id.in_(
                        db.query(ReservaMesas.id_reserva).filter_by(id_mesa=mesa.id)
                    ),
                ),
            )
            .all()
        )
        cantidades = [r.personas for r in futuras] + [
            v.personas for mid, v in visitas(db, mesa.id_sucursal) if mid == mesa.id
        ]
        exigir(
            all(n <= capacidad for n in cantidades),
            "La capacidad no alcanza para las reservas o visitas existentes",
            409,
        )
        return
    proteger_mesa(db, mesa)


def bloquear(db, contexto):
    local = CajaRepository.bloquear_sucursal(
        db, contexto["id_empresa"], contexto["id_sucursal"]
    )
    exigir(local, "No se encontro la sucursal", 404)
    negocio = db.get(Empresas, local.id_empresa)
    exigir(
        modulos_efectivos(negocio, local)["mesas"],
        "Las mesas estan deshabilitadas",
        403,
    )
    exigir(
        mesas_habilitadas(db, local.id),
        "Las mesas no estan habilitadas en los servicios del local",
        403,
    )
    return local


def evento(db, contexto, accion, detalle="", mesa=None, reserva=None):
    db.add(
        EventosSalon(
            id_sucursal=contexto["id_sucursal"],
            id_usuario=contexto["usuario"].id if contexto.get("usuario") else None,
            fecha=ahora(),
            accion=accion,
            detalle=detalle[:1000],
            id_mesa=mesa,
            id_reserva=reserva,
        )
    )


def grupo(db, sucursal, id_mesa):
    mesa = (
        db.query(Mesas).filter_by(id=id_mesa, id_sucursal=sucursal, activo=True).first()
    )
    exigir(mesa, "No se encontro la mesa", 404)
    if not mesa.grupo:
        return [mesa]
    return (
        db.query(Mesas)
        .filter_by(id_sucursal=sucursal, grupo=mesa.grupo, activo=True)
        .order_by(Mesas.id)
        .all()
    )


def miembros_reserva(db, reserva):
    ids = [
        i for (i,) in db.query(ReservaMesas.id_mesa).filter_by(id_reserva=reserva.id)
    ]
    return ids or [reserva.id_mesa]


def cruces(db, ids, inicio, fin, excluir=None):
    consulta = db.query(Reservas).filter(
        or_(
            Reservas.id_mesa.in_(ids),
            Reservas.id.in_(
                db.query(ReservaMesas.id_reserva).filter(ReservaMesas.id_mesa.in_(ids))
            ),
        ),
        Reservas.estado == "Confirmada",
        Reservas.inicio < fin,
        Reservas.fin > inicio,
    )
    if excluir:
        consulta = consulta.filter(Reservas.id != excluir)
    return consulta.first()


def visitas(db, sucursal):
    return (
        db.query(OcupacionMesas.id_mesa, OcupacionesSalon)
        .join(OcupacionesSalon, OcupacionesSalon.id == OcupacionMesas.id_ocupacion)
        .filter(
            OcupacionesSalon.id_sucursal == sucursal, OcupacionesSalon.salida.is_(None)
        )
        .all()
    )


def validar_reserva(db, mesas, inicio, fin, personas, excluir=None, publica=False):
    ids = [m.id for m in mesas]
    exigir(
        all(m.estado_salon == "Libre" for m in mesas),
        "Una mesa esta pendiente de limpieza o fuera de servicio",
        409,
    )
    exigir(
        not publica or all(m.publica for m in mesas),
        "Esta mesa no admite reservas publicas",
        404,
    )
    exigir(
        all(m.capacidad for m in mesas) and personas <= sum(m.capacidad for m in mesas),
        (
            "Configura la capacidad de todas las mesas del grupo antes de reservar"
            if any(m.capacidad is None for m in mesas)
            else "La cantidad de personas supera la capacidad del grupo"
        ),
    )
    cfg = configuracion(db, mesas[0].id_sucursal)
    exigir(
        not cruces(db, ids, inicio, fin + timedelta(minutes=cfg.limpieza), excluir),
        "La mesa tiene otra reserva o necesita tiempo de limpieza",
        409,
    )
    # Tambien protejo el margen de limpieza de las reservas anteriores.
    exigir(
        not cruces(db, ids, inicio - timedelta(minutes=cfg.limpieza), fin, excluir),
        "El horario no deja tiempo de limpieza entre reservas",
        409,
    )
    for mid, visita in visitas(db, mesas[0].id_sucursal):
        if mid in ids:
            exigir(
                visita.fin_estimado > ahora(),
                "La estancia supero su prevision; confirma la salida con el personal antes de reservar",
                409,
            )
            limite = max(
                visita.fin_estimado + timedelta(minutes=cfg.limpieza),
                ahora() + timedelta(minutes=cfg.limpieza),
            )
            exigir(inicio >= limite, "La mesa sigue ocupada en ese horario", 409)


def rango_local(db, sucursal, fecha):
    local = db.get(Sucursales, sucursal)
    negocio = db.get(Empresas, local.id_empresa)
    zona = ZoneInfo(negocio.zona_horaria)
    inicio = (
        datetime.combine(fecha, time.min, zona)
        .astimezone(timezone.utc)
        .replace(tzinfo=None)
    )
    fin = (
        datetime.combine(fecha + timedelta(days=1), time.min, zona)
        .astimezone(timezone.utc)
        .replace(tzinfo=None)
    )
    return inicio, fin, negocio, zona


def plano(
    db,
    contexto,
    fecha,
    minuto=None,
    minutos=None,
    personas=1,
    publico=False,
    ajuste_exacto=False,
):
    sucursal = contexto["id_sucursal"]
    local = db.get(Sucursales, sucursal)
    negocio_efectivo = db.get(Empresas, contexto["id_empresa"])
    exigir(
        local
        and local.id_empresa == contexto["id_empresa"]
        and modulos_efectivos(negocio_efectivo, local)["mesas"]
        and mesas_habilitadas(db, sucursal),
        "Las mesas estan deshabilitadas",
        403,
    )
    cfg = configuracion(db, sucursal)
    inicio_dia, fin_dia, negocio, zona = rango_local(db, sucursal, fecha)
    hoy = datetime.now(zona).date()
    exigir(
        abs((fecha - hoy).days) <= (90 if publico else 366),
        "Selecciona una fecha dentro del horizonte permitido",
    )
    minutos = minutos or cfg.duracion
    minuto = (
        minuto
        if minuto is not None
        else datetime.now(zona).hour * 60 + datetime.now(zona).minute
    )

    # Construyo horas locales antes de convertir; no asumo dias de 24 h con horario de verano.
    def instante(valor):
        return (
            (datetime.combine(fecha, time.min) + timedelta(minutes=valor))
            .replace(tzinfo=zona)
            .astimezone(timezone.utc)
            .replace(tzinfo=None)
        )

    consulta_inicio, consulta_fin = instante(minuto), instante(minuto + minutos)
    apertura, cierre = instante(cfg.apertura), instante(cfg.cierre)
    mesas = (
        db.query(Mesas)
        .filter_by(id_sucursal=sucursal, activo=True)
        .order_by(Mesas.id)
        .all()
    )
    if publico:
        grupos_privados = {m.grupo for m in mesas if m.grupo and not m.publica}
        mesas = [m for m in mesas if m.publica and m.grupo not in grupos_privados]
    reservas = (
        db.query(Reservas)
        .filter(
            Reservas.id_sucursal == sucursal,
            Reservas.id_empresa == negocio.id,
            Reservas.estado == "Confirmada",
            Reservas.inicio < fin_dia,
            Reservas.fin > inicio_dia - timedelta(minutes=cfg.limpieza),
        )
        .all()
    )
    # La aritmetica temporal se hace en Python para funcionar igual en PostgreSQL y SQLite.
    miembros = defaultdict(list)
    if reservas:
        for rid, mid in db.query(ReservaMesas.id_reserva, ReservaMesas.id_mesa).filter(
            ReservaMesas.id_reserva.in_([r.id for r in reservas])
        ):
            miembros[rid].append(mid)
    bloqueos = defaultdict(list)
    for r in reservas:
        for mid in miembros[r.id] or [r.id_mesa]:
            bloqueos[mid].append(
                {
                    "inicio": r.inicio,
                    "fin": r.fin + timedelta(minutes=cfg.limpieza),
                    "tipo": "Reserva",
                    "id_reserva": r.id,
                    "fin_reserva": r.fin,
                    **(
                        {}
                        if publico
                        else {"cliente": r.cliente, "personas": r.personas}
                    ),
                }
            )
    ocupadas = {}
    for mid, v in visitas(db, sucursal):
        ocupadas[mid] = v
        bloqueos[mid].append(
            {
                "inicio": v.inicio,
                "fin": (
                    fin_dia
                    if v.fin_estimado <= ahora()
                    else max(
                        v.fin_estimado + timedelta(minutes=cfg.limpieza),
                        ahora() + timedelta(minutes=cfg.limpieza),
                    )
                ),
                "tipo": "Ocupacion",
                "estimado": True,
            }
        )
    resultados = []
    for i, m in enumerate(mesas):
        pares = [x for x in mesas if m.grupo and x.grupo == m.grupo] or [m]
        ids = [x.id for x in pares]
        intervalos = sorted(
            [b for mid in ids for b in bloqueos[mid]], key=lambda b: b["inicio"]
        )
        intervalos = list(
            {
                (b["tipo"], b.get("id_reserva"), b["inicio"], b["fin"]): b
                for b in intervalos
            }.values()
        )
        libres = []
        cursor = max(apertura, ahora()) if fecha == hoy else apertura
        for b in intervalos:
            if b["inicio"] > cursor:
                libres.append({"inicio": cursor, "fin": min(b["inicio"], cierre)})
            cursor = max(cursor, b["fin"])
        if cursor < cierre:
            libres.append({"inicio": cursor, "fin": cierre})
        libres = [v for v in libres if v["fin"] > v["inicio"] and v["inicio"] < cierre]
        visita = next((ocupadas[mid] for mid in ids if mid in ocupadas), None)
        fisico = next(
            (x.estado_salon for x in pares if x.estado_salon != "Libre"), "Libre"
        )
        conflicto = any(
            b["inicio"] < consulta_fin + timedelta(minutes=cfg.limpieza)
            and b["fin"] > consulta_inicio
            for b in intervalos
        )
        capacidad_definida = all(x.capacidad is not None for x in pares)
        capacidad = sum(x.capacidad or 0 for x in pares) if capacidad_definida else None
        disponible = (
            not conflicto
            and fisico == "Libre"
            and (
                capacidad_definida
                and capacidad >= personas
                and (not ajuste_exacto or capacidad == personas)
            )
            and consulta_inicio >= apertura
            and consulta_fin + timedelta(minutes=cfg.limpieza) <= cierre
            and (not publico or consulta_inicio > ahora())
        )
        estado = (
            "FueraServicio"
            if fisico == "FueraServicio"
            else (
                "Limpieza"
                if fisico == "Limpieza"
                else (
                    "Ocupada"
                    if visita
                    and visita.inicio < consulta_fin
                    and (
                        visita.fin_estimado <= ahora()
                        or max(visita.fin_estimado, ahora()) >= consulta_inicio
                    )
                    else "Reservada" if conflicto else "Libre"
                )
            )
        )
        if fisico != "Libre":
            libres = []
        resultados.append(
            {
                "id": m.id,
                "nombre": m.nombre,
                "capacidad": m.capacidad,
                "capacidad_grupo": capacidad,
                "grupo": m.grupo,
                "zona": m.zona,
                "forma": m.forma,
                "x": m.plano_x if m.plano_x is not None else (i % 5) * 210 + 30,
                "y": m.plano_y if m.plano_y is not None else (i // 5) * 160 + 30,
                "estado": estado,
                "estado_actual": "Ocupada" if visita else fisico,
                "disponible": disponible,
                "publica": m.publica,
                "intervalos": intervalos,
                "libres": libres,
                "ocupacion": (
                    None
                    if publico or not visita
                    else {
                        "id": visita.id,
                        "inicio": visita.inicio,
                        "fin_estimado": visita.fin_estimado,
                        "id_reserva": visita.id_reserva,
                    }
                ),
                "salida_estimada": visita.fin_estimado if visita else None,
            }
        )
    return {
        "fecha": fecha,
        "zona_horaria": negocio.zona_horaria,
        "negocio": negocio.nombre,
        "sucursal": db.get(Sucursales, sucursal).nombre,
        "apertura": cfg.apertura,
        "cierre": cfg.cierre,
        "duracion": cfg.duracion,
        "limpieza": cfg.limpieza,
        "minuto": minuto,
        "inicio": consulta_inicio,
        "fin": consulta_fin,
        "reservas_habilitadas": bool(ReservaRepository.habilitado(db, sucursal)),
        "mesas": resultados,
        "actualizado": ahora(),
    }


def guardar_plano(db, contexto, datos):
    bloquear(db, contexto)
    ids = [m.id for m in datos.mesas]
    exigir(len(ids) == len(set(ids)), "No repitas mesas en el plano")
    mesas = (
        db.query(Mesas)
        .filter(
            Mesas.id_sucursal == contexto["id_sucursal"],
            Mesas.id.in_(ids),
            Mesas.activo.is_(True),
        )
        .all()
    )
    exigir(len(mesas) == len(ids), "Una mesa no pertenece a esta sucursal", 404)
    cambios = {m.id: m for m in datos.mesas}
    for mesa in mesas:
        dato = cambios[mesa.id]
        if dato.grupo != mesa.grupo:
            nombres = [g for g in (mesa.grupo, dato.grupo) if g]
            afectadas = (
                db.query(Mesas)
                .filter(
                    Mesas.id_sucursal == contexto["id_sucursal"],
                    or_(Mesas.id == mesa.id, Mesas.grupo.in_(nombres)),
                )
                .all()
            )
            for afectada in afectadas:
                proteger_mesa(db, afectada)
        if dato.capacidad != mesa.capacidad:
            proteger_capacidad(db, mesa, dato.capacidad)
        mesa.plano_x = dato.x
        mesa.plano_y = dato.y
        for campo in ("zona", "forma", "capacidad", "grupo", "publica"):
            setattr(mesa, campo, getattr(dato, campo))
    evento(
        db,
        contexto,
        "Plano actualizado",
        f"{len(mesas)} mesas; posiciones, zonas y configuracion",
    )
    db.commit()
    return {"guardado": True}


def cambiar_estado(db, contexto, id, datos):
    bloquear(db, contexto)
    mesas = grupo(db, contexto["id_sucursal"], id)
    ids = [m.id for m in mesas]
    exigir(
        not any(mid in ids for mid, v in visitas(db, contexto["id_sucursal"])),
        "Registra primero la salida del grupo",
        409,
    )
    for m in mesas:
        m.estado_salon = datos.estado
    evento(db, contexto, "Estado de mesa", f"{datos.estado}: {datos.motivo}", id)
    db.commit()
    return {"estado": datos.estado}


def entrada(db, contexto, datos, confirmar=True):
    bloquear(db, contexto)
    mesas = grupo(db, contexto["id_sucursal"], datos.id_mesa)
    ids = [m.id for m in mesas]
    exigir(
        all(m.estado_salon == "Libre" for m in mesas),
        "La mesa necesita limpieza o esta fuera de servicio",
        409,
    )
    exigir(
        not any(mid in ids for mid, v in visitas(db, contexto["id_sucursal"])),
        "La mesa ya esta ocupada",
        409,
    )
    exigir(
        any(m.capacidad is None for m in mesas)
        or datos.personas <= sum(m.capacidad or 0 for m in mesas),
        "Supera la capacidad de la mesa o grupo",
    )
    reserva = None
    fin = ahora() + timedelta(minutes=datos.minutos)
    if datos.id_reserva:
        reserva = (
            db.query(Reservas)
            .filter_by(
                id=datos.id_reserva,
                id_empresa=contexto["id_empresa"],
                id_sucursal=contexto["id_sucursal"],
            )
            .first()
        )
        exigir(
            reserva and reserva.estado == "Confirmada",
            "La reserva no esta confirmada",
            409,
        )
        exigir(
            set(miembros_reserva(db, reserva)) == set(ids),
            "La reserva pertenece a otra mesa o agrupacion",
            409,
        )
        exigir(
            reserva.inicio - timedelta(minutes=15) <= ahora() < reserva.fin,
            "La llegada debe estar dentro del horario de la reserva (hasta 15 min antes)",
            409,
        )
        fin = reserva.fin
        datos.personas = reserva.personas
    cfg = configuracion(db, contexto["id_sucursal"])
    exigir(
        not cruces(
            db,
            ids,
            ahora() - timedelta(minutes=cfg.limpieza),
            fin + timedelta(minutes=cfg.limpieza),
            datos.id_reserva,
        ),
        "La estancia se cruza con una reserva; ajusta la duracion",
        409,
    )
    nueva = OcupacionesSalon(
        id_sucursal=contexto["id_sucursal"],
        id_reserva=datos.id_reserva,
        id_usuario=contexto["usuario"].id,
        inicio=ahora(),
        fin_estimado=fin,
        personas=datos.personas,
    )
    db.add(nueva)
    db.flush()
    db.add_all([OcupacionMesas(id_ocupacion=nueva.id, id_mesa=m.id) for m in mesas])
    if reserva:
        reserva.estado = "Atendida"
    if datos.id_espera:
        espera = (
            db.query(ListaEspera)
            .filter_by(id=datos.id_espera, id_sucursal=contexto["id_sucursal"])
            .first()
        )
        exigir(
            espera and espera.estado == "Esperando",
            "La persona ya no esta en espera",
            409,
        )
        exigir(
            espera.personas == datos.personas,
            "La cantidad de personas no coincide con la lista de espera",
        )
        espera.estado = "Sentada"
        espera.id_ocupacion = nueva.id
    evento(
        db,
        contexto,
        "Llegada registrada",
        f"Visita {nueva.id}; mesas {ids}; salida estimada {fin.isoformat()}",
        datos.id_mesa,
        datos.id_reserva,
    )
    if confirmar:
        db.commit()
    return {
        "id": nueva.id,
        "id_mesa": datos.id_mesa,
        "fin_estimado": fin,
        "id_reserva": datos.id_reserva,
    }


def salida(db, contexto, id):
    bloquear(db, contexto)
    visita = (
        db.query(OcupacionesSalon)
        .filter_by(id=id, id_sucursal=contexto["id_sucursal"])
        .first()
    )
    exigir(visita, "No se encontro la visita", 404)
    exigir(visita.salida is None, "La salida ya fue registrada", 409)
    exigir(
        not db.query(Pedidos.id)
        .filter(
            Pedidos.id_ocupacion == id,
            Pedidos.estado != "Cancelado",
            Pedidos.fecha_pago.is_(None),
        )
        .first(),
        "Cobra o cancela los pedidos pendientes antes de cerrar la visita",
        409,
    )
    visita.salida = ahora()
    ids = [m for (m,) in db.query(OcupacionMesas.id_mesa).filter_by(id_ocupacion=id)]
    for mesa in db.query(Mesas).filter(
        Mesas.id.in_(ids), Mesas.id_sucursal == contexto["id_sucursal"]
    ):
        mesa.estado_salon = "Limpieza"
    evento(
        db,
        contexto,
        "Salida registrada",
        f"Visita {id}; mesas {ids}; pendientes de limpieza",
        reserva=visita.id_reserva,
    )
    db.commit()
    return {"estado": "Limpieza"}


def contexto_publico(db, codigo, bloqueo=False):
    cfg = db.query(ConfiguracionSalon).filter_by(codigo=codigo, publica=True).first()
    exigir(cfg, "No se encontro este enlace de reservas", 404)
    local = db.get(Sucursales, cfg.id_sucursal)
    exigir(local and local.activo, "Este local no admite reservas", 404)
    negocio = db.get(Empresas, local.id_empresa)
    modulos = modulos_efectivos(negocio, local)
    exigir(
        modulos["mesas"]
        and modulos["reservas"]
        and ReservaRepository.habilitado(db, local.id),
        "Las reservas publicas no estan disponibles",
        404,
    )
    ctx = {"id_empresa": negocio.id, "id_sucursal": local.id, "usuario": None}
    if bloqueo:
        bloquear(db, ctx)
        db.refresh(cfg)
        exigir(cfg.publica, "Las reservas publicas estan desactivadas", 404)
    return ctx, cfg


def reservar_publico(db, codigo, datos):
    ctx, cfg = contexto_publico(db, codigo, True)
    fin = datos.inicio + timedelta(minutes=cfg.duracion)
    existente = db.query(Reservas).filter_by(clave_publica=str(datos.clave)).first()
    if existente:
        exigir(
            existente.id_sucursal == ctx["id_sucursal"]
            and existente.id_mesa == datos.id_mesa
            and existente.inicio == datos.inicio
            and existente.cliente == datos.cliente
            and existente.telefono == datos.telefono
            and existente.personas == datos.personas,
            "La solicitud ya fue utilizada con otros datos",
            409,
        )
        return {
            "referencia": existente.referencia,
            "inicio": existente.inicio,
            "fin": existente.fin,
            "estado": existente.estado,
        }
    exigir(
        ahora() + timedelta(minutes=15) <= datos.inicio <= ahora() + timedelta(days=90),
        "Reserva con al menos 15 minutos de anticipacion y hasta 90 dias",
    )
    mesas = grupo(db, ctx["id_sucursal"], datos.id_mesa)
    validar_reserva(db, mesas, datos.inicio, fin, datos.personas, publica=True)
    _, _, negocio, zona = rango_local(
        db,
        ctx["id_sucursal"],
        datos.inicio.replace(tzinfo=timezone.utc)
        .astimezone(ZoneInfo(db.get(Empresas, ctx["id_empresa"]).zona_horaria))
        .date(),
    )
    a = datos.inicio.replace(tzinfo=timezone.utc).astimezone(zona)
    b = (
        (fin + timedelta(minutes=cfg.limpieza))
        .replace(tzinfo=timezone.utc)
        .astimezone(zona)
    )
    exigir(
        a.date() == b.date()
        and a.hour * 60 + a.minute >= cfg.apertura
        and b.hour * 60 + b.minute <= cfg.cierre,
        "El horario esta fuera de la apertura del local",
    )
    # La reserva publica no suplanta a un empleado; el autor queda vacio.
    reserva = Reservas(
        id_empresa=ctx["id_empresa"],
        id_sucursal=ctx["id_sucursal"],
        id_mesa=datos.id_mesa,
        id_usuario=None,
        cliente=datos.cliente,
        telefono=datos.telefono,
        personas=datos.personas,
        inicio=datos.inicio,
        fin=fin,
        estado="Confirmada",
        origen="Publica",
        clave_publica=str(datos.clave),
        referencia=token_urlsafe(16),
    )
    db.add(reserva)
    db.flush()
    db.add_all([ReservaMesas(id_reserva=reserva.id, id_mesa=m.id) for m in mesas])
    evento(
        db,
        ctx,
        "Reserva publica creada",
        f"Mesas {[m.id for m in mesas]}; {datos.inicio.isoformat()} - {fin.isoformat()}",
        datos.id_mesa,
        reserva.id,
    )
    resultado = {
        "referencia": reserva.referencia,
        "inicio": reserva.inicio,
        "fin": reserva.fin,
        "estado": reserva.estado,
    }
    db.commit()
    return resultado
