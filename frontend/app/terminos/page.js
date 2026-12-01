import Header from '../../components/Header';
import Footer from '../../components/Footer';

export const metadata = { title: 'Términos de servicio | Turno Group' };

export default async function Page({ searchParams }) {
  const { embed } = await searchParams;
  return (
    <div className={embed === '1' ? 'tg-embedded-document' : undefined}>
      <Header />
      <main id="contenido" className="tg-public-document container">
        <span className="eyebrow">CONDICIONES DEL SERVICIO</span>
        <h1>Términos de servicio</h1>
        <p className="tg-document-lead">
          Estas condiciones explican cómo se utiliza Turno Group para organizar la
          operación de restaurantes y cafeterías.
        </p>
        <div className="tg-document-grid">
          <nav aria-label="Contenido de los términos">
            <strong>En esta página</strong>
            <a href="#servicio">El servicio</a>
            <a href="#cuentas">Cuentas y equipo</a>
            <a href="#pedidos">Pedidos y datos</a>
            <a href="#planes">Planes y cobros</a>
            <a href="#responsabilidad">Responsabilidades</a>
          </nav>
          <article>
            <section id="servicio">
              <h2>El servicio</h2>
              <p>
                Turno Group ofrece herramientas para registrar pedidos, administrar
                productos y sucursales, organizar el equipo y consultar información
                financiera cuando el módulo correspondiente esté habilitado. La empresa
                usuaria decide cómo utiliza estas herramientas en cada local.
              </p>
            </section>
            <section id="cuentas">
              <h2>Cuentas y equipo</h2>
              <p>
                La persona responsable de la cuenta administra los accesos y permisos de
                su equipo. Cada usuario debe proteger sus credenciales y mantener sus
                datos de acceso actualizados. Si detectas un acceso no autorizado, cambia
                tu contraseña y avisa al responsable de tu empresa.
              </p>
            </section>
            <section id="pedidos">
              <h2>Pedidos y datos</h2>
              <p>
                La empresa usuaria es responsable de la exactitud de sus productos,
                precios, impuestos, descuentos, pedidos y datos de clientes. Turno Group
                registra la información que el equipo introduce; los comprobantes e
                informes deben revisarse antes de utilizarlos para decisiones contables o
                fiscales. El restaurante conserva la responsabilidad de atender a sus
                clientes y de aplicar sus propias condiciones de servicio y admisión.
              </p>
            </section>
            <section id="planes">
              <h2>Planes y cobros</h2>
              <p>
                Los precios y módulos disponibles se muestran antes de contratar. La
                página de precios indica la prueba gratuita y las tarifas anunciadas. Las
                condiciones específicas de facturación, renovación y cancelación se
                presentan en el proceso de contratación; revísalas antes de confirmar.
              </p>
            </section>
            <section id="responsabilidad">
              <h2>Responsabilidades</h2>
              <p>
                No uses el servicio para registrar información falsa, vulnerar cuentas
                ajenas ni infringir derechos de terceros. Podemos limitar el acceso cuando
                sea necesario para proteger la seguridad del sistema o cumplir una
                obligación aplicable. Las funciones pueden evolucionar; comunicaremos los
                cambios importantes por los canales disponibles en la cuenta.
              </p>
            </section>
            <p className="tg-document-note">
              Si necesitas una condición contractual específica para tu empresa,
              consúltala antes de contratar.
            </p>
          </article>
        </div>
      </main>
      <Footer />
    </div>
  );
}
