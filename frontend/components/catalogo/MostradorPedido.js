'use client';

import { dinero } from '../../lib/api';
import { fotoProducto } from './productos';

// Mostrador inspirado en Flipboard Checkout Counter de checkout.md.
// El carrito permanece controlado por PedidoNuevo: no guarda otra copia.
export default function MostradorPedido({
  lineas,
  moneda,
  subtotal,
  negocio,
  cantidad,
  anotar,
  continuar,
  cancelar,
}) {
  return (
    <aside className="tg-counter" aria-label="Carrito del pedido">
      <div className="tg-counter-scene">
        <div className="tg-counter-backdrop" aria-hidden="true">
          {negocio}
        </div>
        <div className="tg-counter-top" aria-hidden="true">
          {lineas.slice(-4).map((item, indice) => (
            <img
              key={`${item.id_producto}-${item.cantidad}`}
              className="tg-product-cutout"
              src={fotoProducto(item.producto || {})}
              alt=""
              style={{ animationDelay: `${indice * 110}ms` }}
            />
          ))}
        </div>
        <div className="tg-counter-front" aria-hidden="true">
          <span>{negocio}</span>
        </div>
        <div className="tg-counter-board">
          <header>
            <h2>Tu carrito</h2>
            <span>
              {lineas.reduce((total, item) => total + item.cantidad, 0)} productos
            </span>
          </header>
          <div className="tg-counter-lines">
            {!lineas.length && (
              <p>Selecciona productos del catálogo para armar tu pedido.</p>
            )}
            {lineas.map((item) => (
              <article key={item.id_producto}>
                <div className="tg-counter-row">
                  <strong>{item.producto?.nombre || 'Producto no disponible'}</strong>
                  <span className="tg-flap-value" key={item.cantidad}>
                    {dinero(
                      ((item.producto?.precioLocal || 0) * item.cantidad) / 100,
                      moneda,
                    )}
                  </span>
                </div>
                <div className="tg-counter-controls">
                  <div className="tg-quantity">
                    <button
                      type="button"
                      aria-label={`Restar ${item.producto?.nombre || 'producto'}`}
                      onClick={() => cantidad(item.id_producto, item.cantidad - 1)}
                    >
                      −
                    </button>
                    <span>{item.cantidad}</span>
                    <button
                      type="button"
                      disabled={item.cantidad >= 99}
                      aria-label={`Añadir ${item.producto?.nombre || 'producto'}`}
                      onClick={() => cantidad(item.id_producto, item.cantidad + 1)}
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="tg-link-button"
                    onClick={() => cantidad(item.id_producto, 0)}
                  >
                    Quitar
                  </button>
                </div>
                <button
                  type="button"
                  className="tg-link-button tg-counter-note"
                  onClick={() => anotar(item)}
                >
                  {item.nota || '+ Añadir nota'}
                </button>
              </article>
            ))}
          </div>
          <div className="tg-subtotal">
            <span>Subtotal</span>
            <strong>{dinero(subtotal / 100, moneda)}</strong>
          </div>
          <small>Los descuentos e impuestos se revisan al continuar.</small>
          <button
            type="button"
            className="tg-button tg-primary tg-wide"
            disabled={!lineas.length || lineas.some((item) => !item.producto)}
            onClick={continuar}
          >
            Continuar pedido →
          </button>
          <button
            type="button"
            className="tg-link-button"
            disabled={!lineas.length}
            onClick={cancelar}
          >
            Cancelar pedido
          </button>
        </div>
      </div>
    </aside>
  );
}
