'use client';

import { useId, useState } from 'react';
import dynamic from 'next/dynamic';
import { preparacionCafe } from './productos';

const PreparacionesCafe = dynamic(() => import('./PreparacionesCafe'), {
  ssr: false,
  loading: () => <p role="status">Preparando la animación…</p>,
});

export default function PreparacionProducto({ producto, moneda }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  if (!preparacionCafe(producto)) return null;

  return (
    <section className="tg-coffee-detail">
      <button
        type="button"
        className="tg-button tg-secondary"
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => setAbierto(!abierto)}
      >
        {abierto ? 'Ocultar preparación' : 'Ver preparación'}
      </button>
      <div id={id} hidden={!abierto}>
        {abierto && (
          <PreparacionesCafe
            productos={[producto]}
            elegido={producto.id}
            moneda={moneda}
            elegir={() => {}}
          />
        )}
        <small>Preparación ilustrativa; la presentación real puede variar.</small>
      </div>
    </section>
  );
}
