'use client';

import { useEffect, useState } from 'react';
import { Mensaje } from './Controles';
import EsqueletoCarga from './EsqueletoCarga';

export default function VistaPreviaFinanzas({ informe }) {
  const [documento, setDocumento] = useState(null);
  const [error, setError] = useState('');
  const { desde, hasta, soloSucursal } = informe;

  useEffect(() => {
    let url;
    const worker = new Worker('/workers/informe-finanzas.js');
    const parametros = new URLSearchParams({
      desde,
      hasta,
      solo_sucursal: String(soloSucursal),
    });
    worker.onmessage = ({ data }) => {
      if (data.error) {
        setError(data.error);
        return;
      }
      url = URL.createObjectURL(new Blob([data.archivo], { type: 'application/pdf' }));
      setDocumento(url);
    };
    worker.onerror = () =>
      setError('No se pudo preparar la vista previa. Intenta otra vez.');
    worker.postMessage({ ruta: `/api/backend/finanzas/informe.pdf?${parametros}` });
    return () => {
      worker.terminate();
      if (url) URL.revokeObjectURL(url);
    };
  }, [desde, hasta, soloSucursal]);

  return (
    <div className="tg-finance-preview">
      <p className="tg-muted">
        {desde} al {hasta} · {soloSucursal ? 'Sucursal seleccionada' : 'Toda la empresa'}
      </p>
      <Mensaje error={error} />
      {!documento && !error && (
        <EsqueletoCarga tipo="panel" etiqueta="Preparando el informe…" />
      )}
      {documento && (
        <>
          <iframe
            className="tg-finance-preview-frame"
            src={documento}
            title="Vista previa del informe financiero en PDF"
          />
          <div className="tg-finance-preview-actions">
            <a
              className="tg-button tg-secondary"
              href={documento}
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir PDF en otra pestaña
            </a>
            <a
              className="tg-button tg-primary"
              href={documento}
              download={`finanzas-${desde}-${hasta}.pdf`}
            >
              Descargar PDF
            </a>
          </div>
        </>
      )}
    </div>
  );
}
