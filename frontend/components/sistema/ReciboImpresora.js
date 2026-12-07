'use client';

import { useState } from 'react';
import { dinero } from '../../lib/api';

export default function ReciboImpresora({ pedido, empresa, fecha, imprimir }) {
  const [impresion, setImpresion] = useState(0);

  function iniciarImpresion() {
    setImpresion((valor) => valor + 1);
    window.requestAnimationFrame(imprimir);
  }

  return (
    <section className="tg-receipt-printer" aria-label="Vista previa del recibo">
      <div className="tg-receipt-scene">
        <article
          key={impresion}
          className="tg-receipt-paper"
          aria-label={`Recibo del pedido ${pedido.id}`}
        >
          <header>
            <strong>{empresa || 'Mi negocio'}</strong>
            <span>Pedido #TG-{pedido.id}</span>
          </header>
          <p className="tg-receipt-date">{fecha}</p>
          <div className="tg-receipt-rule" />
          <div className="tg-receipt-lines">
            {(pedido.detalles || []).map((item, indice) => (
              <div
                className="tg-receipt-line"
                key={`${item.id_producto || item.nombre}-${indice}`}
              >
                <span>
                  <b>{item.cantidad} ×</b> {item.nombre}
                  {item.nota && <small>{item.nota}</small>}
                </span>
                <strong>
                  {dinero(Number(item.precio_unitario) * item.cantidad, pedido.moneda)}
                </strong>
              </div>
            ))}
          </div>
          <div className="tg-receipt-rule" />
          <dl className="tg-receipt-sums">
            <div>
              <dt>Subtotal</dt>
              <dd>{dinero(pedido.subtotal, pedido.moneda)}</dd>
            </div>
            <div>
              <dt>Descuento</dt>
              <dd>{dinero(pedido.descuento, pedido.moneda)}</dd>
            </div>
            <div>
              <dt>Impuesto {pedido.impuesto_incluido ? '(incluido)' : ''}</dt>
              <dd>{dinero(pedido.impuesto, pedido.moneda)}</dd>
            </div>
            <div className="tg-receipt-total">
              <dt>Total</dt>
              <dd>{dinero(pedido.total, pedido.moneda)}</dd>
            </div>
          </dl>
          <p className="tg-receipt-thanks">Gracias por tu compra</p>
        </article>
        <div className="tg-receipt-device" aria-hidden="true">
          <span className="tg-receipt-slot" />
          <span className="tg-receipt-light" />
          <span className="tg-receipt-device-name">Turno Group</span>
        </div>
      </div>
      <button
        type="button"
        className="tg-button tg-primary tg-receipt-print"
        onClick={iniciarImpresion}
      >
        Imprimir recibo
      </button>
    </section>
  );
}
