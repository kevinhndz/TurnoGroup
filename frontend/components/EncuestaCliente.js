'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from '../lib/api';
import { respuestaEncuesta } from '../lib/validaciones/encuesta';

const opciones = [
  ['😠', 'Muy mala'],
  ['🙁', 'Mala'],
  ['😐', 'Regular'],
  ['🙂', 'Buena'],
  ['😄', 'Excelente'],
];
const motivos = {
  bajo: ['Espera larga', 'Atención', 'Calidad', 'Pedido incorrecto', 'Precio', 'Otro'],
  medio: ['Atención', 'Calidad', 'Precio', 'Ambiente', 'Otro'],
  alto: ['Todo bien', 'Sabor', 'Rapidez', 'Amabilidad', 'Ambiente'],
};

export default function EncuestaCliente({ token }) {
  const [invitacion, setInvitacion] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [calificacion, setCalificacion] = useState(0);
  const [seleccionados, setSeleccionados] = useState([]);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [finalizada, setFinalizada] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setError('El enlace de la encuesta está incompleto.');
      setCargando(false);
      return;
    }
    api(`/encuestas/invitacion/${encodeURIComponent(token)}`)
      .then(setInvitacion)
      .catch((fallo) => setError(fallo.message))
      .finally(() => setCargando(false));
  }, [token]);

  async function enviar(evento) {
    evento.preventDefault();
    if (enviando) return;
    const resultado = respuestaEncuesta.safeParse({
      calificacion,
      motivos: seleccionados,
      comentario,
    });
    if (!resultado.success) {
      setError(resultado.error.issues[0].message);
      return;
    }
    setEnviando(true);
    setError('');
    try {
      await api(`/encuestas/invitacion/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: resultado.data,
      });
      setFinalizada(true);
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setEnviando(false);
    }
  }

  const grupo = calificacion <= 2 ? 'bajo' : calificacion === 3 ? 'medio' : 'alto';
  return (
    <main id="contenido" className="tg-survey-page">
      <div className="tg-survey-card">
        <a className="tg-survey-brand" href="/">
          Turno Group <span>•</span>
        </a>
        {cargando ? (
          <p role="status">Abriendo encuesta…</p>
        ) : error && !invitacion ? (
          <p role="alert">{error}</p>
        ) : invitacion?.respondida || finalizada ? (
          <motion.div
            className="tg-survey-done"
            role="status"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <motion.span
              className="tg-survey-check"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 280, damping: 18 }}
            >
              ✓
            </motion.span>
            <h1>Gracias por compartir tu experiencia.</h1>
            <p>Tu respuesta llegó a {invitacion.empresa}.</p>
          </motion.div>
        ) : (
          invitacion && (
            <form onSubmit={enviar}>
              <span className="eyebrow">TU OPINIÓN CUENTA</span>
              <h1>¿Cómo fue tu visita a {invitacion.sucursal}?</h1>
              <p>
                Una breve valoración ayuda al equipo de {invitacion.empresa} a mejorar.
              </p>
              <fieldset className="tg-survey-ratings">
                <legend>Califica tu experiencia</legend>
                {opciones.map(([cara, etiqueta], indice) => (
                  <label
                    key={etiqueta}
                    className={calificacion === indice + 1 ? 'is-selected' : ''}
                  >
                    <input
                      type="radio"
                      name="calificacion"
                      value={indice + 1}
                      checked={calificacion === indice + 1}
                      onChange={() => {
                        setCalificacion(indice + 1);
                        setSeleccionados([]);
                      }}
                    />
                    <motion.span
                      aria-hidden="true"
                      whileHover={{ y: -6, scale: 1.13 }}
                      whileTap={{ scale: 0.9 }}
                      animate={{ scale: calificacion === indice + 1 ? 1.14 : 1 }}
                    >
                      {cara}
                    </motion.span>
                    <small>{etiqueta}</small>
                  </label>
                ))}
              </fieldset>
              <AnimatePresence mode="wait">
                {calificacion > 0 && (
                  <motion.div
                    key={grupo}
                    className="tg-survey-details"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                  >
                    <strong>
                      {grupo === 'bajo'
                        ? '¿Qué podríamos mejorar?'
                        : grupo === 'medio'
                          ? '¿Qué te gustaría que mejoráramos?'
                          : '¿Qué te gustó más?'}
                    </strong>
                    <div className="tg-survey-reasons">
                      {motivos[grupo].map((motivo) => (
                        <button
                          key={motivo}
                          type="button"
                          aria-pressed={seleccionados.includes(motivo)}
                          onClick={() =>
                            setSeleccionados((actual) =>
                              actual.includes(motivo)
                                ? actual.filter((item) => item !== motivo)
                                : actual.length < 4
                                  ? [...actual, motivo]
                                  : actual,
                            )
                          }
                        >
                          {motivo}
                        </button>
                      ))}
                    </div>
                    <label className="tg-survey-comment">
                      ¿Quieres contarnos algo más? (opcional)
                      <textarea
                        maxLength={500}
                        rows={4}
                        value={comentario}
                        onChange={(evento) => setComentario(evento.target.value)}
                        placeholder="Tu comentario…"
                      />
                      <small>{comentario.length}/500</small>
                    </label>
                  </motion.div>
                )}
              </AnimatePresence>
              {error && (
                <p role="alert" className="tg-survey-error">
                  {error}
                </p>
              )}
              <button
                className="button button-primary tg-survey-submit"
                disabled={!calificacion || enviando}
              >
                {enviando ? 'Enviando…' : 'Enviar opinión'}
              </button>
              <p className="tg-survey-note">
                Esta encuesta es voluntaria y se responde una sola vez.
              </p>
            </form>
          )
        )}
      </div>
    </main>
  );
}
