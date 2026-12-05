'use client';

import { useRef } from 'react';

const etiqueta = (minuto) =>
  new Date(2020, 0, 1, Math.floor(minuto / 60), minuto % 60).toLocaleTimeString('es-HN', {
    hour: 'numeric',
    minute: '2-digit',
  });

export default function HoraReserva({ minuto, apertura, cierre, duracion, cambiar }) {
  const detalle = useRef(null);
  const horas = [];
  for (let m = apertura; m + duracion <= cierre; m += 15) horas.push(m);
  if (!horas.includes(minuto)) horas.push(minuto);
  horas.sort((a, b) => a - b);
  return (
    <div className="tg-field tg-hora-reserva">
      <span>Hora de llegada</span>
      <details ref={detalle}>
        <summary aria-label={`Hora de llegada: ${etiqueta(minuto)}`}>
          <span>{etiqueta(minuto)}</span>
          <span aria-hidden="true">⌄</span>
        </summary>
        <div className="tg-hora-reserva-panel">
          <strong>Elige la hora de llegada</strong>
          <small>Horario del local · intervalos de 15 minutos</small>
          <div className="tg-hora-reserva-lista">
            {horas.map((opcion) => (
              <button
                type="button"
                key={opcion}
                aria-pressed={minuto === opcion}
                onClick={() => {
                  cambiar(opcion);
                  detalle.current.open = false;
                }}
              >
                {etiqueta(opcion)}
              </button>
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}
