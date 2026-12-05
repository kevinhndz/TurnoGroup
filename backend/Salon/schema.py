from datetime import datetime, timezone
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field, field_validator


class Datos(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Configuracion(Datos):
    publica: bool = False
    apertura: int = Field(default=600, ge=0, le=1439)
    cierre: int = Field(default=1320, ge=1, le=1440)
    duracion: int = Field(default=90, ge=15, le=480)
    limpieza: int = Field(default=15, ge=0, le=120)


class MesaPlano(Datos):
    id: int = Field(gt=0)
    x: int = Field(ge=0, le=4000)
    y: int = Field(ge=0, le=7000)
    zona: str = Field(default="Salon", min_length=1, max_length=60)
    forma: Literal["redonda", "cuadrada", "larga"] = "cuadrada"
    capacidad: int | None = Field(default=None, ge=1, le=1000)
    grupo: str | None = Field(default=None, max_length=60)
    publica: bool = False


class Plano(Datos):
    mesas: list[MesaPlano] = Field(min_length=1, max_length=200)


class EstadoMesa(Datos):
    estado: Literal["Libre", "Limpieza", "FueraServicio"]
    motivo: str = Field(min_length=3, max_length=300)


class Entrada(Datos):
    id_mesa: int = Field(gt=0)
    personas: int = Field(ge=1, le=1000)
    minutos: int = Field(default=90, ge=15, le=480)
    id_reserva: int | None = Field(default=None, gt=0)
    id_espera: int | None = Field(default=None, gt=0)


class Espera(Datos):
    cliente: str = Field(min_length=1, max_length=100)
    telefono: str | None = Field(default=None, max_length=30)
    personas: int = Field(ge=1, le=1000)


class ReservaPublica(Espera):
    id_mesa: int = Field(gt=0)
    inicio: datetime
    clave: UUID

    @field_validator("inicio")
    @classmethod
    def fecha(cls, v):
        if v.tzinfo is None:
            raise ValueError("Indica la zona horaria")
        return v.astimezone(timezone.utc).replace(tzinfo=None)
