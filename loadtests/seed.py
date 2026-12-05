"""Inserta datos sintéticos una sola vez en la base aislada de carga."""

from __future__ import annotations

import os
from pathlib import Path
from secrets import token_urlsafe
import sys
import tempfile

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from check_target import verificar_base


ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "loadtests" / ".env.loadtest"
sys.path.insert(0, str(ROOT))


def guardar_cuenta(correo: str, clave: str) -> None:
    """Guarda credenciales solo en el archivo local privado, sin imprimirlas."""
    lineas = CONFIG.read_text().splitlines()
    lineas = [
        linea
        for linea in lineas
        if not linea.startswith("LOADTEST_EMAIL=")
        and not linea.startswith("LOADTEST_PASSWORD=")
        and not linea.startswith("AUDITORIA_ARCHIVO=")
    ]
    lineas.extend(
        (
            "AUDITORIA_ARCHIVO=loadtests/.auditoria.log",
            f"LOADTEST_EMAIL={correo}",
            f"LOADTEST_PASSWORD={clave}",
        )
    )
    descriptor, temporal = tempfile.mkstemp(dir=CONFIG.parent, prefix=".loadtest-env-")
    try:
        with os.fdopen(descriptor, "w") as archivo:
            archivo.write("\n".join(lineas) + "\n")
        os.chmod(temporal, 0o600)
        os.replace(temporal, CONFIG)
        os.chmod(CONFIG, 0o600)
    finally:
        if os.path.exists(temporal):
            os.unlink(temporal)


