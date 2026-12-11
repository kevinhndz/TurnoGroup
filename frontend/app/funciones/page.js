import Header from '../../components/Header';
import Features from '../../components/Features';
import Footer from '../../components/Footer';

export const metadata = { title: 'Funciones | Turno Group' };

export default function Page() {
  return (
    <div className="tg-stitch-landing">
      <Header />
      <main id="contenido">
        <section className="tg-functions-hero container">
          <span className="eyebrow">UNA OPERACIÓN MÁS CLARA</span>
          <h1>El siguiente turno comienza con todo en su lugar.</h1>
          <p>
            Desde el pedido que toma tu equipo hasta la consulta de cada sucursal, Turno
            Group reúne el trabajo diario de tu restaurante o cafetería en un mismo
            espacio.
          </p>
          <a className="button button-primary" href="#funciones">
            Explorar funciones
          </a>
        </section>
        <Features />
      </main>
      <Footer />
    </div>
  );
}
