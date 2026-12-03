'use client';
import { useState } from 'react';
import { responsabilidades } from '../../lib/capacidades';
import { api } from '../../lib/api';
import { Mensaje } from './Controles';

export default function Responsabilidades({ persona, alGuardar }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (persona.rol === 'Gerente')
    return <p>El gerente conserva todas las responsabilidades de administración.</p>;
  return (
    <form
      className="tg-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const datos = new FormData(event.currentTarget);
        setOcupado(true);
        setError('');
        try {
          await api(`/vinculos-laborales/${persona.id}`, {
            method: 'PATCH',
            body: { permisos: datos.getAll('permiso') },
          });
          alGuardar();
        } catch (fallo) {
          setError(fallo.message);
        } finally {
          setOcupado(false);
        }
      }}
    >
      <h3>Responsabilidades</h3>
      <p>
        Combina las tareas que esta persona puede realizar en su sucursal. Para un cajero
        selecciona pedidos y cobros; para un mesero, pedidos y entregas.
      </p>
      <Mensaje error={error} />
      {responsabilidades.map(([clave, nombre]) => (
        <label className="tg-check" key={clave}>
          <input
            name="permiso"
            value={clave}
            type="checkbox"
            defaultChecked={
              persona.permisos
                ? persona.permisos.includes(clave)
                : clave !== 'finanzas' &&
                  (clave !== 'catalogo' || persona.rol === 'Administrador')
            }
            disabled={ocupado}
          />{' '}
          {nombre}
        </label>
      ))}
      <button disabled={ocupado} className="tg-button tg-secondary">
        Guardar responsabilidades
      </button>
    </form>
  );
}
