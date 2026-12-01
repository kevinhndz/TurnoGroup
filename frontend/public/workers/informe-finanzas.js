self.onmessage = async ({ data }) => {
  try {
    const url = new URL(data.ruta, self.location.origin);
    const fechaValida = /^\d{4}-\d{2}-\d{2}$/;
    if (
      url.origin !== self.location.origin ||
      url.pathname !== '/api/backend/finanzas/informe.pdf' ||
      !fechaValida.test(url.searchParams.get('desde') || '') ||
      !fechaValida.test(url.searchParams.get('hasta') || '') ||
      !['true', 'false'].includes(url.searchParams.get('solo_sucursal'))
    )
      throw new Error('Periodo del informe no válido.');

    const respuesta = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
    if (!respuesta.ok) {
      const fallo = await respuesta.json().catch(() => ({}));
      throw new Error(
        typeof fallo.detail === 'string'
          ? fallo.detail
          : 'No se pudo preparar el informe.',
      );
    }
    const archivo = await respuesta.arrayBuffer();
    self.postMessage({ archivo }, [archivo]);
  } catch (error) {
    self.postMessage({ error: error.message || 'No se pudo preparar el informe.' });
  }
};
