'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { fotoProducto, preparacionCafe } from './productos';

const PreparacionesCafe = dynamic(() => import('./PreparacionesCafe'), { ssr: false });

export default function RegistroPedido({ productos, moneda, terminar }) {
  const cafe = productos.find((producto) => preparacionCafe(producto));
  useEffect(() => {
    // La taza informa cuando termina de llenarse. La bandeja dura dos segundos.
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
        <div className="tg-order-tray" aria-hidden="true">
          {productos.slice(0, 5).map((producto, indice) => (
            <img
              className="tg-product-cutout"
              key={producto.id}
              src={fotoProducto(producto)}
              alt=""
              style={{ animationDelay: `${indice * 220}ms` }}
            />
          ))}
        </div>
      )}
    </section>
  );
}
