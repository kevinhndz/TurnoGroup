'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Header from '../components/Header';
import Hero from '../components/Hero';
import ProductPreview from '../components/ProductPreview';
import Features from '../components/Features';
import Pricing from '../components/Pricing';
import CallToAction from '../components/CallToAction';
import PreguntasFrecuentes from '../components/PreguntasFrecuentes';
import Footer from '../components/Footer';
import Acceso from '../components/sistema/Acceso';

export default function Home({ initialLogin = false }) {
  const [loginAbierto, setLoginAbierto] = useState(initialLogin);
  const dialogo = useRef(null);
  const router = useRouter();
  useEffect(() => {
    if (loginAbierto && !dialogo.current?.open) dialogo.current?.showModal();
    if (!loginAbierto && dialogo.current?.open) dialogo.current.close();
  }, [loginAbierto]);
  function cerrarLogin() {
    setLoginAbierto(false);
    if (initialLogin) router.replace('/');
  }
  return (
    <>
      <Header onLogin={() => setLoginAbierto(true)} />
      <div id="inicio" />
      <main id="contenido" tabIndex={-1}>
        <Hero />
        <ProductPreview />
        <Features />
        <Pricing />
        <PreguntasFrecuentes embedded />
        <CallToAction />
      </main>
      <Footer />
      {loginAbierto && (
        <dialog
          ref={dialogo}
          className="tg-landing-login"
          aria-label="Iniciar sesión"
          onCancel={(event) => {
            event.preventDefault();
            cerrarLogin();
          }}
          onClick={(event) => {
            if (event.target === dialogo.current) cerrarLogin();
          }}
        >
          <Acceso modal cerrar={cerrarLogin} />
        </dialog>
      )}
    </>
  );
}
