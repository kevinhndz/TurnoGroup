"""Funciones y responsabilidades efectivas del negocio autenticado."""

from typing import Literal

Permiso = Literal[
    "vender",
    "cobrar",
    "entregar",
    "cancelar",
    "reservas",
    "caja",
    "catalogo",
    "finanzas",
]
Modulo = Literal[
    "ventas",
    "mesas",
    "reservas",
    "caja",
    "encuestas",
    "finanzas",
    "asistencia",
    "bitacora",
]
PERMISOS = (
    "vender",
    "cobrar",
    "entregar",
    "cancelar",
    "reservas",
    "caja",
    "catalogo",
    "finanzas",
)
MODULOS = (
    "ventas",
    "mesas",
    "reservas",
    "caja",
    "encuestas",
    "finanzas",
    "asistencia",
    "bitacora",
)


def permisos_efectivos(vinculo):
    if not vinculo:
        return []
    if vinculo.rol == "Gerente":
        return list(PERMISOS)
    if vinculo.permisos is not None:
        return [p for p in PERMISOS if p in vinculo.permisos]

    return [
        p
        for p in PERMISOS
        if p != "finanzas" and (p != "catalogo" or vinculo.rol == "Administrador")
    ]


def modulos_efectivos(empresa, sucursal):
    generales = empresa.modulos or {} if empresa else {}
    locales = sucursal.modulos or {} if sucursal else {}
    efectivos = {
        m: generales.get(m, m != "asistencia") and locales.get(m, True) for m in MODULOS
    }

    efectivos["bitacora"] = generales.get(
        "bitacora", generales.get("asistencia", False)
    ) and locales.get("bitacora", True)
    efectivos["reservas"] = efectivos["reservas"] and efectivos["mesas"]
    return efectivos


def puede(contexto, permiso):
    return permiso in contexto.get(
        "permisos", permisos_efectivos(contexto.get("vinculo"))
    )
