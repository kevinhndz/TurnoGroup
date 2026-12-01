// Los scripts solo se ejecutan si Next les asigna el nonce de esta respuesta.
export function politicaContenido(
  nonce,
  desarrollo = false,
  permitirMarcoPropio = false,
) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${desarrollo ? " 'unsafe-eval'" : ''}`,
    "script-src-attr 'none'",
    // Los graficos y tarjetas actuales utilizan atributos style dinamicos.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${desarrollo ? ' ws: wss:' : ''}`,
    "worker-src 'self' blob:",
    // La vista previa financiera usa un PDF blob: dentro de un iframe propio.
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    permitirMarcoPropio ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
  ].join('; ');
}
