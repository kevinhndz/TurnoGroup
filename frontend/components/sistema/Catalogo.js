'use client';

import Link from 'next/link';
import { accesoRuta } from '../../lib/capacidades';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { usarSesion } from './Sesion';

export default function Catalogo() {
  const { sesion } = usarSesion();
  const router = useRouter();
  const [abriendo, setAbriendo] = useState('');
  const espera = useRef(null);

  useEffect(() => () => clearTimeout(espera.current), []);

  const opciones = [
    ...(sesion.rol_empresa === 'Gerente'
      ? [
          {
            clave: 'productos',
            titulo: 'Productos',
            detalle: 'Tu carta y los productos que ofreces',
            ruta: '/panel/productos',
          },
          {
            clave: 'categorias',
            titulo: 'Categorías',
            detalle: 'Agrupa tu carta para encontrar todo rápido',
            ruta: '/panel/categorias',
          },
        ]
      : []),
    {
      clave: 'disponibilidad',
      titulo: 'Disponibilidad por local',
      detalle: 'Elige qué se sirve en cada sucursal',
      ruta: '/panel/disponibilidad',
    },
  ].filter((opcion) => accesoRuta(sesion, opcion.ruta));

  function abrir(event, opcion) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    if (abriendo) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      router.push(opcion.ruta);
      return;
    }
    setAbriendo(opcion.clave);
    espera.current = setTimeout(() => router.push(opcion.ruta), 420);
  }

  return (
    <section className="tg-catalog-entry">
      <div className="tg-section-heading">
        <div>
          <span className="tg-eyebrow">LA CARTA DE TU NEGOCIO</span>
          <h1>Catálogo</h1>
          <p>Elige qué quieres organizar en tu mesa de trabajo.</p>
        </div>
      </div>
      <div className="tg-catalog-table" role="group" aria-label="Secciones del catálogo">
        <span className="tg-catalog-table-mark" aria-hidden="true">
          TURNO GROUP · CARTA DE SERVICIO
        </span>
        <span className="tg-catalog-saucer" aria-hidden="true" />
        <div className={`tg-catalog-objects ${opciones.length === 1 ? 'is-single' : ''}`}>
          {opciones.map((opcion) => (
            <Link
              href={opcion.ruta}
              key={opcion.clave}
              className={`tg-catalog-object tg-catalog-object--${opcion.clave} ${abriendo === opcion.clave ? 'is-opening' : ''}`}
              onClick={(event) => abrir(event, opcion)}
            >
              <span className="tg-catalog-prop" aria-hidden="true">
                {opcion.clave === 'productos' && (
                  <span className="tg-catalog-menu-art">
                    <span className="tg-catalog-menu-page" />
                    <span className="tg-catalog-menu-cover">
                      <small>01 / CARTA</small>
                      <span>MENÚ</span>
                      <i />
                    </span>
                  </span>
                )}
                {opcion.clave === 'categorias' && (
                  <span className="tg-catalog-index-art">
                    <i />
                    <i />
                    <span>
                      <small>02 / ÍNDICE</small>
                      <b>Categorías</b>
                      <em>POSTRES · BEBIDAS · MÁS</em>
                    </span>
                  </span>
                )}
                {opcion.clave === 'disponibilidad' && (
                  <span className="tg-catalog-ticket-art">
                    <i />
                    <span>
                      <small>03 / CADA LOCAL</small>
                      <b>Hoy disponible</b>
                      <em>✓ Carta del día</em>
                      <em>✓ Precio por local</em>
                    </span>
                  </span>
                )}
              </span>
              <span className="tg-catalog-object-caption">
                <strong>{opcion.titulo}</strong>
                <small>{opcion.detalle}</small>
                <span>Entrar a {opcion.titulo.toLowerCase()} ↗</span>
              </span>
            </Link>
          ))}
        </div>
        <span className="tg-catalog-table-note" aria-hidden="true">
          CADA LOCAL, A SU RITMO
        </span>
      </div>
    </section>
  );
}
