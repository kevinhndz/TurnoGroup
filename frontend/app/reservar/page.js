import ReservaPublica from '../../components/ReservaPublica';
export const metadata = {
  title: 'Reserva tu mesa | Turno Group',
  robots: { index: false, follow: false },
};
export default async function Page({ searchParams }) {
  const { local = '' } = await searchParams;
  return <ReservaPublica codigo={typeof local === 'string' ? local : ''} />;
}
