import { z } from 'zod';

// Mantengo los mismos limites que RespuestaEncuestaCliente en el backend.
export const respuestaEncuesta = z
  .object({
    calificacion: z
      .number({ error: 'Selecciona una calificación del 1 al 5.' })
      .int({ error: 'La calificación debe ser un número entero.' })
      .min(1, { error: 'Selecciona una calificación del 1 al 5.' })
      .max(5, { error: 'Selecciona una calificación del 1 al 5.' }),
    motivos: z
      .array(z.string({ error: 'Revisa los motivos seleccionados.' }).trim())
      .max(4, { error: 'Selecciona como máximo cuatro motivos.' })
      .default([]),
    comentario: z
      .string({ error: 'El comentario debe ser un texto.' })
      .trim()
      .max(500, { error: 'El comentario no puede superar los 500 caracteres.' })
      .default(''),
  })
  .strict();
