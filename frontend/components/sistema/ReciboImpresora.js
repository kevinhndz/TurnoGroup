'use client';

import { useRef, useState } from 'react';
import { dinero } from '../../lib/api';

export default function ReciboImpresora({ pedido, empresa, fecha }) {
  const [reciboVisible, setReciboVisible] = useState(false);
  const [impresion, setImpresion] = useState(0);
  const papelRef = useRef(null);
  const codigoBarras = `TG-${pedido.id}`;
  const barras = `10101100${Array.from(codigoBarras)
    .map((caracter) => caracter.charCodeAt(0).toString(2).padStart(8, '0'))
    .join('0')}1011001`;

  function mostrarRecibo() {
    setReciboVisible(true);
    setImpresion((valor) => valor + 1);
  }

  function imprimirRecibo() {
    const ventana = window.open('', '_blank', 'popup,width=440,height=720');
    if (!ventana) {
      window.alert('Permite las ventanas emergentes para abrir la impresion del recibo.');
      return;
    }
    ventana.opener = null;

    ventana.document.write(`<!doctype html>
      <html lang="es">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Recibo ${codigoBarras}</title>
          <style>
            @page { size: 80mm auto; margin: 4mm; }
            * { box-sizing: border-box; }
            body { margin: 0; padding: 16px; background: #FFFFFF; color: #111; }
            .tg-receipt-paper {
              position: static; width: 72mm; max-width: 100%; margin: 0 auto;
              padding: 5mm; background: #fff; color: #111; box-shadow: none;
              font: 700 12px/1.45 "Courier New", monospace;
            }
            .tg-receipt-paper * { color: #111 !important; opacity: 1 !important; }
            .tg-receipt-paper > header { display: grid; justify-items: center; gap: 4px; padding-bottom: 12px; border-bottom: 1px dashed #333; text-align: center; }
            .tg-receipt-paper > header strong { color: #202124 !important; font-size: 16px; font-weight: 800; }
            .tg-receipt-date, .tg-receipt-thanks { text-align: center; }
            .tg-receipt-rule { margin: 9px 0; border-top: 1px dashed #333; }
            .tg-receipt-lines, .tg-receipt-sums { display: grid; gap: 6px; }
            .tg-receipt-line, .tg-receipt-sums > div { display: flex; justify-content: space-between; gap: 8px; }
            .tg-receipt-line > span { overflow-wrap: anywhere; }
            .tg-receipt-line small { display: block; }
            .tg-receipt-sums { margin: 0; }
            .tg-receipt-sums dd { margin: 0; }
            .tg-receipt-total { border-top: 1px dashed #333; padding-top: 8px; font-size: 14px; font-weight: 800; }
            .tg-receipt-thanks { margin-top: 14px; text-transform: uppercase; }
            .tg-receipt-barcode { display: block; width: 76%; height: 54px; margin: 12px auto 0; fill: #111; }
            .tg-receipt-barcode text { fill: #111; font: 7px "Courier New", monospace; }
            @media screen { body { min-height: 100vh; } }
          </style>
        </head>
        <body>${papelRef.current?.outerHTML || ''}</body>
      </html>`);
    ventana.document.close();
    window.setTimeout(() => {
      ventana.focus();
      ventana.print();
    }, 300);
  }

  return (
    <section
      className={`tg-receipt-printer${reciboVisible ? ' is-revealed' : ''}`}
      aria-label="Impresora de recibos"
    >
      <div className={`tg-receipt-scene${reciboVisible ? ' is-revealed' : ''}`}>
        {reciboVisible && (
          <article
            key={impresion}
            ref={papelRef}
            className="tg-receipt-paper"
            aria-label={`Recibo del pedido ${pedido.id}`}
          >
            <header>
              <strong>{empresa || 'Mi negocio'}</strong>
              <span>Pedido #{codigoBarras}</span>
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
            <svg
              className="tg-receipt-barcode"
              viewBox={`0 0 ${barras.length * 2} 48`}
              role="img"
              aria-label={`Codigo de barras ${codigoBarras}`}
            >
              {Array.from(barras).map(
                (bit, indice) =>
                  bit === '1' && (
                    <rect key={indice} x={indice * 2} y="0" width="1.4" height="34" />
                  ),
              )}
              <text x="50%" y="46" textAnchor="middle">
                {codigoBarras}
              </text>
            </svg>
          </article>
        )}
        <div className="tg-receipt-device">
          <span className="tg-receipt-slot" />
          <span className="tg-receipt-light" />
          <span className="tg-receipt-device-name">Chockis</span>
          <button
            type="button"
            className="tg-receipt-reveal"
            onClick={mostrarRecibo}
            aria-label="Ver recibo"
            title="Ver recibo"
          >
            VER
          </button>
        </div>
      </div>
      {reciboVisible && (
        <button
          type="button"
          className="tg-button tg-primary tg-receipt-print"
          onClick={imprimirRecibo}
        >
          Imprimir recibo
        </button>
      )}
    </section>
  );
}
