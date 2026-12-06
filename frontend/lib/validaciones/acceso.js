import { z } from 'zod';

const correo = z
  .string({ error: 'Escribe tu correo electrónico.' })
  .trim()
  .toLowerCase()
  .email({ error: 'Escribe un correo electrónico válido.' })
  .max(254, { error: 'El correo no puede superar los 254 caracteres.' });

// Las contrasenas se conservan exactamente como las escribe la persona.
const claveAcceso = z
  .string({ error: 'Escribe tu contraseña.' })
  .min(1, { error: 'Escribe tu contraseña.' })
  .max(128, { error: 'La contraseña no puede superar los 128 caracteres.' });

export const cuentaNueva = z
  .object({
    nombre: z
      .string({ error: 'Escribe tu nombre.' })
      .trim()
      .min(1, { error: 'Escribe tu nombre.' })
      .max(100, { error: 'El nombre no puede superar los 100 caracteres.' }),
    correo,
    clave: claveAcceso.min(12, {
      error: 'La contraseña debe tener al menos 12 caracteres.',
    }),
  })
  .strict();

export const inicioSesion = z
  .object({
    correo,
    clave: claveAcceso,
    reactivar: z.boolean().default(false),
    codigo_mfa: z
      .string()
      .regex(/^\d{6}$/, { error: 'El código del autenticador debe tener 6 dígitos.' })
      .nullable()
      .default(null),
    codigo_recuperacion_mfa: z
      .string()
      .length(24, { error: 'El código de respaldo debe tener 24 caracteres.' })
      .nullable()
      .default(null),
  })
  .strict();

export const confirmacionCorreo = z
  .object({
    correo,
    codigo: z
      .string({ error: 'Escribe el código que recibiste por correo.' })
      .min(40, { error: 'El código de verificación está incompleto.' })
      .max(128, { error: 'El código de verificación no es válido.' }),
  })
  .strict();

export function validarAcceso(esquema, datos) {
  const resultado = esquema.safeParse(datos);
  if (!resultado.success) throw new Error(resultado.error.issues[0].message);
  return resultado.data;
}
