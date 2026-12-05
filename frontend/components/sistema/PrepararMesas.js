'use client';
import { useEffect, useState } from 'react';
import { api, listarTodo } from '../../lib/api';
import { Campo, Mensaje } from './Controles';
export default function PrepararMesas({ guardar }) {
  const [mesas, setMesas] = useState([]);
  const [capacidades, setCapacidades] = useState({});
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [pagina, setPagina] = useState(1);
  async function cargar() {
    setMesas((await listarTodo('/mesas/')).filter((m) => m.activo));
  }
  useEffect(() => {
    cargar().catch((e) => setError(e.message));
  }, []);
  async function enviar(ruta, body, method) {
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      await api(ruta, { method, body });
      await cargar();
      guardar();
      setAviso('Mesa guardada con su capacidad.');
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="tg-card">
      <h2>Mesas y capacidad del local</h2>
      <p>
        Crea cada mesa con su límite real: por ejemplo, Mesa 1 para 2 personas y Mesa 2
        para 6. Las mesas sin capacidad configurada no se ofrecen para reservar.
      </p>
      <Mensaje error={error} aviso={aviso} />
      <form
        className="tg-inline-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          if (
            await enviar(
              '/mesas/',
              { nombre: f.get('nombre'), capacidad: Number(f.get('capacidad')) },
              'POST',
            )
          )
            form.reset();
        }}
      >
        <Campo label="Nombre de la nueva mesa">
          <input name="nombre" required maxLength="60" placeholder="Mesa 1" />
        </Campo>
        <Campo label="Capacidad de la nueva mesa">
          <input
            name="capacidad"
            type="number"
            required
            min="1"
            max="1000"
            placeholder="Personas"
          />
        </Campo>
        <button className="tg-button tg-primary" disabled={ocupado}>
          Crear mesa
        </button>
      </form>
      <h3>Capacidad de cada mesa</h3>
      {mesas.slice((pagina - 1) * 5, pagina * 5).map((m) => (
        <form
          key={m.id}
          className="tg-salon-toolbar"
          onSubmit={async (e) => {
            e.preventDefault();
            await enviar(
              `/mesas/${m.id}`,
              { capacidad: Number(capacidades[m.id] ?? m.capacidad) },
              'PATCH',
            );
          }}
        >
          <strong>{m.nombre}</strong>
          <Campo label={`Capacidad de ${m.nombre}`}>
            <input
              type="number"
              required
              min="1"
              max="1000"
              value={capacidades[m.id] ?? m.capacidad ?? ''}
              onChange={(e) => setCapacidades((v) => ({ ...v, [m.id]: e.target.value }))}
            />
          </Campo>
          <span>{m.capacidad ? `${m.capacidad} plazas` : 'Pendiente de configurar'}</span>
          <button className="tg-button tg-secondary" disabled={ocupado}>
            Guardar capacidad de {m.nombre}
          </button>
        </form>
      ))}
      {!mesas.length && <p>Aún no hay mesas activas en este local.</p>}
      {mesas.length > 5 && (
        <div className="tg-pagination">
          <span>
            Página {pagina} de {Math.ceil(mesas.length / 5)}
          </span>
          <div>
            <button
              className="tg-button tg-secondary"
              disabled={pagina === 1}
              onClick={() => setPagina(pagina - 1)}
            >
              Anterior
            </button>
            <button
              className="tg-button tg-secondary"
              disabled={pagina * 5 >= mesas.length}
              onClick={() => setPagina(pagina + 1)}
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
