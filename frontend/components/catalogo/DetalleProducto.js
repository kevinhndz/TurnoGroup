'use client';

import { useState } from 'react';
import { Modal } from '../sistema/Controles';
import { dinero } from '../../lib/api';
import { fotoProducto } from './productos';
import PreparacionProducto from './PreparacionProducto';

export default function DetalleProducto({ producto, moneda, agregar, cerrar }) {
  const [aviso, setAviso] = useState('');

  return (
    <Modal titulo={producto.nombre} cerrar={cerrar}>
      <div className="tg-product-detail-dialog">
        <img
          className="tg-product-detail-photo"
          src={fotoProducto(producto)}
          alt={producto.nombre}
          width={500}
          height={400}
        />
        <p>{producto.descripcion || 'Sin descripción.'}</p>
        <PreparacionProducto producto={producto} moneda={moneda} />
        <div className="tg-product-detail-caption">
          <strong>{dinero(producto.precioLocal / 100, moneda)}</strong>
          <button
            type="button"
            className="tg-button tg-primary"
            onClick={() => {
              agregar(producto);
              setAviso(`${producto.nombre} añadido al carrito.`);
            }}
          >
            Añadir al carrito
          </button>
        </div>
        <p role="status" className="tg-visual-feedback">
          {aviso}
        </p>
      </div>
    </Modal>
  );
}
