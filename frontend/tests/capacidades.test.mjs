import test from 'node:test';
import assert from 'node:assert/strict';
import { accesoRuta, puede } from '../lib/capacidades.js';

test('un cajero puede consultar cobros sin recibir acceso a crear pedidos ni al equipo', () => {
  const sesion = {
    rol_empresa: 'Mesero',
    permisos: ['cobrar'],
    modulos: { ventas: true },
  };
  assert.equal(accesoRuta(sesion, '/panel/pedidos'), true);
  assert.equal(accesoRuta(sesion, '/nuevo-pedido'), false);
  assert.equal(puede(sesion, 'entregar'), false);
});
test('la responsabilidad de disponibilidad no concede edicion del catalogo global', () => {
  const sesion = { rol_empresa: 'Mesero', permisos: ['catalogo'] };
  assert.equal(accesoRuta(sesion, '/panel/disponibilidad'), true);
  assert.equal(accesoRuta(sesion, '/panel/productos'), false);
  assert.equal(accesoRuta(sesion, '/panel/categorias'), false);
});
test('desactivar ventas impide abrir el formulario incluso al gerente', () => {
  const sesion = { rol_empresa: 'Gerente', modulos: { ventas: false } };
  assert.equal(accesoRuta(sesion, '/nuevo-pedido'), false);
  assert.equal(accesoRuta(sesion, '/panel/pedidos'), false);
});
test('reservas y finanzas requieren tanto habilitacion como responsabilidad', () => {
  const sesion = {
    rol_empresa: 'Mesero',
    permisos: [],
    reservas_habilitadas: true,
    finanzas_habilitadas: true,
  };
  assert.equal(accesoRuta(sesion, '/panel/reservas'), false);
  assert.equal(accesoRuta(sesion, '/panel/finanzas'), false);
  sesion.permisos = ['reservas', 'finanzas'];
  assert.equal(accesoRuta(sesion, '/panel/reservas'), true);
  assert.equal(accesoRuta(sesion, '/panel/finanzas'), true);
});
