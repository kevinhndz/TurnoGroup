'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, fechaLocal, listarTodo } from '../../lib/api';
import { usarSesion } from './Sesion';
import { Mensaje } from './Controles';

const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const fechaHoy = () => new Date().toISOString().slice(0, 10);

export default function Asistencia() {
  const { sesion } = usarSesion();
  if (sesion.rol_empresa !== 'Gerente') return <MiTurno />;
  return <PanelAsistencia activo={sesion.modulos?.asistencia === true} />;
}

function MiTurno() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    api('/asistencia/mi-estado')
      .then(setDatos)
      .catch((e) => setError(e.message));
  }, []);
  async function cambiar(estado) {
    setOcupado(true);
    setError('');
    try {
      const respuesta = await api('/asistencia/mi-estado', {
        method: 'POST',
        body: { estado },
      });
      setDatos({ ...datos, ...respuesta });
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="tg-attendance">
      <div className="tg-section-heading">
        <div>
          <span className="tg-eyebrow">MI JORNADA</span>
          <h1>Mi turno</h1>
          <p>Tu entrada se registra al iniciar sesión. Marca cada pausa y tu regreso.</p>
        </div>
      </div>
      <Mensaje error={error} />
      <div className="tg-card tg-attendance-state">
        <span>Estado actual</span>
        <strong>{datos?.estado || 'Cargando…'}</strong>
        {datos?.desde && <small>Desde {fechaLocal(datos.desde)}</small>}
        <div className="tg-attendance-actions">
          {['En linea', ...Object.keys(datos?.pausas || {})].map((estado) => (
            <button
              className="tg-button tg-secondary"
              key={estado}
              disabled={ocupado || datos?.estado === estado}
              onClick={() => cambiar(estado)}
            >
              {estado === 'En linea' ? 'Volver a estar en línea' : `Iniciar ${estado}`}
            </button>
          ))}
        </div>
        {Object.keys(datos?.pausas || {}).length === 0 && (
          <p>Tu empresa aún no configuró pausas.</p>
        )}
      </div>
    </section>
  );
}

