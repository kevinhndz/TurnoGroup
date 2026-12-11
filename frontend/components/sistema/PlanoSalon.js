'use client';

import { useState } from 'react';

export const estadosSalon = {
  Libre: ['Libre', '#FFFFFF', '#202124'],
  Ocupada: ['Ocupada', '#222226', '#FFFFFF'],
  Reservada: ['Reservada', '#BEDA4E', '#202124'],
  Limpieza: ['Limpieza', '#E5E6E8', '#202124'],
  FueraServicio: ['Fuera de servicio', '#777981', '#FFFFFF'],
};
export const horaSalon = (fecha, zona) =>
  new Date(fecha + (/Z$|[+-]\d\d:\d\d$/.test(fecha) ? '' : 'Z')).toLocaleTimeString(
    'es-HN',
    { hour: '2-digit', minute: '2-digit', timeZone: zona },
  );

export default function PlanoSalon({
  datos,
  seleccion,
  elegir,
  editando = false,
  mover,
}) {
  const [zona, setZona] = useState('todas');
  const [zoom, setZoom] = useState(1);
  const zonas = [...new Set(datos.mesas.map((m) => m.zona))];
  const alto = Math.max(900, ...datos.mesas.map((m) => m.y + 200));
  const ancho = Math.max(1240, ...datos.mesas.map((m) => m.x + 200));
  const mesas = datos.mesas.filter((m) => zona === 'todas' || m.zona === zona);
  return (
    <div className="tg-salon-map-card">
      <div className="tg-salon-zonebar">
        <nav aria-label="Zonas del salón">
          <button aria-pressed={zona === 'todas'} onClick={() => setZona('todas')}>
            Todo el local
          </button>
          {zonas.map((z) => (
            <button key={z} aria-pressed={zona === z} onClick={() => setZona(z)}>
              {z}
            </button>
          ))}
        </nav>
        <div>
          <button
            aria-label="Alejar plano"
            onClick={() => setZoom(Math.max(1, zoom - 0.25))}
          >
            −
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button
            aria-label="Acercar plano"
            onClick={() => setZoom(Math.min(2, zoom + 0.25))}
          >
            +
          </button>
        </div>
      </div>
      <div
        className="tg-salon-floor-scroll"
        tabIndex={0}
        aria-label="Plano del salón, desplaza para explorar"
      >
        <svg
          className="tg-salon-floor"
          viewBox={`0 0 ${ancho} ${alto}`}
          style={{
            width: `${zoom * 100}%`,
            minWidth: `${Math.max(660, ancho * 0.6) * zoom}px`,
            touchAction: editando ? 'none' : 'pan-x pan-y',
          }}
          aria-label="Mapa de mesas y sillas"
        >
          <defs>
            <pattern
              id="salon-cuadricula"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.5"
                opacity="0.13"
              />
            </pattern>
          </defs>
          <rect width={ancho} height={alto} rx="25" fill="url(#salon-cuadricula)" />
          <text x="620" y="30" textAnchor="middle" className="tg-salon-floor-title">
            {editando
              ? 'ARRASTRA LAS MESAS · O USA LAS FLECHAS'
              : 'ELIGE UNA MESA PARA VER SUS HORARIOS'}
          </text>
          {mesas.map((m) => {
            const x = m.x + 70,
              y = m.y + 70;
            const [texto, fondo, borde] = estadosSalon[m.estado] || estadosSalon.Libre;
            function tecla(e) {
              if (
                editando &&
                ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
              ) {
                e.preventDefault();
                mover(
                  m.id,
                  Math.max(
                    0,
                    Math.min(
                      4000,
                      m.x +
                        (e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0),
                    ),
                  ),
                  Math.max(
                    0,
                    Math.min(
                      7000,
                      m.y + (e.key === 'ArrowUp' ? -10 : e.key === 'ArrowDown' ? 10 : 0),
                    ),
                  ),
                );
              } else if (['Enter', ' '].includes(e.key)) {
                e.preventDefault();
                elegir(m);
              }
            }
            return (
              <g
                key={m.id}
                transform={`translate(${x},${y})`}
                role="button"
                tabIndex={0}
                aria-label={`${m.nombre}, ${texto}, ${m.capacidad || 'sin definir'} personas${m.disponible ? ', disponible en este horario' : ', consulta otros horarios'}`}
                aria-pressed={seleccion?.id === m.id}
                className={`tg-salon-seat ${m.disponible ? 'is-available' : 'is-unavailable'} ${seleccion?.id === m.id ? 'is-chosen' : ''}`}
                onClick={() => elegir(m)}
                onKeyDown={tecla}
                onPointerDown={(e) => {
                  if (!editando) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  elegir(m);
                }}
                onPointerMove={(e) => {
                  if (!editando || !e.currentTarget.hasPointerCapture(e.pointerId))
                    return;
                  const svg = e.currentTarget.ownerSVGElement;
                  const punto = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                    svg.getScreenCTM().inverse(),
                  );
                  mover(
                    m.id,
                    Math.round(Math.max(0, Math.min(4000, punto.x - 70))),
                    Math.round(Math.max(0, Math.min(7000, punto.y - 70))),
                  );
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId))
                    e.currentTarget.releasePointerCapture(e.pointerId);
                }}
              >
                <title>
                  {m.nombre} · {texto} · {m.zona}
                  {m.salida_estimada
                    ? ` · salida estimada ${horaSalon(m.salida_estimada, datos.zona_horaria)}`
                    : ''}
                </title>
                <g fill={fondo} stroke={borde} strokeWidth="2">
                  <rect x="-28" y="-62" width="56" height="17" rx="7" />
                  <rect x="-28" y="45" width="56" height="17" rx="7" />
                  {(m.capacidad || 4) > 2 && (
                    <>
                      <rect x="-68" y="-20" width="17" height="40" rx="7" />
                      <rect x="51" y="-20" width="17" height="40" rx="7" />
                    </>
                  )}
                  {m.forma === 'redonda' ? (
                    <circle r="44" />
                  ) : (
                    <rect
                      x={m.forma === 'larga' ? -54 : -43}
                      y="-40"
                      width={m.forma === 'larga' ? 108 : 86}
                      height="80"
                      rx="12"
                    />
                  )}
                </g>
                <text
                  textAnchor="middle"
                  y="-2"
                  fill={borde}
                  fontSize="14"
                  fontWeight="700"
                >
                  {m.nombre.replace(/^Mesa\s*/i, '').length > 9
                    ? m.nombre.replace(/^Mesa\s*/i, '').slice(0, 8) + '…'
                    : m.nombre.replace(/^Mesa\s*/i, '')}
                </text>
                <text textAnchor="middle" y="21" fill={borde} fontSize="13">
                  {m.capacidad || '—'} personas
                </text>
                <text textAnchor="middle" y="83" className="tg-salon-table-caption">
                  {m.nombre.length > 24 ? m.nombre.slice(0, 23) + '…' : m.nombre}
                </text>
                <text textAnchor="middle" y="103" className="tg-salon-table-caption">
                  {texto}
                  {m.grupo ? ` · ${m.grupo}` : ''}
                </text>
              </g>
            );
          })}
          {!mesas.length && (
            <text x="620" y="350" textAnchor="middle" className="tg-salon-table-caption">
              Aún no hay mesas en esta zona
            </text>
          )}
          <path d="M 500 870 L 740 870" stroke="#202124" strokeWidth="4" />
          <text x="620" y="892" textAnchor="middle" className="tg-salon-table-caption">
            ENTRADA
          </text>
        </svg>
      </div>
      <ul className="tg-salon-legend" aria-label="Estados de las mesas">
        {Object.entries(estadosSalon).map(([key, [texto, fondo, borde]]) => (
          <li key={key}>
            <i style={{ background: fondo, borderColor: borde }} />
            {texto}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HorariosMesa({ mesa, datos }) {
  return (
    <>
      <h3>Horarios de {mesa.nombre}</h3>
      <p className="tg-muted">
        {mesa.zona} ·{' '}
        {mesa.capacidad_grupo
          ? `${mesa.capacidad_grupo} personas`
          : 'Capacidad sin definir'}
        {mesa.grupo ? ` · mesas unidas: ${mesa.grupo}` : ''}
      </p>
      <div className="tg-salon-schedule" aria-label="Agenda de la mesa">
        {mesa.intervalos.length ? (
          mesa.intervalos.map((r, i) => (
            <div
              className={`tg-salon-block ${r.tipo === 'Ocupacion' ? 'is-visit' : ''}`}
              key={i}
            >
              <strong>
                {horaSalon(r.inicio, datos.zona_horaria)} —{' '}
                {horaSalon(r.fin_reserva || r.fin, datos.zona_horaria)}
              </strong>
              <span>
                {r.tipo === 'Ocupacion'
                  ? 'Visita en curso · salida estimada'
                  : r.cliente
                    ? `Reserva · ${r.cliente}`
                    : 'Reservada'}
                {r.tipo === 'Reserva' && datos.limpieza > 0
                  ? ` + ${datos.limpieza} min de limpieza`
                  : ''}
              </span>
            </div>
          ))
        ) : (
          <p>No hay reservas en esta fecha.</p>
        )}
      </div>
      <h4>Ventanas libres</h4>
      <ul className="tg-salon-windows">
        {mesa.libres.map((r, i) => (
          <li key={i}>
            {horaSalon(r.inicio, datos.zona_horaria)} —{' '}
            {horaSalon(r.fin, datos.zona_horaria)}
          </li>
        ))}
      </ul>
      {!mesa.libres.length && <p>No hay una ventana libre confirmada para este día.</p>}
      {mesa.salida_estimada && (
        <p className="tg-salon-estimate">
          Salida estimada: {horaSalon(mesa.salida_estimada, datos.zona_horaria)}. Puede
          cambiar; el personal debe confirmar la salida y la limpieza.
        </p>
      )}
    </>
  );
}
