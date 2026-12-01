// Todas las vistas usan la imagen protegida del producto, nunca fotos de ejemplo.
export function fotoProducto(producto) {
  if (!producto.ruta_imagen) return '/images/producto-sin-foto.svg';

  return `/api/backend/productos/${producto.id}/imagen?v=${encodeURIComponent(producto.ruta_imagen)}`;
}

function textoNormalizado(texto) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// La ilustracion representa un estilo de bebida, no una receta del negocio.
// Los productos frios, empacados o sin una preparacion reconocida usan su foto.
export function preparacionCafe(producto) {
  const nombre = textoNormalizado(producto.nombre);
  if (
    /\b(helado|frio|fria|frappe|iced|cold|grano|molido|bolsa|capsula|botella|lata)\b/.test(
      nombre,
    )
  ) {
    return null;
  }

  let estilo = null;
  if (/\b(latte|mocachino|mocaccino|mocha|moka)\b/.test(nombre)) estilo = 'latte';
  else if (/\b(cappuccino|capuchino|capuccino)\b/.test(nombre)) estilo = 'cappuccino';
  else if (/\b(espresso|expreso|expresso)\b/.test(nombre)) estilo = 'espresso';
  else if (/\bamericano\b|\bcafe (negro|caliente|de olla|americano)\b/.test(nombre))
    estilo = 'americano';
  else if (/\bcafe con leche\b/.test(nombre)) estilo = 'latte';

  return estilo;
}
