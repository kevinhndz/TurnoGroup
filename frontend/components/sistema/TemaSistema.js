'use client';

import { useEffect, useState } from 'react';

const claveTema = 'turno-tema-sistema';

export default function TemaSistema() {
  const [tema, setTema] = useState('claro');

  useEffect(() => {
    const guardado = localStorage.getItem(claveTema);
    const elegido = guardado === 'glass' || guardado === 'oscuro' ? 'glass' : 'claro';
    setTema(elegido);
    document.documentElement.dataset.tema = elegido;
  }, []);

  function cambiarTema(elegido) {
    setTema(elegido);
    document.documentElement.dataset.tema = elegido;
    localStorage.setItem(claveTema, elegido);
  }

  return (
    <div className="tg-theme-switcher" role="group" aria-label="Tema del sistema">
      <button
        type="button"
        aria-pressed={tema === 'claro'}
        onClick={() => cambiarTema('claro')}
      >
        Claro
      </button>
      <button
        type="button"
        aria-pressed={tema === 'glass'}
        onClick={() => cambiarTema('glass')}
      >
        Glass color
      </button>
    </div>
  );
}
