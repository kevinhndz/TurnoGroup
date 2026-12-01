import Header from '../../components/Header';
import Footer from '../../components/Footer';

export const metadata = { title: 'Política de privacidad | Turno Group' };

export default async function Page({ searchParams }) {
  const { embed } = await searchParams;
  return (
    <div className={embed === '1' ? 'tg-embedded-document' : undefined}>
      <Header />
      <main id="contenido" className="tg-public-document container">
        <span className="eyebrow">TUS DATOS</span>
        <h1>Política de privacidad</h1>
        <p className="tg-document-lead">
          Aquí explicamos qué datos utiliza Turno Group y para qué se necesitan.
        </p>
        <div className="tg-document-grid">
          <nav aria-label="Contenido de privacidad">
            <strong>En esta página</strong>
            <a href="#datos">Datos tratados</a>
            <a href="#uso">Cómo los usamos</a>
            <a href="#proveedores">Servicios externos</a>
            <a href="#encuestas">Encuestas</a>
            <a href="#control">Tus opciones</a>
          </nav>
          <article>
            <section id="datos">
              <h2>Datos tratados</h2>
              <p>
                Para crear y administrar una cuenta se utilizan datos de identificación y
                contacto, como nombre y correo electrónico. Las empresas usuarias
                registran información de sucursales, personal, productos y pedidos. Un
                pedido puede incluir nombre y teléfono del cliente; su correo es opcional.
              </p>
            </section>
            <section id="uso">
              <h2>Cómo los usamos</h2>
              <p>
                Utilizamos los datos para dar acceso a la cuenta, mostrar los módulos
                autorizados, registrar la operación del negocio, generar informes y enviar
                mensajes relacionados con el servicio. Los permisos del equipo limitan qué
                información puede ver cada usuario.
              </p>
            </section>
            <section id="proveedores">
              <h2>Servicios externos</h2>
              <p>
                Algunas funciones utilizan proveedores externos, como el servicio de
                correo, la infraestructura de datos, el acceso con Google y la importación
                asistida con IA cuando la empresa elige utilizarla. Los datos necesarios
                para cada función se comparten con su proveedor correspondiente.
              </p>
            </section>
            <section id="encuestas">
              <h2>Encuestas después de una compra</h2>
              <p>
                Si un cliente facilita su correo al realizar un pedido pagado, se le envía
                una invitación opcional para valorar su experiencia. El enlace vence a los
                30 días y admite una sola respuesta. La calificación, los motivos y el
                comentario quedan disponibles para el gerente de la empresa que atendió el
                pedido.
              </p>
            </section>
            <section id="control">
              <h2>Tus opciones</h2>
              <p>
                Los usuarios pueden actualizar determinados datos desde su cuenta. Para
                consultas sobre acceso, corrección o eliminación de información,
                comunícate con la empresa que registró tus datos o utiliza los canales de
                atención que figuren en tu cuenta. La empresa debe revisar los datos que
                conserva y las obligaciones aplicables a su actividad.
              </p>
            </section>
            <p className="tg-document-note">
              Esta página debe completarse con la identificación y el contacto de la
              entidad responsable antes de publicarla como política definitiva.
            </p>
          </article>
        </div>
      </main>
      <Footer />
    </div>
  );
}
