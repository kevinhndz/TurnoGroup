from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.Asistencia import service
from backend.Asistencia.schema import Cambio, Horario, Politica
from database.almacen import abrir_puerta_bd
from utils.autorizacion import obtener_contexto

router = APIRouter(prefix="/asistencia", tags=["Asistencia"])


@router.get("/politica")
def politica(ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)):
    return service.obtener_politica(db, ctx)


@router.put("/politica")
def guardar_politica(
    datos: Politica,
    ctx=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    return service.guardar_politica(db, ctx, datos)


@router.get("/horarios")
def horarios(ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)):
    return service.obtener_horarios(db, ctx)


@router.put("/horarios/{id_vinculo}")
def guardar_horario(
    id_vinculo: int,
    datos: Horario,
    ctx=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    return service.guardar_horario(db, ctx, id_vinculo, datos)


@router.get("/mi-estado")
def mi_estado(ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)):
    return service.mi_estado(db, ctx)


@router.post("/mi-estado")
def cambiar_estado(
    datos: Cambio, ctx=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)
):
    return service.cambiar_estado(db, ctx, datos)


@router.get("/panel")
def panel(
    desde: date | None = None,
    hasta: date | None = None,
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(10, ge=1, le=50),
    empleado: int | None = Query(None, gt=0),
    estado: str | None = Query(None, max_length=40),
    ctx=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    return service.panel(db, ctx, desde, hasta, pagina, por_pagina, empleado, estado)


@router.post("/empleados/{id_vinculo}/estado")
def cambiar_estado_empleado(
    id_vinculo: int,
    datos: Cambio,
    ctx=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    return service.cambiar_estado(db, ctx, datos, id_vinculo)
