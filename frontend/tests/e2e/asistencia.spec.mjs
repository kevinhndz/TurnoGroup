import { test, expect } from '@playwright/test';

const clave = 'Clave-navegador123!';

async function api(contexto, ruta, method = 'GET', data) {
  return contexto.request.fetch(`/api/backend${ruta}`, {
    method,
    data,
    headers: { 'X-Solicitud': 'TurnoGroup', Origin: 'https://127.0.0.1:18443' },
  });
}

test('gerente configura horario y estados disponibles para el punch', async ({
  page,
  context,
}) => {
  page.on('response', async (respuesta) => {
    if (respuesta.url().includes('/api/backend/asistencia') && respuesta.status() >= 400)
      console.log(
        `Fallo de asistencia ${respuesta.status()} ${respuesta.url()}: ${await respuesta.text()}`,
      );
  });
  await page.goto('/login');
  await page.locator('input[name=correo]').fill('gerente1@example.com');
  await page.locator('input[name=clave]').fill(clave);
  await page.getByRole('button', { name: 'Entrar a mi negocio', exact: true }).click();
  await expect(page).toHaveURL(/\/panel/);

  await page.goto('/panel/asistencia');
  await expect(page.getByRole('heading', { name: 'Asistencia y turnos' })).toBeVisible();
  await page.getByRole('button', { name: /Mesero E2E 1/ }).click();
  await page.getByLabel('Lunes').check();
  await page.getByRole('button', { name: /^Inicio Lunes:/ }).click();
  await page
    .locator('.tg-hora-reserva-panel:visible')
    .getByRole('button', { name: '8:00 a. m.', exact: true })
    .click();
  await page.getByRole('button', { name: /^Fin Lunes:/ }).click();
  await page
    .locator('.tg-hora-reserva-panel:visible')
    .getByRole('button', { name: '4:00 p. m.', exact: true })
    .click();
  await page.getByRole('button', { name: 'Guardar horario' }).click();
  await expect(page.getByText('Horario guardado para Mesero E2E 1.')).toBeVisible();

  await page.getByLabel('Nombre de la pausa').fill('Lunch');
  await page.getByLabel('Minutos máximos').fill('60');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(
    page.getByText('Lunch está en la lista. Guarda los estados para aplicarlo.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Guardar estados' }).click();
  await expect(page.getByText('Pausas guardadas para esta empresa.')).toBeVisible();

  const empleados = await api(context, '/vinculos-laborales/?limite=100');
  const empleado = (await empleados.json()).data.find(
    (item) => item.nombre_usuario === 'Mesero E2E 1',
  );
  const horarios = await api(context, '/asistencia/horarios');
  expect(
    (await horarios.json()).find((item) => item.id_vinculo === empleado.id).dias,
  ).toEqual({
    0: { inicio: '08:00', fin: '16:00' },
  });
  const politica = await api(context, '/asistencia/politica');
  expect((await politica.json()).pausas.Lunch).toBe(60);
});

