'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { dinero } from '../../lib/api';
import { fotoProducto } from './productos';
import PreparacionProducto from './PreparacionProducto';

const SushiConveyorMenu = dynamic(() => import('./SushiConveyorMenu'), {
  ssr: false,
  loading: () => <p role="status">Preparando el recorrido de productos…</p>,
});

export default function CatalogoVisual({ productos, moneda, agregar }) {
  const [pagina, setPagina] = useState(0);
  const [aviso, setAviso] = useState('');

  function anadir(producto) {
    agregar(producto);
    setAviso(`${producto.nombre} añadido al carrito.`);
  }

  if (!productos.length) return null;

  const totalPaginas = Math.ceil(productos.length / 8);
  const paginaActual = Math.min(pagina, totalPaginas - 1);
  const grupo = productos.slice(paginaActual * 8, paginaActual * 8 + 8);
  const elementos = grupo.map((producto) => ({
    id: String(producto.id),
    name: producto.nombre,
    description: producto.descripcion,
    price: dinero(producto.precioLocal / 100, moneda),
    image: fotoProducto(producto),
    // El aro es decorativo: el importe real siempre se muestra por producto.
    tier: 1,
  }));

  return (
    <div className="tg-visual-catalog">
      <SushiConveyorMenu
        key={grupo
          .map((producto) => `${producto.id}:${producto.ruta_imagen || ''}`)
          .join(':')}
        items={elementos}
        heading="Explora los productos"
        eyebrow="CATÁLOGO DE LA SUCURSAL"
        caption="Selecciona un producto para ver su precio y añadirlo al carrito."
        detalleAdicional={(item) => {
          const producto = grupo.find((fila) => String(fila.id) === item.id);
          return producto ? (
            <PreparacionProducto key={producto.id} producto={producto} moneda={moneda} />
          ) : null;
        }}
        legend={{}}
        speed={16}
        autoplay={false}
        onAdd={(item) => {
          const producto = grupo.find((fila) => String(fila.id) === item.id);
          if (producto) anadir(producto);
        }}
        labels={{
          add: 'Añadir al carrito',
          close: 'Cerrar',
          previous: 'Producto anterior',
          next: 'Producto siguiente',
          pause: 'Pausar recorrido',
        }}
      />
      {totalPaginas > 1 && (
        <nav className="tg-visual-pages" aria-label="Grupos de productos">
          <button
            className="tg-button tg-secondary"
            disabled={paginaActual === 0}
            onClick={() => setPagina(paginaActual - 1)}
          >
            Anterior
          </button>
          <span>
            {paginaActual + 1} de {totalPaginas}
          </span>
          <button
            className="tg-button tg-secondary"
            disabled={paginaActual === totalPaginas - 1}
            onClick={() => setPagina(paginaActual + 1)}
          >
            Siguiente
          </button>
        </nav>
      )}
      <p role="status" className="tg-visual-feedback">
        {aviso}
      </p>
    </div>
  );
}
