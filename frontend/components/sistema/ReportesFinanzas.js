'use client';

import { useState } from 'react';
import { dinero } from '../../lib/api';
import CalendarioFinanzas from './CalendarioFinanzas';

export default function ReportesFinanzas({ datos: d, onFechas }) {
  const [vista, setVista] = useState('vendidos');
  const [orden, setOrden] = useState('unidades');
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const productos = d.productos || [];
  const clasificacion = productos
    .filter((p) => p.unidades > 0)
    .sort(
      (a, b) =>
        b.unidades - a.unidades ||
        Number(b.ventas) - Number(a.ventas) ||
        a.nombre.localeCompare(b.nombre, 'es'),
    );
  const lideres = clasificacion.slice(0, 3);
  const puestos = new Map(lideres.map((p, i) => [p.id, i + 1]));
  const sinVentas = productos.filter((p) => p.unidades === 0).length;
  const filtrados = productos
    .filter((p) => (vista === 'sin-ventas' ? p.unidades === 0 : p.unidades > 0))
    .filter((p) =>
      p.nombre.toLocaleLowerCase('es').includes(busqueda.toLocaleLowerCase('es')),
    )
    .sort(
      (a, b) =>
        Number(b[orden]) - Number(a[orden]) ||
        (orden === 'unidades'
          ? Number(b.ventas) - Number(a.ventas)
          : b.unidades - a.unidades) ||
        a.nombre.localeCompare(b.nombre, 'es'),
    );
  const paginas = Math.max(1, Math.ceil(filtrados.length / 5));
  const actual = Math.min(pagina, paginas);
  const filas = filtrados.slice((actual - 1) * 5, actual * 5);
  return (
    <div className="tg-finance-reports">
      <section className="tg-finance-card" aria-labelledby="finanzas-cobros">
        <header>
          <h2 id="finanzas-cobros">Cobros por método de pago</h2>
          <CalendarioFinanzas
            desde={d.desde}
            hasta={d.hasta}
            zona={d.zona_horaria}
            aplicar={onFechas}
          />
        </header>
        <p className="tg-muted">
          {d.desde === d.hasta
            ? `Cobros del ${d.desde}`
            : `Cobros del ${d.desde} al ${d.hasta}`}
        </p>
        <div className="tg-finance-payment-grid">
          {(d.cobros_por_metodo || []).map((metodo) => (
            <article className="tg-finance-payment" key={metodo.clave}>
              <h3>{metodo.nombre}</h3>
              <strong>{dinero(metodo.total, d.moneda)}</strong>
              <p>{metodo.pedidos} pedidos cobrados</p>
            </article>
          ))}
        </div>
        <p className="tg-muted">
          Son cobros registrados en Turno Group; las transferencias no representan una
          verificación bancaria.
        </p>
      </section>
      <section className="tg-finance-card" aria-labelledby="finanzas-productos">
        <header>
          <h2 id="finanzas-productos">Rendimiento de productos</h2>
        </header>
        {!!lideres.length && (
          <>
            <p className="tg-muted">
              Los tres primeros por unidades vendidas en el período seleccionado. El verde
              fosforescente identifica al más vendido, el celeste al segundo y el lila al
              tercero.
            </p>
            <ol
              className="tg-finance-leaders"
              aria-label="Los tres productos más vendidos"
            >
              {lideres.map((p, i) => (
                <li key={p.id} className={`tg-finance-leader tg-finance-leader-${i + 1}`}>
                  <span className="tg-finance-rank">
                    {i + 1}.º {i === 0 ? 'Más vendido' : 'lugar'}
                  </span>
                  <strong>{p.nombre}</strong>
                  <span>
                    {p.unidades} unidades · {dinero(p.ventas, d.moneda)}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
        <div className="tg-finance-report-controls">
          <nav className="tg-finance-segment" aria-label="Productos del reporte">
            <button
              aria-pressed={vista === 'vendidos'}
              onClick={() => {
                setVista('vendidos');
                setPagina(1);
              }}
            >
              Más vendidos
            </button>
            <button
              aria-pressed={vista === 'sin-ventas'}
              onClick={() => {
                setVista('sin-ventas');
                setPagina(1);
              }}
            >
              Sin ventas ({sinVentas})
            </button>
          </nav>
          <label className="tg-field">
            <span>Buscar en el reporte</span>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPagina(1);
              }}
            />
          </label>
          <label className="tg-field">
            <span>Ordenar productos por</span>
            <select
              value={orden}
              onChange={(e) => {
                setOrden(e.target.value);
                setPagina(1);
              }}
            >
              <option value="unidades">Unidades vendidas</option>
              <option value="ventas">Importe cobrado</option>
            </select>
          </label>
        </div>
        <p className="tg-muted">
          Importe cobrado distribuido entre los productos con sus precios de venta,
          descuentos e impuestos. No equivale a utilidad.
        </p>
        {filas.length ? (
          <>
            <div className="tg-table-scroll">
              <table className="tg-table">
                <caption>
                  {vista === 'sin-ventas'
                    ? 'Productos sin ventas en el período'
                    : 'Productos más vendidos en el período'}
                </caption>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Unidades</th>
                    <th>Importe cobrado</th>
                    <th>Unidades anteriores</th>
                    <th>Importe anterior</th>
                    <th>Última venta hasta {d.hasta}</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((p) => (
                    <tr key={p.id} data-puesto={puestos.get(p.id)}>
                      <td>
                        {puestos.has(p.id) && (
                          <span
                            className={`tg-finance-rank tg-finance-leader-${puestos.get(p.id)}`}
                            aria-label={`Puesto ${puestos.get(p.id)} por unidades vendidas`}
                          >
                            {puestos.get(p.id)}.º
                          </span>
                        )}{' '}
                        <span
                          className={
                            puestos.has(p.id)
                              ? `tg-finance-product-name tg-finance-leader-${puestos.get(p.id)}`
                              : ''
                          }
                        >
                          {p.nombre}
                        </span>
                        {!p.activo && <small className="tg-muted"> · Desactivado</small>}
                      </td>
                      <td>{p.unidades}</td>
                      <td>{dinero(p.ventas, d.moneda)}</td>
                      <td>{p.unidades_anteriores}</td>
                      <td>{dinero(p.ventas_anteriores, d.moneda)}</td>
                      <td>{p.ultima_venta || 'Sin ventas registradas'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="tg-finance-report-pages">
              <button
                className="tg-button tg-secondary"
                disabled={actual === 1}
                onClick={() => setPagina(actual - 1)}
              >
                Anterior
              </button>
              <span>
                Página {actual} de {paginas} · {filtrados.length} productos
              </span>
              <button
                className="tg-button tg-secondary"
                disabled={actual === paginas}
                onClick={() => setPagina(actual + 1)}
              >
                Siguiente
              </button>
            </div>
          </>
        ) : (
          <p role="status">
            {busqueda
              ? 'No hay productos que coincidan con la búsqueda.'
              : vista === 'sin-ventas'
                ? 'Todos los productos incluidos registran ventas en este período.'
                : 'No hay productos vendidos en este período.'}
          </p>
        )}
        <p className="tg-muted">
          Incluye el catálogo actual y sus productos desactivados. Para una sucursal, se
          incluyen los asignados o vendidos allí hasta la fecha final. La última venta
          respeta ese alcance. No tener ventas no demuestra falta de demanda ni
          disponibilidad durante todo el período.
        </p>
      </section>
    </div>
  );
}
