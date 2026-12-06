'use client';
import { useState } from 'react';
import { api } from '../../lib/api';
import { useDatos } from './Datos';
import { usarSesion } from './Sesion';
import { Mensaje } from './Controles';

const funciones = [
  ['ventas', 'Pedidos y ventas', 'Crea pedidos y organiza la atención de tus clientes.'],
  ['caja', 'Caja', 'Gestiona aperturas, cierres y movimientos de efectivo.'],
  ['mesas', 'Mesas', 'Consulta y organiza la ocupación de tu salón.'],
  ['reservas', 'Reservas', 'Planifica visitas y disponibilidad. Requiere Mesas.'],
  ['encuestas', 'Encuestas', 'Conoce la experiencia de tus clientes.'],
  ['finanzas', 'Finanzas', 'Revisa ingresos y rendimiento. Requiere un plan compatible.'],
  [
    'asistencia',
    'Punch y horarios',
    'Permite marcar auxiliares y controla el acceso según el turno. Cerrar sesión no detiene el punch.',
  ],
  [
    'bitacora',
    'Bitácora del equipo',
    'Consulta movimientos, pausas y llegadas con filtros. Puedes apagarla sin apagar el punch ni borrar datos.',
  ],
];

function habilitado(configuracion, alcance, clave) {
  if (configuracion[alcance][clave] !== undefined) return configuracion[alcance][clave];
  if (alcance === 'sucursal') return true;
  return ['asistencia', 'bitacora'].includes(clave)
    ? configuracion.empresa.asistencia === true
    : true;
}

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
      <h1>Módulos de tu negocio</h1>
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
            className="tg-card tg-form tg-module-settings"
            onSubmit={(event) => guardar(event, alcance)}
          >
            <h2>
              {alcance === 'empresa'
                ? 'Funciones permitidas en la empresa'
                : 'Funciones de la sucursal seleccionada'}
            </h2>
            <div className="tg-module-grid">
              {funciones.map(([clave, nombre, descripcion]) => (
                <label key={clave} className="tg-module-choice">
                  <div>
                    <strong>{nombre}</strong>
                    <p>{descripcion}</p>
                    {alcance === 'sucursal' && d.empresa[clave] === false && (
                      <small>Deshabilitado por la empresa</small>
                    )}
                  </div>
                  <input
                    type="checkbox"
                    name={clave}
                    aria-label={nombre}
                    defaultChecked={habilitado(d, alcance, clave)}
                    disabled={ocupado}
                  />
                </label>
              ))}
            </div>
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
