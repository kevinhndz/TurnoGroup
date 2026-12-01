'use client';

import { useState } from 'react';

export default function GafeteEmpleado({ persona, empresa, sucursales }) {
  const [reverso, setReverso] = useState(false);
  const nombre = persona.nombre_usuario || persona.correo_usuario || 'Persona del equipo';
  const iniciales = nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0].toUpperCase())
    .join('');
  const numero = `TG-${String(persona.id).padStart(5, '0')}`;
  const asignadas = sucursales.filter((sucursal) =>
    persona.asignaciones_sucursales?.some((item) => item.id_sucursal === sucursal.id),
  );

  return (
    <div className="tg-employee-badge-view">
      <div className="tg-employee-badge-stage">
        <div className="tg-employee-badge-strap" aria-hidden="true" />
        <div className="tg-employee-badge-clip" aria-hidden="true" />
        <button
          type="button"
          className={`tg-employee-badge ${reverso ? 'is-flipped' : ''}`}
          onClick={() => setReverso((valor) => !valor)}
          aria-label={reverso ? 'Ver frente del gafete' : 'Ver reverso del gafete'}
          aria-pressed={reverso}
        >
          <span className="tg-employee-badge-face tg-employee-badge-front">
            <span className="tg-employee-badge-brand">
              <span className="tg-employee-badge-mark">TG</span>
              <span>
                <strong>{empresa}</strong>
                <small>Equipo de servicio</small>
              </span>
            </span>
            <span
              className="tg-employee-badge-avatar"
              aria-label={`Iniciales de ${nombre}`}
            >
              {iniciales || 'TG'}
            </span>
            <span className="tg-employee-badge-label">PERSONAL</span>
            <strong className="tg-employee-badge-name">{nombre}</strong>
            <span className="tg-employee-badge-role">{persona.rol}</span>
            <span className="tg-employee-badge-bottom">
              <span>
                <small>N.º DE EMPLEADO</small>
                <strong>{numero}</strong>
              </span>
              <span
                className={`tg-employee-badge-status ${persona.activo ? 'is-active' : ''}`}
              >
                {persona.activo ? 'Activo' : 'Inactivo'}
              </span>
            </span>
          </span>
          <span className="tg-employee-badge-face tg-employee-badge-back">
            <span className="tg-employee-badge-brand">
              <span className="tg-employee-badge-mark">TG</span>
              <span>
                <strong>{empresa}</strong>
                <small>Identificación del equipo</small>
              </span>
            </span>
            <span className="tg-employee-badge-detail">
              <small>CORREO DE LA PERSONA</small>
              <strong>{persona.correo_usuario || 'No disponible'}</strong>
            </span>
            <span className="tg-employee-badge-detail">
              <small>SUCURSALES ASIGNADAS</small>
              <strong>
                {asignadas.length
                  ? asignadas.map((item) => item.nombre).join(', ')
                  : 'Sin sucursal asignada'}
              </strong>
            </span>
            <span className="tg-employee-badge-detail">
              <small>ROL</small>
              <strong>{persona.rol}</strong>
            </span>
            <span className="tg-employee-badge-note">
              Este gafete identifica a una persona del equipo de {empresa}.
            </span>
            <span className="tg-employee-badge-number">{numero}</span>
          </span>
        </button>
      </div>
      <p className="tg-employee-badge-hint">Haz clic en el gafete para ver el reverso.</p>
    </div>
  );
}
