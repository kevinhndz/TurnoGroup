'use client';

import { useRef, useState } from 'react';

const documentos = [
  ['terminos', 'Términos de servicio'],
  ['privacidad', 'Política de privacidad'],
  ['preguntas-frecuentes', 'Preguntas frecuentes'],
];

export default function FooterDialogs() {
  const dialogo = useRef(null);
  const [abierto, setAbierto] = useState(null);

  function abrir(tipo) {
    setAbierto(tipo);
    dialogo.current?.showModal();
  }

  return (
    <>
      {documentos.map(([tipo, titulo]) => (
        <button
          className="footer-link"
          type="button"
          key={tipo}
          onClick={() => abrir(tipo)}
        >
          {titulo}
        </button>
      ))}
      <dialog
        ref={dialogo}
        className="tg-information-dialog"
        aria-label={documentos.find(([tipo]) => tipo === abierto)?.[1] || 'Información'}
        onClose={() => setAbierto(null)}
        onClick={(event) => {
          if (event.target === dialogo.current) dialogo.current.close();
        }}
      >
        <div className="tg-information-dialog-inner">
          <button
            type="button"
            className="tg-information-close"
            aria-label="Cerrar información"
            onClick={() => dialogo.current?.close()}
          >
            ×
          </button>
          {abierto && (
            <iframe
              key={abierto}
              title={documentos.find(([tipo]) => tipo === abierto)?.[1]}
              src={`/${abierto}?embed=1`}
            />
          )}
        </div>
      </dialog>
    </>
  );
}
