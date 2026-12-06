'use client';

import { useState } from 'react';
import { Modal } from './Controles';

const meses = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];
const fechaUTC = (fecha) => new Date(`${fecha}T12:00:00Z`);
const iso = (fecha) => fecha.toISOString().slice(0, 10);
const etiqueta = (fecha) =>
  fechaUTC(fecha).toLocaleDateString('es-HN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

export default function CalendarioFinanzas({
  desde,
  hasta,
  zona,
  aplicar,
  titulo = 'Calendario de cobros',
  etiquetaBoton = 'Elegir fecha de cobros',
  soloDia = false,
  disabled = false,
  min,
  max,
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        className="tg-button tg-finance-calendar-button"
        aria-label={etiquetaBoton}
        onClick={() => setAbierto(true)}
      >
        <span aria-hidden="true">▦</span> {etiquetaBoton}
      </button>
      {abierto && (
        <Selector
          titulo={titulo}
          min={min}
          max={max}
          soloDia={soloDia}
          desde={desde}
          hasta={hasta}
          zona={zona}
          aplicar={(rango) => {
            aplicar(rango);
            setAbierto(false);
          }}
          cerrar={() => setAbierto(false)}
        />
      )}
    </>
  );
}

function Selector({ desde, hasta, zona, aplicar, cerrar, titulo, soloDia, min, max }) {
  const partes = new Intl.DateTimeFormat('en', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const hoy = ['year', 'month', 'day']
    .map((tipo) => partes.find((p) => p.type === tipo).value)
    .join('-');
  const [modo, setModo] = useState('dia');
  const [inicio, setInicio] = useState(hasta);
  const [fin, setFin] = useState(hasta);
  const [mes, setMes] = useState(hasta.slice(0, 7));
  const [anio, numeroMes] = mes.split('-').map(Number);
  const primero = new Date(Date.UTC(anio, numeroMes - 1, 1, 12));
  const huecos = (primero.getUTCDay() + 6) % 7;
  const dias = new Date(Date.UTC(anio, numeroMes, 0)).getUTCDate();
  const excesivo = !!fin && (fechaUTC(fin) - fechaUTC(inicio)) / 86400000 > 366;
  function mover(cantidad) {
    setMes(iso(new Date(Date.UTC(anio, numeroMes - 1 + cantidad, 1, 12))).slice(0, 7));
  }
  function elegir(fecha) {
    if (modo === 'dia') {
      setInicio(fecha);
      setFin(fecha);
    } else if (fin) {
      setInicio(fecha);
      setFin('');
    } else {
      setInicio(fecha < inicio ? fecha : inicio);
      setFin(fecha < inicio ? inicio : fecha);
    }
  }
  return (
    <Modal titulo={titulo} cerrar={cerrar}>
      <div className="tg-finance-calendar">
        <p className="tg-muted">
          {soloDia
            ? 'Consulta la disponibilidad en la zona horaria del local.'
            : 'Elige qué día o período consultar. Se actualizará todo el dashboard en la zona horaria de tu negocio.'}
        </p>
        <div className="tg-finance-segment" aria-label="Selección de fechas">
          <button
            type="button"
            aria-pressed={modo === 'dia'}
            onClick={() => {
              setModo('dia');
              setFin(inicio);
            }}
          >
            Un día
          </button>
          {!soloDia && (
            <button
              type="button"
              aria-pressed={modo === 'rango'}
              onClick={() => {
                setModo('rango');
                setInicio(desde);
                setFin(hasta);
              }}
            >
              Un rango
            </button>
          )}
        </div>
        <div className="tg-finance-calendar-nav">
          <button
            type="button"
            className="tg-icon-button"
            aria-label="Mes anterior"
            disabled={mes === '2000-01'}
            onClick={() => mover(-1)}
          >
            ‹
          </button>
          <label>
            <select
              aria-label="Mes del calendario"
              value={numeroMes}
              onChange={(e) => setMes(`${anio}-${e.target.value.padStart(2, '0')}`)}
            >
              {meses.map((nombre, i) => (
                <option key={nombre} value={i + 1}>
                  {nombre}
                </option>
              ))}
            </select>
          </label>
          <label>
            <select
              aria-label="Año del calendario"
              value={anio}
              onChange={(e) =>
                setMes(`${e.target.value}-${String(numeroMes).padStart(2, '0')}`)
              }
            >
              {Array.from({ length: 101 }, (_, i) => 2000 + i).map((valor) => (
                <option key={valor}>{valor}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="tg-icon-button"
            aria-label="Mes siguiente"
            disabled={mes === '2100-12'}
            onClick={() => mover(1)}
          >
            ›
          </button>
        </div>
        <div className="tg-finance-calendar-week" aria-hidden="true">
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((dia, i) => (
            <span key={i}>{dia}</span>
          ))}
        </div>
        <div
          className="tg-finance-calendar-days"
          role="group"
          aria-label={`${meses[numeroMes - 1]} ${anio}`}
        >
          {Array.from({ length: huecos }, (_, i) => (
            <span key={`h${i}`} />
          ))}
          {Array.from({ length: dias }, (_, i) => {
            const fecha = `${mes}-${String(i + 1).padStart(2, '0')}`;
            const seleccionado = fecha === inicio || fecha === fin;
            return (
              <button
                key={fecha}
                type="button"
                aria-label={etiqueta(fecha)}
                aria-pressed={seleccionado}
                disabled={(min && fecha < min) || (max && fecha > max)}
                aria-current={fecha === hoy ? 'date' : undefined}
                className={`${seleccionado ? 'is-selected' : ''} ${fin && fecha > inicio && fecha < fin ? 'is-in-range' : ''}`}
                onClick={() => elegir(fecha)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <p className="tg-finance-calendar-selection" aria-live="polite">
          {modo === 'dia'
            ? etiqueta(inicio)
            : `${etiqueta(inicio)} → ${fin ? etiqueta(fin) : 'Elige la fecha final'}`}
        </p>
        {excesivo && (
          <p role="alert">Elige un período de hasta 366 días de diferencia.</p>
        )}
        <div className="tg-finance-calendar-actions">
          <button
            type="button"
            className="tg-button tg-secondary"
            disabled={(min && hoy < min) || (max && hoy > max)}
            onClick={() => aplicar({ desde: hoy, hasta: hoy })}
          >
            Ver hoy
          </button>
          <button
            type="button"
            className="tg-button tg-primary"
            disabled={!fin || excesivo || (min && inicio < min) || (max && fin > max)}
            onClick={() => aplicar({ desde: inicio, hasta: fin })}
          >
            Aplicar fechas
          </button>
        </div>
      </div>
    </Modal>
  );
}
