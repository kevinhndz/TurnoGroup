import EncuestaCliente from '../../components/EncuestaCliente';

export const metadata = {
  title: 'Cuéntanos tu experiencia | Turno Group',
  robots: { index: false, follow: false },
};

export default async function Page({ searchParams }) {
  const { token = '' } = await searchParams;
  return <EncuestaCliente token={typeof token === 'string' ? token : ''} />;
}
