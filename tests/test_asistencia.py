"""Reglas de acceso y seguimiento de turnos opcionales por empresa."""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from backend.Asistencia import service as asistencia
from backend.Asistencia.tabla import (
    HorariosLaborales,
    MarcasLaborales,
    PoliticasAsistencia,
)
from backend.Empresas.tabla import Empresas
from backend.Sesiones.tabla import Sesiones
from backend.VinculosLaborales.tabla import AsignacionesSucursales, VinculosLaborales
from core.exceptions import SolicitudError


def test_asistencia_apagada_y_configuracion_solo_gerente(client, db, datos):
    gerente = db.get(VinculosLaborales, datos["vinculo"])
    assert asistencia.aplica(db, gerente, datos["sucursal"]) is False
    assert client.get("/asistencia/politica").status_code == 200
    assert (
        client.put(
            "/asistencia/politica", json={"pausas": {"Almuerzo": 120}}
        ).status_code
        == 200
    )
    gerente.rol = "Mesero"
    db.add(
        AsignacionesSucursales(
            id_vinculo_laboral=gerente.id, id_sucursal=datos["sucursal"]
        )
    )
    db.commit()
    assert client.get("/asistencia/politica").status_code == 403
    assert client.get("/asistencia/horarios").status_code == 403
    assert client.get("/asistencia/panel").status_code == 403


def test_gerente_guarda_horario_y_pausas_para_personal(client, db, datos):
    empleado = VinculosLaborales(
        id_usuario=datos["usuario"], id_empresa=datos["empresa"], rol="Mesero"
    )
    db.add(empleado)
    db.flush()
    db.add(
        AsignacionesSucursales(
            id_vinculo_laboral=empleado.id, id_sucursal=datos["sucursal"]
        )
    )
    db.commit()

    horario = client.put(
        f"/asistencia/horarios/{empleado.id}",
        json={
            "id_sucursal": datos["sucursal"],
            "dias": {"0": {"inicio": "09:00", "fin": "17:00"}},
        },
    )
    assert horario.status_code == 200, horario.text
    guardados = client.get("/asistencia/horarios")
    assert guardados.status_code == 200, guardados.text
    registro = next(
        item for item in guardados.json() if item["id_vinculo"] == empleado.id
    )
    assert registro["id_sucursal"] == datos["sucursal"]
    assert registro["dias"] == {"0": {"inicio": "09:00", "fin": "17:00"}}

    pausas = client.put(
        "/asistencia/politica", json={"pausas": {"Almuerzo": 60, "Descanso": 15}}
    )
    assert pausas.status_code == 200, pausas.text
    assert client.get("/asistencia/politica").json()["pausas"] == {
        "Almuerzo": 60,
        "Descanso": 15,
    }


def test_turno_entrada_cierre_y_pausa_personalizada(client, db, datos, monkeypatch):
    ahora = datetime(2026, 12, 5, 15, 0)
    empresa = db.get(Empresas, datos["empresa"])
    empresa.modulos = {"asistencia": True}
    vinculo = db.get(VinculosLaborales, datos["vinculo"])
    vinculo.rol = "Mesero"
    db.add(
        AsignacionesSucursales(
            id_vinculo_laboral=vinculo.id, id_sucursal=datos["sucursal"]
        )
    )
    local = ahora.replace(tzinfo=timezone.utc).astimezone(
        ZoneInfo(empresa.zona_horaria)
    )
    db.add(
        HorariosLaborales(
            id_empresa=empresa.id,
            id_sucursal=datos["sucursal"],
            id_vinculo=vinculo.id,
            dias={str(local.weekday()): {"inicio": "09:00", "fin": "17:00"}},
        )
    )
    db.add(PoliticasAsistencia(id_empresa=empresa.id, pausas={"Almuerzo": 120}))
    db.commit()
    monkeypatch.setattr(asistencia, "utc_ahora", lambda: ahora)
    assert asistencia.validar_entrada(db, vinculo, datos["sucursal"])[0] == ahora
    assert asistencia.aplica(db, vinculo, datos["otra_sucursal"]) is False
    sesion = db.get(Sesiones, datos["sesion"])
    sesion.fecha_inicio = ahora
    asistencia.marca(db, vinculo, sesion, "Entrada")
    db.commit()
    assert client.get("/asistencia/mi-estado").json()["estado"] == "En linea"
    respuesta = client.post("/asistencia/mi-estado", json={"estado": "Almuerzo"})
    assert respuesta.status_code == 200, respuesta.text
    assert (
        db.query(MarcasLaborales)
        .order_by(MarcasLaborales.id.desc())
        .first()
        .limite_minutos
        == 120
    )
    assert (
        client.post("/asistencia/mi-estado", json={"estado": "Almuerzo"}).status_code
        == 409
    )
    monkeypatch.setattr(asistencia, "utc_ahora", lambda: ahora + timedelta(minutes=6))
    assert asistencia.validar_entrada(db, vinculo, datos["sucursal"])[0] == ahora
    for instante in (ahora - timedelta(minutes=1), ahora + timedelta(hours=8)):
        monkeypatch.setattr(asistencia, "utc_ahora", lambda: instante)
        try:
            asistencia.validar_entrada(db, vinculo, datos["sucursal"])
        except SolicitudError:
            pass
        else:
            raise AssertionError("La entrada fuera del turno debe rechazarse")
    monkeypatch.setattr(
        asistencia, "utc_ahora", lambda: ahora + timedelta(hours=8, minutes=6)
    )
    try:
        asistencia.validar_sesion(db, sesion, vinculo)
    except SolicitudError:
        pass
    else:
        raise AssertionError("La sesion debe caducar al terminar el turno")


