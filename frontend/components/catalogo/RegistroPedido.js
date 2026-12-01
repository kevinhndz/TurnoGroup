'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { preparacionCafe } from './productos';

const PreparacionesCafe = dynamic(() => import('./PreparacionesCafe'), { ssr: false });

export default function RegistroPedido({ productos, moneda, terminar }) {
  const cafe = productos.find((producto) => preparacionCafe(producto));
  useEffect(() => {
    // La taza informa cuando termina de llenarse. El plato dura dos segundos.
    // El limite tambien permite continuar si el navegador pausa la animacion.
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const temporizador = setTimeout(terminar, reducido ? 0 : cafe ? 12000 : 2200);
    return () => clearTimeout(temporizador);
  }, [cafe, terminar]);

  return (
    <section className="tg-register-stage" aria-live="polite" aria-busy="true">
      <h2>Registrando tu pedido…</h2>
      <p>Estamos guardando los detalles de tu orden.</p>
      {cafe ? (
        <div className="tg-coffee-detail">
          <PreparacionesCafe
            productos={[cafe]}
            elegido={cafe.id}
            moneda={moneda}
            elegir={() => {}}
            alCompletar={terminar}
          />
        </div>
      ) : (
        <div className="tg-dish-stage" aria-hidden="true">
          <div className="tg-dish-steam">
            <i />
            <i />
            <i />
          </div>
          <div className="tg-dish-cover">
            <span className="tg-dish-handle" />
            <span className="tg-dish-dome" />
          </div>
          <div className="tg-dish-plate" />
        </div>
      )}
    </section>
  );
}
