'use client';

import Link from 'next/link';
import NuevaReservaSalon from './NuevaReservaSalon';
import { useEffect, useState } from 'react';
import { usarSesion } from './Sesion';
import { api, fechaLocal } from '../../lib/api';
import { Campo, Mensaje, Modal } from './Controles';
import PrepararMesas from './PrepararMesas';
import CalendarioFinanzas from './CalendarioFinanzas';
import PlanoSalon, { HorariosMesa } from './PlanoSalon';

const horario = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export default function Salon() {
  const { reservasHabilitadas } = usarSesion();
  const [operacion, setOperacion] = useState(false);
  return (
    <>
      {reservasHabilitadas && (
        <nav className="tg-tabs" aria-label="Mesas y reservas">
          <button
            aria-current={!operacion ? 'page' : undefined}
            onClick={() => setOperacion(false)}
          >
            Nueva reserva
          </button>
          <button
            aria-current={operacion ? 'page' : undefined}
            onClick={() => setOperacion(true)}
          >
            Administrar salón
          </button>
        </nav>
      )}
      {reservasHabilitadas && !operacion ? (
        <NuevaReservaSalon />
      ) : (
        <AdministracionSalon />
      )}
    </>
  );
}

function AdministracionSalon() {
  const { sesion } = usarSesion();
  const gerente = sesion.rol_empresa === 'Gerente';
  const [fecha, setFecha] = useState(null);
  const [minuto, setMinuto] = useState(null);
  const [minutos, setMinutos] = useState(90);
  const [personas, setPersonas] = useState(2);
  const [datos, setDatos] = useState(null);
  const [seleccion, setSeleccion] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [revision, setRevision] = useState(0);
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState([]);
  const [panel, setPanel] = useState('plano');
  const [lista, setLista] = useState([]);
  const [historial, setHistorial] = useState([]);
  const [config, setConfig] = useState(null);
  const [reserva, setReserva] = useState(null);
  const [espera, setEspera] = useState(null);
  useEffect(() => {
    let vigente = true;
    let controlador;
    async function cargar() {
      controlador?.abort();
      controlador = new AbortController();
      try {
        const d = await api(
          `/salon/plano?${new URLSearchParams({ minutos, personas, ...(fecha ? { fecha } : {}), ...(minuto !== null ? { minuto } : {}) })}`,
          { signal: controlador.signal },
        );
        if (vigente) {
          setDatos(d);
          setError('');
        }
      } catch (e) {
        if (vigente && e.name !== 'AbortError') setError(e.message);
      }
    }
    cargar();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible' && !editando) cargar();
    }, 20000);
    return () => {
      vigente = false;
      controlador?.abort();
      clearInterval(t);
    };
  }, [fecha, minuto, minutos, personas, revision, editando]);
  useEffect(() => {
    if (panel === 'espera')
      api('/salon/espera')
        .then((r) => setLista(r.data))
        .catch((e) => setError(e.message));
    if (panel === 'historial')
      api('/salon/historial')
        .then((r) => setHistorial(r.data))
        .catch((e) => setError(e.message));
  }, [panel, revision]);
  useEffect(() => {
    if (gerente)
      api('/salon/configuracion')
        .then(setConfig)
        .catch((e) => setError(e.message));
  }, [gerente, revision]);
  async function enviar(ruta, body, method = 'POST') {
    if (ocupado) return;
    setOcupado(true);
    setError('');
    try {
      const r = await api(ruta, { method, ...(body === undefined ? {} : { body }) });
      setRevision((n) => n + 1);
      setAviso('Cambios guardados.');
      return r;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setOcupado(false);
    }
  }
  const d = datos;
  const mesas = editando ? borrador : d?.mesas || [];
  const mesa = mesas.find((m) => m.id === seleccion);
  const refrescar = () => setRevision((n) => n + 1);
  return (
    <div className="tg-salon">
      <div className="tg-section-heading">
        <div>
          <span className="tg-eyebrow">EL SALÓN, EN TIEMPO REAL</span>
          <h1>Mesas y horarios</h1>
          <p>
            Una mesa puede estar libre ahora y reservada más tarde. Explora el día antes
            de asignarla.
          </p>
        </div>
        <button
          className="tg-button tg-secondary"
          onClick={refrescar}
          disabled={editando || ocupado}
        >
          Actualizar
        </button>
      </div>
      <Mensaje error={error} aviso={aviso} />
      <div className="tg-salon-toolbar tg-card">
        <div>
          <strong>{fecha || d?.fecha || 'Hoy'}</strong>
          <small>{d?.zona_horaria} · actualización cada 20 s</small>
        </div>
        {d && (
          <CalendarioFinanzas
            desde={fecha || d.fecha}
            hasta={fecha || d.fecha}
            zona={d.zona_horaria}
            aplicar={(r) => {
              setFecha(r.desde);
              setSeleccion(null);
            }}
            titulo="Elegir día del salón"
            etiquetaBoton="Elegir día"
            soloDia
          />
        )}
        <button
          className="tg-button tg-secondary"
          onClick={() => {
            setFecha(null);
            setMinuto(null);
            setSeleccion(null);
          }}
        >
          Ahora
        </button>
        <Campo label="Hora de llegada">
          <input
            type="time"
            value={horario(minuto ?? d?.minuto ?? 720)}
            onChange={(e) => {
              if (e.target.value) {
                const [h, m] = e.target.value.split(':').map(Number);
                setMinuto(h * 60 + m);
              }
            }}
          />
        </Campo>
        <Campo label="Duración">
          <select value={minutos} onChange={(e) => setMinutos(Number(e.target.value))}>
            {[15, 30, 60, 90, 120, 180, 240].map((v) => (
              <option key={v} value={v}>
                {v} min
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Personas">
          <input
            type="number"
            min="1"
            max="1000"
            value={personas}
            onChange={(e) =>
              setPersonas(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))
            }
          />
        </Campo>
      </div>
      <nav className="tg-tabs" aria-label="Vistas del salón">
        {[
          ['plano', 'Plano y agenda'],
          ['espera', 'Lista de espera'],
          ['historial', 'Historial'],
          ...(gerente ? [['config', 'Reserva pública']] : []),
        ].map(([v, t]) => (
          <button
            key={v}
            aria-current={panel === v ? 'page' : undefined}
            onClick={() => setPanel(v)}
          >
            {t}
          </button>
        ))}
      </nav>
      {!d ? (
        <p role="status">Preparando el salón…</p>
      ) : panel === 'plano' ? (
        <>
          <div className="tg-salon-summary">
            <span>
              <b>{d.mesas.filter((m) => m.disponible).length}</b> mesas compatibles con
              este horario
            </span>
            <span>
              Apertura {horario(d.apertura)} — {horario(d.cierre)} · limpieza {d.limpieza}{' '}
              min
            </span>
            {gerente && (
              <button
                className="tg-button tg-secondary"
                onClick={() => {
                  setEditando(!editando);
                  setBorrador(d.mesas.map((m) => ({ ...m })));
                }}
              >
                {editando ? 'Cancelar edición' : 'Editar plano'}
              </button>
            )}
          </div>
          {editando && (
            <p className="tg-salon-estimate">
              Arrastra las mesas, o selecciónalas y usa las flechas del teclado. Los
              ajustes numéricos también permiten ubicarlas con precisión. Las mesas con el
              mismo nombre de grupo se asignan juntas.
            </p>
          )}
          <div className="tg-salon-layout">
            <PlanoSalon
              datos={{ ...d, mesas }}
              seleccion={mesa}
              elegir={(m) => setSeleccion(m.id)}
              editando={editando}
              mover={(id, x, y) =>
                setBorrador((ms) => ms.map((m) => (m.id === id ? { ...m, x, y } : m)))
              }
            />
            <aside className="tg-salon-aside tg-card" aria-live="polite">
              {mesa ? (
                <>
                  <span className="tg-eyebrow">
                    {mesa.disponible
                      ? 'DISPONIBLE EN ESTE HORARIO'
                      : 'CONSULTA LOS HORARIOS'}
                  </span>
                  <h2>{mesa.nombre}</h2>
                  {editando ? (
                    <>
                      <div className="tg-form-grid">
                        {[
                          ['zona', 'Zona', 'text'],
                          ['capacidad', 'Capacidad', 'number'],
                          ['x', 'Posición X', 'number'],
                          ['y', 'Posición Y', 'number'],
                          ['grupo', 'Grupo de mesas', 'text'],
                        ].map(([campo, label, tipo]) => (
                          <Campo label={label} key={campo}>
                            <input
                              type={tipo}
                              value={mesa[campo] ?? ''}
                              min={campo === 'capacidad' ? 1 : 0}
                              max={
                                campo === 'x'
                                  ? 4000
                                  : campo === 'y'
                                    ? 7000
                                    : campo === 'capacidad'
                                      ? 1000
                                      : undefined
                              }
                              maxLength={60}
                              onChange={(e) =>
                                setBorrador((ms) =>
                                  ms.map((m) =>
                                    m.id === mesa.id
                                      ? {
                                          ...m,
                                          [campo]:
                                            tipo === 'number'
                                              ? Number(e.target.value)
                                              : e.target.value || null,
                                        }
                                      : m,
                                  ),
                                )
                              }
                            />
                          </Campo>
                        ))}
                        <Campo label="Forma">
                          <select
                            aria-label="Forma"
                            value={mesa.forma}
                            onChange={(e) =>
                              setBorrador((ms) =>
                                ms.map((m) =>
                                  m.id === mesa.id ? { ...m, forma: e.target.value } : m,
                                ),
                              )
                            }
                          >
                            {['redonda', 'cuadrada', 'larga'].map((f) => (
                              <option key={f}>{f}</option>
                            ))}
                          </select>
                        </Campo>
                      </div>
                      <label className="tg-check">
                        <input
                          type="checkbox"
                          checked={mesa.publica}
                          onChange={(e) =>
                            setBorrador((ms) =>
                              ms.map((m) =>
                                m.id === mesa.id
                                  ? { ...m, publica: e.target.checked }
                                  : m,
                              ),
                            )
                          }
                        />
                        Ofrecer esta mesa en la reserva pública
                      </label>
                    </>
                  ) : (
                    <>
                      <HorariosMesa mesa={mesa} datos={d} />
                      {mesa.ocupacion ? (
                        <div className="tg-salon-actions">
                          <Link
                            href={`/nuevo-pedido?mesa=${mesa.id}&visita=${mesa.ocupacion.id}`}
                            className="tg-button tg-primary"
                          >
                            Nuevo pedido de esta visita
                          </Link>
                          <button
                            className="tg-button tg-secondary"
                            disabled={ocupado}
                            onClick={() =>
                              enviar(`/salon/visitas/${mesa.ocupacion.id}/salida`)
                            }
                          >
                            Registrar salida · pasar a limpieza
                          </button>
                        </div>
                      ) : (
                        <div className="tg-salon-actions">
                          {mesa.estado_actual === 'Libre' && (
                            <button
                              className="tg-button tg-primary"
                              disabled={ocupado}
                              onClick={async () => {
                                const r = await enviar('/salon/llegadas', {
                                  id_mesa: mesa.id,
                                  personas,
                                  minutos,
                                  id_espera: espera?.id || null,
                                });
                                if (r) setEspera(null);
                              }}
                            >
                              Sentar {espera ? espera.cliente : 'grupo ahora'}
                            </button>
                          )}
                          {d.reservas_habilitadas && mesa.disponible && (
                            <button
                              className="tg-button tg-secondary"
                              onClick={() => setReserva(mesa)}
                            >
                              Reservar este horario
                            </button>
                          )}
                          <button
                            className="tg-button tg-secondary"
                            disabled={ocupado}
                            onClick={() =>
                              enviar(`/salon/mesas/${mesa.id}/estado`, {
                                estado: 'Libre',
                                motivo: 'Limpieza terminada por el personal',
                              })
                            }
                          >
                            Marcar libre · limpieza terminada
                          </button>
                          <button
                            className="tg-link-button"
                            disabled={ocupado}
                            onClick={() =>
                              enviar(`/salon/mesas/${mesa.id}/estado`, {
                                estado:
                                  mesa.estado_actual === 'FueraServicio'
                                    ? 'Limpieza'
                                    : 'FueraServicio',
                                motivo: 'Cambio operativo desde el plano',
                              })
                            }
                          >
                            {mesa.estado_actual === 'FueraServicio'
                              ? 'Volver a limpieza'
                              : 'Poner fuera de servicio'}
                          </button>
                        </div>
                      )}
                      {d.reservas_habilitadas &&
                        mesa.intervalos
                          .filter((r) => r.id_reserva)
                          .map((r) => (
                            <div
                              key={r.id_reserva}
                              className="tg-salon-reservation-actions"
                            >
                              <strong>{r.cliente || 'Reserva'}</strong>
                              <button
                                disabled={ocupado}
                                onClick={() =>
                                  enviar('/salon/llegadas', {
                                    id_mesa: mesa.id,
                                    personas: mesa.capacidad_grupo,
                                    minutos,
                                    id_reserva: r.id_reserva,
                                  })
                                }
                              >
                                Registrar llegada
                              </button>
                              <button
                                disabled={ocupado}
                                onClick={() =>
                                  enviar(`/reservas/${r.id_reserva}/ausencia`)
                                }
                              >
                                No se presentó
                              </button>
                              <Link href="/panel/reservas">Ver o editar reserva</Link>
                            </div>
                          ))}
                    </>
                  )}
                </>
              ) : (
                <div className="tg-salon-empty">
                  <span aria-hidden="true">⌖</span>
                  <h2>Elige tu mesa</h2>
                  <p>
                    Presiona una mesa, incluso las grises, para ver cuándo está ocupada y
                    sus ventanas libres.
                  </p>
                  {espera && (
                    <p>
                      Asignando mesa a {espera.cliente} · {espera.personas} personas
                    </p>
                  )}
                </div>
              )}
            </aside>
          </div>
          {editando && (
            <button
              className="tg-button tg-primary"
              disabled={ocupado}
              onClick={async () => {
                const r = await enviar(
                  '/salon/plano',
                  {
                    mesas: borrador.map((m) => ({
                      id: m.id,
                      x: m.x,
                      y: m.y,
                      zona: m.zona,
                      forma: m.forma,
                      capacidad: m.capacidad || 1,
                      grupo: m.grupo || null,
                      publica: m.publica,
                    })),
                  },
                  'PATCH',
                );
                if (r) setEditando(false);
              }}
            >
              Guardar plano y agrupaciones
            </button>
          )}
          {gerente && (
            <details className="tg-card">
              <summary>Agregar o preparar mesas</summary>
              <PrepararMesas guardar={refrescar} />
            </details>
          )}
        </>
      ) : panel === 'espera' ? (
        <section className="tg-card">
          <h2>Lista de espera</h2>
          <form
            className="tg-salon-toolbar"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              if (
                await enviar('/salon/espera', {
                  cliente: f.get('cliente'),
                  telefono: f.get('telefono') || null,
                  personas: Number(f.get('personas')),
                })
              )
                form.reset();
            }}
          >
            <Campo label="Cliente en espera">
              <input name="cliente" required maxLength="100" />
            </Campo>
            <Campo label="Teléfono">
              <input name="telefono" type="tel" maxLength="30" />
            </Campo>
            <Campo label="Personas en espera">
              <input
                name="personas"
                type="number"
                min="1"
                max="1000"
                defaultValue="2"
                required
              />
            </Campo>
            <button className="tg-button tg-primary" disabled={ocupado}>
              Anotar en espera
            </button>
          </form>
          {lista.map((r) => (
            <div className="tg-salon-wait" key={r.id}>
              <div>
                <strong>{r.cliente}</strong>
                <small>
                  {r.personas} personas · desde {fechaLocal(r.fecha)}
                </small>
              </div>
              <button
                onClick={() => {
                  setEspera(r);
                  setPersonas(r.personas);
                  setPanel('plano');
                  setSeleccion(null);
                }}
              >
                Asignar mesa
              </button>
              <button
                disabled={ocupado}
                onClick={() => enviar(`/salon/espera/${r.id}/cancelar`)}
              >
                Retirar
              </button>
            </div>
          ))}
          {!lista.length && <p>No hay personas en espera.</p>}
        </section>
      ) : panel === 'historial' ? (
        <section className="tg-card">
          <h2>Historial del salón</h2>
          <p className="tg-muted">Últimos 30 movimientos con responsable y fecha.</p>
          {historial.map((r) => (
            <div className="tg-salon-event" key={r.id}>
              <strong>{r.accion}</strong>
              <span>
                {fechaLocal(r.fecha)} ·{' '}
                {r.id_usuario ? `Responsable #${r.id_usuario}` : 'Reserva pública'}
              </span>
              <p>{r.detalle}</p>
            </div>
          ))}
        </section>
      ) : (
        config && (
          <section className="tg-card">
            <h2>Reserva pública opcional</h2>
            <p>
              Comparte el enlace solo cuando quieras recibir reservas. En «Editar plano»
              eliges las mesas públicas. Las mesas agrupadas deben estar habilitadas
              juntas.
            </p>
            <form
              className="tg-form"
              onSubmit={async (e) => {
                e.preventDefault();
                await enviar(
                  '/salon/configuracion',
                  {
                    publica: config.publica,
                    apertura: config.apertura,
                    cierre: config.cierre,
                    duracion: config.duracion,
                    limpieza: config.limpieza,
                  },
                  'PATCH',
                );
              }}
            >
              <label className="tg-check">
                <input
                  type="checkbox"
                  checked={config.publica}
                  onChange={(e) => setConfig({ ...config, publica: e.target.checked })}
                />
                Permitir reservas públicas en esta sucursal
              </label>
              <div className="tg-form-grid">
                {[
                  ['apertura', 'Apertura'],
                  ['cierre', 'Cierre'],
                ].map(([k, label]) => (
                  <Campo label={label} key={k}>
                    <input
                      type="time"
                      required
                      value={horario(config[k])}
                      onChange={(e) => {
                        if (e.target.value) {
                          const [h, m] = e.target.value.split(':').map(Number);
                          setConfig({ ...config, [k]: h * 60 + m });
                        }
                      }}
                    />
                  </Campo>
                ))}
                {[
                  ['duracion', 'Duración de la visita (min)', 15, 480],
                  ['limpieza', 'Tiempo de limpieza (min)', 0, 120],
                ].map(([k, label, min, max]) => (
                  <Campo label={label} key={k}>
                    <input
                      type="number"
                      min={min}
                      max={max}
                      required
                      value={config[k]}
                      onChange={(e) =>
                        setConfig({ ...config, [k]: Number(e.target.value) })
                      }
                    />
                  </Campo>
                ))}
              </div>
              <button className="tg-button tg-primary" disabled={ocupado}>
                Guardar reserva pública
              </button>
            </form>
            {config.publica && config.codigo && (
              <p>
                <Link href={`/reservar?local=${config.codigo}`} target="_blank">
                  Abrir enlace de reservas de esta sucursal ↗
                </Link>
              </p>
            )}
          </section>
        )
      )}
      {reserva && (
        <Modal titulo="Reservar este horario" cerrar={() => setReserva(null)}>
          <p>
            {reserva.nombre} · {fecha || d.fecha} · {horario(minuto ?? d?.minuto ?? 720)}{' '}
            · {minutos} min
          </p>
          <form
            className="tg-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const r = await enviar('/reservas/', {
                id_mesa: reserva.id,
                cliente: f.get('cliente'),
                telefono: f.get('telefono') || null,
                personas,
                inicio: d.inicio + 'Z',
                fin: d.fin + 'Z',
              });
              if (r) setReserva(null);
            }}
          >
            <Campo label="Nombre para la reserva">
              <input name="cliente" required maxLength="100" />
            </Campo>
            <Campo label="Teléfono para la reserva">
              <input name="telefono" maxLength="30" type="tel" />
            </Campo>
            <button className="tg-button tg-primary" disabled={ocupado}>
              Confirmar reserva
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
