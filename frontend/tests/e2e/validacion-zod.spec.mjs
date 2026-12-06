import { test, expect } from '@playwright/test';

test('Zod impide enviar login y registro invalidos incluso sin validacion HTML', async ({
  page,
}) => {
  const solicitudes = [];
  page.on('request', (r) => {
    if (
      r.method() === 'POST' &&
      /\/api\/backend\/(sesiones\/iniciar|usuarios\/verificacion\/solicitar)/.test(
        r.url(),
      )
    )
      solicitudes.push(r.url());
  });
  await page.goto('/login');
  await page.locator('form').evaluate((form) => {
    form.noValidate = true;
  });
  await page.locator('input[name=correo]').fill('correo-invalido');
  await page.locator('input[name=clave]').fill('clave-de-pruebas');
  await page.getByRole('button', { name: 'Entrar a mi negocio', exact: true }).click();
  await expect(page.locator('.tg-auth').getByRole('alert')).toHaveText(
    'Escribe un correo electrónico válido.',
  );
  expect(solicitudes).toEqual([]);

  await page.goto('/registro');
  await page.locator('form').evaluate((form) => {
    form.noValidate = true;
  });
  await page.locator('input[name=nombre]').fill('Reed Richards');
  await page.locator('input[name=correo]').fill('reed@example.com');
  await page.locator('input[name=clave]').fill('corta');
  await page
    .getByRole('button', { name: 'Continuar a la configuración', exact: true })
    .click();
  await expect(page.locator('.tg-auth').getByRole('alert')).toHaveText(
    'La contraseña debe tener al menos 12 caracteres.',
  );
  expect(solicitudes).toEqual([]);
});
