'use client';

import Link from 'next/link';
import { accesoRuta, puede } from '../../lib/capacidades';
import { usarSesion } from './Sesion';
import { useDatos } from './Datos';
import { api } from '../../lib/api';
import { Mensaje, Vacio } from './Controles';
import Icon from '../Icon';
import EsqueletoCarga from './EsqueletoCarga';

export default function Inicio() {
  const { sesion, mesasHabilitadas } = usarSesion();
  const superadmin = sesion.usuario.rol_plataforma === 'Superadministrador';
  const gerente = sesion.rol_empresa === 'Gerente';
  const tarjetas = superadmin
    ? [
        ['Empresas registradas', 'store', '/panel/empresas', '/empresas/'],
        ['Cuentas registradas', 'team', '/panel/usuarios', '/usuarios/'],
      ]
    : !sesion.id_empresa
      ? []
      : gerente
        ? [
            ['Sucursales registradas', 'store', '/panel/sucursales', '/sucursales/'],
            ['Productos en catálogo', 'coffee', '/panel/productos', '/productos/'],
            ['Categorías registradas', 'book', '/panel/categorias', '/categorias/'],
            ['Vínculos laborales', 'team', '/panel/equipo', '/vinculos-laborales/'],
          ]
        : mesasHabilitadas
          ? [['Mesas registradas', 'table', '/panel/mesas', '/mesas/']]
          : [];
  const datos = useDatos(
    () => Promise.all(tarjetas.map(([, , , ruta]) => api(`${ruta}?limite=1`))),
    [sesion.id_empresa, sesion.id_sucursal, mesasHabilitadas],
  );
  const pedidos = useDatos(
    () =>
      !superadmin && sesion.id_sucursal && accesoRuta(sesion, '/panel/pedidos')
        ? api('/pedidos/?estado=Abierto&limite=5')
        : Promise.resolve(null),
    [sesion.id_empresa, sesion.id_sucursal],
  );
  const accesosIniciales = superadmin
    ? [
        ['Empresas', '/panel/empresas', 'store'],
        ['Usuarios', '/panel/usuarios', 'team'],
        ['Asignar primer gerente', '/panel/asignar-gerente', 'team'],
      ]
    : [
        [
          sesion.venta_rapida ? 'Venta rápida' : 'Nuevo pedido',
          '/nuevo-pedido',
          'receipt',
        ],
        ['Pedidos', '/panel/pedidos', 'receipt'],
        ...(puede(sesion, 'catalogo')
          ? [['Disponibilidad', '/panel/disponibilidad', 'coffee']]
          : []),
        ...(puede(sesion, 'reservas') && sesion.reservas_habilitadas
          ? [['Reservas', '/panel/reservas', 'table']]
          : []),
        ...(accesoRuta(sesion, '/panel/finanzas')
          ? [['Finanzas del local', '/panel/finanzas', 'chart']]
          : []),
        ...(gerente
          ? [
              ['Productos y categorías', '/panel/productos', 'coffee'],
              ['Empleados', '/panel/equipo', 'team'],
              ['Configuración', '/panel/configuracion', 'menu'],
            ]
          : []),
        ...(mesasHabilitadas ? [['Mesas del local', '/panel/mesas', 'table']] : []),
      ];

  const accesos = accesosIniciales.filter(
    ([, ruta]) => superadmin || accesoRuta(sesion, ruta),
  );
  return (
    <>
      <div className="tg-section-heading tg-overview-heading">
        <div>
          <span className="tg-eyebrow">
            {new Intl.DateTimeFormat('es-HN', { dateStyle: 'full' }).format(new Date())}
          </span>
          <h1>
            {superadmin ? 'Administración de plataforma' : 'Resumen operativo de hoy'}
          </h1>
          <p>
            {superadmin
              ? 'Empresas y cuentas registradas en Turno Group.'
              : `Tu sucursal y tus tareas: ${
                  [
                    ['vender', 'pedidos'],
                    ['cobrar', 'cobros'],
                    ['entregar', 'entregas'],
                    ['reservas', 'reservas'],
                  ]
                    .filter(([permiso]) => puede(sesion, permiso))
                    .map(([, nombre]) => nombre)
                    .join(', ') || 'consulta con tu gerente'
                }.`}
          </p>
        </div>
      </div>
      <Mensaje error={datos.error} />
      {!superadmin && !sesion.id_empresa ? (
        <section className="tg-card">
          <Vacio
            titulo="Únete a tu equipo"
            detalle="Acepta tu invitación para entrar al espacio de tu empresa."
          >
            <Link href="/invitacion" className="tg-button tg-primary">
              Aceptar invitación
            </Link>
          </Vacio>
        </section>
      ) : (
        <>
          <div className="tg-overview-grid">
            <div className="tg-overview-primary">
              <section className="tg-card">
                <span className="tg-eyebrow">
                  {superadmin ? 'GESTIÓN DE PLATAFORMA' : 'PEDIDOS EN CURSO'}
                </span>
                <h2>
                  {superadmin
                    ? 'Cada empresa tiene su espacio'
                    : 'Pedidos de la sucursal'}
                </h2>
                {!superadmin && pedidos.datos && !pedidos.error && (
                  <span className="tg-overview-open-count">
                    {pedidos.datos.total ?? pedidos.datos.data?.length ?? 0} abiertos
                  </span>
                )}
                <Mensaje error={pedidos.error} />
                {pedidos.cargando && !superadmin ? (
                  <EsqueletoCarga tipo="tabla" etiqueta="Cargando pedidos…" />
                ) : pedidos.error ? (
                  <button className="tg-button tg-secondary" onClick={pedidos.recargar}>
                    Volver a intentar
                  </button>
                ) : pedidos.datos?.data?.length ? (
                  <div className="tg-quick-links">
                    {pedidos.datos.data.map((pedido) => (
                      <Link key={pedido.id} href={`/panel/pedidos?pedido=${pedido.id}`}>
                        Pedido #TG-{pedido.id}
                        <span>{pedido.cliente || 'Sin nombre'}</span>
                        <span className="tg-status">
                          {pedido.fecha_entrega ? 'Servido' : 'Por servir'}
                        </span>
                        <span>
                          {pedido.fecha_pago ? 'Cobrado' : 'Pendiente de pago'} →
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <Vacio
                    titulo={
                      superadmin
                        ? 'Administra las cuentas de la plataforma'
                        : 'Todavía no hay pedidos abiertos'
                    }
                    detalle={
                      superadmin
                        ? 'El gerente administra el catálogo y la operación de su negocio.'
                        : 'Crea el primer pedido desde el catálogo de la sucursal.'
                    }
                    icono={superadmin ? 'store' : 'receipt'}
                  >
                    {!superadmin && (
                      <Link href="/nuevo-pedido" className="tg-button tg-secondary">
                        Ir al catálogo de la sucursal
                      </Link>
                    )}
                  </Vacio>
                )}
              </section>
              <section className="tg-overview-shortcuts">
                <span className="tg-eyebrow">ACCESOS RÁPIDOS</span>
                <h2>A un paso</h2>
                <div className="tg-quick-links">
                  {accesos.map(([label, href, icono]) => (
                    <Link key={href} href={href}>
                      <Icon name={icono} />
                      {label}
                      <Icon name="arrow" size={16} />
                    </Link>
                  ))}
                </div>
              </section>
            </div>
            {!!tarjetas.length && (
              <aside className="tg-overview-ledger" aria-label="Registros de la empresa">
                {!superadmin && puede(sesion, 'vender') && (
                  <Link
                    className="tg-button tg-primary tg-overview-new-order"
                    href="/nuevo-pedido"
                  >
                    + Nuevo pedido
                  </Link>
                )}
                <header>
                  <span className="tg-eyebrow">
                    {superadmin ? 'PLATAFORMA' : 'TU EMPRESA'}
                  </span>
                  <h2>Registros actuales</h2>
                </header>
                <div className="tg-stats">
                  {tarjetas.map(([titulo, icono, href], indice) => (
                    <Link href={href} key={titulo} className="tg-card tg-stat">
                      <span className="tg-stat-label">
                        {titulo}
                        <Icon name={icono} />
                      </span>
                      <strong>
                        {datos.cargando
                          ? '…'
                          : datos.error
                            ? '—'
                            : (datos.datos?.[indice]?.total ?? '—')}
                      </strong>
                      <small>Ver registros →</small>
                    </Link>
                  ))}
                </div>
              </aside>
            )}
          </div>
        </>
      )}
    </>
  );
}
