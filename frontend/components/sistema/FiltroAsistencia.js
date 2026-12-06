'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Icon from '../Icon';

export default function FiltroAsistencia({
  label,
  valor,
  opciones,
  cambiar,
  buscar = false,
}) {
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState('');
  const [foco, setFoco] = useState(0);
  const contenedor = useRef(null);
  const boton = useRef(null);
  const id = useId();
  const elegido = opciones.find((o) => String(o.valor) === String(valor)) || opciones[0];
  const visibles = opciones.filter((o) =>
    o.nombre.toLocaleLowerCase().includes(consulta.toLocaleLowerCase()),
  );
  useEffect(() => {
    if (!abierto) return;
    function fuera(e) {
      if (!contenedor.current?.contains(e.target)) setAbierto(false);
    }
    document.addEventListener('pointerdown', fuera);
    return () => document.removeEventListener('pointerdown', fuera);
  }, [abierto]);
  function elegir(o) {
    cambiar(String(o.valor));
    setAbierto(false);
    setConsulta('');
    boton.current?.focus();
  }
  return (
    <div className="tg-staff-filter" ref={contenedor}>
      <span id={`${id}-label`} className="tg-staff-filter-label">
        {label}
      </span>
      <button
        type="button"
        ref={boton}
        className="tg-staff-filter-trigger"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={() => {
          setAbierto(!abierto);
          setConsulta('');
          setFoco(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAbierto(true);
            setFoco(0);
          }
        }}
      >
        <span className="tg-staff-filter-avatar" aria-hidden="true">
          {elegido?.valor ? elegido.nombre.slice(0, 1) : '☷'}
        </span>
        <span id={`${id}-value`}>{elegido?.nombre}</span>
        <span aria-hidden="true">⌄</span>
      </button>
      {abierto && (
        <div
          className="tg-staff-filter-menu"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setAbierto(false);
              boton.current?.focus();
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setFoco((f) =>
                Math.max(
                  0,
                  Math.min(visibles.length - 1, f + (e.key === 'ArrowDown' ? 1 : -1)),
                ),
              );
            }
            if (e.key === 'Enter' && visibles[foco]) {
              e.preventDefault();
              elegir(visibles[foco]);
            }
          }}
        >
          <input
            autoFocus
            aria-label={`Buscar ${label.toLocaleLowerCase()}`}
            placeholder={buscar ? 'Buscar por nombre…' : 'Buscar estado…'}
            value={consulta}
            onChange={(e) => {
              setConsulta(e.target.value);
              setFoco(0);
            }}
            aria-controls={`${id}-list`}
            aria-activedescendant={visibles.length ? `${id}-option-${foco}` : undefined}
          />
          <div role="listbox" id={`${id}-list`} aria-label={label}>
            {visibles.map((o, i) => (
              <button
                key={o.valor}
                id={`${id}-option-${i}`}
                type="button"
                role="option"
                aria-selected={String(o.valor) === String(valor)}
                className={i === foco ? 'is-focused' : ''}
                onPointerMove={() => setFoco(i)}
                onClick={() => elegir(o)}
              >
                <span className="tg-staff-filter-avatar" aria-hidden="true">
                  {o.valor ? o.nombre.slice(0, 1) : '☷'}
                </span>
                <span>
                  {o.nombre}
                  {o.detalle && <small>{o.detalle}</small>}
                </span>
                {String(o.valor) === String(valor) && <Icon name="check" size={16} />}
              </button>
            ))}
          </div>
          {!visibles.length && <p>No hay coincidencias.</p>}
        </div>
      )}
    </div>
  );
}
