from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr

from backend.Usuarios.schema import NuevoUsuarioRespuesta


class Revisar_Json_Iniciar_Sesion(BaseModel):
    reactivar: bool = False
    codigo_recuperacion_mfa: SecretStr | None = Field(
        default=None, min_length=24, max_length=24
    )
    codigo_mfa: SecretStr | None = Field(default=None, max_length=6)
    correo: EmailStr
    clave: SecretStr = Field(min_length=1, max_length=128)

    model_config = ConfigDict(extra="forbid")


class Revisar_Json_Google(BaseModel):
    credential: str = Field(min_length=100, max_length=4096)

    model_config = ConfigDict(extra="forbid")


class RespuestaSesion(BaseModel):
    usuario: NuevoUsuarioRespuesta
    vencimiento: datetime
    id_empresa: int | None = None
    id_sucursal: int | None = None
    rol_empresa: str | None = None
    permisos: list[str] = Field(default_factory=list)
    modulos: dict[str, bool] = Field(default_factory=dict)
    venta_rapida: bool = False
    mesas_habilitadas: bool = False
    reservas_habilitadas: bool = False
    finanzas_habilitadas: bool = False


class RespuestaMensaje(BaseModel):
    detail: str


class Revisar_Json_Seleccionar_Contexto(BaseModel):
    id_vinculo_laboral: int = Field(gt=0)
    id_sucursal: int | None = Field(default=None, gt=0)

    model_config = ConfigDict(extra="forbid")
