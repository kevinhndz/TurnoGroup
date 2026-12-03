"""Informe de cobros de una empresa, con los importes del dashboard autorizado."""

from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal
from io import BytesIO
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

VINO = colors.HexColor("#63313a")
TERRACOTA = colors.HexColor("#a83c20")
CREMA = colors.HexColor("#f8f1ec")
TEXTO = colors.HexColor("#2c2525")
SECUNDARIO = colors.HexColor("#716463")
BORDE = colors.HexColor("#e5d8d1")


def _texto(pdf, valor, x, y, tamano=10, color=TEXTO, negrita=False, maximo=None):
    fuente = "Helvetica-Bold" if negrita else "Helvetica"
    contenido = str(valor or "")
    if maximo:
        while contenido and stringWidth(contenido, fuente, tamano) > maximo:
            contenido = contenido[:-1]
        if contenido != str(valor or ""):
            contenido = contenido.rstrip() + "…"
    pdf.setFillColor(color)
    pdf.setFont(fuente, tamano)
    pdf.drawString(x, y, contenido)


def _dinero(valor, moneda):
    return f"{moneda} {Decimal(str(valor)):,.2f}"


def crear_informe(datos, negocio, sucursales, gerente, solo_sucursal, id_sucursal):
    salida = BytesIO()
    pdf = canvas.Canvas(salida, pagesize=A4)
    pdf.setTitle(f"Informe de cobros - {negocio.nombre}")
    pdf.setAuthor("Turno Group")
    ancho, alto = A4
    margen = 48
    contenido = ancho - margen * 2
    pagina = 0
    fecha_inicio = date.fromisoformat(str(datos["desde"]))
    fecha_fin = date.fromisoformat(str(datos["hasta"]))
    generado = datetime.now(ZoneInfo(negocio.zona_horaria))
    moneda = datos["moneda"]

    def nueva_pagina():
        nonlocal pagina
        if pagina:
            pdf.showPage()
        pagina += 1
        pdf.setFillColor(VINO)
        pdf.rect(0, alto - 91, ancho, 91, fill=1, stroke=0)
        pdf.setFillColor(TERRACOTA)
        pdf.rect(0, alto - 96, ancho, 5, fill=1, stroke=0)
        _texto(pdf, "TURNO GROUP", margen, alto - 36, 10, colors.white, True)
        _texto(pdf, "INFORME DE COBROS", margen, alto - 64, 17, colors.white, True)
        _texto(
            pdf,
            negocio.nombre,
            ancho - margen - 205,
            alto - 36,
            10,
            colors.white,
            True,
            205,
        )
        _texto(
            pdf,
            f"{fecha_inicio:%d/%m/%Y} - {fecha_fin:%d/%m/%Y}",
            ancho - margen - 190,
            alto - 62,
            9,
            colors.white,
        )
        pdf.setStrokeColor(BORDE)
        pdf.line(margen, 49, ancho - margen, 49)
        _texto(
            pdf,
            f"Generado {generado:%d/%m/%Y %H:%M} · {negocio.zona_horaria}",
            margen,
            35,
            8,
            SECUNDARIO,
        )
        _texto(pdf, f"Página {pagina}", ancho - margen - 46, 35, 8, SECUNDARIO)
        return alto - 125

    def seccion(titulo, y):
        if y < 105:
            y = nueva_pagina()
        _texto(pdf, titulo, margen, y, 12, VINO, True)
        pdf.setStrokeColor(BORDE)
        pdf.line(margen, y - 9, ancho - margen, y - 9)
        return y - 32

    def fila(columnas, y, alterna=False):
        if y < 85:
            y = nueva_pagina()
        if alterna:
            pdf.setFillColor(CREMA)
            pdf.roundRect(margen, y - 9, contenido, 25, 4, fill=1, stroke=0)
        _texto(pdf, columnas[0], margen + 10, y, 9, TEXTO, maximo=230)
        _texto(pdf, columnas[1], margen + 255, y, 9, SECUNDARIO, maximo=70)
        _texto(pdf, columnas[2], margen + 330, y, 9, TEXTO, True, 145)
        return y - 26

    y = nueva_pagina()
    local = sucursales.get(id_sucursal) if solo_sucursal else None
    alcance = local.nombre if local else "Todas las sucursales"
    direccion = local.direccion if local else "Consolidado de la empresa"
    y = seccion("Datos del informe", y)
    for etiqueta, valor in (
        ("Empresa", negocio.nombre),
        ("Sucursal", alcance),
        ("Dirección", direccion),
        ("Gerente que genera el informe", gerente.nombre),
        ("Periodo consultado", f"{fecha_inicio:%d/%m/%Y} al {fecha_fin:%d/%m/%Y}"),
    ):
        _texto(pdf, etiqueta, margen, y, 9, SECUNDARIO)
        _texto(pdf, valor, margen + 160, y, 9, TEXTO, True, contenido - 170)
        y -= 22

    y -= 8
    pdf.setFillColor(CREMA)
    pdf.roundRect(margen, y - 81, contenido, 91, 10, fill=1, stroke=0)
    _texto(pdf, "TOTAL COBRADO", margen + 18, y - 16, 9, VINO, True)
    _texto(
        pdf,
        _dinero(datos["total_cobrado"], moneda),
        margen + 18,
        y - 49,
        23,
        TERRACOTA,
        True,
    )
    _texto(pdf, "PEDIDOS COBRADOS", margen + 320, y - 16, 9, VINO, True)
    _texto(pdf, datos["pedidos"], margen + 320, y - 48, 21, TEXTO, True)
    y -= 110

    descuentos = sum(
        (Decimal(str(fila["descuentos"])) for fila in datos["series"]), Decimal("0")
    )
    _texto(
        pdf,
        f"Promedio por pedido: {_dinero(datos['promedio_pedido'], moneda)}",
        margen,
        y,
        9,
        SECUNDARIO,
    )
    _texto(
        pdf,
        f"Descuentos aplicados: {_dinero(descuentos, moneda)}",
        margen + 260,
        y,
        9,
        SECUNDARIO,
    )
    y -= 29

    movimientos = [
        fila
        for fila in datos["series"]
        if fila["pedidos"] or Decimal(str(fila["ventas"]))
    ]
    if not movimientos:
        y = seccion("Actividad del periodo", y)
        _texto(
            pdf,
            "No se registraron cobros en las fechas y sucursales seleccionadas.",
            margen + 10,
            y,
            10,
            SECUNDARIO,
        )
        y -= 40
    else:
        if (fecha_fin - fecha_inicio).days > 31:
            meses = defaultdict(lambda: {"pedidos": 0, "ventas": Decimal("0")})
            for item in movimientos:
                mes = item["periodo"][:7]
                meses[mes]["pedidos"] += item["pedidos"]
                meses[mes]["ventas"] += Decimal(str(item["ventas"]))
            y = seccion("Resumen mensual", y)
            for indice, (mes, total) in enumerate(sorted(meses.items())):
                y = fila(
                    (
                        mes,
                        f"{total['pedidos']} pedidos",
                        _dinero(total["ventas"], moneda),
                    ),
                    y,
                    indice % 2 == 0,
                )
            y -= 16

        y = seccion("Cobros por fecha con movimiento", y)
        for indice, item in enumerate(movimientos):
            y = fila(
                (
                    date.fromisoformat(item["periodo"]).strftime("%d/%m/%Y"),
                    f"{item['pedidos']} pedidos",
                    _dinero(item["ventas"], moneda),
                ),
                y,
                indice % 2 == 0,
            )
        y -= 16

    y = seccion("Resultados por sucursal", y)
    if not datos["sucursales"]:
        _texto(
            pdf,
            "Sin cobros por sucursal en este periodo.",
            margen + 10,
            y,
            9,
            SECUNDARIO,
        )
    for indice, item in enumerate(datos["sucursales"]):
        sucursal = sucursales.get(item["id_sucursal"])
        nombre = sucursal.nombre if sucursal else f"Sucursal #{item['id_sucursal']}"
        y = fila(
            (nombre, f"{item['pedidos']} pedidos", _dinero(item["ventas"], moneda)),
            y,
            indice % 2 == 0,
        )
        if sucursal and sucursal.direccion:
            if y < 75:
                y = nueva_pagina()
            _texto(
                pdf,
                sucursal.direccion,
                margen + 10,
                y + 4,
                8,
                SECUNDARIO,
                maximo=contenido - 20,
            )
            y -= 13

    y -= 16
    y = seccion("Cobros por metodo de pago", y)
    for indice, item in enumerate(datos["cobros_por_metodo"]):
        y = fila(
            (
                item["nombre"],
                f"{item['pedidos']} pedidos",
                _dinero(item["total"], moneda),
            ),
            y,
            indice % 2 == 0,
        )
    y -= 16
    y = seccion("Productos mas vendidos por unidades (hasta 20)", y)
    vendidos = [p for p in datos["productos"] if p["unidades"] > 0]
    for indice, item in enumerate(vendidos[:20]):
        y = fila(
            (
                item["nombre"],
                f"{item['unidades']} unidades",
                _dinero(item["ventas"], moneda),
            ),
            y,
            indice % 2 == 0,
        )
    if not vendidos:
        _texto(
            pdf, "Sin productos vendidos en el periodo.", margen + 10, y, 9, SECUNDARIO
        )
        y -= 26
    sin_ventas = [p for p in datos["productos"] if p["unidades"] == 0]
    y -= 16
    y = seccion(f"Productos sin ventas: {len(sin_ventas)} (hasta 20)", y)
    for indice, item in enumerate(sin_ventas[:20]):
        y = fila(
            (
                item["nombre"],
                "Ultima venta",
                item["ultima_venta"] or "Sin ventas registradas",
            ),
            y,
            indice % 2 == 0,
        )
    if not sin_ventas:
        _texto(
            pdf,
            "No hay productos sin ventas en el alcance consultado.",
            margen + 10,
            y,
            9,
            SECUNDARIO,
        )
        y -= 26
    y -= 16
    y = seccion("Alcance de las cifras", y)
    for texto in (
        f"Comparacion: {datos['comparacion']['desde']} al {datos['comparacion']['hasta']}.",
        "Se excluyen pedidos cancelados y pendientes de pago.",
        "Los ingresos no equivalen a utilidad: no se descuentan costos.",
        "Los importes por producto incluyen descuentos e impuestos distribuidos.",
        "Sin ventas no demuestra falta de demanda ni disponibilidad historica.",
        "Las transferencias registradas no implican verificacion bancaria.",
    ):
        if y < 75:
            y = nueva_pagina()
        _texto(pdf, texto, margen + 10, y, 9, SECUNDARIO)
        y -= 20

    pdf.save()
    salida.seek(0)
    return salida
