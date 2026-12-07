'use client';

import { useId, useRef, useState } from 'react';
import { motion } from 'motion/react';

/** Selector accesible con clic o arrastrar y soltar; el padre valida y procesa el archivo. */
export default function SelectorArchivo({
  accept,
  ayuda,
  disabled = false,
  onFile,
  compact = false,
}) {
  const inputId = useId();
  const input = useRef(null);
  const [archivo, setArchivo] = useState(null);
  const [arrastrando, setArrastrando] = useState(false);

  function seleccionar(file) {
    if (!file || disabled) return;
    setArchivo(file);
    onFile(file);
  }

  return (
    <motion.div
      className={`tg-file-picker${compact ? ' is-compact' : ''}${arrastrando ? ' is-dragging' : ''}${disabled ? ' is-disabled' : ''}`}
      whileHover={disabled ? undefined : { y: -1 }}
      transition={{ duration: 0.18 }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setArrastrando(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setArrastrando(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setArrastrando(false);
        seleccionar(event.dataTransfer.files?.[0]);
      }}
    >
      <input
        ref={input}
        id={inputId}
        className="tg-file-picker-input"
        type="file"
        accept={accept}
        disabled={disabled}
        aria-label="Seleccionar archivo"
        onChange={(event) => {
          seleccionar(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <div className="tg-file-picker-icon" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v5h14v-5" />
        </svg>
      </div>
      <div className="tg-file-picker-copy">
        <strong>
          {archivo
            ? archivo.name
            : arrastrando
              ? 'Suelta el archivo aquí'
              : 'Arrastra un archivo o selecciónalo'}
        </strong>
        <span>
          {archivo
            ? `${archivo.type || 'Archivo'} · ${(archivo.size / (1024 * 1024)).toFixed(2)} MB`
            : ayuda}
        </span>
      </div>
      <button
        className="tg-file-picker-button"
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        {archivo ? 'Elegir otro' : 'Elegir archivo'}
      </button>
    </motion.div>
  );
}
