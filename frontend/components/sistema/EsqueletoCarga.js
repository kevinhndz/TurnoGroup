'use client';

export default function EsqueletoCarga({ tipo = 'tabla', etiqueta = 'Cargando…' }) {
  return (
    <div
      className={`tg-skeleton tg-skeleton-${tipo}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="tg-skeleton-label">{etiqueta}</span>
      {tipo === 'barra' ? (
        <i className="tg-skeleton-inline-bar" />
      ) : tipo === 'tabla' ? (
        <>
          <div className="tg-skeleton-row is-heading">
            {[1, 2, 3, 4].map((item) => (
              <i key={item} />
            ))}
          </div>
          {Array.from({ length: 5 }, (_, fila) => (
            <div className="tg-skeleton-row" key={fila}>
              {[1, 2, 3, 4].map((item) => (
                <i key={item} />
              ))}
            </div>
          ))}
        </>
      ) : tipo === 'tarjetas' ? (
        <>
          <div className="tg-skeleton-cards">
            {[1, 2, 3].map((item) => (
              <i key={item} />
            ))}
          </div>
          <div className="tg-skeleton-block" />
        </>
      ) : (
        <div className="tg-skeleton-block">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
    </div>
  );
}
