import { test, expect } from '@playwright/test';
async function api(context, ruta, method = 'GET', data) {
  return context.request.fetch(`/api/backend${ruta}`, {
    method,
    data,
    headers: { 'X-Solicitud': 'TurnoGroup', Origin: 'https://127.0.0.1:18443' },
  });
}
async function entrar(page) {
  await page.goto('/login');
  await page.locator('input[name=correo]').fill('gerente2@example.com');
  await page.locator('input[name=clave]').fill('Clave-navegador123!');
  await page.getByRole('button', { name: 'Entrar a mi negocio', exact: true }).click();
  await expect(page).toHaveURL(/\/panel/);
}
async function elegirHora(page, hora) {
  await page.locator('.tg-hora-reserva summary').click();
  await page
    .locator('.tg-hora-reserva-lista button')
    .filter({ hasText: new RegExp(`^${hora}`) })
    .click();
}
for (const [nombre, viewport] of [
  ['computadora', { width: 1440, height: 1000 }],
  ['tablet', { width: 820, height: 1180 }],
  ['celular', { width: 390, height: 844 }],
]) {
  test.describe(nombre, () => {
    test.use({ viewport });
    test('recepcion busca el horario elige mesa y confirma sin ocuparla', async ({
      page,
      context,
    }) => {
      await entrar(page);
      const creada = await api(context, '/mesas/', 'POST', {
        nombre: `Recepcion ${nombre}`,
        capacidad: 2,
      });
      expect(creada.status()).toBe(201);
      const mesa = await creada.json();
      await page.goto('/panel/reservas');
      await page.getByRole('button', { name: '+ Crear reserva', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Nueva reserva', exact: true }),
      ).toBeVisible();
      await expect(page.locator('.tg-hora-reserva summary')).toBeVisible();
      await expect(
        page.getByRole('button', { name: new RegExp(`^Recepcion ${nombre},`) }),
      ).toHaveCount(0);
      await page
        .getByRole('button', { name: 'Elegir día de reserva', exact: true })
        .click();
      const calendario = page.getByRole('dialog', { name: 'Elige el día de la reserva' });
      const manana = new Date(Date.now() + 86400000 - 6 * 3600000);
      await calendario
        .getByLabel('Mes del calendario')
        .selectOption(String(manana.getUTCMonth() + 1));
      await calendario
        .getByLabel('Año del calendario')
        .selectOption(String(manana.getUTCFullYear()));
      const texto = manana.toLocaleDateString('es-HN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
      await calendario.getByRole('button', { name: texto, exact: true }).click();
      await calendario
        .getByRole('button', { name: 'Aplicar fechas', exact: true })
        .click();
      await elegirHora(page, '12:00');
      await page
        .getByRole('button', { name: 'Buscar disponibilidad', exact: true })
        .click();
      const figura = page.getByRole('button', {
        name: new RegExp(`^Recepcion ${nombre},`),
      });
      await figura.click();
      await expect(
        page.getByRole('button', { name: 'Confirmar reserva', exact: true }),
      ).toBeVisible();
      await elegirHora(page, '1:00');
      await expect(
        page.getByRole('button', { name: 'Confirmar reserva', exact: true }),
      ).toHaveCount(0);
      await page
        .getByRole('button', { name: 'Buscar disponibilidad', exact: true })
        .click();
      await figura.click();
      await page
        .getByLabel('Nombre para la reserva', { exact: true })
        .fill(`Cliente ${nombre}`);
      await page.screenshot({
        path: `../.archivos/e2e/recepcion-${nombre}.png`,
        fullPage: true,
      });
      const guardandoReserva = page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname.replace(/\/$/, '') === '/api/backend/reservas' &&
          r.request().method() === 'POST' &&
          r.status() !== 308,
      );
      await page.getByRole('button', { name: 'Confirmar reserva', exact: true }).click();
      const reservaGuardada = await (await guardandoReserva).json();
      const duplicada = await api(context, '/reservas/', 'POST', {
        id_mesa: mesa.id,
        cliente: 'Segundo intento',
        personas: 2,
        inicio: reservaGuardada.inicio + 'Z',
        fin: reservaGuardada.fin + 'Z',
      });
      expect(duplicada.status()).toBe(409);

      await expect(
        page.getByRole('heading', { name: 'La mesa está reservada', exact: true }),
      ).toBeVisible();
      const plano = await (await api(context, '/salon/plano')).json();
      expect(plano.mesas.find((m) => m.id === mesa.id).ocupacion).toBeNull();
      await page.getByRole('button', { name: 'Crear otra reserva', exact: true }).click();
      await page
        .getByRole('button', { name: 'Buscar disponibilidad', exact: true })
        .click();
      await expect(figura).toHaveCount(0);
      await page
        .getByRole('button', { name: 'Consultar mesas no disponibles', exact: true })
        .click();
      await figura.click();
      await expect(figura).toHaveAttribute('aria-label', /Reservada/);
      await expect(
        page.getByRole('button', { name: 'Confirmar reserva', exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole('heading', {
          name: `Horarios de Recepcion ${nombre}`,
          exact: true,
        }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Volver a reservas', exact: true }).click();
      await expect(
        page.getByRole('cell', { name: `Cliente ${nombre}`, exact: true }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2,
        ),
      ).toBe(false);
    });
    test('plano edita posiciones y recorre ocupacion limpieza y disponibilidad', async ({
      page,
      context,
    }) => {
      const errores = [];
      page.on('pageerror', (e) => errores.push(e.message));
      await entrar(page);
      const r = await api(context, '/mesas/', 'POST', {
        nombre: `Mesa ${nombre}`,
        capacidad: 4,
      });
      expect(r.status()).toBe(201);
      const mesa = await r.json();
      await page.goto('/panel/mesas');
      await page.getByRole('button', { name: 'Administrar salón', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Mesas y horarios' })).toBeVisible();
      const figura = page.getByRole('button', { name: new RegExp(`^Mesa ${nombre},`) });
      await figura.click();
      await expect(
        page.getByRole('heading', { name: `Horarios de Mesa ${nombre}` }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Editar plano', exact: true }).click();
      await page.getByLabel('Zona', { exact: true }).fill(`Terraza ${nombre}`);
      await page.getByLabel('Posición X', { exact: true }).fill('160');
      await page.getByLabel('Forma', { exact: true }).selectOption('redonda');
      await page
        .getByRole('checkbox', { name: 'Ofrecer esta mesa en la reserva pública' })
        .check();
      const guardado = page.waitForResponse(
        (r) => r.url().endsWith('/salon/plano') && r.request().method() === 'PATCH',
      );
      await page.getByRole('button', { name: 'Guardar plano y agrupaciones' }).click();
      expect((await guardado).status()).toBe(200);
      await expect(
        page.getByRole('button', { name: `Terraza ${nombre}`, exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Editar plano', exact: true }),
      ).toBeVisible();
      await figura.click();
      await page.screenshot({
        path: `../.archivos/e2e/salon-${nombre}.png`,
        fullPage: true,
      });
      await page.getByRole('button', { name: 'Sentar grupo ahora', exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'Registrar salida · pasar a limpieza' }),
      ).toBeVisible();
      await expect(
        page.getByText('Salida estimada:', { exact: false }).first(),
      ).toBeVisible();
      await page
        .getByRole('link', { name: 'Nuevo pedido de esta visita', exact: true })
        .click();
      await expect(page).toHaveURL(/visita=/);
      const productos = page.getByRole('button', { name: 'Agregar', exact: true });
      await productos.first().click();
      await page.getByRole('button', { name: /Continuar pedido/ }).click();
      await page
        .getByLabel('Nombre del cliente (requerido)', { exact: true })
        .fill('Cliente salon');
      await page
        .getByLabel('Teléfono de contacto (requerido)', { exact: true })
        .fill('99991234');
      const pedidoRespuesta = page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname.replace(/\/$/, '') === '/api/backend/pedidos' &&
          r.request().method() === 'POST' &&
          r.status() !== 308,
      );
      await page
        .getByRole('button', { name: 'Guardar como pendiente', exact: true })
        .click();
      const pedidoR = await pedidoRespuesta;
      expect(pedidoR.status()).toBe(201);
      const pedido = await pedidoR.json();
      expect(pedido.id_ocupacion).toBeTruthy();
      await page.goto('/panel/mesas');
      await page.getByRole('button', { name: 'Administrar salón', exact: true }).click();
      await figura.click();
      await page
        .getByRole('button', { name: 'Registrar salida · pasar a limpieza' })
        .click();
      await expect(
        page.getByText(
          'Cobra o cancela los pedidos pendientes antes de cerrar la visita',
        ),
      ).toBeVisible();
      expect(
        (
          await api(context, `/pedidos/${pedido.id}/cobrar`, 'POST', {
            id_metodo_pago: pedido.id_metodo_pago,
          })
        ).status(),
      ).toBe(200);
      await page
        .getByRole('button', { name: 'Registrar salida · pasar a limpieza' })
        .click();
      await expect(figura).toHaveAttribute('aria-label', new RegExp('Limpieza'));
      await page
        .getByRole('button', { name: 'Marcar libre · limpieza terminada' })
        .click();
      await expect(figura).not.toHaveAttribute(
        'aria-label',
        new RegExp('Limpieza|Ocupada'),
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2,
        ),
      ).toBe(false);
      expect(errores).toEqual([]);
    });
  });
}

test('reserva publica muestra horarios sin datos privados y confirma la mesa', async ({
  page,
  context,
  browser,
}) => {
  await entrar(page);
  const creada = await api(context, '/mesas/', 'POST', {
    nombre: 'Mesa publica E2E',
    capacidad: 4,
  });
  const mesa = await creada.json();
  expect(
    (
      await api(context, '/salon/plano', 'PATCH', {
        mesas: [
          {
            id: mesa.id,
            x: 100,
            y: 100,
            zona: 'Jardin',
            capacidad: 4,
            forma: 'redonda',
            publica: true,
          },
        ],
      })
    ).status(),
  ).toBe(200);
  const config = await api(context, '/salon/configuracion', 'PATCH', {
    publica: true,
    apertura: 0,
    cierre: 1440,
    duracion: 60,
    limpieza: 15,
  });
  expect(config.status()).toBe(200);
  const { codigo } = await config.json();
  const invitado = await browser.newContext({ ignoreHTTPSErrors: true });
  const p = await invitado.newPage();
  try {
    await p.goto(`https://127.0.0.1:18443/reservar?local=${codigo}`);
    await expect(
      p.getByRole('heading', { name: 'Cafeteria E2E 2', exact: true }),
    ).toBeVisible();
    await p.getByRole('button', { name: 'Elegir día de mi reserva' }).click();
    const calendario = p.getByRole('dialog', { name: 'Elige el día de tu visita' });
    // Selecciono manana usando la zona horaria del negocio, incluso al cambiar de mes.
    const manana = new Date(Date.now() + 86400000 - 6 * 3600000);
    await calendario
      .getByLabel('Mes del calendario')
      .selectOption(String(manana.getUTCMonth() + 1));
    await calendario
      .getByLabel('Año del calendario')
      .selectOption(String(manana.getUTCFullYear()));
    const texto = manana.toLocaleDateString('es-HN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    await calendario.getByRole('button', { name: texto, exact: true }).click();
    await calendario.getByRole('button', { name: 'Aplicar fechas' }).click();
    await p.getByRole('button', { name: /^Mesa publica E2E,/ }).click();
    await p
      .getByLabel('Nombre para mi reserva', { exact: true })
      .fill('Cliente sin sesion');
    await p.getByLabel('Teléfono de contacto', { exact: true }).fill('99991234');
    await p.getByRole('button', { name: 'Confirmar mi mesa' }).click();
    await expect(
      p.getByRole('heading', { name: 'Tu mesa está reservada' }),
    ).toBeVisible();
    const json = await (await api(context, `/reservas-publicas/${codigo}`)).json();
    expect(JSON.stringify(json)).not.toContain('Cliente sin sesion');
    await page.goto('/panel/reservas');
    await expect(page.getByRole('cell', { name: /^Cliente sin sesion/ })).toBeVisible();
  } finally {
    await invitado.close();
  }
});

test('configuro cada mesa con sus propias plazas desde recepcion', async ({
  page,
  context,
}) => {
  await entrar(page);
  await page.goto('/panel/reservas');
  await page.getByRole('button', { name: '+ Crear reserva', exact: true }).click();
  await page
    .getByRole('button', { name: 'Configurar mesas y capacidades', exact: true })
    .click();
  const modal = page.getByRole('dialog', { name: 'Mesas y capacidades del local' });
  for (const [nombre, capacidad] of [
    ['Pareja configurada', 2],
    ['Familia configurada', 6],
  ]) {
    await modal.getByLabel('Nombre de la nueva mesa', { exact: true }).fill(nombre);
    await modal
      .getByLabel('Capacidad de la nueva mesa', { exact: true })
      .fill(String(capacidad));
    const respuesta = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname.replace(/\/$/, '') === '/api/backend/mesas' &&
        r.request().method() === 'POST' &&
        r.status() !== 308,
    );
    await modal.getByRole('button', { name: 'Crear mesa', exact: true }).click();
    const r = await respuesta;
    expect(r.status()).toBe(201);
    expect((await r.json()).capacidad).toBe(capacidad);
    await expect(
      modal.getByLabel('Nombre de la nueva mesa', { exact: true }),
    ).toHaveValue('');
  }
});

test('otra terminal reserva la mesa y al volver desaparece de las disponibles', async ({
  page,
  context,
}) => {
  await entrar(page);
  const mesa = await (
    await api(context, '/mesas/', 'POST', {
      nombre: 'Mesa entre terminales',
      capacidad: 2,
    })
  ).json();
  await page.goto('/panel/reservas');
  await page.getByRole('button', { name: '+ Crear reserva', exact: true }).click();
  await expect(page.locator('.tg-hora-reserva summary')).toBeVisible();
  await page.getByRole('button', { name: 'Elegir día de reserva', exact: true }).click();
  const calendario = page.getByRole('dialog', { name: 'Elige el día de la reserva' });
  const dia = new Date(Date.now() + 2 * 86400000 - 6 * 3600000);
  await calendario
    .getByLabel('Mes del calendario')
    .selectOption(String(dia.getUTCMonth() + 1));
  await calendario
    .getByLabel('Año del calendario')
    .selectOption(String(dia.getUTCFullYear()));
  await calendario
    .getByRole('button', {
      name: dia.toLocaleDateString('es-HN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
      exact: true,
    })
    .click();
  await calendario.getByRole('button', { name: 'Aplicar fechas', exact: true }).click();
  await elegirHora(page, '6:00 p. m.');
  await page.getByRole('button', { name: 'Buscar disponibilidad', exact: true }).click();
  const figura = page.getByRole('button', { name: /^Mesa entre terminales,/ });
  await figura.click();
  await expect(
    page.getByRole('button', { name: 'Confirmar reserva', exact: true }),
  ).toBeVisible();
  const d = await (
    await api(
      context,
      `/salon/plano?fecha=${dia.toISOString().slice(0, 10)}&minuto=1080&minutos=90&personas=2&ajuste_exacto=true`,
    )
  ).json();
  expect(
    (
      await api(context, '/reservas/', 'POST', {
        id_mesa: mesa.id,
        cliente: 'Otra recepcion',
        personas: 2,
        inicio: d.inicio + 'Z',
        fin: d.fin + 'Z',
      })
    ).status(),
  ).toBe(201);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(figura).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Confirmar reserva', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText('NO DISPONIBLE EN ESTE HORARIO', { exact: true }),
  ).toBeVisible();
});