def test_logout_conserva_auxiliar_y_gerente_puede_cambiarlo(
    client, db, datos, monkeypatch
):
    from backend.Asistencia.schema import Cambio
    from backend.Sesiones.service import SesionService
    from backend.Usuarios.tabla import Usuarios
    from utils.token import proteger_token_sesion

    ahora = datetime(2026, 12, 5, 15, 0)
    monkeypatch.setattr(asistencia, "utc_ahora", lambda: ahora)
    empresa = db.get(Empresas, datos["empresa"])
    empresa.modulos = {"asistencia": True}
    empleado = VinculosLaborales(
        id_usuario=datos["usuario"], id_empresa=empresa.id, rol="Mesero"
    )
    db.add(empleado)
    db.flush()
    db.add_all(
        [
            AsignacionesSucursales(
                id_vinculo_laboral=empleado.id, id_sucursal=datos["sucursal"]
            ),
            HorariosLaborales(
                id_empresa=empresa.id,
                id_vinculo=empleado.id,
                id_sucursal=datos["sucursal"],
                dias={"5": {"inicio": "09:00", "fin": "17:00"}},
            ),
            PoliticasAsistencia(
                id_empresa=empresa.id, pausas={"Lunch": 60, "Meeting": None}
            ),
        ]
    )
    sesion = Sesiones(
        id_usuario=empleado.id_usuario,
        id_vinculo_laboral=empleado.id,
        id_sucursal=datos["sucursal"],
        token_protegido=proteger_token_sesion("punch-prueba"),
        fecha_inicio=ahora,
        vencimiento=ahora + timedelta(hours=8),
    )
    db.add(sesion)
    db.flush()
    asistencia.iniciar_turno(db, empleado, sesion, (ahora, ahora + timedelta(hours=8)))
    db.commit()
    ctx = {
        "vinculo": empleado,
        "sesion": sesion,
        "id_empresa": empresa.id,
        "id_sucursal": datos["sucursal"],
    }
    ahora += timedelta(hours=3)
    asistencia.cambiar_estado(db, ctx, Cambio(estado="Lunch"))
    inicio_lunch = asistencia.mi_estado(db, ctx)["desde"]
    SesionService.cerrar_sesion_service("punch-prueba", db)
    assert sesion.fecha_revocacion is not None
    assert asistencia.mi_estado(db, ctx)["estado"] == "Lunch"
    panel = client.get("/asistencia/panel?desde=2026-12-05&hasta=2026-12-05").json()
    assert panel["actuales"][0]["tipo"] == "Lunch"
    assert panel["actuales"][0]["turno_activo"] is True

    # Volver a autenticar no crea otra entrada ni reinicia el cronometro.
    SesionService._crear_sesion(db, db.get(Usuarios, empleado.id_usuario))
    assert asistencia.mi_estado(db, ctx)["desde"] == inicio_lunch
    assert (
        db.query(MarcasLaborales)
        .filter_by(id_vinculo=empleado.id, tipo="Entrada")
        .count()
        == 1
    )
    ahora += timedelta(minutes=20)
    r = client.post(
        f"/asistencia/empleados/{empleado.id}/estado", json={"estado": "En linea"}
    )
    assert r.status_code == 200, r.text
    assert asistencia.mi_estado(db, ctx)["estado"] == "En linea"
    inicio_online = asistencia.mi_estado(db, ctx)["desde"]
    cantidad = db.query(MarcasLaborales).filter_by(id_vinculo=empleado.id).count()
    sesion_online, _, token_online = SesionService._crear_sesion(
        db, db.get(Usuarios, empleado.id_usuario)
    )
    SesionService.cerrar_sesion_service(token_online, db)
    ahora += timedelta(minutes=10)
    SesionService._crear_sesion(db, db.get(Usuarios, empleado.id_usuario))
    assert asistencia.mi_estado(db, ctx)["desde"] == inicio_online
    assert asistencia.mi_estado(db, ctx)["estado"] == "En linea"
    assert (
        db.query(MarcasLaborales).filter_by(id_vinculo=empleado.id).count() == cantidad
    )
    assert (
        next(
            m
            for m in asistencia.mi_estado(db, ctx)["historial"]
            if m["tipo"] == "Lunch"
        )["segundos"]
        == 1200
    )
    r = client.get(
        "/asistencia/panel?desde=2026-12-05&hasta=2026-12-05&por_pagina=1&pagina=2&estado=Lunch"
    )
    assert r.status_code == 200, r.text
    assert r.json()["total"] == 1
    assert r.json()["items"] == []
    r = client.get(
        "/asistencia/panel?desde=2026-12-05&hasta=2026-12-05&por_pagina=1&estado=Lunch"
    )
    assert r.json()["items"][0]["duracion_minutos"] == 20
    # Nunca permite intervenir en otra empresa.
    ajeno = VinculosLaborales(
        id_usuario=datos["usuario"], id_empresa=datos["otra_empresa"], rol="Mesero"
    )
    db.add(ajeno)
    db.commit()
    assert (
        client.post(
            f"/asistencia/empleados/{ajeno.id}/estado", json={"estado": "En linea"}
        ).status_code
        == 404
    )
    asistencia.cambiar_estado(db, ctx, Cambio(estado="Meeting"))
    assert asistencia.mi_estado(db, ctx)["limite_minutos"] is None
    asistencia.cambiar_estado(db, ctx, Cambio(estado="Salida"))
    assert asistencia.mi_estado(db, ctx)["estado"] == "Salida"
    assert client.get("/asistencia/panel").json()["actuales"] == []


