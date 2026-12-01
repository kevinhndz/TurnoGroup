from pydantic import BaseModel, ConfigDict, Field


class RespuestaEncuestaCliente(BaseModel):
    calificacion: int = Field(ge=1, le=5)
    motivos: list[str] = Field(default_factory=list, max_length=4)
    comentario: str = Field(default="", max_length=500)

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
