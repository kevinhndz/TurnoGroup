import { test, expect } from '@playwright/test';

async function api(context, ruta, method = 'GET', data) {
  return context.request.fetch(`/api/backend${ruta}`, {
    method,
    data,
    headers: { 'X-Solicitud': 'TurnoGroup', Origin: 'https://127.0.0.1:18443' },
  });
}
for (const [nombre, viewport] of [
  ['computadora', { width: 1440, height: 1000 }],
  ['tablet', { width: 820, height: 1180 }],
  ['celular', { width: 390, height: 844 }],
]) {
  test.describe(nombre, () => {
    test.use({ viewport });
    test('finanzas conserva el dashboard y muestra productos y cobros', async ({
      page,
      context,
    }) => {
      const errores = [];
      page.on('pageerror', (e) => errores.push(e.message));
      await page.goto('/login');
      await page.locator('input[name=correo]').fill('gerente2@example.com');
      await page.locator('input[name=clave]').fill('Clave-navegador123!');
      await page
        .getByRole('button', { name: 'Entrar a mi negocio', exact: true })
        .click();
      await expect(page).toHaveURL(/\/panel/);
      const prefijo = `Reporte ${nombre}`;
      const importacion = await api(context, '/productos/importar', 'POST', {
        asignar_sucursal: true,
        productos: Array.from({ length: 24 }, (_, i) => ({
          nombre: `${prefijo} ${String(i).padStart(2, '0')}`,
          precio: i === 1 ? '100' : '1',
        })),
      });
      expect(importacion.status()).toBe(201);
      const catalogo = (await (await api(context, '/productos/?limite=100')).json()).data;
      const servicio = (await (await api(context, '/tipos-servicio/?limite=100')).json())
        .data[0];
      const metodo = (await (await api(context, '/metodos-pago/?limite=100')).json())
        .data[0];
      for (const i of [0, 1]) {
        const producto = catalogo.find((p) => p.nombre === `${prefijo} 0${i}`);
        const venta = await api(context, '/pedidos/', 'POST', {
          clave_operacion: crypto.randomUUID(),
          id_tipo_servicio: servicio.id,
          id_metodo_pago: metodo.id,
          cliente: 'Cliente reporte',
          telefono: '99991234',
          cobrado: true,
          detalles: [{ id_producto: producto.id, cantidad: i === 0 ? 2 : 1 }],
        });
        expect(venta.status()).toBe(201);
      }
      await page.goto('/panel/finanzas');
      await expect(
        page.getByRole('heading', { name: 'Finanzas', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'Comportamiento anual' }),
      ).toBeVisible();
      const productos = page.getByRole('region', { name: 'Rendimiento de productos' });
      await productos.getByLabel('Buscar en el reporte').fill(prefijo);
      await expect(productos.locator('tbody tr')).toHaveCount(2);
      await expect(productos.locator('tbody tr').first()).toContainText(`${prefijo} 00`);
      await productos.getByLabel('Ordenar productos por').selectOption('ventas');
      await expect(productos.locator('tbody tr').first()).toContainText(`${prefijo} 01`);
      await productos.getByRole('button', { name: /^Sin ventas/ }).click();
      await expect(productos.locator('tbody tr')).toHaveCount(20);
      await productos.getByRole('button', { name: 'Siguiente', exact: true }).click();
      await expect(productos.locator('tbody tr')).toHaveCount(2);
      await expect(
        productos.getByText('Sin ventas registradas', { exact: true }).first(),
      ).toBeVisible();
      const datos = await (await api(context, '/finanzas/dashboard')).json();
      expect(datos.productos.some((p) => p.nombre === 'Cafe E2E 1')).toBe(false);
      expect(datos.cobros_por_metodo.reduce((s, p) => s + Number(p.total), 0)).toBe(
        Number(datos.total_cobrado),
      );
      for (const metodo of ['Efectivo', 'Transferencia', 'Tarjeta']) {
        await expect(
          page.getByRole('region', { name: 'Cobros por método de pago' }),
        ).toContainText(metodo);
      }
      await page.getByRole('button', { name: 'Diario', exact: true }).first().click();
      await expect(
        page.getByRole('button', { name: 'Diario', exact: true }).first(),
      ).toHaveAttribute('aria-pressed', 'true');
      await expect(
        page.getByRole('region', { name: 'Rendimiento de productos' }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2,
        ),
      ).toBe(false);
      expect(errores).toEqual([]);
    });
  });
}
