'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { Campo, Mensaje } from './sistema/Controles';
import CalendarioFinanzas from './sistema/CalendarioFinanzas';
import PlanoSalon, { HorariosMesa, horaSalon } from './sistema/PlanoSalon';

export default function ReservaPublica({ codigo }) {
  const [d, setD] = useState(null);
  const [fecha, setFecha] = useState(null);
  const [minuto, setMinuto] = useState(720);
  const [personas, setPersonas] = useState(2);
  const [mesaId, setMesaId] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [resultado, setResultado] = useState(null);
  const operacion = useRef(null);
  useEffect(() => {
    let vivo = true;
    const cancelar = new AbortController();
    setCargando(true);
    setMesaId(null);
    if (!/^[a-zA-Z0-9_-]{20,64}$/.test(codigo)) {
      setError('El enlace de reservas está incompleto.');
      setCargando(false);
      return;
    }
    api(
      `/reservas-publicas/${codigo}?${new URLSearchParams({ minuto, personas, ...(fecha ? { fecha } : {}) })}`,
      { signal: cancelar.signal },
    )
      .then((r) => {
        if (vivo) {
          setD(r);
          setError('');
        }
      })
      .catch((e) => {
        if (vivo && e.name !== 'AbortError') {
          setD(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });
    return () => {
      vivo = false;
      cancelar.abort();
    };
  }, [codigo, fecha, minuto, personas]);
  useEffect(() => {
    if (d && (minuto < d.apertura || minuto + d.duracion + d.limpieza > d.cierre))
      setMinuto(d.apertura);
  }, [d?.apertura, d?.cierre, d?.duracion, d?.limpieza, minuto]);
  const mesa = d?.mesas.find((m) => m.id === mesaId);
  return (
    <main id="contenido" className="tg-public-booking tg-salon">
      <header className="tg-public-booking-brand">
        <a href="/">
          Turno Group<span> · RESERVAS</span>
        </a>
      </header>
      <div className="tg-section-heading">
        <div>
          <span className="tg-eyebrow">TU LUGAR TE ESPERA</span>
          <h1>{d?.negocio || 'Reserva tu mesa'}</h1>
          <p>{d?.sucursal} · elige el día, la hora y tu mesa.</p>
        </div>
      </div>
      <Mensaje error={error} />
      {resultado ? (
        <section className="tg-card tg-public-confirm" role="status">
          <span>✓</span>
          <h2>Tu mesa está reservada</h2>
          <p>
            {d?.fecha} · {horaSalon(resultado.inicio, d.zona_horaria)} —{' '}
            {horaSalon(resultado.fin, d.zona_horaria)}
          </p>
          <p>
            Referencia: <strong>{resultado.referencia}</strong>
          </p>
          <p>
            Conserva esta referencia y comunícate con el local si necesitas cambiar o
            cancelar tu reserva.
          </p>
        </section>
      ) : d ? (
        <>
          <div className="tg-salon-toolbar tg-card">
            <CalendarioFinanzas
              desde={fecha || d.fecha}
              hasta={fecha || d.fecha}
              zona={d.zona_horaria}
              aplicar={(r) => setFecha(r.desde)}
              titulo="Elige el día de tu visita"
              etiquetaBoton="Elegir día de mi reserva"
              soloDia
            />
            <strong>{fecha || d.fecha}</strong>
            <Campo label="Hora de mi reserva">
              <select value={minuto} onChange={(e) => setMinuto(Number(e.target.value))}>
                {Array.from({ length: 96 }, (_, i) => i * 15)
                  .filter(
                    (m) => m >= d.apertura && m + d.duracion + d.limpieza <= d.cierre,
                  )
                  .concat(minuto % 15 ? [minuto] : [])
                  .sort((a, b) => a - b)
                  .map((m) => (
                    <option key={m} value={m}>
                      {String(Math.floor(m / 60)).padStart(2, '0')}:
                      {String(m % 60).padStart(2, '0')}
                    </option>
                  ))}
              </select>
            </Campo>
            <Campo label="Personas en mi reserva">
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
            <span>
              {d.duracion} min de estancia · {d.zona_horaria}
            </span>
          </div>
          <p className="tg-muted">
            Las mesas grises o reservadas se pueden consultar para encontrar otro horario.
            Las ventanas posteriores a una visita en curso son estimadas.
          </p>
          {cargando && <p role="status">Actualizando disponibilidad…</p>}
          <div className="tg-salon-layout">
            <PlanoSalon datos={d} seleccion={mesa} elegir={(m) => setMesaId(m.id)} />
            <aside className="tg-salon-aside tg-card">
              {mesa ? (
                <>
                  <h2>{mesa.nombre}</h2>
                  <HorariosMesa mesa={mesa} datos={d} />
                  {mesa.disponible && !cargando ? (
                    <form
                      className="tg-form"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (ocupado) return;
                        const f = new FormData(e.currentTarget);
                        const body = {
                          id_mesa: mesa.id,
                          inicio: d.inicio + 'Z',
                          personas,
                          cliente: f.get('cliente'),
                          telefono: f.get('telefono') || null,
                        };
                        const firma = JSON.stringify(body);
                        if (operacion.current?.firma !== firma)
                          operacion.current = { firma, clave: crypto.randomUUID() };
                        setOcupado(true);
                        setError('');
                        try {
                          const r = await api(`/reservas-publicas/${codigo}`, {
                            method: 'POST',
                            body: { ...body, clave: operacion.current.clave },
                          });
                          setResultado(r);
                        } catch (err) {
                          setError(err.message);
                        } finally {
                          setOcupado(false);
                        }
                      }}
                    >
                      <Campo label="Nombre para mi reserva">
                        <input
                          name="cliente"
                          required
                          minLength="1"
                          maxLength="100"
                          autoComplete="name"
                        />
                      </Campo>
                      <Campo label="Teléfono de contacto">
                        <input
                          name="telefono"
                          type="tel"
                          maxLength="30"
                          autoComplete="tel"
                        />
                      </Campo>
                      <p>
                        Al confirmar, compartes estos datos con el local para atender tu
                        reserva.{' '}
                        <a href="/privacidad" target="_blank">
                          Privacidad
                        </a>
                      </p>
                      <button className="tg-button tg-primary" disabled={ocupado}>
                        {ocupado ? 'Confirmando…' : 'Confirmar mi mesa'}
                      </button>
                    </form>
                  ) : (
                    <p className="tg-salon-estimate">
                      Esta mesa no admite esa cantidad de personas o está ocupada en el
                      horario elegido. Consulta sus ventanas libres o elige otra mesa.
                    </p>
                  )}
                </>
              ) : (
                <div className="tg-salon-empty">
                  <h2>¿Dónde te gustaría sentarte?</h2>
                  <p>Presiona una mesa del plano para conocer sus horarios.</p>
                </div>
              )}
            </aside>
          </div>
        </>
      ) : cargando ? (
        <p role="status">Buscando tu local…</p>
      ) : null}
    </main>
  );
}
