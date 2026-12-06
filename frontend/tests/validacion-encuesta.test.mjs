import assert from 'node:assert/strict';
import test from 'node:test';
import { respuestaEncuesta } from '../lib/validaciones/encuesta.js';

test('la encuesta normaliza textos y acepta los limites permitidos por la API', () => {
  assert.deepEqual(
    respuestaEncuesta.parse({
      calificacion: 5,
      motivos: [' Sabor '],
      comentario: ' Muy rico. ',
    }),
    { calificacion: 5, motivos: ['Sabor'], comentario: 'Muy rico.' },
  );
  assert.deepEqual(respuestaEncuesta.parse({ calificacion: 1 }), {
    calificacion: 1,
    motivos: [],
    comentario: '',
  });
  assert.equal(
    respuestaEncuesta.safeParse({
      calificacion: 5,
      motivos: ['a', 'b', 'c', 'd'],
      comentario: 'a'.repeat(500),
    }).success,
    true,
  );
});

test('la encuesta rechaza calificaciones invalidas sin convertir textos a numeros', () => {
  for (const calificacion of [0, 6, 2.5, '5', null, undefined]) {
    const resultado = respuestaEncuesta.safeParse({ calificacion });
    assert.equal(resultado.success, false);
    assert.deepEqual(resultado.error.issues[0].path, ['calificacion']);
  }
});

test('la encuesta rechaza exceso de motivos, comentarios largos y campos adicionales', () => {
  for (const datos of [
    { calificacion: 3, motivos: ['a', 'b', 'c', 'd', 'e'] },
    { calificacion: 3, motivos: [123] },
    { calificacion: 3, comentario: 'a'.repeat(501) },
    { calificacion: 3, id_empresa: 999 },
  ]) {
    assert.equal(respuestaEncuesta.safeParse(datos).success, false);
  }
});
