import { test, expect } from '@playwright/test';

async function entrar(page) {
  await page.goto('/login');
  await page.locator('input[name=correo]').fill('gerente1@example.com');
  await page.locator('input[name=clave]').fill('Clave-navegador123!');
  await page.getByRole('button', { name: 'Entrar a mi negocio', exact: true }).click();
  await expect(page).toHaveURL(/\/panel/);
}
const nativos = 'input[type="date"], input[type="time"], input[type="datetime-local"]';
for (const [nombre, viewport] of [
  ['computadora', { width: 1440, height: 1000 }],
  ['celular', { width: 390, height: 844 }],
]) {
  test.describe(nombre, () => {
    test.use({ viewport });
    test('fechas de pedidos y encuestas usan el calendario vino y permiten limpiar filtros', async ({
      page,
    }) => {
      await entrar(page);
      await page.goto('/panel/pedidos');
      await expect(page.locator(nativos)).toHaveCount(0);
      await page
        .getByRole('button', { name: 'Elegir fecha del pedido', exact: true })
        .click();
      const calendario = page.getByRole('dialog', { name: 'Elegir fecha del pedido' });
      await calendario
        .locator('.tg-finance-calendar-days button:not([disabled])')
        .first()
        .click();
      await calendario
        .getByRole('button', { name: 'Aplicar fechas', exact: true })
        .click();
      await expect(
        page.getByRole('button', { name: /^Fecha del pedido:/ }),
      ).toBeVisible();
      await page
        .getByRole('button', { name: 'Limpiar fecha del pedido', exact: true })
        .click();
      await expect(
        page.getByRole('button', { name: 'Elegir fecha del pedido', exact: true }),
      ).toBeVisible();
      await page.goto('/panel/encuestas');
      await expect(page.locator(nativos)).toHaveCount(0);
      await page.getByRole('button', { name: 'Elegir desde', exact: true }).click();
      const desde = page.getByRole('dialog', { name: 'Elegir desde' });
      await desde
        .locator('.tg-finance-calendar-days button:not([disabled])')
        .first()
        .click();
      await desde.getByRole('button', { name: 'Aplicar fechas', exact: true }).click();
      await expect(page.getByRole('button', { name: /^Desde:/ })).toBeVisible();
      await page.getByRole('button', { name: 'Elegir hasta', exact: true }).click();
      await page
        .getByRole('dialog', { name: 'Elegir hasta' })
        .getByRole('button', { name: 'Aplicar fechas', exact: true })
        .click();
      await expect(page.getByRole('button', { name: /^Hasta:/ })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2),
      ).toBe(false);
    });
    test('horario del empleado permite minutos exactos sin el reloj nativo', async ({
      page,
    }) => {
      await entrar(page);
      await page.goto('/panel/asistencia');
      await page.getByRole('button', { name: /Mesero E2E 1/ }).click();
      await page.getByLabel('Lunes', { exact: true }).check();
      await expect(page.locator(nativos)).toHaveCount(0);
      await page.getByRole('button', { name: /^Inicio Lunes:/ }).click();
      const panel = page.locator('.tg-hora-reserva-panel:visible');
      await panel.getByLabel('Hora exacta de inicio lunes').fill('08:07');
      await panel.getByRole('button', { name: 'Usar hora', exact: true }).click();
      await expect(
        page.getByRole('button', { name: /^Inicio Lunes: 8:07/ }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Guardar horario', exact: true }).click();
      await expect(page.getByText('Horario guardado para Mesero E2E 1.')).toBeVisible();
      await page.getByRole('button', { name: /^Inicio Lunes:/ }).click();
      const rect = await panel.boundingBox();
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(viewport.width + 1);
      await page.screenshot({
        path: `../.archivos/e2e/horario-vino-${nombre}.png`,
        fullPage: true,
      });
      await panel.getByLabel('Hora exacta de inicio lunes').press('Escape');
      await expect(panel).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2),
      ).toBe(false);
    });
  });
}
