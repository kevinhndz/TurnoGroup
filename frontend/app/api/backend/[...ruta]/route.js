import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isIP } from 'node:net';

export const runtime = 'nodejs';

const colecciones = new Set([
  'bitacora',
  'operacion',
  'usuarios',
  'pedidos',
  'reservas',
  'salon',
  'reservas-publicas',
  'cajas',
  'empresas',
  'categorias',
  'productos',
  'sucursales',
  'mesas',
  'configuracion-impuestos',
  'descuentos',
  'vinculos-laborales',
  'invitaciones-laborales',
  'tipos-servicio',
  'metodos-pago',
  'servicios-sucursales',
  'pagos-sucursales',
  'disponibilidad-productos',
  'encuestas',
]);

let contratoPedidos = { base: '', hasta: 0, pendiente: null };

async function verificarContratoPedidos(url) {
  const base = url.origin;
  if (contratoPedidos.base === base && contratoPedidos.hasta > Date.now()) return true;
  if (contratoPedidos.base === base && contratoPedidos.pendiente)
    return contratoPedidos.pendiente;

  const pendiente = (async () => {
    const respuesta = await fetch(new URL('/salud', url), {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    const datos = await respuesta.json().catch(() => null);
    return respuesta.ok && datos?.contrato_pedidos === 'correo-cliente-encuestas-v1';
  })();
  contratoPedidos = { base, hasta: 0, pendiente };
  try {
    const valido = await pendiente;
    if (valido) contratoPedidos.hasta = Date.now() + 30000;
    return valido;
  } finally {
    if (contratoPedidos.pendiente === pendiente) contratoPedidos.pendiente = null;
  }
}

async function comunicar(request, { params }) {
  const { ruta } = await params;

  if (
    !ruta?.length ||
    ruta.some(
      (parte, indice) =>
        !/^[a-z0-9_-]+$/i.test(parte) &&
        !(indice === 1 && ruta[0] === 'finanzas' && parte === 'informe.pdf'),
    )
  ) {
    return Response.json({ detail: 'Ruta no válida' }, { status: 400 });
  }

  const escritura = !['GET', 'HEAD'].includes(request.method);
  const origen = request.headers.get('origin');
  // Uso el dominio configurado, no las cabeceras que puede enviar el cliente.
  const origenPublico =
    process.env.PUBLIC_ORIGIN ||
    (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000');
  let destinoPublico;
  try {
    destinoPublico = new URL(origenPublico);
  } catch {
    return Response.json({ detail: 'Falta configurar PUBLIC_ORIGIN' }, { status: 503 });
  }
  // El arranque local compilado sigue usando HTTP, limitado a ambos extremos locales.
  const locales = new Set(['localhost', '127.0.0.1', '[::1]']);
  let backendLocal = false;
  try {
    const backend = new URL(process.env.BACKEND_URL);
    backendLocal = backend.protocol === 'http:' && locales.has(backend.hostname);
  } catch {}
  const modoLocal =
    process.env.TURNO_LOCAL === 'true' &&
    destinoPublico.protocol === 'http:' &&
    locales.has(destinoPublico.hostname) &&
    backendLocal;
  if (
    origenPublico !== destinoPublico.origin ||
    (process.env.NODE_ENV === 'production' &&
      destinoPublico.protocol !== 'https:' &&
      !modoLocal) ||
    (destinoPublico.protocol === 'https:' && !process.env.BACKEND_PROXY_SECRET)
  ) {
    return Response.json({ detail: 'Falta configurar el proxy seguro' }, { status: 503 });
  }
  if (request.headers.get('host') !== destinoPublico.host) {
    return Response.json({ detail: 'Dominio no permitido' }, { status: 403 });
  }

  if (
    escritura &&
    (request.headers.get('X-Solicitud') !== 'TurnoGroup' ||
      (origen && origen !== destinoPublico.origin))
  ) {
    return Response.json({ detail: 'Solicitud no permitida' }, { status: 403 });
  }

  try {
    let pruebas = false;
    try {
      pruebas = readFileSync(resolve(process.cwd(), '../.git/HEAD'), 'utf8')
        .trim()
        .endsWith('/pruebas-frontend');
    } catch {}
    const base = process.env.BACKEND_URL;
    if (!base)
      return Response.json(
        { detail: 'Falta configurar BACKEND_URL para conectar con la API.' },
        { status: 503 },
      );
    const url = new URL(base);
    if (
      pruebas &&
      (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.port !== '8010')
    ) {
      return Response.json(
        { detail: 'La rama de pruebas requiere el backend local del puerto 8010' },
        { status: 503 },
      );
    }
    if (ruta[0] === 'pedidos' && escritura) {
      let contratoValido;
      try {
        contratoValido = await verificarContratoPedidos(url);
      } catch {
        return Response.json(
          { detail: 'La API de pedidos no está disponible. Intenta nuevamente.' },
          { status: 503 },
        );
      }
      if (!contratoValido)
        return Response.json(
          {
            detail:
              'La API de pedidos no corresponde a esta versión del sitio. Actualiza el backend y sus migraciones antes de continuar.',
          },
          { status: 503 },
        );
    }
    const barra = ruta.length === 1 && colecciones.has(ruta[0]) ? '/' : '';
    url.pathname = `/${ruta.join('/')}${barra}`;
    url.search = new URL(request.url).search;

    const headers = new Headers({ 'X-Solicitud': 'TurnoGroup' });
    const cookie = request.headers
      .get('cookie')
      ?.split(';')
      .find((parte) => parte.trim().startsWith('sesion_turnogroup='));

    if (cookie) headers.set('cookie', cookie.trim());
    // Marco el HTTPS publico y pruebo al backend que soy el proxy autorizado.
    headers.set('X-Forwarded-Proto', destinoPublico.protocol.replace(':', ''));
    if (process.env.BACKEND_PROXY_SECRET)
      headers.set('X-TurnoGroup-Proxy-Secret', process.env.BACKEND_PROXY_SECRET);
    if (origen) headers.set('origin', origen);
    // Nginx debe ser la unica entrada y reemplazar X-Real-IP.
    if (process.env.TRUST_REVERSE_PROXY === 'true') {
      const ip = request.headers.get('x-real-ip') || '';
      if (!isIP(ip))
        return Response.json({ detail: 'IP del proxy invalida' }, { status: 400 });
      headers.set('X-TurnoGroup-Client-IP', ip);
    } else if (process.env.NODE_ENV === 'production' && !modoLocal) {
      return Response.json(
        { detail: 'Falta configurar el proxy de entrada' },
        { status: 503 },
      );
    }

    let body;
    if (escritura) {
      const limite = [
        'productos/menu-inteligente/preparar',
        'productos/menu-inteligente/dictar',
      ].includes(ruta.join('/'))
        ? 4_100_000
        : ruta[0] === 'productos' && ruta.at(-1) === 'imagen'
          ? 7_100_000
          : ruta[0] === 'productos' && ruta.at(-1) === 'revisar-archivo'
            ? 1_400_000
            : 1_000_000;
      const lectura = await leerCuerpo(request, limite);
      if (lectura.error)
        return Response.json({ detail: lectura.error }, { status: lectura.status });
      body = lectura.body;
      if (body) headers.set('content-type', 'application/json');
    }

    const respuesta = await fetch(url, {
      method: request.method,
      headers,
      body: body || undefined,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(
        [
          'productos/menu-inteligente/preparar',
          'productos/menu-inteligente/dictar',
        ].includes(ruta.join('/'))
          ? 45000
          : 20000,
      ),
    });

    const salida = new Headers({ 'Cache-Control': 'no-store' });
    const idSolicitud = respuesta.headers.get('x-request-id');
    if (idSolicitud) salida.set('x-request-id', idSolicitud);
    const tipo = respuesta.headers.get('content-type');
    if (tipo) salida.set('content-type', tipo);
    const espera = respuesta.headers.get('retry-after');
    if (espera) salida.set('retry-after', espera);
    const descarga = respuesta.headers.get('content-disposition');
    if (descarga) salida.set('content-disposition', descarga);
    for (const valor of respuesta.headers.getSetCookie())
      salida.append('set-cookie', valor);

    if (respuesta.status >= 300 && respuesta.status < 400) {
      return Response.json(
        { detail: 'La ruta del servicio no está disponible' },
        { status: 502 },
      );
    }

    return new Response(respuesta.status === 204 ? null : await respuesta.arrayBuffer(), {
      status: respuesta.status,
      headers: salida,
    });
  } catch {
    return Response.json(
      {
        detail:
          'No pudimos conectar con el servicio. Comprueba que el backend esté encendido.',
      },
      { status: 503 },
    );
  }
}

export const GET = comunicar;
export const POST = comunicar;
export const PUT = comunicar;
export const PATCH = comunicar;
export const DELETE = comunicar;

export async function leerCuerpo(request, limite) {
  if (!request.body) return { body: '' };
  const lector = request.body.getReader();
  const partes = [];
  let total = 0;
  let vencido = false;
  const reloj = setTimeout(() => {
    vencido = true;
    void lector.cancel();
  }, 15000);
  try {
    while (true) {
      const { value, done } = await lector.read();
      if (vencido) return { error: 'Tiempo de lectura agotado', status: 408 };
      if (done) break;
      total += value.byteLength;
      if (total > limite) {
        await lector.cancel();
        return { error: 'La solicitud es demasiado grande', status: 413 };
      }
      partes.push(value);
    }
    return { body: Buffer.concat(partes, total).toString('utf8') };
  } finally {
    clearTimeout(reloj);
    lector.releaseLock();
  }
}
