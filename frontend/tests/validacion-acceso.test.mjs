import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cuentaNueva,
  inicioSesion,
  confirmacionCorreo,
  validarAcceso,
} from '../lib/validaciones/acceso.js';

test('login normaliza correo y preserva la contrasena sin exigir reglas de registro', () => {
  const resultado = inicioSesion.parse({ correo: ' Reed@Example.com ', clave: ' x ' });
  assert.equal(resultado.correo, 'reed@example.com');
  assert.equal(resultado.clave, ' x ');
  assert.equal(resultado.codigo_mfa, null);
  assert.equal(resultado.reactivar, false);
});

test('login valida correo y segundo factor antes de enviar solicitudes', () => {
  const datos = { correo: 'reed@example.com', clave: 'Clave-de-pruebas123!' };
  for (const cambio of [
    { correo: 'correo-invalido' },
    { clave: '' },
    { clave: 'a'.repeat(129) },
    { codigo_mfa: '123' },
    { codigo_mfa: 'abcdef' },
    { codigo_recuperacion_mfa: 'incompleto' },
  ]) {
    assert.equal(inicioSesion.safeParse({ ...datos, ...cambio }).success, false);
  }
  assert.equal(inicioSesion.safeParse({ ...datos, codigo_mfa: '123456' }).success, true);
  assert.equal(
    inicioSesion.safeParse({ ...datos, codigo_recuperacion_mfa: 'a'.repeat(24) }).success,
    true,
  );
});

test('registro valida nombre y clave sin alterar espacios de la contrasena', () => {
  const datos = {
    nombre: ' Reed Richards ',
    correo: 'REED@example.com',
    clave: ' clave larga ',
  };
  const cuenta = cuentaNueva.parse(datos);
  assert.equal(cuenta.nombre, 'Reed Richards');
  assert.equal(cuenta.correo, 'reed@example.com');
  assert.equal(cuenta.clave, datos.clave);
  for (const cambio of [
    { nombre: '   ' },
    { nombre: 'a'.repeat(101) },
    { clave: 'corta' },
    { rol: 'Gerente' },
  ]) {
    assert.equal(cuentaNueva.safeParse({ ...datos, ...cambio }).success, false);
  }
});

test('verificacion exige codigo completo y los errores se muestran en espanol', () => {
  assert.throws(
    () =>
      validarAcceso(cuentaNueva, {
        nombre: '',
        correo: 'reed@example.com',
        clave: 'clave-de-pruebas',
      }),
    { message: 'Escribe tu nombre.' },
  );
  assert.equal(
    confirmacionCorreo.safeParse({ correo: 'reed@example.com', codigo: 'a'.repeat(40) })
      .success,
    true,
  );
  assert.equal(
    confirmacionCorreo.safeParse({ correo: 'reed@example.com', codigo: '' }).success,
    false,
  );
});
