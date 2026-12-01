const preguntas = [
  {
    pregunta: '¿Qué puedo organizar con Turno Group?',
    respuesta:
      'Pedidos, productos, disponibilidad por sucursal, personal y, si lo habilitas, mesas, reservas y finanzas.',
  },
  {
    pregunta: '¿Puedo trabajar con varias sucursales?',
    respuesta:
      'Sí. Cada local conserva sus pedidos y su disponibilidad de productos. El gerente puede consultar los locales de su empresa.',
  },
  {
    pregunta: '¿Cómo se cobra la suscripción?',
    respuesta:
      'La página de precios muestra el plan base por sucursal y el módulo opcional de finanzas por empresa. Revisa el importe vigente antes de contratar.',
  },
  {
    pregunta: '¿Puedo invitar a mi equipo?',
    respuesta:
      'Sí. El gerente puede invitar empleados, asignarles sucursales y administrar sus funciones.',
  },
  {
    pregunta: '¿Puedo importar mi menú?',
    respuesta:
      'Puedes importar productos desde archivos compatibles o preparar una propuesta con IA. Revisa siempre nombres, categorías y precios antes de confirmar.',
  },
  {
    pregunta: '¿Qué ocurre con mis datos si dejo de usar el servicio?',
    respuesta:
      'Consulta la Política de privacidad y las opciones de tu cuenta para conocer cómo se gestionan tus datos. Antes de cancelar, descarga los informes que necesites.',
  },
];

export default function PreguntasFrecuentes({ embedded = false }) {
  return (
    <section className="tg-faq container" aria-labelledby="tg-faq-title">
      <div className="tg-faq-intro">
        <span className="pill">Ayuda para empezar</span>
        {embedded ? (
          <h2 id="tg-faq-title">Preguntas frecuentes</h2>
        ) : (
          <h1 id="tg-faq-title">Preguntas frecuentes</h1>
        )}
        <p>Respuestas claras para preparar tu restaurante o cafetería.</p>
      </div>
      <div className="tg-faq-grid">
        <aside className="tg-faq-card">
          <span className="eyebrow">Turno Group</span>
          <h2>Todo en orden, desde el primer pedido.</h2>
          <p>Consulta las funciones, los precios y las condiciones antes de empezar.</p>
          <a href="/#precios" className="button button-primary">
            Ver precios
          </a>
        </aside>
        <div className="tg-faq-list">
          <h2>Lo que más nos preguntan</h2>
          {preguntas.map(({ pregunta, respuesta }, indice) => (
            <details key={pregunta} className="tg-faq-item" open={indice === 0}>
              <summary>
                <span>{pregunta}</span>
                <span aria-hidden="true" className="tg-faq-plus" />
              </summary>
              <p>{respuesta}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
