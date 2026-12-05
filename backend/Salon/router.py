from datetime import date, datetime, timedelta
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session
from backend.Salon import service as s
from backend.Salon.schema import (
    Configuracion,
    Plano,
    EstadoMesa,
    Entrada,
    Espera,
    ReservaPublica,
)
from backend.Salon.tabla import EventosSalon, ListaEspera
from backend.Empresas.tabla import Empresas
from core.operaciones import ahora, exigir
from database.almacen import abrir_puerta_bd
from utils.autorizacion import obtener_contexto
from utils.rate_limiting import limitar_por_ip
from zoneinfo import ZoneInfo

router = APIRouter(tags=["Salon"])


@router.get("/salon/plano")
def plano(
    fecha: date | None = None,
    minuto: int | None = Query(None, ge=0, le=1439),
    minutos: int | None = Query(None, ge=15, le=480),
    personas: int = Query(1, ge=1, le=1000),
    ajuste_exacto: bool = False,
    ctx=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    zona = ZoneInfo(db.get(Empresas, ctx["id_empresa"]).zona_horaria)
    return s.plano(
        db,
        ctx,
        fecha or datetime.now(zona).date(),
        minuto,
        minutos,
        personas,
        ajuste_exacto=ajuste_exacto,
    )


@router.get("/salon/configuracion")
def configuracion(
    ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)
):
    c = s.configuracion(db, ctx["id_sucursal"])
    return {
        "publica": c.publica,
        "codigo": c.codigo if c.publica else None,
        "apertura": c.apertura,
        "cierre": c.cierre,
        "duracion": c.duracion,
        "limpieza": c.limpieza,
    }


@router.patch("/salon/configuracion")
def configurar(
    datos: Configuracion,
    ctx=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    s.bloquear(db, ctx)
    exigir(
        datos.cierre > datos.apertura
        and datos.duracion + datos.limpieza <= datos.cierre - datos.apertura,
        "El horario debe permitir al menos una estancia y su limpieza",
    )
    if datos.publica:
        exigir(
            s.ReservaRepository.habilitado(db, ctx["id_sucursal"]),
            "Activa las reservas antes de compartir el enlace",
            403,
        )
        exigir(
            s.modulos_efectivos(
                db.get(Empresas, ctx["id_empresa"]),
                db.get(s.Sucursales, ctx["id_sucursal"]),
            )["reservas"],
            "Las reservas estan deshabilitadas",
            403,
        )
    c = s.configuracion(db, ctx["id_sucursal"])
    for k, v in datos.model_dump().items():
        setattr(c, k, v)
    db.add(c)
    s.evento(db, ctx, "Configuracion de salon", str(datos.model_dump()))
    db.commit()
    return {"guardado": True, "codigo": c.codigo if c.publica else None}


@router.patch("/salon/plano")
def guardar(
    datos: Plano, ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)
):
    return s.guardar_plano(db, ctx, datos)


@router.post("/salon/mesas/{id}/estado")
def estado(
    id: int,
    datos: EstadoMesa,
    ctx=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    return s.cambiar_estado(db, ctx, id, datos)


@router.post("/salon/llegadas", status_code=201)
def llegada(
    datos: Entrada,
    ctx=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    return s.entrada(db, ctx, datos)


@router.post("/salon/visitas/{id}/salida")
def salida(
    id: int, ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)
):
    return s.salida(db, ctx, id)


@router.get("/salon/historial")
def historial(
    id_reserva: int | None = None,
    pagina: int = Query(1, ge=1),
    ctx=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    q = db.query(EventosSalon).filter_by(id_sucursal=ctx["id_sucursal"])
    if id_reserva:
        q = q.filter_by(id_reserva=id_reserva)
    return {
        "data": [
            {
                "id": r.id,
                "fecha": r.fecha,
                "accion": r.accion,
                "detalle": r.detalle,
                "id_usuario": r.id_usuario,
                "id_reserva": r.id_reserva,
                "id_mesa": r.id_mesa,
            }
            for r in q.order_by(EventosSalon.id.desc())
            .offset((pagina - 1) * 30)
            .limit(30)
        ]
    }


@router.get("/salon/espera")
def espera(ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)):
    return {
        "data": [
            {
                "id": r.id,
                "cliente": r.cliente,
                "telefono": r.telefono,
                "personas": r.personas,
                "fecha": r.fecha,
                "estado": r.estado,
            }
            for r in db.query(ListaEspera)
            .filter_by(id_sucursal=ctx["id_sucursal"], estado="Esperando")
            .order_by(ListaEspera.id)
            .limit(100)
        ]
    }


@router.post("/salon/espera", status_code=201)
def anotar(
    datos: Espera, ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)
):
    s.bloquear(db, ctx)
    r = ListaEspera(
        id_sucursal=ctx["id_sucursal"],
        fecha=ahora(),
        estado="Esperando",
        **datos.model_dump(),
    )
    db.add(r)
    db.flush()
    s.evento(db, ctx, "Lista de espera", f"Ingreso {r.id}; {r.personas} personas")
    db.commit()
    return {"id": r.id}


@router.post("/salon/espera/{id}/cancelar")
def cancelar_espera(
    id: int, ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)
):
    s.bloquear(db, ctx)
    r = db.query(ListaEspera).filter_by(id=id, id_sucursal=ctx["id_sucursal"]).first()
    exigir(r, "No se encontro la entrada", 404)
    exigir(r.estado == "Esperando", "La entrada ya fue atendida", 409)
    r.estado = "Cancelada"
    s.evento(db, ctx, "Espera cancelada", f"Entrada {id}")
    db.commit()
    return {"estado": r.estado}


@router.get("/reservas-publicas/{codigo}")
def publico(
    codigo: str,
    request: Request,
    fecha: date | None = None,
    minuto: int = Query(720, ge=0, le=1439),
    personas: int = Query(2, ge=1, le=1000),
    db: Session = Depends(abrir_puerta_bd),
):
    limitar_por_ip(request, "salon_publico_lectura", 60, 60)
    ctx, cfg = s.contexto_publico(db, codigo)
    zona = ZoneInfo(db.get(Empresas, ctx["id_empresa"]).zona_horaria)
    return s.plano(
        db,
        ctx,
        fecha or datetime.now(zona).date(),
        minuto,
        cfg.duracion,
        personas,
        True,
    )


@router.post("/reservas-publicas/{codigo}", status_code=201)
def reservar(
    codigo: str,
    datos: ReservaPublica,
    request: Request,
    db: Session = Depends(abrir_puerta_bd),
):
    limitar_por_ip(request, "salon_publico_reserva", 5, 300)
    return s.reservar_publico(db, codigo, datos)
