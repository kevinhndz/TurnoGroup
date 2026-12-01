from datetime import date

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from backend.Encuestas.schema import RespuestaEncuestaCliente
from backend.Encuestas.service import EncuestaService
from database.almacen import abrir_puerta_bd
from utils.autorizacion import obtener_contexto
from core.exceptions import SolicitudError
from backend.Sucursales.repository import SucursalRespository

router = APIRouter(prefix="/encuestas", tags=["Encuestas"])


@router.get("/invitacion/{token}")
def ver_invitacion(
    token: str = Path(min_length=20, max_length=128),
    db: Session = Depends(abrir_puerta_bd),
):
    return EncuestaService.ver_invitacion(db, token)


@router.post("/invitacion/{token}")
def responder(
    datos: RespuestaEncuestaCliente,
    token: str = Path(min_length=20, max_length=128),
    db: Session = Depends(abrir_puerta_bd),
):
    return EncuestaService.responder(db, token, datos)


@router.get("/")
def listar(
    sucursal: int | None = Query(None, gt=0),
    calificacion: int | None = Query(None, ge=1, le=5),
    desde: date | None = None,
    hasta: date | None = None,
    pagina_actual: int = Query(1, ge=1),
    limite: int = Query(20, ge=1, le=100),
    contexto=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    if desde and hasta and hasta < desde:
        raise SolicitudError(422, "La fecha final debe ser posterior a la inicial")
    if sucursal:
        if not SucursalRespository.buscar_sucursal_por_id(
            db, sucursal, contexto["id_empresa"]
        ):
            raise SolicitudError(404, "No se encontro la sucursal")
    return EncuestaService.listar(
        db,
        contexto["id_empresa"],
        sucursal,
        calificacion,
        desde,
        hasta,
        pagina_actual,
        limite,
    )
