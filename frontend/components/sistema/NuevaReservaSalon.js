'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { Campo, Mensaje, Modal } from './Controles';
import { usarSesion } from './Sesion';
import PrepararMesas from './PrepararMesas';
import CalendarioFinanzas from './CalendarioFinanzas';
import HoraReserva from './HoraReserva';
import PlanoSalon, { HorariosMesa, horaSalon } from './PlanoSalon';
import EsqueletoCarga from './EsqueletoCarga';

export default function NuevaReservaSalon({ terminar }) {
  const { sesion } = usarSesion();
  const [configurando, setConfigurando] = useState(false);
  const [contexto, setContexto] = useState(null);
  const [filtros, setFiltros] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [seleccion, setSeleccion] = useState(null);
  const [mostrarTodas, setMostrarTodas] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmada, setConfirmada] = useState(null);
  const solicitud = useRef(0);
  const busqueda = useRef(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    const controlador = new AbortController();
    api('/salon/plano', { signal: controlador.signal })
      .then((d) => {
        setContexto(d);
        const proximaHora = Math.max(d.apertura, Math.ceil(d.minuto / 15) * 15);
        const siguienteDia = proximaHora + d.duracion > d.cierre;
        const fechaInicial = siguienteDia
          ? new Date(Date.parse(`${d.fecha}T12:00:00Z`) + 86400000)
              .toISOString()
              .slice(0, 10)
          : d.fecha;
        setFiltros({
          fecha: fechaInicial,
          minuto: siguienteDia ? d.apertura : proximaHora,
          minutos: d.duracion,
          personas: 2,
          ajuste_exacto: true,
        });
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      });
    return () => {
      solicitud.current += 1;
      controlador.abort();
      busqueda.current?.abort();
    };
  }, []);
  function cambiar(cambios) {
    if (guardando) return;
    busqueda.current?.abort();
    solicitud.current += 1;
    setFiltros((f) => ({ ...f, ...cambios }));
    setResultado(null);
    setSeleccion(null);
    setMostrarTodas(false);
    setError('');
    setOcupado(false);
  }
  async function buscar(e) {
    e.preventDefault();
    busqueda.current?.abort();
    busqueda.current = new AbortController();
    const numero = ++solicitud.current;
    setOcupado(true);
    setResultado(null);
    setSeleccion(null);
    setMostrarTodas(false);
    setError('');
    try {
      const d = await api(`/salon/plano?${new URLSearchParams(filtros)}`, {
        signal: busqueda.current.signal,
      });
      if (numero === solicitud.current) setResultado(d);
    } catch (e) {
      if (numero === solicitud.current && e.name !== 'AbortError') setError(e.message);
    } finally {
      if (numero === solicitud.current) setOcupado(false);
    }
  }
  useEffect(() => {
    if (!resultado || guardando) return;
    let vigente = true;
    let controlador;
    async function actualizar() {
      if (document.visibilityState !== 'visible') return;
      controlador?.abort();
      controlador = new AbortController();
      try {
        const d = await api(`/salon/plano?${new URLSearchParams(filtros)}`, {
          signal: controlador.signal,
        });
        if (vigente) setResultado(d);
      } catch (e) {
        if (vigente && e.name !== 'AbortError') setError(e.message);
      }
    }
    const intervalo = setInterval(actualizar, 20000);
    window.addEventListener('focus', actualizar);
    document.addEventListener('visibilitychange', actualizar);
    return () => {
      vigente = false;
      controlador?.abort();
      clearInterval(intervalo);
      window.removeEventListener('focus', actualizar);
      document.removeEventListener('visibilitychange', actualizar);
    };
  }, [
    resultado?.inicio,
    resultado?.fin,
    resultado?.fecha,
    filtros,
    guardando,
    !!resultado,
  ]);
  const mesa = resultado?.mesas.find((m) => m.id === seleccion);
  const hora = (minuto) =>
    `${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;
  if (confirmada)
    return (
      <section className="tg-card tg-reserva-confirmada" role="status">
        <span className="tg-eyebrow">RESERVA CONFIRMADA</span>
        <h2>La mesa está reservada</h2>
        <p>
          {confirmada.cliente} · {confirmada.mesa} · {confirmada.fecha} ·{' '}
          {confirmada.hora}
        </p>
        <p>Cuando el cliente llegue, registra su llegada desde la agenda de reservas.</p>
        <button
          className="tg-button tg-primary"
          onClick={() => {
            setConfirmada(null);
            setResultado(null);
            setSeleccion(null);
          }}
        >
          Crear otra reserva
        </button>
        {terminar && (
          <button className="tg-button tg-secondary" onClick={terminar}>
            Volver a reservas
          </button>
        )}
      </section>
    );
  return (
    <section className="tg-salon tg-reserva-recepcion">
      <div className="tg-section-heading">
        <div>
          <span className="tg-eyebrow">RECEPCIÓN</span>
          <h1>Nueva reserva</h1>
          <p>Busca un horario, elige una mesa y confirma los datos del cliente.</p>
        </div>
        {terminar && (
          <button className="tg-button tg-secondary" onClick={terminar}>
            Volver a reservas
          </button>
        )}
      </div>
      <ol className="tg-reserva-pasos" aria-label="Pasos para reservar">
        {['Buscar disponibilidad', 'Elegir mesa', 'Confirmar reserva'].map((p, i) => (
          <li
            key={p}
            aria-current={
              i === (!resultado ? 0 : mesa?.disponible ? 2 : 1) ? 'step' : undefined
            }
          >
            <b>{i + 1}</b>
            {p}
          </li>
        ))}
      </ol>
      <Mensaje error={error} />
      {sesion.rol_empresa === 'Gerente' && (
        <button className="tg-button tg-secondary" onClick={() => setConfigurando(true)}>
          Configurar mesas y capacidades
        </button>
      )}
      {configurando && (
        <Modal
          titulo="Mesas y capacidades del local"
          cerrar={() => setConfigurando(false)}
        >
          <PrepararMesas
            guardar={() => {
              setResultado(null);
              setSeleccion(null);
            }}
          />
        </Modal>
      )}
      {!filtros ? (
        <EsqueletoCarga tipo="panel" etiqueta="Preparando la búsqueda…" />
      ) : !contexto.reservas_habilitadas ? (
        <p>Las reservas están deshabilitadas en este local.</p>
      ) : (
        <>
          <form
            className="tg-card tg-salon-toolbar"
            onSubmit={buscar}
            aria-label="Buscar disponibilidad"
            inert={guardando}
          >
            <div>
              <strong>{filtros.fecha}</strong>
              <small>Hora del local · {contexto.zona_horaria}</small>
              <CalendarioFinanzas
                desde={filtros.fecha}
                hasta={filtros.fecha}
                zona={contexto.zona_horaria}
                aplicar={(r) => cambiar({ fecha: r.desde })}
                titulo="Elige el día de la reserva"
                etiquetaBoton="Elegir día de reserva"
                soloDia
              />
            </div>
            <HoraReserva
              minuto={filtros.minuto}
              apertura={contexto.apertura}
              cierre={contexto.cierre}
              duracion={filtros.minutos}
              cambiar={(minuto) => cambiar({ minuto })}
            />
            <Campo label="Duración">
              <select
                value={filtros.minutos}
                onChange={(e) => cambiar({ minutos: Number(e.target.value) })}
              >
                {[...new Set([30, 60, 90, 120, 180, 240, filtros.minutos])]
                  .sort((a, b) => a - b)
                  .map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
              </select>
            </Campo>
            <Campo label="Personas">
              <input
                type="number"
                required
                min="1"
                max="1000"
                value={filtros.personas}
                onChange={(e) => cambiar({ personas: e.target.value })}
              />
            </Campo>
            <Campo label="Tamaño de mesa">
              <select
                value={String(filtros.ajuste_exacto)}
                onChange={(e) => cambiar({ ajuste_exacto: e.target.value === 'true' })}
              >
                <option value="true">Mesa de {filtros.personas} plazas</option>
                <option value="false">Permitir mesas más grandes</option>
              </select>
            </Campo>
            <button className="tg-button tg-primary" disabled={ocupado}>
              {ocupado ? 'Buscando…' : 'Buscar disponibilidad'}
            </button>
          </form>
          {!resultado ? (
            <div className="tg-card tg-salon-empty">
              <h2>¿Para cuándo necesita la mesa?</h2>
              <p>
                Elige el día, la hora y cuántas personas vienen. Presiona Buscar
                disponibilidad para ver las mesas de ese horario.
              </p>
            </div>
          ) : (
            <>
              <div className="tg-salon-summary" role="status">
                <strong>
                  {resultado.mesas.filter((m) => m.disponible).length} mesas disponibles
                </strong>
                <span>
                  {resultado.fecha} ·{' '}
                  {horaSalon(resultado.inicio, resultado.zona_horaria)} —{' '}
                  {horaSalon(resultado.fin, resultado.zona_horaria)} · {filtros.personas}{' '}
                  personas
                </span>
              </div>
              {resultado.mesas.some((m) => m.capacidad_grupo === null) && (
                <p className="tg-salon-estimate">
                  Hay mesas sin capacidad configurada. El gerente debe indicar sus plazas
                  en Configuración o Administrar salón antes de ofrecerlas.
                </p>
              )}
              {!resultado.mesas.some((m) => m.disponible) && (
                <p className="tg-salon-estimate">
                  No hay mesas disponibles para esta búsqueda. Consulta los horarios de
                  una mesa o prueba otra hora.
                </p>
              )}
              <button
                className="tg-button tg-secondary"
                onClick={() => {
                  setMostrarTodas(!mostrarTodas);
                  setSeleccion(null);
                }}
              >
                {mostrarTodas
                  ? 'Ver solo mesas disponibles'
                  : 'Consultar mesas no disponibles'}
              </button>
              <div className="tg-salon-layout">
                <PlanoSalon
                  datos={{
                    ...resultado,
                    mesas: mostrarTodas
                      ? resultado.mesas
                      : resultado.mesas.filter((m) => m.disponible),
                  }}
                  seleccion={mesa}
                  elegir={(m) => {
                    if (!guardando) setSeleccion(m.id);
                  }}
                />
                <aside className="tg-card tg-salon-aside">
                  {!mesa ? (
                    <div className="tg-salon-empty">
                      <h2>Elige una mesa en el plano</h2>
                      <p>
                        Las mesas verdes están disponibles para todo el horario. Presiona
                        una mesa ocupada para consultar otras horas.
                      </p>
                    </div>
                  ) : (
                    <>
                      <span className="tg-eyebrow">
                        {mesa.disponible
                          ? 'TU MESA SELECCIONADA'
                          : 'NO DISPONIBLE EN ESTE HORARIO'}
                      </span>
                      <h2>{mesa.nombre}</h2>
                      <p>
                        {mesa.zona} ·{' '}
                        {mesa.capacidad_grupo
                          ? `Capacidad para ${mesa.capacidad_grupo} personas`
                          : 'Capacidad sin definir'}
                        {mesa.grupo ? ` · grupo ${mesa.grupo}` : ''}
                      </p>
                      {mesa.disponible ? (
                        <form
                          className="tg-form"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (ocupado) return;
                            const f = new FormData(e.currentTarget);
                            setOcupado(true);
                            setGuardando(true);
                            setError('');
                            try {
                              await api('/reservas/', {
                                method: 'POST',
                                body: {
                                  id_mesa: mesa.id,
                                  personas: Number(filtros.personas),
                                  inicio: resultado.inicio + 'Z',
                                  fin: resultado.fin + 'Z',
                                  cliente: f.get('cliente'),
                                  telefono: f.get('telefono') || null,
                                  nota: f.get('nota') || null,
                                },
                              });
                              setConfirmada({
                                cliente: f.get('cliente'),
                                mesa: mesa.nombre,
                                fecha: resultado.fecha,
                                hora: horaSalon(resultado.inicio, resultado.zona_horaria),
                              });
                            } catch (e) {
                              setError(e.message);
                              setResultado(null);
                              setSeleccion(null);
                            } finally {
                              setOcupado(false);
                              setGuardando(false);
                            }
                          }}
                        >
                          <Campo label="Nombre para la reserva">
                            <input name="cliente" required maxLength="100" />
                          </Campo>
                          <Campo label="Teléfono para la reserva">
                            <input name="telefono" type="tel" maxLength="30" />
                          </Campo>
                          <Campo label="Nota para la reserva">
                            <textarea name="nota" maxLength="500" />
                          </Campo>
                          <p>
                            {resultado.fecha} ·{' '}
                            {horaSalon(resultado.inicio, resultado.zona_horaria)} —{' '}
                            {horaSalon(resultado.fin, resultado.zona_horaria)}
                          </p>
                          <button className="tg-button tg-primary" disabled={ocupado}>
                            {ocupado ? 'Confirmando…' : 'Confirmar reserva'}
                          </button>
                        </form>
                      ) : (
                        <p>Consulta las ventanas libres y cambia la hora de búsqueda.</p>
                      )}
                      <details className="tg-reserva-horarios" open={!mesa.disponible}>
                        <summary>Ver horarios de esta mesa</summary>
                        <HorariosMesa mesa={mesa} datos={resultado} />
                      </details>
                    </>
                  )}
                </aside>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
