'use client';
import { useEffect, useState } from 'react';
export default function Conexion() {
  const [sinConexion, setSinConexion] = useState(false);
  useEffect(() => {
    const cambiar = () => setSinConexion(!navigator.onLine);
    cambiar();
    window.addEventListener('online', cambiar);
    window.addEventListener('offline', cambiar);
    return () => {
      window.removeEventListener('online', cambiar);
      window.removeEventListener('offline', cambiar);
    };
  }, []);
  return sinConexion ? (
    <p className="tg-message is-error" role="status">
      Sin conexión. El cobro necesita conexión; conserva esta página abierta y vuelve a
      intentar cuando se restablezca.
    </p>
  ) : null;
}
