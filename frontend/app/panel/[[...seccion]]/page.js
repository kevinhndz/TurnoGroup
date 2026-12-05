import { notFound } from 'next/navigation';
import Panel from '../../../components/sistema/Panel';

const secciones = new Set([
  '',
  'cuenta',
  'operacion',
  'empresas',
  'usuarios',
  'asignar-gerente',
  'productos',
  'catalogo',
  'categorias',
  'sucursales',
  'mesas',
  'descuentos',
  'configuracion',
  'equipo',
  'disponibilidad',
  'pedidos',
  'bitacora',
  'finanzas',
  'asistencia',
  'encuestas',
  'administracion',
  'reservas',
  'suscripcion',
]);
export const metadata = { title: 'Mi espacio | Turno Group' };

export default async function Page({ params }) {
  const { seccion = [] } = await params;
  const nombre = seccion.join('/');
  if (!secciones.has(nombre)) notFound();
  return <Panel seccion={nombre} />;
}
