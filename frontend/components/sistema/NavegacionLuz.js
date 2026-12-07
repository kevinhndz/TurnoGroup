'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { usarSesion } from './Sesion';

const enlaces = [
  { href: '/panel', nombre: 'Inicio', icono: 'home' },
  { href: '/panel/cuenta', nombre: 'Mi cuenta', icono: 'profile' },
  { href: '/panel/configuracion', nombre: 'Configuración', icono: 'settings' },
];

function Icono({ nombre }) {
  const formas = {
    home: (
      <>
        <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z" />
      </>
    ),
    profile: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
    settings: (
      <>
        <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
        <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.8Z" />
      </>
    ),
    logout: (
      <>
        <path d="M10 4H5v16h5M14 16l4-4-4-4m4 4H9" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {formas[nombre]}
    </svg>
  );
}

export default function NavegacionLuz() {
  const pathname = usePathname();
  const router = useRouter();
  const { cerrar } = usarSesion();
  const [saliendo, setSaliendo] = useState(false);
  const [error, setError] = useState('');

  async function salir() {
    if (saliendo) return;
    setSaliendo(true);
    setError('');
    try {
      await cerrar();
      router.replace('/');
    } catch (fallo) {
      setError(fallo.message || 'No se pudo cerrar la sesión.');
      setSaliendo(false);
    }
  }

  return (
    <div className="tg-light-nav-wrap">
      <nav className="tg-light-nav" aria-label="Navegación rápida">
        {enlaces.map(({ href, nombre, icono }) => {
          const activo =
            pathname === href || (href !== '/panel' && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={`tg-light-nav-link ${activo ? 'is-active' : ''}`}
              aria-label={nombre}
              aria-current={activo ? 'page' : undefined}
              title={nombre}
            >
              {activo && <span className="tg-light-nav-beam" aria-hidden="true" />}
              <Icono nombre={icono} />
              <span className="tg-light-nav-label">{nombre}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className="tg-light-nav-link tg-light-nav-logout"
          aria-label="Cerrar sesión"
          title={saliendo ? 'Cerrando sesión' : 'Cerrar sesión'}
          disabled={saliendo}
          onClick={salir}
        >
          <Icono nombre="logout" />
          <span className="tg-light-nav-label">{saliendo ? 'Saliendo' : 'Salir'}</span>
        </button>
      </nav>
      {error && (
        <span className="tg-light-nav-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