def main() -> None:
    # Rechazo variables externas para que SQLAlchemy use exclusivamente el archivo dedicado.
    if os.environ.get("TURNO_ENV") != "loadtests/.env.loadtest":
        raise SystemExit("Usa TURNO_ENV=loadtests/.env.loadtest para ejecutar el seed")
    if os.environ.get("DATABASE_URL"):
        raise SystemExit("Quita DATABASE_URL del entorno; el seed se detuvo por seguridad")

    # Compruebo el destino antes de importar el motor de la aplicación.
    verificar_base()

    # Importo modelos y utilidades solo después de confirmar la base permitida.
    from backend.Categorias.tabla import Categorias
    from backend.DisponibilidadProductos.tabla import DisponibilidadProductos
    from backend.Empresas.tabla import Empresas
    from backend.Mesas.tabla import Mesas
    from backend.MetodosPago.tabla import MetodosPago
    from backend.PagosSucursales.tabla import PagosSucursales
    from backend.Productos.tabla import Productos
    from backend.ServiciosSucursales.tabla import ServiciosSucursales
    from backend.Sucursales.tabla import Sucursales
    from backend.Suscripciones.tabla import Suscripciones
    from backend.TiposServicio.tabla import TiposServicio
    from backend.Usuarios.tabla import Usuarios
    from backend.VinculosLaborales.tabla import VinculosLaborales
    from core.config import revision
    from database.almacen import motor
    from sqlalchemy.engine import make_url
    from utils.hash import encriptar_contrasena

    # Verifico también la configuración efectiva que cargó la aplicación.
    destino = make_url(revision.DATABASE_URL)
    if (
        destino.host != "127.0.0.1"
        or destino.port != 55433
        or destino.database != "turno_loadtest"
        or revision.ENTORNO != "pruebas"
    ):
        raise SystemExit("La configuración efectiva de la aplicación no es la de carga")

    # Creo cuentas y catálogo sintéticos; si ya existe negocio, no cambio nada.
    correo = "gerente-loadtest@example.com"
    clave = token_urlsafe(32)
    with Session(motor) as db, db.begin():
        tablas_con_datos = (
            Empresas,
            Usuarios,
            Sucursales,
            Categorias,
            Productos,
            VinculosLaborales,
            Suscripciones,
            Mesas,
        )
        ocupadas = [
            tabla.__tablename__
            for tabla in tablas_con_datos
            if db.scalar(select(func.count()).select_from(tabla))
        ]
        if ocupadas:
            raise SystemExit(
                "Seed cancelado: la base ya contiene datos de negocio ("
                + ", ".join(ocupadas)
                + "). No se modificó ningún registro."
            )

        servicios = {
            fila.clave_concepto: fila.id
            for fila in db.scalars(select(TiposServicio)).all()
        }
        pagos = {
            fila.clave_concepto: fila.id for fila in db.scalars(select(MetodosPago)).all()
        }
        if "comer_aqui" not in servicios or "efectivo" not in pagos:
            raise SystemExit("Faltan catálogos base; el seed no hizo cambios")

        empresa = Empresas(
            nombre="Negocio sintético Locust",
            tipo_negocio="Cafetería",
            codigo_pais="HN",
            codigo_moneda="HNL",
            zona_horaria="America/Tegucigalpa",
            modulos={"ventas": True, "mesas": True, "reservas": True, "finanzas": True},
        )
        usuario = Usuarios(
            nombre="Gerente Locust",
            correo=correo,
            clave_protegida=encriptar_contrasena(clave),
        )
        db.add_all((empresa, usuario))
        db.flush()

        sucursal = Sucursales(
            id_empresa=empresa.id,
            nombre="Sucursal sintética",
            direccion="Local de pruebas",
            es_principal=True,
            modulos={"ventas": True, "mesas": True, "reservas": True, "finanzas": True},
        )
        categoria = Categorias(
            id_empresa=empresa.id,
            nombre="Productos sintéticos",
            orden_presentacion=1,
        )
        vinculo = VinculosLaborales(
            id_usuario=usuario.id,
            id_empresa=empresa.id,
            rol="Gerente",
            activo=True,
        )
        suscripcion = Suscripciones(
            id_empresa=empresa.id,
            finanzas_habilitadas=True,
        )
        db.add_all((sucursal, categoria, vinculo, suscripcion))
        db.flush()

        # Añado un catálogo suficientemente grande para probar consultas paginadas.
        productos = [
            Productos(
                id_empresa=empresa.id,
                id_categoria=categoria.id,
                nombre=f"Producto de carga {numero:03d}",
                descripcion="Registro sintético para pruebas locales de rendimiento.",
                precio=25 + numero,
                disponible=True,
            )
            for numero in range(1, 101)
        ]
        mesas = [
            Mesas(
                id_sucursal=sucursal.id,
                nombre=f"Mesa de carga {numero:02d}",
                capacidad=(2, 4, 6)[(numero - 1) % 3],
                plano_x=(numero - 1) % 5,
                plano_y=(numero - 1) // 5,
            )
            for numero in range(1, 16)
        ]
        db.add_all(productos + mesas)
        db.flush()
        db.add_all(
            [
                DisponibilidadProductos(
                    id_producto=producto.id,
                    id_sucursal=sucursal.id,
                    disponible=True,
                )
                for producto in productos
            ]
        )
        for clave_servicio, id_tipo in servicios.items():
            db.add(
                ServiciosSucursales(
                    id_sucursal=sucursal.id,
                    id_tipo_servicio=id_tipo,
                    habilitado=clave_servicio in ("comer_aqui", "para_llevar"),
                    mesas_habilitadas=clave_servicio == "comer_aqui",
                    reservas_habilitadas=clave_servicio == "comer_aqui",
                )
            )
        for id_metodo in pagos.values():
            db.add(
                PagosSucursales(
                    id_sucursal=sucursal.id,
                    id_metodo_pago=id_metodo,
                    habilitado=True,
                )
            )
        db.flush()

        # Persiste las credenciales antes del commit para que un fallo no las pierda.
        guardar_cuenta(correo, clave)

    print("Seed sintético creado: 1 gerente, 1 sucursal, 100 productos y 15 mesas.")
    print("Credenciales guardadas solo en loadtests/.env.loadtest (permisos 600).")


if __name__ == "__main__":
    main()
