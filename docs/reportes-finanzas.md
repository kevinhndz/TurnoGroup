# Etapa 3: reportes de productos y cobros

Los reportes forman parte del dashboard existente en `/panel/finanzas` y de su
informe PDF. El calendario propio en color vino permite elegir hoy, un día o un
rango, sin utilizar el selector de fecha nativo de HTML. Comparten las fechas, la sucursal seleccionada y los permisos de
Finanzas; no requieren activar mesas, reservas ni caja.

## Reglas de cálculo

- Incluyo pedidos con fecha de pago dentro del período local del negocio. Excluyo
  pendientes y cancelados, igual que el dashboard anterior. Las cancelaciones no
  constituyen un registro de devolución: esa conciliación corresponde a la etapa 4.
- Comparo con un período inmediatamente anterior de igual número de días.
- Agrupo los cobros por la clave del método, incluso si después fue desactivado.
  Registrar una transferencia no confirma un depósito bancario.
- Uso las cantidades y precios históricos del detalle, no el precio actual del
  catálogo. Distribuyo el total cobrado, con descuentos e impuestos, entre las
  líneas proporcionalmente y reparto los centavos restantes. El total por producto
  coincide con el total por categoría y por método de pago.
- Muestro unidades e importes actuales y anteriores. La pantalla permite ordenar
  por unidades o importe, buscar y recorrer páginas de 5 productos. Los tres primeros por unidades mantienen su distintivo
  verde fosforescente, celeste o lila aunque se busque u ordene por importe.
- Para toda la empresa incluyo su catálogo actual, incluidos los desactivados. Para
  una sucursal incluyo los productos asignados y los que tienen cobros históricos
  allí hasta la fecha final. No incluyo productos de otras empresas.
- La última venta es el último cobro no cancelado hasta la fecha final, respetando
  el alcance seleccionado; no se limita al inicio del período. No adelanto ventas
  posteriores ni mezclo el historial de otras sucursales.
- No tener ventas no prueba falta de demanda ni disponibilidad histórica. Los
  ingresos no representan utilidad porque todavía no se descuentan costos.

## Acceso e integración

El gerente puede elegir su sucursal o consolidar la empresa. Una responsabilidad
explícita de Finanzas permite consultar la sucursal seleccionada, sin conceder el
consolidado. Se conservan las restricciones del módulo y de la suscripción.

El PDF incluye cobros por método, hasta 20 productos más vendidos por unidades y
hasta 20 productos sin ventas, además del resumen financiero que ya existía. La
pantalla permite recorrer el catálogo completo del alcance consultado.

Esta etapa utiliza las tablas existentes; no cambia el esquema ni requiere una
migración. Las consultas de productos, última venta y métodos son por conjunto,
sin una consulta adicional por cada producto.

## Verificación

- `./venv/bin/python -m pytest tests/test_finanzas_dashboard.py tests/test_finanzas_productos.py -q`
- Las mismas pruebas con `TEST_DATABASE_URL` apuntando a PostgreSQL local terminado
  en `_pytest`.
- Desde `frontend`: `npm run build`, `npm run test:proxy` y
  `npm run test:e2e -- finanzas.spec.mjs`.

Las pruebas cubren centavos, precios históricos, cancelaciones, límites de fecha
locales, productos sin ventas, métodos desactivados, permisos, aislamiento entre
empresas y sucursales, crecimiento del catálogo sin consultas por producto y el
recorrido en computadora, tablet y celular.