test('punch conserva Lunch al salir y permite supervision sin reiniciar el reloj', async ({
  browser,
}) => {
  const gerente = await browser.newContext({
    baseURL: 'https://127.0.0.1:18443',
    ignoreHTTPSErrors: true,
  });
  const mesero = await browser.newContext({
    baseURL: 'https://127.0.0.1:18443',
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 1024 },
  });
  const page = await gerente.newPage();
  const punch = await mesero.newPage();
  async function entrar(p, correo) {
    await p.goto('/login');
    await p.locator('input[name=correo]').fill(correo);
    await p.locator('input[name=clave]').fill(clave);
    await p.getByRole('button', { name: 'Entrar a mi negocio', exact: true }).click();
    await expect(p).toHaveURL(/\/panel/);
  }
  try {
    await entrar(page, 'gerente1@example.com');
    const empleados = await api(gerente, '/vinculos-laborales/?limite=100');
    const empleado = (await empleados.json()).data.find(
      (p) => p.nombre_usuario === 'Mesero E2E 1',
    );
    const h = await api(gerente, '/asistencia/horarios');
    const sucursal =
      (await h.json()).find((p) => p.id_vinculo === empleado.id)?.id_sucursal ||
      (await (await api(gerente, `/vinculos-laborales/${empleado.id}`)).json())
        .asignaciones_sucursales[0].id_sucursal;
    const dias = Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [i, { inicio: '00:00', fin: '23:59' }]),
    );
    expect(
      (
        await api(gerente, `/asistencia/horarios/${empleado.id}`, 'PUT', {
          id_sucursal: sucursal,
          dias,
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await api(gerente, '/asistencia/politica', 'PUT', {
          pausas: { Lunch: 60, Break: 15, Meeting: null, Capacitación: null },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await api(gerente, '/operacion/empresa', 'PATCH', {
          modulos: { asistencia: true },
        })
      ).status(),
    ).toBe(200);
    await entrar(punch, 'mesero1@example.com');
    await punch.goto('/panel/asistencia');
    await expect(punch.getByRole('heading', { name: 'Estás en línea' })).toBeVisible();
    await punch.getByRole('button', { name: 'Lunch', exact: true }).click();
    await expect(punch.getByRole('heading', { name: 'Estás en lunch' })).toBeVisible();
    await expect(punch.getByText(/Te quedan 60 min/)).toBeVisible();
    await expect(punch.getByRole('region', { name: 'Bitácora del turno' })).toHaveCount(
      0,
    );
    const anterior = (await (await api(mesero, '/asistencia/mi-estado')).json()).desde;
    await punch.screenshot({
      path: '../.archivos/e2e/punch-stitch-desktop.png',
      fullPage: true,
    });
    await punch.setViewportSize({ width: 390, height: 844 });
    await punch.screenshot({
      path: '../.archivos/e2e/punch-stitch-mobile.png',
      fullPage: true,
    });
    expect(
      await punch.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    ).toBe(false);
    // Logout invalida la sesion, pero el estado y su fecha siguen en el turno.
    expect((await api(mesero, '/sesiones/cerrar', 'POST')).status()).toBeLessThan(300);
    await page.goto('/panel/asistencia');
    await expect(page.getByText('Lunch', { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Cambiar auxiliar' }).click();
    await page.getByLabel('Nuevo estado').selectOption('En linea');
    await page.getByRole('button', { name: 'Confirmar cambio' }).click();
    await expect(page.getByText('Estado actualizado.', { exact: false })).toBeVisible();
    await entrar(punch, 'mesero1@example.com');
    await punch.goto('/panel/asistencia');
    await expect(punch.getByRole('heading', { name: 'Estás en línea' })).toBeVisible();
    const actual = await (await api(mesero, '/asistencia/mi-estado')).json();
    expect(actual.historial.filter((e) => e.tipo === 'Entrada')).toHaveLength(1);
    expect(actual.historial.find((e) => e.tipo === 'Lunch').fecha).toBe(anterior);
    const onlineAntes = actual.desde;
    const eventosAntes = actual.historial.length;
    await api(mesero, '/sesiones/cerrar', 'POST');
    await entrar(punch, 'mesero1@example.com');
    await punch.goto('/panel/asistencia');
    const onlineDespues = await (await api(mesero, '/asistencia/mi-estado')).json();
    expect(onlineDespues.estado).toBe('En linea');
    expect(onlineDespues.desde).toBe(onlineAntes);
    expect(onlineDespues.historial).toHaveLength(eventosAntes);
    await expect(punch.getByRole('region', { name: 'Bitácora del turno' })).toHaveCount(
      0,
    );
    await punch.getByRole('button', { name: 'Meeting', exact: true }).click();
    await expect(punch.getByRole('heading', { name: 'Estás en meeting' })).toBeVisible();
    await expect(punch.getByRole('progressbar')).toHaveCount(0);
    await expect(punch.getByText(/Te quedan/)).toHaveCount(0);
    // Comprueba que una bitacora larga sigue siendo navegable y filtrable.
    for (let i = 0; i < 12; i++) {
      const r = await api(
        gerente,
        `/asistencia/empleados/${empleado.id}/estado`,
        'POST',
        { estado: i % 2 === 0 ? 'Break' : 'En linea' },
      );
      expect(r.status()).toBe(200);
    }
    await page.reload();
    await expect(page.locator('.tg-team-timeline > li')).toHaveCount(10);
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await expect(page.getByText('Página 2 de 2')).toBeVisible();
    await page.getByRole('button', { name: /Evento Todos los eventos/ }).click();
    await page.getByRole('option', { name: 'Meeting', exact: true }).click();
    await expect(page.locator('.tg-team-timeline > li')).toHaveCount(1);
    await expect(page.getByText('Página 1 de 1')).toBeVisible();
    await punch.getByRole('button', { name: 'Finalizar turno', exact: true }).click();
    await expect(punch.getByRole('dialog')).toBeVisible();
    await punch.getByRole('button', { name: 'Sí, finalizar', exact: true }).click();
    await expect(punch.getByRole('heading', { name: 'Turno finalizado' })).toBeVisible();
  } finally {
    await gerente.close();
    await mesero.close();
  }
});

test('modulos permite apagar bitacora y conservar el punch y los movimientos', async ({
  page,
  context,
}) => {
  await page.goto('/login');
  await page.locator('input[name=correo]').fill('gerente1@example.com');
  await page.locator('input[name=clave]').fill(clave);
  await page.getByRole('button', { name: 'Entrar a mi negocio', exact: true }).click();
  await expect(page).toHaveURL(/\/panel/);
  const antes = await (await api(context, '/asistencia/panel')).json();
  await page.goto('/panel/operacion');
  const empresa = page.locator('form').filter({
    has: page.getByRole('heading', { name: 'Funciones permitidas en la empresa' }),
  });
  await empresa
    .getByRole('checkbox', { name: 'Bitácora del equipo', exact: true })
    .uncheck();
  await empresa.getByRole('checkbox', { name: 'Punch y horarios', exact: true }).check();
  await empresa
    .getByRole('button', { name: 'Guardar configuración de empresa', exact: true })
    .click();
  await expect(page.getByText('Configuración guardada.', { exact: false })).toBeVisible();
  const efectivos = (await (await api(context, '/operacion/actual')).json()).efectivos;
  expect(efectivos.asistencia).toBe(true);
  expect(efectivos.bitacora).toBe(false);
  await page.goto('/panel/asistencia');
  await expect(page.getByRole('heading', { name: 'Bitácora desactivada' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Bitácora del equipo' })).toHaveCount(0);
  const apagado = await (await api(context, '/asistencia/panel')).json();
  expect(apagado.items).toEqual([]);
  await api(context, '/operacion/empresa', 'PATCH', { modulos: { bitacora: true } });
  const despues = await (await api(context, '/asistencia/panel')).json();
  expect(despues.total).toBe(antes.total);
  await page.reload();
  await page.getByRole('button', { name: /Empleado Todo el equipo/ }).click();
  await page.getByRole('textbox', { name: 'Buscar empleado' }).fill('Mesero');
  await page.getByRole('option', { name: /Mesero E2E 1/ }).click();
  await expect(page.getByRole('button', { name: /Empleado Mesero E2E 1/ })).toBeVisible();
  await page.getByRole('button', { name: 'Ver todo el equipo', exact: true }).click();
  await expect(
    page.getByRole('button', { name: /Empleado Todo el equipo/ }),
  ).toBeVisible();
  await page.screenshot({ path: '../.archivos/e2e/bitacora-equipo.png', fullPage: true });
});

// Las pruebas de este archivo comparten la API ficticia con otras pantallas.
// Al terminar, restauro los modulos para no exigir horarios a sus empleados.
test.afterAll(async ({ browser }) => {
  const contexto = await browser.newContext({
    baseURL: 'https://127.0.0.1:18443',
    ignoreHTTPSErrors: true,
  });
  try {
    const login = await api(contexto, '/sesiones/iniciar', 'POST', {
      correo: 'gerente1@example.com',
      clave,
    });
    expect(login.status()).toBe(200);
    const respuesta = await api(contexto, '/operacion/empresa', 'PATCH', {
      modulos: { asistencia: false, bitacora: false },
    });
    expect(respuesta.status()).toBe(200);
  } finally {
    await contexto.close();
  }
});
