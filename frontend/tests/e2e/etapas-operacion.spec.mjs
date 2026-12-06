import { test, expect } from '@playwright/test';

async function api(context, ruta, method = 'GET', data) {
  return context.request.fetch(`/api/backend${ruta}`, {
    method,
    data,
    headers: { 'X-Solicitud': 'TurnoGroup', Origin: 'https://127.0.0.1:18443' },
  });
}
async function entrar(page, correo = 'gerente2@example.com') {
  await page.goto('/login');
  await page.locator('input[name=correo]').fill(correo);
  await page.locator('input[name=clave]').fill('Clave-navegador123!');
  await page.getByRole('button', { name: 'Entrar a mi negocio', exact: true }).click();
  await expect(page).toHaveURL(/\/panel/);
}
async function prepararVenta(page, context) {
  const r = await api(context, '/operacion/sucursal', 'PATCH', {
    modulos: { mesas: false, reservas: false },
    venta_rapida: true,
  });
  expect(r.status()).toBe(200);
  await page.goto('/nuevo-pedido');
  await expect(
    page.getByRole('button', { name: 'Venta rápida', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Agregar', exact: true }).first().click();
}
async function restaurar(context) {
  await api(context, '/operacion/sucursal', 'PATCH', {
    modulos: { mesas: true, reservas: true },
    venta_rapida: false,
  });
}
for (const [nombre, viewport] of [
  ['computadora', { width: 1440, height: 1000 }],
  ['tablet', { width: 820, height: 1180 }],
  ['celular', { width: 390, height: 844 }],
]) {
  test.describe(nombre, () => {
    test.use({ viewport });
    test('venta rapida conserva carrito y cobra sin datos del cliente', async ({
      page,
      context,
    }) => {
      await entrar(page);
      try {
        await prepararVenta(page, context);
        await expect
          .poll(() =>
            page.evaluate(() =>
              Object.entries(sessionStorage)
                .filter(([k]) => k.startsWith('turno-pedido:'))
                .some(([, v]) => JSON.parse(v).lineas?.length),
            ),
          )
          .toBe(true);
        await page.reload();
        await page.getByRole('button', { name: /Continuar pedido/ }).click();
        const cobrar = page.getByRole('button', { name: /^Cobrar/ });
        await expect(cobrar).toBeEnabled();
        expect(await page.locator('input[required]').count()).toBe(0);
        await expect(page.getByText('Plano del salón · Seleccionar mesa')).toHaveCount(0);
        await context.setOffline(true);
        await expect(
          page.getByText(/Sin conexión\. El cobro necesita conexión/),
        ).toBeVisible();
        await context.setOffline(false);
        const respuesta = page.waitForResponse(
          (r) =>
            new URL(r.url()).pathname.replace(/\/$/, '') === '/api/backend/pedidos' &&
            r.request().method() === 'POST' &&
            r.status() < 300,
        );
        await cobrar.click();
        await expect(page.locator('.tg-register-stage')).toBeVisible();
        await expect(
          page.locator(
            '.tg-register-stage .tg-dish-stage, .tg-register-stage .tg-coffee-detail',
          ),
        ).toBeVisible();
        const r = await respuesta;
        expect(r.status()).toBe(201);
        const d = await r.json();
        expect(d.cliente).toBeNull();
        expect(d.telefono).toBeNull();
        expect(d.venta_rapida).toBe(true);
        expect(d.fecha_pago).toBeTruthy();
        await expect(
          page.getByRole('link', { name: 'Ver pedido', exact: true }),
        ).toBeVisible();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth + 2,
          ),
        ).toBe(false);
      } finally {
        await restaurar(context);
      }
    });
  });
}

test('respuesta perdida recupera la venta sin duplicar el cobro', async ({
  page,
  context,
}) => {
  await entrar(page);
  try {
    await prepararVenta(page, context);
    await page.getByRole('button', { name: /Continuar pedido/ }).click();
    const cobrar = page.getByRole('button', { name: /^Cobrar/ });
    await expect(cobrar).toBeEnabled();
    let id;
    await page.route(
      '**/api/backend/pedidos/',
      async (route) => {
        const r = await route.fetch();
        expect(r.status()).toBe(201);
        id = (await r.json()).id;
        await route.abort('connectionreset');
      },
      { times: 1 },
    );
    await cobrar.click();
    await expect(
      page.getByText('No hay conexión. Intenta nuevamente.').first(),
    ).toBeVisible();
    await expect(cobrar).toBeEnabled();
    const recuperada = page.waitForResponse(
      (r) => r.url().includes('/pedidos/operaciones/') && r.status() === 200,
    );
    await cobrar.click();
    expect((await (await recuperada).json()).id).toBe(id);
    await expect(
      page.getByRole('link', { name: 'Ver pedido', exact: true }),
    ).toHaveAttribute('href', `/panel/pedidos?pedido=${id}`);
  } finally {
    await restaurar(context);
  }
});

test('configuracion de empresa y responsabilidades se administran en pantalla', async ({
  page,
  context,
}) => {
  await entrar(page, 'gerente1@example.com');
  await page.goto('/panel/operacion');
  await expect(
    page.getByRole('heading', { name: 'Módulos y funciones del negocio' }),
  ).toBeVisible();
  const empresa = page.locator('form').filter({
    has: page.getByRole('heading', { name: 'Funciones permitidas en la empresa' }),
  });
  await empresa.getByLabel('Encuestas', { exact: true }).uncheck();
  await empresa.getByRole('button', { name: 'Guardar configuración de empresa' }).click();
  await expect(page.getByText('Configuración guardada.', { exact: false })).toBeVisible();
  expect((await (await api(context, '/sesiones/actual')).json()).modulos.encuestas).toBe(
    false,
  );
  await api(context, '/operacion/empresa', 'PATCH', { modulos: { encuestas: true } });
  await page.goto('/panel/equipo');
  const equipo = await (await api(context, '/vinculos-laborales/?limite=100')).json();
  const empleado = equipo.data.find((persona) => persona.rol === 'Mesero');
  await page
    .getByRole('row')
    .filter({ hasText: 'Mesero E2E 1' })
    .getByRole('button', { name: 'Administrar', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Responsabilidades', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Registrar cobros', { exact: true })).toBeVisible();
  try {
    await page.getByLabel('Registrar cobros', { exact: true }).uncheck();
    await page
      .getByRole('button', { name: 'Guardar responsabilidades', exact: true })
      .click();
    await expect(
      page.getByText('Responsabilidades guardadas.', { exact: true }),
    ).toBeVisible();
    const actualizado = await (
      await api(context, `/vinculos-laborales/${empleado.id}`)
    ).json();
    expect(actualizado.permisos).not.toContain('cobrar');
  } finally {
    await api(context, `/vinculos-laborales/${empleado.id}`, 'PATCH', {
      permisos: empleado.permisos || [
        'vender',
        'cobrar',
        'entregar',
        'cancelar',
        'reservas',
        'caja',
      ],
    });
  }
});
