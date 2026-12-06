import { test, expect } from '@playwright/test';

test('atencion por sucursal muestra modulos con sus ajustes y conserva lo guardado', async ({
  page,
}) => {
  await page.goto('/login');
  await page.locator('input[name=correo]').fill('gerente1@example.com');
  await page.locator('input[name=clave]').fill('Clave-navegador123!');
  await page.getByRole('button', { name: 'Entrar a mi negocio', exact: true }).click();
  await expect(page).toHaveURL(/\/panel/);
  await page.goto('/panel/configuracion');
  await page.getByRole('button', { name: 'Atención por sucursal', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Módulos y funciones', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  const local = page.locator('form').filter({
    has: page.getByRole('heading', { name: 'Funciones de la sucursal seleccionada' }),
  });
  await expect(local.getByRole('checkbox', { name: 'Mesas', exact: true })).toBeVisible();
  await expect(
    local.getByRole('checkbox', { name: 'Punch y horarios', exact: true }),
  ).toBeVisible();
  await expect(
    local.getByRole('checkbox', { name: 'Bitácora del equipo', exact: true }),
  ).toBeVisible();
  await expect(
    local.getByRole('link', { name: /Configurar horarios y auxiliares/ }),
  ).toHaveAttribute('href', '/panel/asistencia');
  await expect(
    local.getByRole('link', { name: /Configurar salón y capacidades/ }),
  ).toHaveAttribute('href', '/panel/mesas');
  const mesas = local.getByRole('checkbox', { name: 'Mesas', exact: true });
  await mesas.uncheck();
  await local.getByRole('button', { name: 'Guardar configuración de sucursal' }).click();
  await expect(page.getByText(/Configuración guardada/)).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Atención por sucursal', exact: true }).click();
  await expect(mesas).not.toBeChecked();
  await mesas.check();
  await local.getByRole('button', { name: 'Guardar configuración de sucursal' }).click();
  await expect(page.getByText(/Configuración guardada/)).toBeVisible();
  await page.getByRole('button', { name: 'Servicios', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Elige cómo atiendes a tus clientes' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Métodos de pago', exact: true }).click();
  await expect(page.getByRole('heading', { name: /cobr/i })).toBeVisible();
});
