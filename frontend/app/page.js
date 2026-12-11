import Header from '../components/Header';
import Hero from '../components/Hero';
import Features from '../components/Features';
import Pricing from '../components/Pricing';
import CallToAction from '../components/CallToAction';
import PreguntasFrecuentes from '../components/PreguntasFrecuentes';
import Footer from '../components/Footer';

export default function Home() {
  return (
    <div className="tg-stitch-landing">
      <Header />
      <div id="inicio" />
      <main id="contenido" tabIndex={-1}>
        <Hero />
        <Features />
        <Pricing />
        <PreguntasFrecuentes embedded />
        <CallToAction />
      </main>
      <Footer />
    </div>
  );
}
