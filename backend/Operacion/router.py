from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, StrictBool
from sqlalchemy.orm import Session

from backend.Empresas.tabla import Empresas
from backend.Sucursales.tabla import Sucursales
from core.capacidades import Modulo, modulos_efectivos
from core.operaciones import exigir
from database.almacen import abrir_puerta_bd
from utils.autorizacion import obtener_contexto

router = APIRouter(prefix="/operacion", tags=["Operacion"])


class ConfiguracionEmpresa(BaseModel):
    modulos: dict[Modulo, StrictBool]
    model_config = ConfigDict(extra="forbid")


class ConfiguracionSucursal(ConfiguracionEmpresa):
    venta_rapida: bool


def registros(db, contexto):
    empresa = db.get(Empresas, contexto["id_empresa"])
    sucursal = (
        db.query(Sucursales)
        .filter_by(
            id=contexto["id_sucursal"], id_empresa=contexto["id_empresa"], activo=True
        )
        .first()
    )
    return empresa, sucursal


@router.get("/actual")
def actual(contexto=Depends(obtener_contexto), db: Session = Depends(abrir_puerta_bd)):
    empresa, sucursal = registros(db, contexto)
    return {
        "empresa": empresa.modulos or {},
        "sucursal": sucursal.modulos or {} if sucursal else {},
        "efectivos": modulos_efectivos(empresa, sucursal),
        "venta_rapida": bool(sucursal and sucursal.venta_rapida),
    }


@router.patch("/empresa")
def editar_empresa(
    datos: ConfiguracionEmpresa,
    contexto=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    empresa, _ = registros(db, contexto)
    exigir(
        contexto["rol"] == "Gerente", "Solo el gerente puede configurar modulos", 403
    )
    try:
        empresa.modulos = {**(empresa.modulos or {}), **datos.modulos}
        db.commit()
        return {"modulos": empresa.modulos}
    except Exception:
        db.rollback()
        raise


@router.patch("/sucursal")
def editar_sucursal(
    datos: ConfiguracionSucursal,
    contexto=Depends(obtener_contexto),
    db: Session = Depends(abrir_puerta_bd),
):
    _, sucursal = registros(db, contexto)
    exigir(
        contexto["rol"] == "Gerente", "Solo el gerente puede configurar modulos", 403
    )
    exigir(sucursal is not None, "Selecciona una sucursal autorizada", 403)
    try:
        sucursal.modulos = {**(sucursal.modulos or {}), **datos.modulos}
        sucursal.venta_rapida = datos.venta_rapida
        db.commit()
        return {"modulos": sucursal.modulos, "venta_rapida": sucursal.venta_rapida}
    except Exception:
        db.rollback()
        raise
