import { test, expect } from '@playwright/test';

async function api(context, ruta, method = 'GET', data) {
  return context.request.fetch(`/api/backend${ruta}`, {
    method,
    data,
    headers: { 'X-Solicitud': 'TurnoGroup', Origin: 'https://127.0.0.1:18443' },
  });
}
for (const [nombre, viewport] of [
  ['computadora', { width: 1440, height: 720 }],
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
      for (const i of [0, 1, 2]) {
        const producto = catalogo.find((p) => p.nombre === `${prefijo} 0${i}`);
        const venta = await api(context, '/pedidos/', 'POST', {
          clave_operacion: crypto.randomUUID(),
          id_tipo_servicio: servicio.id,
          id_metodo_pago: metodo.id,
          cliente: 'Cliente reporte',
          telefono: '99991234',
          cobrado: true,
          detalles: [{ id_producto: producto.id, cantidad: 3 - i }],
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
      await expect(productos.locator('tbody tr')).toHaveCount(3);
      await expect(productos.locator('tbody tr').first()).toContainText(`${prefijo} 00`);
      await productos.getByLabel('Ordenar productos por').selectOption('ventas');
      await expect(productos.locator('tbody tr').first()).toContainText(`${prefijo} 01`);
      await productos.getByRole('button', { name: /^Sin ventas/ }).click();
      await expect(productos.locator('tbody tr')).toHaveCount(5);
      await productos.getByRole('button', { name: 'Siguiente', exact: true }).click();
      await expect(productos.locator('tbody tr')).toHaveCount(5);
      await expect(
        productos.getByText('Sin ventas registradas', { exact: true }).first(),
      ).toBeVisible();
      await expect(
        productos
          .getByRole('list', { name: 'Los tres productos más vendidos' })
          .locator('li'),
      ).toHaveCount(3);
      expect(
        await productos
          .locator('.tg-finance-leader-1.tg-finance-leader')
          .evaluate((nodo) => getComputedStyle(nodo).borderTopColor),
      ).toBe('rgb(182, 255, 0)');
      await expect(productos.getByText('Página 2 de 5 · 21 productos')).toBeVisible();
      for (let i = 0; i < 3; i++)
        await productos.getByRole('button', { name: 'Siguiente', exact: true }).click();
      await expect(productos.locator('tbody tr')).toHaveCount(1);
      await expect(
        productos.getByRole('button', { name: 'Siguiente', exact: true }),
      ).toBeDisabled();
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
      const cobros = page.getByRole('region', { name: 'Cobros por método de pago' });
      await expect(cobros).not.toContainText('Anterior:');
      await expect(page.locator('input[type="date"]')).toHaveCount(0);
      if (nombre === 'computadora')
        await page.getByRole('button', { name: 'Color vino', exact: true }).click();
      await cobros.getByRole('button', { name: 'Elegir fecha de cobros' }).click();
      let calendario = page.getByRole('dialog', { name: 'Calendario de cobros' });
      const acciones = await calendario
        .getByRole('button', { name: 'Aplicar fechas' })
        .boundingBox();
      expect(acciones.y + acciones.height).toBeLessThanOrEqual(
        page.viewportSize().height,
      );
      await calendario.getByLabel('Mes del calendario').selectOption('2');
      await calendario.getByLabel('Año del calendario').selectOption('2024');
      await calendario
        .getByRole('button', { name: '29 de febrero de 2024', exact: true })
        .click();
      let respuesta = page.waitForResponse(
        (r) =>
          r.url().includes('/finanzas/dashboard?') &&
          r.url().includes('desde=2024-02-29'),
      );
      await calendario.getByRole('button', { name: 'Aplicar fechas' }).click();
      let seleccion = await (await respuesta).json();
      expect(seleccion.desde).toBe('2024-02-29');
      expect(seleccion.hasta).toBe('2024-02-29');
      await expect(cobros).toContainText('Cobros del 2024-02-29');
      await expect(cobros).toContainText('0 pedidos cobrados');
      await cobros.getByRole('button', { name: 'Elegir fecha de cobros' }).click();
      calendario = page.getByRole('dialog', { name: 'Calendario de cobros' });
      await calendario.getByRole('button', { name: 'Un rango', exact: true }).click();
      await calendario
        .getByRole('button', { name: '28 de febrero de 2024', exact: true })
        .click();
      await expect(
        calendario.getByRole('button', { name: 'Aplicar fechas' }),
      ).toBeDisabled();
      await calendario.getByRole('button', { name: 'Mes siguiente' }).click();
      await calendario
        .getByRole('button', { name: '2 de marzo de 2024', exact: true })
        .click();
      respuesta = page.waitForResponse(
        (r) =>
          r.url().includes('/finanzas/dashboard?') &&
          r.url().includes('desde=2024-02-28'),
      );
      await calendario.getByRole('button', { name: 'Aplicar fechas' }).click();
      seleccion = await (await respuesta).json();
      expect(seleccion.desde).toBe('2024-02-28');
      expect(seleccion.hasta).toBe('2024-03-02');
      await cobros.getByRole('button', { name: 'Elegir fecha de cobros' }).click();
      respuesta = page.waitForResponse(
        (r) => r.url().includes('/finanzas/dashboard?') && !r.url().includes('2024-'),
      );
      await page
        .getByRole('dialog', { name: 'Calendario de cobros' })
        .getByRole('button', { name: 'Ver hoy' })
        .click();
      seleccion = await (await respuesta).json();
      const partes = new Intl.DateTimeFormat('en', {
        timeZone: datos.zona_horaria,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date());
      const hoy = ['year', 'month', 'day']
        .map((tipo) => partes.find((p) => p.type === tipo).value)
        .join('-');
      expect(seleccion.desde).toBe(hoy);
      expect(seleccion.hasta).toBe(hoy);
      await expect(cobros).toContainText(`Cobros del ${hoy}`);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2,
        ),
      ).toBe(false);
      expect(errores).toEqual([]);
    });
  });
}