function PanelAsistencia({ activo }) {
  const [personal, setPersonal] = useState([]);
  const [horarios, setHorarios] = useState([]);
  const [pausas, setPausas] = useState({});
  const [marcas, setMarcas] = useState([]);
  const [seleccion, setSeleccion] = useState(null);
  const [borrador, setBorrador] = useState({});
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevaDuracion, setNuevaDuracion] = useState(15);
  const [desde, setDesde] = useState(fechaHoy());
  const [hasta, setHasta] = useState(fechaHoy());
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function cargar() {
    const [p, h, v] = await Promise.all([
      api('/asistencia/politica'),
      api('/asistencia/horarios'),
      listarTodo('/vinculos-laborales/'),
    ]);
    setPausas(p.pausas);
    if (p.hoy) {
      setDesde(p.hoy);
      setHasta(p.hoy);
    }
    setHorarios(h);
    setPersonal(
      v.filter((item) => item.activo && ['Administrador', 'Mesero'].includes(item.rol)),
    );
  }
  async function cargarMarcas() {
    if (!activo) return;
    const r = await api(`/asistencia/panel?desde=${desde}&hasta=${hasta}`, {
      signal: new AbortController().signal,
    });
    setMarcas(r);
  }
  useEffect(() => {
    cargar().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!activo) return;
    cargarMarcas().catch((e) => setError(e.message));
    const reloj = setInterval(() => {
      if (document.visibilityState === 'visible') cargarMarcas().catch(() => {});
    }, 15000);
    return () => clearInterval(reloj);
  }, [activo, desde, hasta]);
  async function guardarPausas() {
    setOcupado(true);
    setError('');
    try {
      await api('/asistencia/politica', { method: 'PUT', body: { pausas } });
      setAviso('Pausas guardadas para esta empresa.');
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }
  async function guardarHorario() {
    setOcupado(true);
    setError('');
    try {
      await api(`/asistencia/horarios/${seleccion.id}`, {
        method: 'PUT',
        body: { id_sucursal: Number(seleccion.id_sucursal), dias: borrador },
      });
      await cargar();
      setAviso(`Horario guardado para ${seleccion.nombre_usuario}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }
  async function elegir(v) {
    try {
      const detalle = await api(`/vinculos-laborales/${v.id}`);
      const h = horarios.find((item) => item.id_vinculo === v.id);
      setSeleccion({
        ...v,
        id_sucursal: h?.id_sucursal || detalle.asignaciones_sucursales?.[0]?.id_sucursal,
      });
      setBorrador(h?.dias || {});
    } catch (e) {
      setError(e.message);
    }
  }
  const ultimas = new Map();
  marcas.forEach((marca) => {
    if (!ultimas.has(marca.id_vinculo)) ultimas.set(marca.id_vinculo, marca);
  });
  const entradas = marcas.filter((m) => m.tipo === 'Entrada');
  return (
    <section className="tg-attendance">
      <div className="tg-section-heading">
        <div>
          <span className="tg-eyebrow">EQUIPO EN TIEMPO REAL</span>
          <h1>Asistencia y turnos</h1>
          <p>
            Configura jornadas y pausas de Administradores y Meseros. La hora se evalúa en
            la zona horaria de la empresa.
          </p>
        </div>
      </div>
      <Mensaje error={error} aviso={aviso} />
      {!activo && (
        <div className="tg-card">
          <strong>Módulo apagado</strong>
          <p>
            Configura primero los horarios y después actívalo en Operación y módulos. Al
            activarlo, el personal necesitará un horario para ingresar.
          </p>
          <Link className="tg-button tg-primary" href="/panel/operacion">
            Abrir módulos
          </Link>
        </div>
      )}
      <div className="tg-attendance-grid">
        <section className="tg-card">
          <h2>Tipos de pausa</h2>
          <p>Cada empresa define sus propios nombres y minutos máximos.</p>
          {Object.entries(pausas).map(([nombre, minutos]) => (
            <div className="tg-attendance-policy" key={nombre}>
              <strong>{nombre}</strong>
              <label>
                Máximo{' '}
                <input
                  type="number"
                  min="1"
                  max="720"
                  value={minutos}
                  onChange={(e) =>
                    setPausas({ ...pausas, [nombre]: Number(e.target.value) })
                  }
                />{' '}
                min
              </label>
              <button
                type="button"
                onClick={() =>
                  setPausas(
                    Object.fromEntries(
                      Object.entries(pausas).filter(([clave]) => clave !== nombre),
                    ),
                  )
                }
              >
                Quitar
              </button>
            </div>
          ))}
          <div className="tg-attendance-policy">
            <input
              aria-label="Nombre de la pausa"
              placeholder="Ej. Almuerzo"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
            />
            <input
              aria-label="Minutos máximos"
              type="number"
              min="1"
              max="720"
              value={nuevaDuracion}
              onChange={(e) => setNuevaDuracion(Number(e.target.value))}
            />
            <button
              type="button"
              onClick={() => {
                if (nuevoNombre.trim() && !pausas[nuevoNombre.trim()]) {
                  setPausas({ ...pausas, [nuevoNombre.trim()]: nuevaDuracion });
                  setNuevoNombre('');
                }
              }}
            >
              Agregar
            </button>
          </div>
          <button
            className="tg-button tg-primary"
            disabled={ocupado}
            onClick={guardarPausas}
          >
            Guardar pausas
          </button>
        </section>
        <section className="tg-card">
          <h2>Horario de cada persona</h2>
          <p>
            La entrada abre 5 minutos antes del turno y cierra 5 minutos después del
            inicio.
          </p>
          <div className="tg-attendance-people">
            {personal.map((v) => (
              <button
                type="button"
                key={v.id}
                aria-pressed={seleccion?.id === v.id}
                onClick={() => elegir(v)}
              >
                <strong>{v.nombre_usuario}</strong>
                <small>
                  {v.rol} ·{' '}
                  {horarios.some((h) => h.id_vinculo === v.id)
                    ? 'Configurado'
                    : 'Sin horario'}
                </small>
              </button>
            ))}
          </div>
          {seleccion && (
            <div className="tg-attendance-schedule">
              <h3>{seleccion.nombre_usuario}</h3>
              <p>
                Horario local de su sucursal. Para descanso entre días, deja la jornada
                sin marcar.
              </p>
              {dias.map((dia, i) => (
                <div className="tg-attendance-day" key={dia}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!borrador[i]}
                      onChange={(e) =>
                        setBorrador({
                          ...borrador,
                          [i]: e.target.checked
                            ? { inicio: '09:00', fin: '17:00' }
                            : undefined,
                        })
                      }
                    />{' '}
                    {dia}
                  </label>
                  {borrador[i] && (
                    <>
                      <input
                        type="time"
                        aria-label={`Inicio ${dia}`}
                        value={borrador[i].inicio}
                        onChange={(e) =>
                          setBorrador({
                            ...borrador,
                            [i]: { ...borrador[i], inicio: e.target.value },
                          })
                        }
                      />
                      <span>a</span>
                      <input
                        type="time"
                        aria-label={`Fin ${dia}`}
                        value={borrador[i].fin}
                        onChange={(e) =>
                          setBorrador({
                            ...borrador,
                            [i]: { ...borrador[i], fin: e.target.value },
                          })
                        }
                      />
                    </>
                  )}
                </div>
              ))}
              <button
                className="tg-button tg-primary"
                disabled={ocupado || !seleccion.id_sucursal}
                onClick={guardarHorario}
              >
                Guardar horario
              </button>
            </div>
          )}
        </section>
      </div>
      {activo && (
        <>
          <div className="tg-attendance-metrics">
            <div>
              <span>Entradas registradas</span>
              <strong>{entradas.length}</strong>
            </div>
            <div>
              <span>A tiempo</span>
              <strong>{entradas.filter((m) => !m.tarde).length}</strong>
            </div>
            <div>
              <span>Tarde</span>
              <strong>{entradas.filter((m) => m.tarde).length}</strong>
            </div>
          </div>
          <div className="tg-attendance-live">
            {[...ultimas.values()]
              .filter((m) => m.sesion_activa)
              .map((m) => (
                <div className="tg-card" key={m.id_vinculo}>
                  <span className="tg-status is-active">En vivo</span>
                  <strong>{m.nombre}</strong>
                  <small>{m.tipo === 'Entrada' ? 'En línea' : m.tipo}</small>
                  {m.exceso && (
                    <b>Pausa excedida por {m.duracion_minutos - m.limite_minutos} min</b>
                  )}
                </div>
              ))}
          </div>
          <section className="tg-card">
            <div className="tg-attendance-heading">
              <div>
                <h2>Actividad e historial</h2>
                <p>
                  Las pausas largas quedan registradas; revisa contexto antes de sacar
                  conclusiones.
                </p>
              </div>
              <div>
                <label>
                  Desde{' '}
                  <input
                    type="date"
                    value={desde}
                    onChange={(e) => setDesde(e.target.value)}
                  />
                </label>
                <label>
                  Hasta{' '}
                  <input
                    type="date"
                    value={hasta}
                    onChange={(e) => setHasta(e.target.value)}
                  />
                </label>
              </div>
            </div>
            <div className="tg-table-scroll">
              <table className="tg-table">
                <thead>
                  <tr>
                    <th>Empleado</th>
                    <th>Evento</th>
                    <th>Fecha y hora</th>
                    <th>Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {marcas.map((m) => (
                    <tr key={m.id}>
                      <td>{m.nombre}</td>
                      <td>{m.tipo === 'Entrada' ? 'Entrada al turno' : m.tipo}</td>
                      <td>{fechaLocal(m.fecha)}</td>
                      <td>
                        {m.tipo === 'Entrada'
                          ? m.tarde
                            ? 'Llegó tarde'
                            : 'A tiempo'
                          : m.exceso
                            ? `Excedió ${m.duracion_minutos - m.limite_minutos} min`
                            : m.limite_minutos && m.duracion_minutos !== null
                              ? `${m.duracion_minutos} de ${m.limite_minutos} min`
                              : m.sesion_activa && ultimas.get(m.id_vinculo)?.id === m.id
                                ? 'En curso'
                                : 'Registrado'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!marcas.length && <p>Sin movimientos en el rango elegido.</p>}
          </section>
        </>
      )}
    </section>
  );
}
