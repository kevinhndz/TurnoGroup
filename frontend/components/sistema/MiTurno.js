'use client';

import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import Icon from '../Icon';
import { Mensaje, Modal } from './Controles';

const fechaUTC = (valor) =>
  new Date(valor?.endsWith('Z') ? valor : `${valor}Z`).getTime();
const etiqueta = (tipo) => (['Entrada', 'En linea'].includes(tipo) ? 'En línea' : tipo);
const tono = (tipo) =>
  ['Entrada', 'En linea'].includes(tipo)
    ? 'online'
    : tipo === 'Salida'
      ? 'ended'
      : /lunch|almuerzo/i.test(tipo)
        ? 'lunch'
        : 'aux';
const corto = (segundos) => {
  const minutos = Math.floor(segundos / 60);
  return minutos < 60
    ? `${minutos}m`
    : `${Math.floor(minutos / 60)}h ${String(minutos % 60).padStart(2, '0')}m`;
};
function AuxIcon({ nombre }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      {/break|café|coffee/i.test(nombre) ? (
        <>
          <path d="M4 4h12v8a5 5 0 0 1-10 0V4m10 1h2a3 3 0 0 1 0 6h-2M3 20h16" />
        </>
      ) : /lunch|almuerzo/i.test(nombre) ? (
        <>
          <path d="M5 3v7m3-7v7M3 3v5a4 4 0 0 0 7 0V3M7 12v10M17 3v19m0-19c-4 3-4 10 0 10" />
        </>
      ) : /capacit|train/i.test(nombre) ? (
        <>
          <path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6l6 3 6-3v-6m4-2v8" />
        </>
      ) : (
        <>
          <circle cx="9" cy="7" r="3" />
          <circle cx="18" cy="9" r="2" />
          <path d="M2 21v-3a7 7 0 0 1 14 0v3m1-7a5 5 0 0 1 5 5v2" />
        </>
      )}
    </svg>
  );
}

