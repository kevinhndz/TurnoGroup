'use client';

import Link from 'next/link';
import { accesoRuta } from '../../lib/capacidades';
import { useEffect, useState } from 'react';
import { usarSesion } from './Sesion';
import { useDatos } from './Datos';
import { api } from '../../lib/api';

export default function Administracion() {
  const { sesion } = usarSesion();
  const empresa = useDatos(
    () => api(`/empresas/${sesion.id_empresa}`),
    [sesion.id_empresa],
  );
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    const parametros = new URLSearchParams(window.location.search);
    if (
      parametros.get('abierto') === '1' ||
      sessionStorage.getItem('turno-admin-abierto') === '1'
    ) {
      setAbierto(true);
      sessionStorage.removeItem('turno-admin-abierto');
    }
  }, []);
  const opciones = [
    ['01', 'Sucursales', 'Tus locales y sus datos', '/panel/sucursales'],
    ['02', 'Empleados', 'Personas y accesos', '/panel/equipo'],
    ['05', 'Asistencia y turnos', 'Horarios, pausas y puntualidad', '/panel/asistencia'],
    ['03', 'Encuestas', 'Opiniones de tus clientes', '/panel/encuestas'],
    ...(sesion.finanzas_habilitadas
      ? [['04', 'Finanzas', 'Cobros e informes', '/panel/finanzas']]
      : []),
  ].filter(([, , , ruta]) => accesoRuta(sesion, ruta));
  return (
    <section className="tg-admin-page">
      <div className="tg-section-heading">
        <div>
          <span className="tg-eyebrow">TU NEGOCIO EN ORDEN</span>
          <h1>Administración</h1>
          <p>Abre la carpeta para entrar a cada sección.</p>
        </div>
      </div>
      <div className={`tg-admin-stage ${abierto ? 'is-open' : ''}`}>
        <div className="tg-admin-folder">
          <div className="tg-admin-folder-back" aria-hidden="true" />
          <div className="tg-admin-papers" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div className="tg-admin-sheets">
            {opciones.map(([numero, titulo, detalle, ruta]) => (
              <Link
                key={ruta}
                href={ruta}
                onClick={() => sessionStorage.setItem('turno-admin-abierto', '1')}
                className="tg-admin-sheet"
                tabIndex={abierto ? 0 : -1}
                aria-hidden={!abierto}
              >
                <span>{numero} / ADMINISTRACIÓN</span>
                <strong>{titulo}</strong>
                <small>{detalle} →</small>
              </Link>
            ))}
          </div>
          <button
            className="tg-admin-cover"
            type="button"
            onClick={() => setAbierto(!abierto)}
            aria-expanded={abierto}
            aria-label={abierto ? 'Cerrar carpeta' : 'Abrir carpeta'}
          >
            <span className="tg-admin-cover-heading">
              TURNO GROUP <small>ARCHIVO DE EMPRESA</small>
            </span>
            <strong>{empresa.datos?.nombre || 'Mi empresa'}</strong>
            <span className="tg-admin-cover-footer">
              ADMINISTRACIÓN <small>ABRIR CARPETA ↗</small>
            </span>
          </button>
          <span className="tg-admin-spine" aria-hidden="true" />
          <span className="tg-admin-clip" aria-hidden="true">
            <i />
            <b />
          </span>
        </div>
        <button
          type="button"
          className="tg-admin-toggle"
          onClick={() => setAbierto(!abierto)}
          aria-expanded={abierto}
        >
          {abierto ? 'Cerrar carpeta' : 'Abrir carpeta'}
        </button>
      </div>
    </section>
  );
}
