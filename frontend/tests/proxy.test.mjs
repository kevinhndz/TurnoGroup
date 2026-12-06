import assert from 'node:assert/strict';
import test from 'node:test';

import { POST, PUT } from '../app/api/backend/[...ruta]/route.js';

const parametros = { params: Promise.resolve({ ruta: ['sesiones', 'iniciar'] }) };

function solicitud(cabeceras = {}) {
  return new Request('http://interno/api/backend/sesiones/iniciar', {
    method: 'POST',
    headers: {
      host: 'turnos.example',
      origin: 'https://turnos.example',
      'X-Solicitud': 'TurnoGroup',
      ...cabeceras,
    },
    body: '{}',
  });
}

test('el proxy envia HTTPS y su secreto sin confiar en cabeceras del cliente', async () => {
  process.env.PUBLIC_ORIGIN = 'https://turnos.example';
  process.env.BACKEND_PROXY_SECRET = 'clave-de-prueba';
  process.env.BACKEND_URL = 'http://127.0.0.1:8000';
  const anterior = globalThis.fetch;
  let recibidas;
  globalThis.fetch = async (_url, opciones) => {
    recibidas = opciones.headers;
    return Response.json({ bien: true });
  };
  try {
    const respuesta = await POST(
      solicitud({ 'X-Forwarded-Proto': 'http', 'X-TurnoGroup-Proxy-Secret': 'falso' }),
      parametros,
    );
    assert.equal(respuesta.status, 200);
    assert.equal(recibidas.get('X-Forwarded-Proto'), 'https');
    assert.equal(recibidas.get('X-TurnoGroup-Proxy-Secret'), 'clave-de-prueba');
    assert.equal(recibidas.get('origin'), 'https://turnos.example');
  } finally {
    globalThis.fetch = anterior;
  }
});

test('el proxy reenvia PUT para guardar horarios y estados de asistencia', async () => {
  process.env.PUBLIC_ORIGIN = 'https://turnos.example';
  process.env.BACKEND_PROXY_SECRET = 'clave-de-prueba';
  process.env.BACKEND_URL = 'http://127.0.0.1:8000';
  const anterior = globalThis.fetch;
  let metodo;
  globalThis.fetch = async (_url, opciones) => {
    metodo = opciones.method;
    return Response.json({ guardado: true });
  };
  const peticion = new Request('https://turnos.example/api/backend/asistencia/politica', {
    method: 'PUT',
    headers: {
      host: 'turnos.example',
      origin: 'https://turnos.example',
      'X-Solicitud': 'TurnoGroup',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ pausas: { Lunch: 60 } }),
  });
  try {
    const respuesta = await PUT(peticion, {
      params: Promise.resolve({ ruta: ['asistencia', 'politica'] }),
    });
    assert.equal(respuesta.status, 200);
    assert.equal(metodo, 'PUT');
  } finally {
    globalThis.fetch = anterior;
  }
});

test('el proxy rechaza otro dominio u origen', async () => {
  process.env.PUBLIC_ORIGIN = 'https://turnos.example';
  process.env.BACKEND_PROXY_SECRET = 'clave-de-prueba';
  assert.equal((await POST(solicitud({ host: 'otro.example' }), parametros)).status, 403);
  assert.equal(
    (await POST(solicitud({ origin: 'https://otro.example' }), parametros)).status,
    403,
  );
});

test('el proxy exige su secreto para el dominio HTTPS', async () => {
  process.env.PUBLIC_ORIGIN = 'https://turnos.example';
  delete process.env.BACKEND_PROXY_SECRET;
  assert.equal((await POST(solicitud(), parametros)).status, 503);
});

test('el servidor compilado local acepta solo origen y backend de loopback', async () => {
  const nombres = [
    'NODE_ENV',
    'PUBLIC_ORIGIN',
    'BACKEND_URL',
    'TURNO_LOCAL',
    'TRUST_REVERSE_PROXY',
  ];
  const previos = Object.fromEntries(
    nombres.map((nombre) => [nombre, process.env[nombre]]),
  );
  const anterior = globalThis.fetch;
  let llamadas = 0;
  globalThis.fetch = async () => {
    llamadas += 1;
    return Response.json({ bien: true });
  };
  try {
    process.env.NODE_ENV = 'production';
    process.env.PUBLIC_ORIGIN = 'http://localhost:3000';
    process.env.BACKEND_URL = 'http://127.0.0.1:8000';
    process.env.TRUST_REVERSE_PROXY = 'false';
    const local = () =>
      solicitud({ host: 'localhost:3000', origin: 'http://localhost:3000' });
    delete process.env.TURNO_LOCAL;
    assert.equal((await POST(local(), parametros)).status, 503);
    process.env.TURNO_LOCAL = 'true';
    assert.equal((await POST(local(), parametros)).status, 200);
    process.env.BACKEND_URL = 'http://api.example';
    assert.equal((await POST(local(), parametros)).status, 503);
    process.env.BACKEND_URL = 'http://127.0.0.1:8000';
    process.env.PUBLIC_ORIGIN = 'http://turnos.example';
    assert.equal((await POST(solicitud(), parametros)).status, 503);
    assert.equal(llamadas, 1);
  } finally {
    globalThis.fetch = anterior;
    for (const [nombre, valor] of Object.entries(previos)) {
      if (valor === undefined) delete process.env[nombre];
      else process.env[nombre] = valor;
    }
  }
});

test('limita bytes antes de terminar de leer una solicitud', async () => {
  const { leerCuerpo } = await import('../app/api/backend/[...ruta]/route.js');
  const request = new Request('http://interno', { method: 'POST', body: 'ááá' });
  const respuesta = await leerCuerpo(request, 5);
  assert.equal(respuesta.status, 413);
});

test('conserva el cuerpo permitido', async () => {
  const { leerCuerpo } = await import('../app/api/backend/[...ruta]/route.js');
  const request = new Request('http://interno', {
    method: 'POST',
    body: '{"nombre":"café"}',
  });
  const respuesta = await leerCuerpo(request, 100);
  assert.equal(respuesta.body, '{"nombre":"café"}');
});
