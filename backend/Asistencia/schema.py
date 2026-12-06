from datetime import time

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Politica(BaseModel):
    pausas: dict[str, int | None]
    model_config = ConfigDict(extra="forbid")

    @field_validator("pausas")
    @classmethod
    def pausas_validas(cls, valor):
        if len(valor) > 12 or any(
            not nombre.strip()
            or len(nombre) > 40
            or nombre in ("Entrada", "Salida", "En linea")
            or (minutos is not None and (minutos < 1 or minutos > 720))
            for nombre, minutos in valor.items()
        ):
            raise ValueError(
                "Configura hasta 12 pausas de 1 a 720 minutos o sin limite, con nombres distintos"
            )
        return valor


class Tramo(BaseModel):
    inicio: time
    fin: time
    model_config = ConfigDict(extra="forbid")

    @field_validator("inicio", "fin")
    @classmethod
    def minutos(cls, valor):
        if valor.second or valor.microsecond or valor.tzinfo:
            raise ValueError("Usa horas locales con precisión de minutos")
        return valor


class Horario(BaseModel):
    id_sucursal: int = Field(gt=0)
    dias: dict[int, Tramo]
    model_config = ConfigDict(extra="forbid")

    @field_validator("dias")
    @classmethod
    def dias_validos(cls, valor):
        if any(
            dia < 0 or dia > 6 or tramo.inicio == tramo.fin
            for dia, tramo in valor.items()
        ):
            raise ValueError(
                "Los dias deben estar entre lunes y domingo y tener inicio y fin distintos"
            )
        return valor


class Cambio(BaseModel):
    estado: str = Field(min_length=1, max_length=40)
    model_config = ConfigDict(extra="forbid")
