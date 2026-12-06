'use client';

import { useState } from 'react';
import CalendarioFinanzas from './CalendarioFinanzas';
import HoraReserva from './HoraReserva';

export const minutosDeHora = (valor) =>
  /^\d{2}:\d{2}$/.test(valor || '')
    ? Number(valor.slice(0, 2)) * 60 + Number(valor.slice(3, 5))
    : null;
const hora = (minuto) =>
  `${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;
function hoy(zona) {
  const partes = new Intl.DateTimeFormat('en', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day']
    .map((p) => partes.find((v) => v.type === p).value)
    .join('-');
}

// Conserva los formatos ISO y HH:mm que ya reciben los formularios y la API.
export default function SelectorTemporal({
  tipo = 'date',
  value,
  defaultValue = '',
  onChange,
  name,
  label,
  'aria-label': accesible,
  disabled,
  required,
  min,
  max,
  zona,
}) {
  const [interno, setInterno] = useState(defaultValue);
  const valor = value === undefined ? interno : value;
  const nombre = accesible || label || (tipo === 'time' ? 'Hora' : 'Fecha');
  const fecha = tipo === 'datetime-local' ? valor.split('T')[0] : valor;
  const valorHora =
    tipo === 'datetime-local' ? valor.split('T')[1]?.slice(0, 5) || '' : valor;
  function cambiar(nuevo) {
    setInterno(nuevo);
    onChange?.({ target: { value: nuevo, name } });
  }
  const inicial = fecha || min || hoy(zona);
  return (
    <div className={`tg-temporal tg-temporal-${tipo}`}>
      {name && <input type="hidden" name={name} value={valor} disabled={disabled} />}
      {tipo !== 'time' && (
        <CalendarioFinanzas
          desde={inicial}
          hasta={inicial}
          zona={zona}
          soloDia
          titulo={`Elegir ${nombre.toLocaleLowerCase()}`}
          etiquetaBoton={
            fecha
              ? `${nombre}: ${new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-HN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })}`
              : `Elegir ${nombre.toLocaleLowerCase()}`
          }
          disabled={disabled}
          min={min?.slice(0, 10)}
          max={max?.slice(0, 10)}
          aplicar={(r) =>
            cambiar(
              tipo === 'datetime-local' ? `${r.desde}T${valorHora || '09:00'}` : r.desde,
            )
          }
        />
      )}
      {tipo !== 'date' && (
        <HoraReserva
          label={null}
          etiquetaAccesible={
            tipo === 'datetime-local' ? `Hora de ${nombre.toLocaleLowerCase()}` : nombre
          }
          disabled={disabled}
          minuto={minutosDeHora(valorHora)}
          apertura={tipo === 'time' ? (minutosDeHora(min) ?? 0) : 0}
          cierre={tipo === 'time' ? (minutosDeHora(max) ?? 1439) : 1439}
          cambiar={(minuto) =>
            cambiar(
              tipo === 'datetime-local'
                ? `${fecha || hoy(zona)}T${hora(minuto)}`
                : hora(minuto),
            )
          }
        />
      )}
      {!required && valor && (
        <button
          type="button"
          className="tg-temporal-clear"
          aria-label={`Limpiar ${nombre.toLocaleLowerCase()}`}
          disabled={disabled}
          onClick={() => cambiar('')}
        >
          ×
        </button>
      )}
    </div>
  );
}