export default function MiTurno() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [reloj, setReloj] = useState(Date.now());
  const [ajuste, setAjuste] = useState(0);
  async function cargar(signal) {
    const r = await api('/asistencia/mi-estado', { signal });
    setAjuste(fechaUTC(r.ahora) - Date.now());
    setDatos(r);
  }
  useEffect(() => {
    const control = new AbortController();
    cargar(control.signal).catch((e) => {
      if (!control.signal.aborted) setError(e.message);
    });
    const tick = setInterval(() => setReloj(Date.now()), 1000);
    const consulta = setInterval(() => {
      if (document.visibilityState === 'visible')
        cargar(control.signal).catch((e) => {
          if (!control.signal.aborted) setError(e.message);
        });
    }, 15000);
    return () => {
      control.abort();
      clearInterval(tick);
      clearInterval(consulta);
    };
  }, []);
  async function cambiar(estado) {
    setOcupado(true);
    setError('');
    try {
      await api('/asistencia/mi-estado', { method: 'POST', body: { estado } });
      await cargar(new AbortController().signal);
      setConfirmar(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupado(false);
    }
  }
  const finalizado = datos?.estado === 'Salida';
  const ahora = Math.min(reloj + ajuste, datos ? fechaUTC(datos.fin_programado) : reloj);
  const segundos =
    datos?.desde && !finalizado
      ? Math.max(0, Math.floor((ahora - fechaUTC(datos.desde)) / 1000))
      : 0;
  const cronometro = [
    Math.floor(segundos / 3600),
    Math.floor(segundos / 60) % 60,
    segundos % 60,
  ]
    .map((v) => String(v).padStart(2, '0'))
    .join(':');
  const maximo = datos?.limite_minutos;
  const restante = maximo == null ? null : Math.ceil(maximo - segundos / 60);
  const historial = (datos?.historial || []).map((m, i) => ({
    ...m,
    segundos: i === 0 && !finalizado ? segundos : m.segundos,
  }));
  const online = historial
    .filter((m) => ['Entrada', 'En linea'].includes(m.tipo))
    .reduce((n, m) => n + m.segundos, 0);
  const pausas = historial
    .filter((m) => !['Entrada', 'En linea', 'Salida'].includes(m.tipo))
    .reduce((n, m) => n + m.segundos, 0);
  const total = Math.max(1, online + pausas);
  return (
    <section className="tg-punch" aria-label="Mi turno">
      <Mensaje error={error} />
      <section
        className={`tg-punch-card tone-${tono(datos?.estado)}`}
        aria-label="Estado de tu turno"
        aria-busy={ocupado}
      >
        <div>
          <h1>
            <i className="tg-punch-dot" />
            {!datos
              ? 'Cargando tu turno…'
              : finalizado
                ? 'Turno finalizado'
                : `Estás ${datos.estado === 'En linea' ? 'en línea' : `en ${datos.estado.toLocaleLowerCase()}`}`}
          </h1>
          <div
            className="tg-punch-timer"
            role="timer"
            aria-label="Tiempo en el estado actual"
          >
            {cronometro}
          </div>
          {restante !== null && !finalizado && (
            <p className={restante < 0 ? 'tg-punch-excess' : ''}>
              {restante > 0
                ? `Te quedan ${restante} min`
                : restante < 0
                  ? `Llevas ${Math.abs(restante)} min de exceso`
                  : 'Tiempo de pausa cumplido'}
            </p>
          )}
        </div>
        {maximo != null && !finalizado && (
          <div
            className="tg-punch-progress"
            role="progressbar"
            aria-label="Tiempo de pausa consumido"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, Math.floor((segundos / (maximo * 60)) * 100))}
          >
            <span
              style={{
                width: `${Math.min(100, (segundos / (maximo * 60)) * 100)}%`,
                background: restante < 0 ? '#b91c1c' : undefined,
              }}
            />
          </div>
        )}
        <div className="tg-punch-actions">
          <button
            className="tg-button tg-primary"
            disabled={ocupado || !datos || finalizado || datos.estado === 'En linea'}
            onClick={() => cambiar('En linea')}
          >
            <AuxIcon nombre="Almuerzo" />
            Volver a estar en línea
          </button>
          <button
            className="tg-punch-finish"
            disabled={ocupado || !datos || finalizado}
            onClick={() => setConfirmar(true)}
          >
            <Icon name="logout" size={18} />
            Finalizar turno
          </button>
        </div>
        <div className="tg-punch-aux">
          <span>Auxiliares</span>
          <div>
            {Object.keys(datos?.pausas || {}).map((estado) => (
              <button
                key={estado}
                disabled={ocupado || finalizado || datos.estado === estado}
                onClick={() => cambiar(estado)}
              >
                <AuxIcon nombre={estado} />
                {estado}
              </button>
            ))}
          </div>
          {datos && !Object.keys(datos.pausas).length && (
            <p>Tu empresa aún no configuró auxiliares.</p>
          )}
        </div>
      </section>
      <section className="tg-punch-summary" aria-label="Resumen de hoy">
        <div>
          <span>
            En línea <strong>{corto(online)}</strong>
          </span>
          <span>
            Pausas <strong>{corto(pausas)}</strong>
          </span>
        </div>
        <div
          className="tg-punch-distribution"
          role="img"
          aria-label="Distribución de tiempo del turno"
        >
          {historial
            .slice()
            .reverse()
            .filter((m) => m.segundos > 0)
            .map((m) => (
              <span
                key={m.id}
                className={`tone-${tono(m.tipo)}`}
                style={{ width: `${(m.segundos / total) * 100}%` }}
                title={`${etiqueta(m.tipo)}: ${corto(m.segundos)}`}
              />
            ))}
        </div>
      </section>
      {confirmar && (
        <Modal
          titulo="¿Finalizar tu turno?"
          cerrar={() => !ocupado && setConfirmar(false)}
        >
          <p>
            Se registrará tu salida. Cerrar sesión solamente conserva tu auxiliar actual.
          </p>
          <div className="tg-punch-actions">
            <button
              className="tg-button tg-secondary"
              disabled={ocupado}
              onClick={() => setConfirmar(false)}
            >
              Cancelar
            </button>
            <button
              className="tg-button tg-primary"
              disabled={ocupado}
              onClick={() => cambiar('Salida')}
            >
              Sí, finalizar
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
