export const responsabilidades = [
  ['vender', 'Registrar y editar pedidos'],
  ['cobrar', 'Registrar cobros'],
  ['entregar', 'Marcar entregas'],
  ['cancelar', 'Cancelar pedidos'],
  ['reservas', 'Gestionar reservas'],
  ['caja', 'Abrir y cerrar caja'],
  ['catalogo', 'Actualizar disponibilidad de productos'],
  ['finanzas', 'Consultar finanzas de su sucursal'],
];

export function puede(sesion, permiso) {
  return sesion?.rol_empresa === 'Gerente' || !!sesion?.permisos?.includes(permiso);
}

export function moduloActivo(sesion, modulo) {
  return sesion?.modulos?.[modulo] !== false;
}

export function accesoRuta(sesion, ruta) {
  const seccion = ruta.split('?')[0];
  if (seccion === '/nuevo-pedido')
    return moduloActivo(sesion, 'ventas') && puede(sesion, 'vender');
  if (seccion === '/panel/pedidos')
    return (
      moduloActivo(sesion, 'ventas') &&
      ['vender', 'cobrar', 'entregar', 'cancelar'].some((p) => puede(sesion, p))
    );
  if (seccion === '/panel/reservas')
    return sesion?.reservas_habilitadas && puede(sesion, 'reservas');
  if (seccion === '/panel/mesas') return sesion?.mesas_habilitadas;
  if (seccion === '/panel/finanzas')
    return sesion?.finanzas_habilitadas && puede(sesion, 'finanzas');
  if (seccion === '/panel/asistencia')
    return (
      sesion?.rol_empresa === 'Gerente' ||
      (moduloActivo(sesion, 'asistencia') &&
        ['Administrador', 'Mesero'].includes(sesion?.rol_empresa))
    );
  if (seccion === '/panel/encuestas')
    return moduloActivo(sesion, 'encuestas') && sesion?.rol_empresa === 'Gerente';
  if (['/panel/productos', '/panel/categorias', '/panel/descuentos'].includes(seccion))
    return sesion?.rol_empresa === 'Gerente';
  if (['/panel/catalogo', '/panel/disponibilidad'].includes(seccion))
    return puede(sesion, 'catalogo');
  return true;
}
