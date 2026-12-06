'use client';
import SelectorTemporal from './SelectorTemporal';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, listarTodo } from '../../lib/api';
import { usarSesion } from './Sesion';
import { Mensaje, Modal } from './Controles';
import MiTurno from './MiTurno';
import FiltroAsistencia from './FiltroAsistencia';
import CalendarioFinanzas from './CalendarioFinanzas';

const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const fechaHoy = () => new Date().toISOString().slice(0, 10);

export default function Asistencia() {
  const { sesion } = usarSesion();
  if (sesion.rol_empresa !== 'Gerente') return <MiTurno />;
  return (
    <PanelAsistencia
      activo={sesion.modulos?.asistencia === true}
      bitacora={sesion.modulos?.bitacora === true}
    />
  );
}

function PanelAsistencia({ activo, bitacora }) {
  const [personal, setPersonal] = useState([]);
  const [horarios, setHorarios] = useState([]);
  const [pausas, setPausas] = useState({});
  const [marcas, setMarcas] = useState([]);
  const [actuales, setActuales] = useState([]);
  const [resumen, setResumen] = useState({ entradas: 0, a_tiempo: 0, tarde: 0 });
  const [zona, setZona] = useState('America/Tegucigalpa');
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [empleado, setEmpleado] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('');
  const [ajustar, setAjustar] = useState(null);
  const [estadoNuevo, setEstadoNuevo] = useState('En linea');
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
    if (!activo && !bitacora) return;
    const r = await api(
      `/asistencia/panel?${new URLSearchParams({ desde, hasta, pagina, por_pagina: 10, ...(empleado ? { empleado } : {}), ...(estadoFiltro ? { estado: estadoFiltro } : {}) })}`,
      {
        signal: new AbortController().signal,
      },
    );
    setZona(r.zona_horaria);
    setMarcas(r.items);
    setActuales(r.actuales);
    setResumen(r.resumen);
    setTotal(r.total);
  }
  useEffect(() => {
    cargar().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!activo && !bitacora) return;
    cargarMarcas().catch((e) => setError(e.message));
    const reloj = setInterval(() => {
      if (document.visibilityState === 'visible') cargarMarcas().catch(() => {});
    }, 15000);
    return () => clearInterval(reloj);
  }, [activo, bitacora, desde, hasta, pagina, empleado, estadoFiltro]);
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
  const ultimas = new Map(actuales.map((m) => [m.id_vinculo, m]));
  async function cambiarEmpleado() {
    setOcupado(true);
    setError('');
    try {
      await api(`/asistencia/empleados/${ajustar.id_vinculo}/estado`, {
        method: 'POST',
        body: { estado: estadoNuevo },
      });
      setAjustar(null);
      await cargarMarcas();
      setAviso('Estado actualizado. El cambio queda registrado en la bitácora.');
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
          <span className="tg-eyebrow">EQUIPO EN TIEMPO REAL</span>
          <h1>Asistencia y turnos</h1>
          <p>
            Configura jornadas y pausas de Administradores y Meseros. La hora se evalúa en
            la zona horaria de la empresa.
          </p>
        </div>
      </div>
      <Mensaje error={error} aviso={aviso} />
      {ajustar && (
        <Modal
          titulo={`Cambiar auxiliar de ${ajustar.nombre}`}
          cerrar={() => !ocupado && setAjustar(null)}
        >
          <Mensaje error={error} />
          <p>Este cambio afecta el punch aunque la persona haya cerrado sesión.</p>
          <label className="tg-field">
            Nuevo estado
            <select value={estadoNuevo} onChange={(e) => setEstadoNuevo(e.target.value)}>
              {[...new Set(['En linea', ...Object.keys(pausas), ajustar.tipo])]
                .filter((s) => s !== 'Entrada')
                .map((s) => (
                  <option key={s} value={s}>
                    {s === 'En linea' ? 'Disponible / En línea' : s}
                  </option>
                ))}
            </select>
          </label>
          <button
            className="tg-button tg-primary"
            disabled={
              ocupado ||
              estadoNuevo === (ajustar.tipo === 'Entrada' ? 'En linea' : ajustar.tipo)
            }
            onClick={cambiarEmpleado}
          >
            Confirmar cambio
          </button>
        </Modal>
      )}
      {!activo && (
        <div className="tg-card">
          <strong>Módulo apagado</strong>
          <p>
            Configura primero los horarios y después actívalo en Configuración → Atención
            por sucursal → Módulos y funciones. Al activarlo, el personal necesitará un
            horario para ingresar.
          </p>
          <Link className="tg-button tg-primary" href="/panel/operacion">
            Abrir módulos
          </Link>
        </div>
      )}
      <div className="tg-attendance-grid">
        <section className="tg-card">
          <h2>Estados disponibles para el punch</h2>
          <p>
            “En línea” viene incluido. Agrega estados como Lunch, Break o Meeting; los
            empleados de esta empresa podrán elegirlos y cada uno tendrá un tiempo máximo.
            Deja los minutos vacíos para un auxiliar sin límite.
          </p>
          {Object.entries(pausas).map(([nombre, minutos]) => (
            <div className="tg-attendance-policy" key={nombre}>
              <strong>{nombre}</strong>
              <label>
                Máximo{' '}
                <input
                  type="number"
                  min="1"
                  max="720"
                  value={minutos ?? ''}
                  placeholder="Sin límite"
                  onChange={(e) =>
                    setPausas({
                      ...pausas,
                      [nombre]: e.target.value === '' ? null : Number(e.target.value),
                    })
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
              value={nuevaDuracion ?? ''}
              placeholder="Sin límite"
              onChange={(e) =>
                setNuevaDuracion(e.target.value === '' ? null : Number(e.target.value))
              }
            />
            <button
              type="button"
              onClick={() => {
                const nombre = nuevoNombre.trim();
                const repetido = Object.keys(pausas).some(
                  (actual) => actual.toLocaleLowerCase() === nombre.toLocaleLowerCase(),
                );
                if (!nombre) {
                  setError('Escribe el nombre del estado, por ejemplo Lunch o Meeting.');
                  return;
                }
                if (repetido || ['Entrada', 'Salida', 'En linea'].includes(nombre)) {
                  setError('Ese estado ya existe o está reservado por el sistema.');
                  return;
                }
                if (Object.keys(pausas).length >= 12) {
                  setError('Puedes configurar hasta 12 estados personalizados.');
                  return;
                }
                if (
                  nuevaDuracion !== null &&
                  (!Number.isInteger(nuevaDuracion) ||
                    nuevaDuracion < 1 ||
                    nuevaDuracion > 720)
                ) {
                  setError('El tiempo máximo debe estar entre 1 y 720 minutos.');
                  return;
                }
                setError('');
                setAviso(
                  `${nombre} está en la lista. Guarda los estados para aplicarlo.`,
                );
                setPausas({ ...pausas, [nombre]: nuevaDuracion });
                setNuevoNombre('');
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
            Guardar estados
          </button>
        </section>
        <section className="tg-card">
          <h2>Horario de cada persona</h2>
          <p>El personal puede iniciar sesión durante todo su turno asignado.</p>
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
                      <SelectorTemporal
                        required
                        tipo="time"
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
                      <SelectorTemporal
                        required
                        tipo="time"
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
      {(activo || bitacora) && (
        <>
          {bitacora && (
            <div className="tg-attendance-metrics">
              <div>
                <span>Entradas registradas</span>
                <strong>{resumen.entradas}</strong>
              </div>
              <div>
                <span>A tiempo</span>
                <strong>{resumen.a_tiempo}</strong>
              </div>
              <div>
                <span>Tarde</span>
                <strong>{resumen.tarde}</strong>
              </div>
            </div>
          )}
          <div className="tg-attendance-live">
            {[...ultimas.values()]
              .filter((m) => m.turno_activo)
              .map((m) => (
                <div className="tg-card" key={m.id_vinculo}>
                  <span className="tg-status is-active">Turno activo</span>
                  <strong>{m.nombre}</strong>
                  <small>{m.tipo === 'Entrada' ? 'En línea' : m.tipo}</small>
                  <button
                    className="tg-button tg-secondary"
                    onClick={() => {
                      setAjustar(m);
                      setEstadoNuevo(m.tipo === 'Entrada' ? 'En linea' : m.tipo);
                    }}
                  >
                    Cambiar auxiliar
                  </button>
                  {m.exceso && (
                    <b>Pausa excedida por {m.duracion_minutos - m.limite_minutos} min</b>
                  )}
                </div>
              ))}
          </div>
          {bitacora ? (
            <section
              className="tg-card tg-admin-logbook"
              aria-label="Bitácora del equipo"
            >
              <div className="tg-attendance-heading">
                <div>
                  <h2>Actividad e historial</h2>
                  <p>
                    Las pausas largas quedan registradas; revisa contexto antes de sacar
                    conclusiones.
                  </p>
                </div>
                <CalendarioFinanzas
                  desde={desde}
                  hasta={hasta}
                  zona={zona}
                  titulo="Fechas de la bitácora"
                  etiquetaBoton="Elegir fechas"
                  aplicar={(rango) => {
                    setDesde(rango.desde);
                    setHasta(rango.hasta);
                    setPagina(1);
                  }}
                />
              </div>
              <div className="tg-logbook-filters">
                <FiltroAsistencia
                  label="Empleado"
                  valor={empleado}
                  buscar
                  opciones={[
                    {
                      valor: '',
                      nombre: 'Todo el equipo',
                      detalle: `${personal.length} personas`,
                    },
                    ...personal.map((p) => ({
                      valor: p.id,
                      nombre: p.nombre_usuario,
                      detalle: p.rol,
                    })),
                  ]}
                  cambiar={(valor) => {
                    setEmpleado(valor);
                    setPagina(1);
                  }}
                />
                <FiltroAsistencia
                  label="Evento"
                  valor={estadoFiltro}
                  opciones={[
                    { valor: '', nombre: 'Todos los eventos' },
                    ...[
                      ...new Set([
                        'Entrada',
                        'En linea',
                        'Salida',
                        ...Object.keys(pausas),
                        ...marcas.map((m) => m.tipo),
                      ]),
                    ].map((valor) => ({
                      valor,
                      nombre: valor === 'En linea' ? 'En línea' : valor,
                    })),
                  ]}
                  cambiar={(valor) => {
                    setEstadoFiltro(valor);
                    setPagina(1);
                  }}
                />
                {(empleado || estadoFiltro) && (
                  <button
                    className="tg-logbook-clear"
                    onClick={() => {
                      setEmpleado('');
                      setEstadoFiltro('');
                      setPagina(1);
                    }}
                  >
                    Ver todo el equipo
                  </button>
                )}
              </div>
              <div className="tg-logbook-caption">
                <span>
                  {desde === hasta ? desde : `${desde} — ${hasta}`} · {zona}
                </span>
                <span>{total} movimientos</span>
              </div>
              <ol className="tg-team-timeline" aria-label="Movimientos del equipo">
                {marcas.map((m) => {
                  const online = ['Entrada', 'En linea'].includes(m.tipo);
                  const tono = online
                    ? 'online'
                    : m.tipo === 'Salida'
                      ? 'ended'
                      : /lunch|almuerzo/i.test(m.tipo)
                        ? 'lunch'
                        : 'aux';
                  return (
                    <li key={m.id} className={`tone-${tono}`}>
                      <div className="tg-team-timeline-track">
                        <i className="tg-punch-dot" />
                      </div>
                      <div className="tg-team-timeline-content">
                        <div>
                          <strong>{m.nombre}</strong>
                          <time dateTime={`${m.fecha}Z`}>
                            {new Date(`${m.fecha}Z`).toLocaleTimeString('es-HN', {
                              timeZone: zona,
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </time>
                        </div>
                        <div>
                          <span className="tg-logbook-state">
                            {m.tipo === 'Entrada'
                              ? 'Entrada · En línea'
                              : m.tipo === 'En linea'
                                ? 'En línea'
                                : m.tipo}
                          </span>
                          <span>
                            {m.duracion_minutos} min
                            {m.turno_activo && ultimas.get(m.id_vinculo)?.id === m.id
                              ? ' · En curso'
                              : ''}
                          </span>
                        </div>
                        <small className={m.exceso || m.tarde ? 'is-warning' : ''}>
                          {new Date(`${m.fecha}Z`).toLocaleDateString('es-HN', {
                            timeZone: zona,
                          })}{' '}
                          ·{' '}
                          {m.tipo === 'Entrada'
                            ? m.tarde
                              ? 'Llegó tarde'
                              : 'A tiempo'
                            : m.exceso
                              ? `Excedió ${m.duracion_minutos - m.limite_minutos} min`
                              : m.limite_minutos
                                ? `Máximo ${m.limite_minutos} min`
                                : m.tipo === 'Salida'
                                  ? 'Turno finalizado'
                                  : online
                                    ? 'Disponible para atender'
                                    : 'Sin límite de pausa'}
                        </small>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {!marcas.length && (
                <div className="tg-logbook-empty">
                  No hay movimientos con estos filtros. Prueba con otra persona o fecha.
                </div>
              )}
              <nav
                className="tg-attendance-pagination"
                aria-label="Páginas del historial"
              >
                <button
                  className="tg-button tg-secondary"
                  disabled={pagina <= 1}
                  onClick={() => setPagina(pagina - 1)}
                >
                  Anterior
                </button>
                <span>
                  Página {pagina} de {Math.max(1, Math.ceil(total / 10))}
                </span>
                <button
                  className="tg-button tg-secondary"
                  disabled={pagina * 10 >= total}
                  onClick={() => setPagina(pagina + 1)}
                >
                  Siguiente
                </button>
              </nav>
            </section>
          ) : (
            <section className="tg-card tg-logbook-disabled">
              <h2>Bitácora desactivada</h2>
              <p>
                El punch sigue funcionando. Puedes habilitar la consulta del historial
                desde Configuración → Atención por sucursal → Módulos y funciones.
              </p>
              <Link href="/panel/configuracion" className="tg-button tg-secondary">
                Configurar módulos
              </Link>
            </section>
          )}
        </>
      )}
    </section>
  );
}
