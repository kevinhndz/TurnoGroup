'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

export default function GoogleAcceso({ alRecibir, alFallar }) {
  const boton = useRef(null);
  const recibir = useRef(alRecibir);
  const fallar = useRef(alFallar);
  const [listo, setListo] = useState(false);
  recibir.current = alRecibir;
  fallar.current = alFallar;

  useEffect(() => {
    if (!listo || !clientId || !boton.current || !window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (respuesta) => {
        if (respuesta.credential) recibir.current(respuesta.credential);
        else fallar.current('Google no devolvió una identidad. Intenta otra vez.');
      },
      ux_mode: 'popup',
    });
    boton.current.replaceChildren();
    window.google.accounts.id.renderButton(boton.current, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'signin_with',
      width: Math.min(360, boton.current.clientWidth),
      locale: 'es',
    });
  }, [listo]);

  if (!clientId) return <small>El acceso con Google necesita configuración.</small>;
  return (
    <div className="tg-google-access">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => setListo(true)}
        onError={() => alFallar('No se pudo cargar el acceso con Google.')}
      />
      <div ref={boton} aria-label="Iniciar sesión con Google" />
    </div>
  );
}
