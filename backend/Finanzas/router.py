from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from backend.Finanzas.service import FinanzasService as service
from backend.Finanzas.repository import FinanzasRepository as repo
from backend.Finanzas.informe import crear_informe
from backend.Empresas.tabla import Empresas
from database.almacen import abrir_puerta_bd
from utils.autorizacion import obtener_contexto

router = APIRouter(prefix="/finanzas", tags=["Finanzas"])


@router.get("/dashboard")
def dashboard(
    periodo: Literal["dia", "semana", "mes", "anio"] = "mes",
    anio: int | None = Query(None, ge=2000, le=2100),
    solo_sucursal: bool = True,
    desde: date | None = None,
    hasta: date | None = None,
    contexto=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    return service.dashboard_service(
        db, contexto, periodo, anio, solo_sucursal, desde, hasta
    )


@router.get("/ventas")
def ventas(
    desde: date,
    hasta: date,
    periodo: Literal["dia", "semana", "mes", "anio"] = "dia",
    solo_sucursal: bool = True,
    contexto=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    return service.resumen_service(db, contexto, desde, hasta, periodo, solo_sucursal)


@router.get("/informe.pdf")
def informe_pdf(
    desde: date,
    hasta: date,
    solo_sucursal: bool = True,
    contexto=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    datos = service.dashboard_service(
        db, contexto, "dia", None, solo_sucursal, desde, hasta
    )
    negocio = db.get(Empresas, contexto["id_empresa"])
    sucursales = {s.id: s for s in repo.sucursales(db, contexto["id_empresa"])}
    buffer = crear_informe(
        datos,
        negocio,
        sucursales,
        contexto["usuario"],
        solo_sucursal,
        contexto["id_sucursal"],
    )
    nombre = f"finanzas-{desde.isoformat()}-{hasta.isoformat()}.pdf"
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )
