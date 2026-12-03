import { dinero } from '../../lib/api';
import { fotoNoDisponible, fotoProducto } from './productos';
import Icon from '../Icon';

// Distribucion de receipt-01 (details.md), con importes y estados del backend.
export default function ReciboPedido({
  pedido,
  productos,
  sucursal,
  pagos,
  servicios,
  children,
}) {
  const pago = pagos.find((item) => item.id_metodo_pago === pedido.id_metodo_pago);
  const servicio = servicios.find(
    (item) => item.id_tipo_servicio === pedido.id_tipo_servicio,
  );
  return (
    <section className="tg-order-receipt">
      <header>
        <strong>{sucursal}</strong>
        <span className="tg-badge">
          <Icon name="check" /> Pedido registrado
        </span>
      </header>
      <h1>Todo listo, pedido #TG-{pedido.id}</h1>
      <p>Estos son los detalles de tu pedido.</p>
      <div className="tg-receipt-items">
        {(pedido.detalles || []).map((item) => {
          const producto = productos.find((fila) => fila.id === item.id_producto);
          return (
            <article key={item.id_producto}>
              <img
                className="tg-product-cutout"
                src={fotoProducto(producto || {})}
                alt={item.nombre}
                onError={fotoNoDisponible}
              />
              <strong>{item.nombre}</strong>
              <span>
                {item.cantidad} × {dinero(item.precio_unitario, pedido.moneda)}
              </span>
              <strong>
                {dinero(Number(item.precio_unitario) * item.cantidad, pedido.moneda)}
              </strong>
              {item.nota && <small>{item.nota}</small>}
            </article>
          );
        })}
      </div>
      <div className="tg-receipt-info">
        <section>
          <h2>Cliente</h2>
          <p>{pedido.cliente || 'Venta de mostrador'}</p>
          {pedido.telefono && <p>Teléfono: {pedido.telefono}</p>}
          {pedido.direccion && <p>{pedido.direccion}</p>}
        </section>
        <section>
          <h2>Servicio y pago</h2>
          <p>
            {servicio?.nombre_visible}
            {pedido.nombre_mesa ? ` · ${pedido.nombre_mesa}` : ''}
          </p>
          <p>
            {pago?.nombre_visible} ·{' '}
            {pedido.fecha_pago ? 'Cobro registrado' : 'Pendiente de cobro'}
          </p>
          <p>
            {pedido.estado} ·{' '}
            {pedido.fecha_entrega ? 'Entregado' : 'Pendiente de entrega'}
          </p>
        </section>
      </div>
      <dl className="tg-receipt-totals">
        <div>
          <dt>Subtotal</dt>
          <dd>{dinero(pedido.subtotal, pedido.moneda)}</dd>
        </div>
        <div>
          <dt>Descuento</dt>
          <dd>− {dinero(pedido.descuento, pedido.moneda)}</dd>
        </div>
        <div>
          <dt>Impuesto {pedido.impuesto_incluido ? 'incluido' : ''}</dt>
          <dd>{dinero(pedido.impuesto, pedido.moneda)}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{dinero(pedido.total, pedido.moneda)}</dd>
        </div>
      </dl>
      <p>Registrado por {pedido.registrado_por || 'el equipo'}.</p>
      {pedido.nota && <p>Nota: {pedido.nota}</p>}
      {children}
    </section>
  );
}
