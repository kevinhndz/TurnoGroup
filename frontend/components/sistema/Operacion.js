'use client';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useDatos } from './Datos';
import { usarSesion } from './Sesion';
import { Mensaje } from './Controles';

const funciones = [
  ['ventas', 'Pedidos y ventas'],
  ['caja', 'Caja'],
  ['mesas', 'Mesas'],
  ['reservas', 'Reservas'],
  ['encuestas', 'Encuestas'],
  ['finanzas', 'Finanzas'],
  ['asistencia', 'Asistencia y horarios del equipo'],
];

export default function Operacion() {
  const { sesion, actualizar } = usarSesion();
  const datos = useDatos(
    () => api('/operacion/actual'),
    [sesion.id_empresa, sesion.id_sucursal],
  );
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function guardar(event, alcance) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const modulos = Object.fromEntries(
      funciones.map(([clave]) => [clave, form.has(clave)]),
    );
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      await api(`/operacion/${alcance}`, {
        method: 'PATCH',
        body: {
          modulos,
          ...(alcance === 'sucursal' ? { venta_rapida: form.has('venta_rapida') } : {}),
        },
      });
      await actualizar();
      datos.recargar();
      window.dispatchEvent(new Event('turno-datos'));
      setAviso(
        'Configuración guardada. Se conserva el historial de los módulos desactivados.',
      );
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setOcupado(false);
    }
  }
  if (datos.cargando) return <p role="status">Cargando configuración de operación…</p>;
  const d = datos.datos;
  return (
    <section>
      <h1>Operación del negocio</h1>
      <p>
        La empresa permite las funciones y cada sucursal elige cuáles utiliza. Mesas y
        reservas también requieren habilitar el servicio correspondiente. Finanzas
        requiere un plan compatible.
      </p>
      <Mensaje error={error || datos.error} aviso={aviso} />
      {d &&
        ['empresa', ...(sesion.id_sucursal ? ['sucursal'] : [])].map((alcance) => (
          <form
            key={`${alcance}:${JSON.stringify(d)}`}
            className="tg-card tg-form"
            onSubmit={(event) => guardar(event, alcance)}
          >
            <h2>
              {alcance === 'empresa'
                ? 'Funciones permitidas en la empresa'
                : 'Funciones de la sucursal seleccionada'}
            </h2>
            {funciones.map(([clave, nombre]) => (
              <label key={clave} className="tg-check">
                <input
                  type="checkbox"
                  name={clave}
                  defaultChecked={
                    clave === 'asistencia'
                      ? d[alcance][clave] === true
                      : d[alcance][clave] !== false
                  }
                  disabled={ocupado}
                />{' '}
                {nombre}
                {alcance === 'sucursal' && d.empresa[clave] === false && (
                  <small> · Deshabilitada por la empresa</small>
                )}
              </label>
            ))}
            {alcance === 'sucursal' && (
              <label className="tg-check">
                <input
                  type="checkbox"
                  name="venta_rapida"
                  defaultChecked={d.venta_rapida}
                  disabled={ocupado}
                />{' '}
                Venta rápida de mostrador, con datos del cliente opcionales
              </label>
            )}
            <button className="tg-button tg-primary" disabled={ocupado}>
              Guardar configuración de {alcance}
            </button>
          </form>
        ))}
    </section>
  );
}
