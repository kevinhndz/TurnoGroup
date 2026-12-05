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
    try:
        asistencia.validar_entrada(db, vinculo, datos["sucursal"])
    except SolicitudError:
        pass
    else:
        raise AssertionError("La entrada fuera de la ventana debe rechazarse")
    monkeypatch.setattr(
        asistencia, "utc_ahora", lambda: ahora + timedelta(hours=8, minutes=6)
    )
    try:
        asistencia.validar_sesion(db, sesion, vinculo)
    except SolicitudError:
        pass
    else:
        raise AssertionError("La sesion debe caducar al terminar el turno")
