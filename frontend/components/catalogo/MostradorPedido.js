'use client';

import { useEffect, useRef, useState } from 'react';
import { dinero } from '../../lib/api';
import { fotoNoDisponible, fotoProducto } from './productos';

// Mostrador inspirado en Flipboard Checkout Counter de checkout.md.
// El carrito permanece controlado por PedidoNuevo: no guarda otra copia.
export default function MostradorPedido({
  lineas,
  moneda,
  subtotal,
  cantidad,
  anotar,
  continuar,
  cancelar,
}) {
  const panel = useRef(null);
  const movimiento = useRef(null);
  const [posicion, setPosicion] = useState(null);

  useEffect(() => {
    function mover(event) {
      const actual = movimiento.current;
      if (!actual) return;

      const cambioX = event.clientX - actual.inicioX;
      const cambioY = event.clientY - actual.inicioY;
      if (actual.tipo === 'mover') {
        setPosicion({
          x: Math.max(0, Math.min(actual.x + cambioX, window.innerWidth - actual.ancho)),
          y: Math.max(0, Math.min(actual.y + cambioY, window.innerHeight - 80)),
          ancho: actual.ancho,
          alto: actual.alto,
        });
      } else {
        setPosicion({
          x: actual.x,
          y: actual.y,
          ancho: Math.max(
            280,
            Math.min(actual.ancho + cambioX, window.innerWidth - actual.x),
          ),
          alto: Math.max(
            330,
            Math.min(actual.alto + cambioY, window.innerHeight - actual.y),
          ),
        });
      }
    }

    function terminar() {
      movimiento.current = null;
    }

    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', terminar);
    window.addEventListener('pointercancel', terminar);
    return () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', terminar);
      window.removeEventListener('pointercancel', terminar);
    };
  }, []);

  function iniciarMovimiento(event, tipo) {
    if (event.button !== 0 || window.matchMedia('(max-width: 600px)').matches) return;
    event.preventDefault();
    const rect = panel.current.getBoundingClientRect();
    movimiento.current = {
      tipo,
      inicioX: event.clientX,
      inicioY: event.clientY,
      x: rect.left,
      y: rect.top,
      ancho: rect.width,
      alto: rect.height,
    };
    setPosicion({ x: rect.left, y: rect.top, ancho: rect.width, alto: rect.height });
  }

  return (
    <aside className="tg-counter" aria-label="Carrito del pedido">
      <div className="tg-counter-scene">
        <div className="tg-basket" aria-hidden="true">
          <div className="tg-basket-items">
            {lineas.slice(-4).map((item, indice) => (
              <img
                key={`${item.id_producto}-${item.cantidad}`}
                src={fotoProducto(item.producto || {})}
                alt=""
                onError={fotoNoDisponible}
                style={{ animationDelay: `${indice * 110}ms` }}
              />
            ))}
          </div>
          <svg viewBox="0 0 400 300" fill="none" aria-hidden="true">
            <defs>
              <linearGradient
                id="tg-basket-wicker"
                x1="80"
                y1="100"
                x2="330"
                y2="290"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#dcb98d" />
                <stop offset=".55" stopColor="#bb8757" />
                <stop offset="1" stopColor="#91623f" />
              </linearGradient>
              <pattern
                id="tg-basket-weave"
                width="24"
                height="22"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 11h24M12 0v11M0 11v11M24 11v11"
                  stroke="#805333"
                  strokeWidth="3"
                  opacity=".5"
                />
                <path
                  d="M0 15h24M15 0v11M3 11v11"
                  stroke="#f3d9b1"
                  strokeWidth="2"
                  opacity=".4"
                />
              </pattern>
            </defs>
            <path
              d="M102 117C112 42 148 18 200 18s88 24 98 99"
              stroke="#805437"
              strokeWidth="20"
              strokeLinecap="round"
            />
            <path
              d="M103 116C114 48 150 31 200 31s86 17 97 85"
              stroke="#dfb889"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <path
              d="M40 116h320l-28 142c-3 15-17 26-32 26H100c-15 0-29-11-32-26L40 116Z"
              fill="url(#tg-basket-wicker)"
              stroke="#805437"
              strokeWidth="8"
            />
            <path
              d="M40 116h320l-28 142c-3 15-17 26-32 26H100c-15 0-29-11-32-26L40 116Z"
              fill="url(#tg-basket-weave)"
            />
            <path
              d="M35 111c0-10 8-18 18-18h294c10 0 18 8 18 18s-8 18-18 18H53c-10 0-18-8-18-18Z"
              fill="#c99663"
              stroke="#805437"
              strokeWidth="7"
            />
            <path
              d="M65 107h270"
              stroke="#f5d8ac"
              strokeWidth="5"
              strokeLinecap="round"
              opacity=".7"
            />
          </svg>
        </div>
        <div
          ref={panel}
          className={`tg-counter-board${posicion ? ' is-floating' : ''}`}
          style={
            posicion
              ? {
                  left: posicion.x,
                  top: posicion.y,
                  width: posicion.ancho,
                  height: posicion.alto,
                }
              : undefined
          }
        >
          <header
            onPointerDown={(event) => {
              if (event.target.closest('button')) return;
              iniciarMovimiento(event, 'mover');
            }}
            title="Arrastra para mover el carrito"
          >
            <h2>Tu carrito</h2>
            <span>
              {lineas.reduce((total, item) => total + item.cantidad, 0)} productos
            </span>
            {posicion && (
              <button
                type="button"
                className="tg-counter-reset"
                onClick={() => setPosicion(null)}
              >
                Volver a su lugar
              </button>
            )}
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
          <button
            type="button"
            className="tg-counter-resize"
            aria-label="Arrastra para cambiar el tamaño del carrito"
            title="Arrastra para cambiar el tamaño"
            onPointerDown={(event) => iniciarMovimiento(event, 'tamano')}
          />
        </div>
      </div>
    </aside>
  );
}
