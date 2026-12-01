import Header from '../../components/Header';
import Footer from '../../components/Footer';
import PreguntasFrecuentes from '../../components/PreguntasFrecuentes';

export const metadata = { title: 'Preguntas frecuentes | Turno Group' };

export default async function Page({ searchParams }) {
  const { embed } = await searchParams;
  return (
    <div className={embed === '1' ? 'tg-embedded-document' : undefined}>
      <Header />
      <main id="contenido">
        <PreguntasFrecuentes />
      </main>
      <Footer />
    </div>
  );
}
