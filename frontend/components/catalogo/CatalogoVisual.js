'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { dinero } from '../../lib/api';
import { fotoProducto, preparacionCafe } from './productos';

const Preparaciones = dynamic(() => import('./PreparacionesCafe'), {
  ssr: false,
  loading: () => <p role="status">Preparando la animación de café…</p>,
});
const SushiConveyorMenu = dynamic(() => import('./SushiConveyorMenu'), {
  ssr: false,
  loading: () => <p role="status">Preparando el recorrido de productos…</p>,
});

export default function CatalogoVisual({ productos, vista, moneda, agregar }) {
  const [elegido, setElegido] = useState(null);
  const [pagina, setPagina] = useState(0);
  const [aviso, setAviso] = useState('');
  const [verFoto, setVerFoto] = useState(false);
  const compatibles = useMemo(() => {
    if (vista !== 'cafe') return productos;
    return productos.filter((producto) => preparacionCafe(producto));
  }, [productos, vista]);
  const seleccionado =
    compatibles.find((producto) => producto.id === elegido) || compatibles[0];

  function anadir(producto) {
    agregar(producto);
    setAviso(`${producto.nombre} añadido al carrito.`);
  }

  if (!compatibles.length) {
    return (
      <p>
        No hay cafés con una preparación ilustrada en esta selección. Puedes verlos en
        Cuadrícula o Lista con detalle.
      </p>
    );
  }

  if (vista === 'explorar') {
    const totalPaginas = Math.ceil(compatibles.length / 8);
    const paginaActual = Math.min(pagina, totalPaginas - 1);
    const grupo = compatibles.slice(paginaActual * 8, paginaActual * 8 + 8);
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

  return (
    <div className="tg-visual-catalog">
      {vista === 'cafe' && !verFoto ? (
        <Preparaciones
          productos={compatibles}
          elegido={seleccionado.id}
          moneda={moneda}
          elegir={setElegido}
        />
      ) : (
        <div className="tg-product-detail-layout">
          <div
            className="tg-product-detail-list"
            role="group"
            aria-label="Seleccionar producto"
          >
            {compatibles.map((producto) => (
              <button
                key={producto.id}
                type="button"
                aria-pressed={producto.id === seleccionado.id}
                onClick={() => setElegido(producto.id)}
              >
                <img
                  src={fotoProducto(producto)}
                  alt=""
                  width={48}
                  height={48}
                  loading="lazy"
                />
                <span>
                  {producto.nombre}
                  <small>{dinero(producto.precioLocal / 100, moneda)}</small>
                </span>
              </button>
            ))}
          </div>
          <img
            className="tg-product-detail-photo"
            src={fotoProducto(seleccionado)}
            alt={seleccionado.nombre}
            width={500}
            height={450}
          />
        </div>
      )}
      <div className="tg-product-detail-caption">
        <div>
          <h3>{seleccionado.nombre}</h3>
          <p>{seleccionado.descripcion || 'Sin descripción.'}</p>
          <strong>{dinero(seleccionado.precioLocal / 100, moneda)}</strong>
        </div>
        <button className="tg-button tg-primary" onClick={() => anadir(seleccionado)}>
          Añadir al carrito
        </button>
      </div>
      {vista === 'cafe' && (
        <div className="tg-coffee-photo-switch">
          <button
            className="tg-button tg-secondary"
            aria-pressed={verFoto}
            onClick={() => setVerFoto(!verFoto)}
          >
            {verFoto ? 'Ver llenado de la taza' : 'Ver fotografía del producto'}
          </button>
          <small>Preparación ilustrativa; la presentación real puede variar.</small>
        </div>
      )}
      <p role="status" className="tg-visual-feedback">
        {aviso}
      </p>
    </div>
  );
}
