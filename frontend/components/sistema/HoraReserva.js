'use client';

import { useEffect, useRef, useState } from 'react';

const etiqueta = (minuto) =>
  minuto == null
    ? 'Elegir hora'
    : new Date(2020, 0, 1, Math.floor(minuto / 60), minuto % 60).toLocaleTimeString(
        'es-HN',
        {
          hour: 'numeric',
          minute: '2-digit',
        },
      );
const horaTexto = (minuto) =>
  minuto == null
    ? ''
    : `${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;

export default function HoraReserva({
  minuto,
  apertura = 0,
  cierre = 1439,
  duracion = 0,
  cambiar,
  label = 'Hora de llegada',
  etiquetaAccesible,
  disabled = false,
}) {
  const detalle = useRef(null);
  const panel = useRef(null);
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState({});
  const [exacta, setExacta] = useState(horaTexto(minuto));
  const nombre = etiquetaAccesible || label || 'Hora';
  useEffect(() => setExacta(horaTexto(minuto)), [minuto]);
  useEffect(() => {
    if (!abierto) return;
    function colocar() {
      const rect = detalle.current.querySelector('summary').getBoundingClientRect();
      const ancho = Math.min(360, window.innerWidth - 32);
      const alto = Math.min(panel.current.offsetHeight, window.innerHeight - 32);
      setPosicion({
        position: 'fixed',
        width: ancho,
        left: Math.max(16, Math.min(rect.left, window.innerWidth - ancho - 16)),
        top:
          rect.bottom + alto + 8 < window.innerHeight
            ? rect.bottom + 8
            : Math.max(16, rect.top - alto - 8),
      });
    }
    function fuera(e) {
      if (!detalle.current.contains(e.target)) detalle.current.open = false;
    }
    function escapar(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        detalle.current.open = false;
        detalle.current.querySelector('summary').focus();
      }
    }
    colocar();
    panel.current
      .querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest' });
    document.addEventListener('pointerdown', fuera);
    detalle.current.addEventListener('keydown', escapar);
    window.addEventListener('resize', colocar);
    window.addEventListener('scroll', colocar, true);
    const nodo = detalle.current;
    return () => {
      document.removeEventListener('pointerdown', fuera);
      nodo.removeEventListener('keydown', escapar);
      window.removeEventListener('resize', colocar);
      window.removeEventListener('scroll', colocar, true);
    };
  }, [abierto]);
  const horas = [];
  for (let m = apertura; m + duracion <= cierre; m += 15) horas.push(m);
  if (minuto != null && !horas.includes(minuto)) horas.push(minuto);
  horas.sort((a, b) => a - b);
  const partes = /^(\d{1,2}):(\d{2})$/.exec(exacta);
  const minutosExactos = partes ? Number(partes[1]) * 60 + Number(partes[2]) : -1;
  const exactaValida =
    partes &&
    Number(partes[1]) < 24 &&
    Number(partes[2]) < 60 &&
    minutosExactos >= apertura &&
    minutosExactos + duracion <= cierre;
  function elegir(opcion) {
    if (disabled) return;
    cambiar(opcion);
    detalle.current.open = false;
    detalle.current.querySelector('summary').focus();
  }
  return (
    <div className={`tg-field tg-hora-reserva ${disabled ? 'is-disabled' : ''}`}>
      {label && <span>{label}</span>}
      <details ref={detalle} onToggle={(e) => setAbierto(e.currentTarget.open)}>
        <summary
          role="button"
          aria-label={`${nombre}: ${etiqueta(minuto)}`}
          aria-disabled={disabled}
          onClick={(e) => {
            if (disabled) e.preventDefault();
          }}
        >
          <span>{etiqueta(minuto)}</span>
          <span aria-hidden="true">⌄</span>
        </summary>
        <div ref={panel} className="tg-hora-reserva-panel" style={posicion}>
          <strong>
            {label === 'Hora de llegada'
              ? 'Elige la hora de llegada'
              : `Elige ${nombre.toLocaleLowerCase()}`}
          </strong>
          <small>Intervalos de 15 minutos · puedes ajustar la hora exacta</small>
          <div className="tg-hora-reserva-lista">
            {horas.map((opcion) => (
              <button
                type="button"
                key={opcion}
                aria-pressed={minuto === opcion}
                onClick={() => elegir(opcion)}
              >
                {etiqueta(opcion)}
              </button>
            ))}
          </div>
          <div className="tg-hora-exacta">
            <label>
              Hora exacta
              <input
                aria-label={`Hora exacta de ${nombre.toLocaleLowerCase()}`}
                inputMode="numeric"
                placeholder="09:00"
                maxLength={5}
                value={exacta}
                onChange={(e) => setExacta(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (exactaValida) elegir(minutosExactos);
                  }
                }}
              />
            </label>
            <button
              type="button"
              className="tg-button tg-primary"
              disabled={!exactaValida}
              onClick={() => elegir(minutosExactos)}
            >
              Usar hora
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