def test_punch_y_bitacora_se_configuran_por_empresa_sin_borrar_datos(client, db, datos):
    from core.capacidades import modulos_efectivos
    from backend.Sucursales.tabla import Sucursales

    empresa = db.get(Empresas, datos["empresa"])
    sucursal = db.get(Sucursales, datos["sucursal"])
    empresa.modulos = {"asistencia": True}
    db.commit()
    # Compatibilidad: las empresas que ya usaban punch conservan su historial.
    assert modulos_efectivos(empresa, sucursal)["bitacora"] is True
    assert (
        client.patch(
            "/operacion/empresa", json={"modulos": {"bitacora": False}}
        ).status_code
        == 200
    )
    r = client.get("/asistencia/panel")
    assert r.status_code == 200, r.text
    assert r.json()["items"] == []
    assert r.json()["bitacora_habilitada"] is False
    assert modulos_efectivos(empresa, sucursal)["asistencia"] is True
    # Tambien permite consultar el historial cuando el punch esta apagado.
    assert (
        client.patch(
            "/operacion/empresa",
            json={"modulos": {"asistencia": False, "bitacora": True}},
        ).status_code
        == 200
    )
    assert client.get("/asistencia/panel").status_code == 200
    assert modulos_efectivos(empresa, sucursal)["asistencia"] is False
    assert (
        client.patch(
            "/operacion/sucursal",
            json={"modulos": {"bitacora": False}, "venta_rapida": False},
        ).status_code
        == 200
    )
    assert client.get("/asistencia/panel").status_code == 403
    # Ninguna de las preferencias anteriores debe afectar a otra empresa.
    assert db.get(Empresas, datos["otra_empresa"]).modulos is None
