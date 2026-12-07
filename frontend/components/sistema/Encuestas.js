'use client';
import SelectorTemporal from './SelectorTemporal';

import { useState } from 'react';
import { usarSesion } from './Sesion';
import { useDatos } from './Datos';
import { Mensaje, Vacio } from './Controles';
import { api, listarTodo, fechaLocal } from '../../lib/api';
import EsqueletoCarga from './EsqueletoCarga';

export default function Encuestas() {
  const { sesion } = usarSesion();
  const [sucursal, setSucursal] = useState('');
  const [calificacion, setCalificacion] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [pagina, setPagina] = useState(1);
  const sucursales = useDatos(() => listarTodo('/sucursales/'), [sesion.id_empresa]);
  const parametros = new URLSearchParams({
    pagina_actual: String(pagina),
    ...(sucursal ? { sucursal } : {}),
    ...(calificacion ? { calificacion } : {}),
    ...(desde ? { desde } : {}),
    ...(hasta ? { hasta } : {}),
  }).toString();
  const datos = useDatos(
    () => api(`/encuestas/?${parametros}`),
    [parametros, sesion.id_empresa],
  );
  function cambiar(accion) {
    accion();
    setPagina(1);
  }
  return (
    <section>
      <div className="tg-section-heading">
        <div>
          <span className="tg-eyebrow">LA VOZ DE TUS CLIENTES</span>
          <h1>Encuestas</h1>
          <p>Opiniones recibidas después de cobrar pedidos con correo de contacto.</p>
        </div>
      </div>
      <Mensaje error={datos.error || sucursales.error} />
      <div className="tg-card tg-survey-list">
        <div className="tg-survey-filters">
          <label className="tg-field">
            <span>Sucursal</span>
            <select
              value={sucursal}
              onChange={(e) => cambiar(() => setSucursal(e.target.value))}
            >
              <option value="">Todas las sucursales</option>
              {sucursales.datos?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre} · {item.direccion}
                </option>
              ))}
            </select>
          </label>
          <label className="tg-field">
            <span>Calificación</span>
            <select
              value={calificacion}
              onChange={(e) => cambiar(() => setCalificacion(e.target.value))}
            >
              <option value="">Todas</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} de 5
                </option>
              ))}
            </select>
          </label>
          <label className="tg-field">
            <span>Desde</span>
            <SelectorTemporal
              tipo="date"
              aria-label="Desde"
              value={desde}
              onChange={(e) => cambiar(() => setDesde(e.target.value))}
            />
          </label>
          <label className="tg-field">
            <span>Hasta</span>
            <SelectorTemporal
              tipo="date"
              aria-label="Hasta"
              min={desde}
              value={hasta}
              onChange={(e) => cambiar(() => setHasta(e.target.value))}
            />
          </label>
          <button
            className="tg-link-button"
            onClick={() => {
              setSucursal('');
              setCalificacion('');
              setDesde('');
              setHasta('');
              setPagina(1);
            }}
          >
            Limpiar
          </button>
        </div>
        {datos.actualizando ? (
          <EsqueletoCarga tipo="tabla" etiqueta="Cargando encuestas…" />
        ) : !datos.datos?.data.length ? (
          <Vacio
            titulo="Todavía no hay respuestas para estos filtros"
            detalle="Las opiniones aparecerán aquí cuando tus clientes respondan la encuesta enviada tras el pago."
          />
        ) : (
          <div className="tg-table-scroll">
            <table className="tg-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Sucursal / pedido</th>
                  <th>Cliente</th>
                  <th>Calificación</th>
                  <th>Opinión</th>
                </tr>
              </thead>
              <tbody>
                {datos.datos.data.map((item) => (
                  <tr key={item.id}>
                    <td>{fechaLocal(item.fecha_respuesta)}</td>
                    <td>
                      <strong>{item.sucursal}</strong>
                      <small>#TG-{item.id_pedido}</small>
                    </td>
                    <td>{item.cliente}</td>
                    <td>
                      <strong>
                        {'★'.repeat(item.calificacion)}
                        {'☆'.repeat(5 - item.calificacion)}
                      </strong>
                    </td>
                    <td>
                      {item.motivos.join(' · ')}
                      {item.comentario && <small>{item.comentario}</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="tg-pagination">
          <span>
            {datos.datos?.total || 0} respuestas · Página {pagina} de{' '}
            {Math.max(1, datos.datos?.total_paginas || 1)}
          </span>
          <div>
            <button
              className="tg-button tg-secondary"
              disabled={pagina <= 1}
              onClick={() => setPagina(pagina - 1)}
            >
              Anterior
            </button>
            <button
              className="tg-button tg-secondary"
              disabled={!datos.datos || pagina >= datos.datos.total_paginas}
              onClick={() => setPagina(pagina + 1)}
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
