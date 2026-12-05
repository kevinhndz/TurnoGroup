'use client';

import Link from 'next/link';
import { accesoRuta, puede } from '../../lib/capacidades';
import Conexion from './Conexion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccesoPrivado, usarSesion } from './Sesion';
import { useDatos } from './Datos';
import { Campo, Mensaje, Modal, Vacio } from './Controles';
import { api, dinero } from '../../lib/api';
import Icon from '../Icon';
import SelectorMesas from './SelectorMesas';
import CatalogoVisual from '../catalogo/CatalogoVisual';
import DetalleProducto from '../catalogo/DetalleProducto';
import MostradorPedido from '../catalogo/MostradorPedido';
import RegistroPedido from '../catalogo/RegistroPedido';
import ReciboPedido from '../catalogo/ReciboPedido';
import { fotoNoDisponible, fotoProducto } from '../catalogo/productos';

function mensajeErrorPedido(fallo) {
  const primerError = fallo.errores?.[0];
  if (!primerError) return fallo.message;
  const campo = primerError.campo?.replace(/^body\./, '').replaceAll('_', ' ');
  return `${campo ? `${campo}: ` : ''}${primerError.mensaje || fallo.message}`;
}

export default function PedidoNuevo({
  editar = null,
  incrustado = false,
  alCerrar,
  alOcupado,
}) {
  const { sesion } = usarSesion();
  return (
    <AccesoPrivado>
      {sesion && !accesoRuta(sesion, '/nuevo-pedido') ? (
        <Vacio titulo="No tienes permiso para registrar ventas en este local" />
      ) : (
        sesion && (
          <Contenido
            key={`${sesion.id_empresa}:${sesion.id_sucursal}:${editar}`}
            editar={editar}
            incrustado={incrustado}
            alCerrar={alCerrar}
            alOcupado={alOcupado}
          />
        )
      )}
    </AccesoPrivado>
  );
}

function Contenido({ editar, incrustado, alCerrar, alOcupado }) {
  const { sesion, mesasHabilitadas } = usarSesion();
  const [visitaEnlace, setVisitaEnlace] = useState(null);
  useEffect(() => {
    if (editar) return;
    const q = new URLSearchParams(window.location.search);
    if (
      /^[1-9]\d*$/.test(q.get('mesa') || '') &&
      /^[1-9]\d*$/.test(q.get('visita') || '')
    ) {
      setVisitaEnlace({ mesa: Number(q.get('mesa')), visita: Number(q.get('visita')) });
      setModoRapido(false);
    }
  }, [editar]);
  const [modoRapido, setModoRapido] = useState(!!sesion.venta_rapida && !editar);
  const [paso, setPaso] = useState(incrustado ? 'revision' : 'catalogo');
  const [categoria, setCategoria] = useState('todas');
  const [vistaCatalogo, setVistaCatalogo] = useState('cuadricula');
  const [detalleProductoId, setDetalleProductoId] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [efectivoRecibido, setEfectivoRecibido] = useState('');
  const [carrito, setCarrito] = useState([]);
  const [listo, setListo] = useState(false);
  const [nota, setNota] = useState(null);
  const [confirmarCancelacion, setConfirmarCancelacion] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    alOcupado?.(enviando);
    return () => alOcupado?.(false);
  }, [enviando, alOcupado]);
  const [verificandoOperacion, setVerificandoOperacion] = useState(false);
  const [cotizacion, setCotizacion] = useState(null);
  const [calculando, setCalculando] = useState(false);
  const [creado, setCreado] = useState(null);
  const [productosRegistro, setProductosRegistro] = useState([]);
  const [animacionLista, setAnimacionLista] = useState(false);
  const terminarAnimacion = useCallback(() => setAnimacionLista(true), []);
  useEffect(() => {
    if (paso === 'registrando' && creado && animacionLista) {
      setPaso('confirmado');
      setEnviando(false);
    }
  }, [paso, creado, animacionLista]);
  const [seleccion, setSeleccion] = useState({
    id_tipo_servicio: '',
    id_metodo_pago: '',
    id_mesa: '',
    id_descuento: '',
    cliente: '',
    telefono: '',
    correo_cliente: '',
    direccion: '',
    nota: '',
    cobrado: false,
  });
  const claveOperacion = useRef(null);
  const restaurado = useRef(false);
  const claveCarrito = `turno-pedido:${sesion.usuario.id}:${sesion.id_empresa}:${sesion.id_sucursal}:${editar || 'nuevo'}`;
  const datos = useDatos(async () => {
    if (!sesion.id_sucursal || sesion.usuario.rol_plataforma === 'Superadministrador')
      return null;
    const catalogo = await api('/pedidos/catalogo');
    return {
      ...catalogo,
      productos: catalogo.productos.map((producto) => ({
        ...producto,
        precioLocal: Math.round(Number(producto.precio_local) * 100),
      })),
    };
  }, [sesion.id_sucursal, mesasHabilitadas]);

  // Una foto nueva se refleja al volver al catalogo, sin duplicarla en cada vista.
  useEffect(() => {
    function refrescar() {
      if (document.visibilityState === 'visible') datos.recargar();
    }
    const canal =
      typeof BroadcastChannel === 'function'
        ? new BroadcastChannel('turno-catalogo')
        : null;
    if (canal) canal.onmessage = refrescar;
    window.addEventListener('focus', refrescar);
    window.addEventListener('turno-datos', refrescar);
    document.addEventListener('visibilitychange', refrescar);
    return () => {
      canal?.close();
      window.removeEventListener('focus', refrescar);
      window.removeEventListener('turno-datos', refrescar);
      document.removeEventListener('visibilitychange', refrescar);
    };
  }, [sesion.id_sucursal]);

  useEffect(() => {
    function sincronizar(event) {
      if (event.detail?.clave === claveCarrito && Array.isArray(event.detail.lineas)) {
        setCarrito(event.detail.lineas);
        setPaso('catalogo');
      }
    }
    window.addEventListener('turno-carrito', sincronizar);
    return () => window.removeEventListener('turno-carrito', sincronizar);
  }, [claveCarrito]);

  useEffect(() => {
    try {
      const guardado = JSON.parse(sessionStorage.getItem(claveCarrito) || '[]');
      const lineas = Array.isArray(guardado) ? guardado : guardado.lineas;
      if (Array.isArray(lineas)) {
        const validas = lineas
          .filter(
            (item) =>
              Number.isInteger(item.id_producto) &&
              Number.isInteger(item.cantidad) &&
              item.cantidad > 0 &&
              item.cantidad <= 99,
          )
          .map((item) => ({
            id_producto: item.id_producto,
            cantidad: item.cantidad,
            nota: typeof item.nota === 'string' ? item.nota.slice(0, 300) : null,
          }));
        setCarrito(validas);
        if (validas.length && !Array.isArray(guardado)) {
          restaurado.current = true;
          if (
            typeof guardado.claveOperacion === 'string' &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              guardado.claveOperacion,
            )
          )
            claveOperacion.current = guardado.claveOperacion;
          if (claveOperacion.current && !editar) {
            setVerificandoOperacion(true);
            api(`/pedidos/operaciones/${claveOperacion.current}`)
              .then((pedido) => {
                setError('');
                setCreado(pedido);
                setCarrito([]);
                setPaso('confirmado');
                try {
                  sessionStorage.removeItem(claveCarrito);
                  window.dispatchEvent(new Event('turno-carrito'));
                } catch {}
              })
              .catch((fallo) => {
                if (fallo.estado !== 404) setError(fallo.message);
              })
              .finally(() => setVerificandoOperacion(false));
          }

          if (guardado.seleccion) setSeleccion(guardado.seleccion);
          if (!editar && typeof guardado.ventaRapida === 'boolean' && sesion.venta_rapida)
            setModoRapido(guardado.ventaRapida);
          if (guardado.paso === 'revision') setPaso('revision');
        }
      }
    } catch {}
    setListo(true);
  }, [claveCarrito]);
  useEffect(() => {
    if (listo)
      try {
        if (carrito.length)
          sessionStorage.setItem(
            claveCarrito,
            JSON.stringify({
              claveOperacion: claveOperacion.current,
              lineas: carrito,
              seleccion,
              ventaRapida: modoRapido,
              paso: paso === 'revision' ? 'revision' : 'catalogo',
              actualizado: Date.now(),
            }),
          );
        else {
          sessionStorage.removeItem(claveCarrito);
          claveOperacion.current = null;
        }
        window.dispatchEvent(new Event('turno-carrito'));
      } catch {}
  }, [carrito, seleccion, paso, listo, claveCarrito, modoRapido]);
  useEffect(() => {
    if (datos.datos)
      setSeleccion((anterior) => ({
        ...anterior,
        ...(visitaEnlace ? { id_mesa: String(visitaEnlace.mesa) } : {}),
        id_tipo_servicio:
          anterior.id_tipo_servicio ||
          datos.datos.servicios.find((item) =>
            visitaEnlace
              ? item.clave_concepto === 'comer_aqui'
              : !modoRapido || item.clave_concepto !== 'domicilio',
          )?.id_tipo_servicio ||
          '',
        id_metodo_pago:
          anterior.id_metodo_pago || datos.datos.pagos[0]?.id_metodo_pago || '',
      }));
  }, [datos.datos, visitaEnlace]);

  useEffect(() => {
    if (!editar || restaurado.current) return;
    let vigente = true;
    api(`/pedidos/${editar}`)
      .then((pedido) => {
        if (!vigente) return;
        if (pedido.estado !== 'Abierto' || pedido.fecha_pago || pedido.fecha_entrega) {
          setError('Este pedido ya no se puede editar.');
          return;
        }
        setModoRapido(!!pedido.venta_rapida);
        setCarrito(
          pedido.detalles.map(({ id_producto, cantidad, nota }) => ({
            id_producto,
            cantidad,
            nota,
          })),
        );
        setSeleccion({
          id_tipo_servicio: pedido.id_tipo_servicio,
          id_metodo_pago: pedido.id_metodo_pago,
          id_mesa: pedido.id_mesa || 'mostrador',
          id_descuento: pedido.id_descuento || '',
          cliente: pedido.cliente || '',
          telefono: pedido.telefono || '',
          correo_cliente: pedido.correo_cliente || '',
          direccion: pedido.direccion || '',
          nota: pedido.nota || '',
          cobrado: false,
        });
      })
      .catch((fallo) => setError(fallo.message));
    return () => {
      vigente = false;
    };
  }, [editar]);

  const cuerpo = {
    venta_rapida: modoRapido,
    ...(visitaEnlace ? { id_ocupacion: visitaEnlace.visita } : {}),
    id_tipo_servicio: Number(seleccion.id_tipo_servicio),
    id_metodo_pago: Number(seleccion.id_metodo_pago),
    id_mesa: visitaEnlace
      ? visitaEnlace.mesa
      : seleccion.id_mesa && seleccion.id_mesa !== 'mostrador'
        ? Number(seleccion.id_mesa)
        : null,
    id_descuento: seleccion.id_descuento ? Number(seleccion.id_descuento) : null,
    cliente: seleccion.cliente || null,
    telefono: seleccion.telefono || null,
    correo_cliente: seleccion.correo_cliente || null,
    direccion: seleccion.direccion || null,
    nota: seleccion.nota || null,
    detalles: carrito,
  };
  const firma = JSON.stringify(cuerpo);
  useEffect(() => {
    if (paso !== 'revision' || !carrito.length || verificandoOperacion) return;
    const cancelar = new AbortController();
    setCotizacion(null);
    setCalculando(true);
    const temporizador = setTimeout(() => {
      api(`/pedidos/cotizar${editar ? `?id_pedido=${editar}` : ''}`, {
        method: 'POST',
        body: JSON.parse(firma),
        signal: cancelar.signal,
      })
        .then((resultado) => {
          setCotizacion(resultado);
          setError('');
        })
        .catch((fallo) => {
          if (fallo.name !== 'AbortError') setError(mensajeErrorPedido(fallo));
        })
        .finally(() => {
          if (!cancelar.signal.aborted) setCalculando(false);
        });
    }, 250);
    return () => {
      clearTimeout(temporizador);
      cancelar.abort();
    };
  }, [firma, paso, carrito.length, verificandoOperacion]);

  if (sesion.usuario.rol_plataforma === 'Superadministrador')
    return (
      <Vacio titulo="La plataforma no opera pedidos de clientes">
        <Link href="/panel">Volver al panel</Link>
      </Vacio>
    );
  if (!sesion.id_sucursal)
    return (
      <Vacio titulo="Selecciona una sucursal en el panel">
        <Link href="/panel">Volver al panel</Link>
      </Vacio>
    );
  if (datos.cargando)
    return (
      <div className="tg-loading" role="status">
        Abriendo catálogo…
      </div>
    );
  if (datos.error)
    return (
      <main className="tg-loading">
        <Mensaje error={datos.error} />
        <button className="tg-button tg-secondary" onClick={datos.recargar}>
          Volver a intentar
        </button>
      </main>
    );
  const d = datos.datos;
  const moneda = d.empresa.codigo_moneda;
  const lineas = carrito.map((item) => ({
    ...item,
    producto: d.productos.find((producto) => producto.id === item.id_producto),
  }));
  const subtotal = lineas.reduce(
    (total, item) => total + (item.producto?.precioLocal || 0) * item.cantidad,
    0,
  );
  const visibles = d.productos.filter(
    (item) =>
      (categoria === 'todas' || item.id_categoria === Number(categoria)) &&
      item.nombre.toLocaleLowerCase('es').includes(busqueda.toLocaleLowerCase('es')),
  );
  const servicio = d.servicios.find(
    (item) => item.id_tipo_servicio === Number(seleccion.id_tipo_servicio),
  );

  function agregar(producto) {
    setCarrito((anterior) => {
      const existe = anterior.find((item) => item.id_producto === producto.id);
      return existe
        ? anterior.map((item) =>
            item.id_producto === producto.id
              ? { ...item, cantidad: Math.min(99, item.cantidad + 1) }
              : item,
          )
        : [...anterior, { id_producto: producto.id, cantidad: 1, nota: null }];
    });
  }
  function cantidad(id, numero) {
    setCarrito((anterior) =>
      numero <= 0
        ? anterior.filter((item) => item.id_producto !== id)
        : anterior.map((item) =>
            item.id_producto === id ? { ...item, cantidad: Math.min(99, numero) } : item,
          ),
    );
  }
  function cambiar(campo, valor) {
    setSeleccion((anterior) => ({
      ...anterior,
      [campo]: valor,
      ...(campo === 'id_tipo_servicio' ? { id_mesa: '' } : {}),
    }));
  }
  async function registrar(event) {
    event.preventDefault();
    if (!cotizacion || calculando || enviando || verificandoOperacion) return;
    if (!carrito.length) {
      setError('Agrega al menos un producto al pedido.');
      return;
    }
    const cobrado = editar
      ? seleccion.cobrado
      : event.nativeEvent.submitter?.value === 'cobrar';
    if (
      cobrado &&
      d.pagos.find((item) => item.id_metodo_pago === Number(seleccion.id_metodo_pago))
        ?.clave_concepto === 'efectivo' &&
      efectivoRecibido !== '' &&
      Number(efectivoRecibido) < Number(cotizacion.total)
    ) {
      setError('El efectivo recibido es menor que el total del pedido.');
      return;
    }
    if (
      servicio?.clave_concepto === 'comer_aqui' &&
      servicio.mesas_habilitadas &&
      !modoRapido &&
      !seleccion.id_mesa
    ) {
      setError('Selecciona una mesa o atención en mostrador.');
      return;
    }
    setEnviando(true);
    setCreado(null);
    setAnimacionLista(modoRapido);
    setProductosRegistro(lineas.map((item) => item.producto).filter(Boolean));
    setPaso('registrando');
    setError('');
    try {
      if (!editar && claveOperacion.current) {
        try {
          const recuperado = await api(`/pedidos/operaciones/${claveOperacion.current}`);
          setCreado(recuperado);
          setCarrito([]);
          setPaso('confirmado');
          setEnviando(false);
          return;
        } catch (fallo) {
          if (fallo.estado !== 404) throw fallo;
        }
      }
      claveOperacion.current ||= crypto.randomUUID();
      try {
        sessionStorage.setItem(
          claveCarrito,
          JSON.stringify({
            lineas: carrito,
            seleccion: { ...seleccion, cobrado },
            ventaRapida: modoRapido,
            paso,
            claveOperacion: claveOperacion.current,
            actualizado: Date.now(),
          }),
        );
      } catch {}
      const pedido = await api(editar ? `/pedidos/${editar}` : '/pedidos/', {
        method: editar ? 'PATCH' : 'POST',
        body: editar
          ? cuerpo
          : {
              ...cuerpo,
              clave_operacion: claveOperacion.current,
              cobrado,
              total_esperado: Number(cotizacion.total).toFixed(2),
            },
      });
      try {
        sessionStorage.removeItem(claveCarrito);
        window.dispatchEvent(new Event('turno-carrito'));
      } catch {}
      setCreado(pedido);
      setCarrito([]);
    } catch (fallo) {
      setError(mensajeErrorPedido(fallo));
      setPaso('revision');
      setEnviando(false);
    }
  }

  const productoDetalle = d.productos.find(
    (producto) => producto.id === detalleProductoId,
  );
  const Contenedor = incrustado ? 'div' : 'main';
  return (
    <div
      className={`tg-wizard tg-orders ${modoRapido ? 'tg-quick-sale' : ''} ${incrustado ? 'tg-inline-checkout' : ''}`}
    >
      {productoDetalle && (
        <DetalleProducto
          key={productoDetalle.id}
          producto={productoDetalle}
          moneda={moneda}
          agregar={agregar}
          cerrar={() => setDetalleProductoId(null)}
        />
      )}
      <Conexion />
      <header className="tg-order-header">
        {incrustado ? (
          <button
            className="tg-link-button"
            type="button"
            disabled={enviando}
            onClick={alCerrar}
          >
            ← Volver al carrito
          </button>
        ) : (
          <Link href="/panel">← Volver al panel</Link>
        )}
        <h2>
          {paso === 'revision'
            ? 'Revisar pedido'
            : paso === 'confirmado'
              ? 'Pedido registrado'
              : editar
                ? 'Editar pedido'
                : 'Nuevo pedido'}
        </h2>
        <span className="tg-badge">{d.sucursal.nombre}</span>
        <span className="tg-order-attendant">Atendido por: {sesion.usuario.nombre}</span>
      </header>
      {sesion.venta_rapida && !editar && paso !== 'confirmado' && (
        <div className="tg-card tg-choice-grid" role="group" aria-label="Tipo de venta">
          <button
            className="tg-button tg-secondary"
            type="button"
            aria-pressed={modoRapido}
            disabled={enviando}
            onClick={() => {
              setModoRapido(true);
              cambiar('id_mesa', 'mostrador');
              const servicio = d.servicios.find(
                (item) => item.clave_concepto !== 'domicilio',
              );
              cambiar('id_tipo_servicio', servicio?.id_tipo_servicio || '');
            }}
          >
            Venta rápida
          </button>
          <button
            className="tg-button tg-secondary"
            type="button"
            aria-pressed={!modoRapido}
            disabled={enviando}
            onClick={() => setModoRapido(false)}
          >
            Pedido con atención
          </button>
        </div>
      )}
      <Contenedor id={incrustado ? undefined : 'contenido'} className="tg-order-main">
        <Mensaje error={error} />
        {paso === 'catalogo' && (
          <>
            <div className="tg-order-layout">
              <nav className="tg-order-categories" aria-label="Categorías">
                <button
                  aria-pressed={categoria === 'todas'}
                  onClick={() => setCategoria('todas')}
                >
                  Todas las categorías
                </button>
                {d.categorias
                  .filter((item) => item.activo)
                  .map((item) => (
                    <button
                      key={item.id}
                      aria-pressed={categoria === String(item.id)}
                      onClick={() => setCategoria(String(item.id))}
                    >
                      {item.nombre}
                    </button>
                  ))}
              </nav>
              <section className="tg-catalog-main">
                <label className="tg-search tg-order-search">
                  <span>Buscar producto</span>
                  <input
                    type="search"
                    placeholder="Buscar producto por nombre…"
                    value={busqueda}
                    onChange={(event) => setBusqueda(event.target.value)}
                  />
                </label>
                <div className="tg-section-heading">
                  <h2>Catálogo de productos</h2>
                  <small>{visibles.length} productos</small>
                </div>
                <div
                  className="tg-catalog-views"
                  role="group"
                  aria-label="Vista del catálogo"
                >
                  {[
                    ['cuadricula', 'Catálogo'],
                    ['explorar', 'Vista animada'],
                  ].map(([valor, texto]) => (
                    <button
                      key={valor}
                      type="button"
                      aria-pressed={vistaCatalogo === valor}
                      onClick={() => setVistaCatalogo(valor)}
                    >
                      {texto}
                    </button>
                  ))}
                </div>
                {!visibles.length ? (
                  <Vacio
                    titulo="No hay productos disponibles"
                    detalle="El gerente debe asignar productos activos a esta sucursal."
                  />
                ) : vistaCatalogo !== 'cuadricula' ? (
                  <CatalogoVisual
                    key={`${vistaCatalogo}:${categoria}:${busqueda}`}
                    productos={visibles}
                    moneda={moneda}
                    agregar={agregar}
                  />
                ) : (
                  <div className="tg-product-grid">
                    {visibles.map((producto) => (
                      <article className="tg-product" key={producto.id}>
                        <div className="tg-product-visual">
                          {producto.ruta_imagen ? (
                            <img
                              src={fotoProducto(producto)}
                              alt={producto.nombre}
                              width={400}
                              height={260}
                              loading="lazy"
                              onError={fotoNoDisponible}
                            />
                          ) : (
                            <Icon name="product" size={46} />
                          )}
                        </div>
                        <div className="tg-product-body">
                          <h3>{producto.nombre}</h3>
                          <p>{producto.descripcion || 'Sin descripción.'}</p>
                          <button
                            type="button"
                            className="tg-link-button tg-product-detail-link"
                            onClick={() => setDetalleProductoId(producto.id)}
                          >
                            Ver detalle
                          </button>
                          <footer>
                            <strong>{dinero(producto.precioLocal / 100, moneda)}</strong>
                            {lineas.find((item) => item.id_producto === producto.id) ? (
                              <div className="tg-quantity tg-catalog-quantity">
                                <button
                                  type="button"
                                  aria-label={`Restar ${producto.nombre}`}
                                  onClick={() =>
                                    cantidad(
                                      producto.id,
                                      (lineas.find(
                                        (item) => item.id_producto === producto.id,
                                      )?.cantidad || 0) - 1,
                                    )
                                  }
                                >
                                  −
                                </button>
                                <span>
                                  {
                                    lineas.find(
                                      (item) => item.id_producto === producto.id,
                                    )?.cantidad
                                  }
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Añadir ${producto.nombre}`}
                                  disabled={
                                    lineas.find(
                                      (item) => item.id_producto === producto.id,
                                    )?.cantidad >= 99
                                  }
                                  onClick={() => agregar(producto)}
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <button
                                className="tg-button tg-secondary"
                                onClick={() => agregar(producto)}
                              >
                                <Icon name="plus" size={15} /> Agregar
                              </button>
                            )}
                          </footer>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
              <MostradorPedido
                lineas={lineas}
                moneda={moneda}
                subtotal={subtotal}
                cantidad={cantidad}
                anotar={setNota}
                continuar={() => {
                  setError('');
                  setPaso('revision');
                }}
                cancelar={() => setConfirmarCancelacion(true)}
              />
            </div>
          </>
        )}
        {paso === 'revision' && (
          <form onSubmit={registrar} className="tg-checkout">
            <div className="tg-step-stack">
              <section className="tg-card">
                <div className="tg-checkout-section-title">
                  <h2>{modoRapido ? 'Venta de mostrador' : '1. Tipo de servicio'}</h2>
                  <span>Paso 1 de 2</span>
                </div>
                <div className="tg-choice-grid">
                  {d.servicios
                    .filter((item) => !modoRapido || item.clave_concepto !== 'domicilio')
                    .map((item) => (
                      <button
                        type="button"
                        className={
                          Number(seleccion.id_tipo_servicio) === item.id_tipo_servicio
                            ? 'is-selected'
                            : ''
                        }
                        key={item.id_tipo_servicio}
                        onClick={() => cambiar('id_tipo_servicio', item.id_tipo_servicio)}
                      >
                        {item.nombre_visible}
                      </button>
                    ))}
                </div>
                {!d.servicios.length && (
                  <p>El gerente debe habilitar un servicio en esta sucursal.</p>
                )}
                {!modoRapido &&
                  servicio?.clave_concepto === 'comer_aqui' &&
                  servicio.mesas_habilitadas && (
                    <SelectorMesas
                      valor={seleccion.id_mesa}
                      cambiar={(valor) => cambiar('id_mesa', valor)}
                      editar={editar}
                      visita={visitaEnlace?.visita}
                    />
                  )}
                <details open={!modoRapido}>
                  <summary>
                    {modoRapido
                      ? 'Datos opcionales del cliente y notas'
                      : 'Datos del cliente'}
                  </summary>
                  <div className="tg-form-grid">
                    <Campo
                      label={
                        modoRapido
                          ? 'Nombre del cliente (opcional)'
                          : 'Nombre del cliente (requerido)'
                      }
                    >
                      <input
                        maxLength={100}
                        value={seleccion.cliente}
                        required={!modoRapido}
                        pattern=".*\S.*"
                        onChange={(event) => cambiar('cliente', event.target.value)}
                      />
                    </Campo>
                    <Campo
                      label={
                        modoRapido
                          ? 'Teléfono de contacto (opcional)'
                          : 'Teléfono de contacto (requerido)'
                      }
                    >
                      <input
                        maxLength={30}
                        type="tel"
                        required={!modoRapido}
                        pattern=".*\S.*"
                        value={seleccion.telefono}
                        onChange={(event) => cambiar('telefono', event.target.value)}
                      />
                    </Campo>
                  </div>
                  <Campo label="Correo para encuesta (opcional)">
                    <input
                      type="email"
                      maxLength={255}
                      autoComplete="email"
                      value={seleccion.correo_cliente}
                      onChange={(event) => cambiar('correo_cliente', event.target.value)}
                    />
                  </Campo>
                  <p className="tg-muted">
                    Si lo indicas, enviaremos una encuesta de experiencia después de
                    registrar el pago.
                  </p>
                  {servicio?.clave_concepto === 'domicilio' && (
                    <Campo label="Dirección o referencia">
                      <textarea
                        maxLength={500}
                        required
                        value={seleccion.direccion}
                        onChange={(event) => cambiar('direccion', event.target.value)}
                      />
                    </Campo>
                  )}
                  <Campo label="Nota de preparación (opcional)">
                    <textarea
                      maxLength={1000}
                      value={seleccion.nota}
                      onChange={(event) => cambiar('nota', event.target.value)}
                    />
                  </Campo>
                </details>
              </section>
              <section className="tg-card">
                <div className="tg-checkout-section-title">
                  <h2>Método de pago</h2>
                  <span>Paso 2 de 2</span>
                </div>
                <div className="tg-choice-grid tg-payment-options">
                  {d.pagos.map((item) => (
                    <button
                      type="button"
                      className={`tg-payment-option tg-payment-${item.clave_concepto} ${Number(seleccion.id_metodo_pago) === item.id_metodo_pago ? 'is-selected' : ''}`}
                      aria-pressed={
                        Number(seleccion.id_metodo_pago) === item.id_metodo_pago
                      }
                      key={item.id_metodo_pago}
                      onClick={() => cambiar('id_metodo_pago', item.id_metodo_pago)}
                    >
                      <span className="tg-payment-art" aria-hidden="true">
                        <Icon
                          name={
                            item.clave_concepto === 'tarjeta'
                              ? 'card'
                              : item.clave_concepto === 'transferencia'
                                ? 'transfer'
                                : 'money'
                          }
                          size={22}
                        />
                      </span>
                      <strong>{item.nombre_visible}</strong>
                      <small>
                        {Number(seleccion.id_metodo_pago) === item.id_metodo_pago
                          ? 'Seleccionado'
                          : 'Seleccionar'}
                      </small>
                    </button>
                  ))}
                </div>
                {d.pagos.find(
                  (item) => item.id_metodo_pago === Number(seleccion.id_metodo_pago),
                )?.clave_concepto === 'efectivo' && (
                  <div className="tg-change-card">
                    <div className="tg-change-heading">
                      <strong>Cálculo rápido de cambio</strong>
                      <div>
                        {[
                          ...(cotizacion ? [Number(cotizacion.total)] : []),
                          ...(moneda === 'HNL' ? [150, 200, 500] : [20, 50, 100]),
                        ].map((valor, indice) => (
                          <button
                            type="button"
                            key={`${valor}-${indice}`}
                            onClick={() => setEfectivoRecibido(String(valor))}
                          >
                            {indice === 0 ? 'Exacto' : dinero(valor, moneda)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="tg-change-fields">
                      <Campo label={`Efectivo recibido (${moneda})`}>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          value={efectivoRecibido}
                          onChange={(event) => setEfectivoRecibido(event.target.value)}
                        />
                      </Campo>
                      <output>
                        Cambio a entregar{' '}
                        <strong>
                          {cotizacion
                            ? dinero(
                                Math.max(
                                  0,
                                  Number(efectivoRecibido || 0) -
                                    Number(cotizacion.total),
                                ),
                                moneda,
                              )
                            : '—'}
                        </strong>
                      </output>
                    </div>
                  </div>
                )}
                {d.pagos.find(
                  (item) => item.id_metodo_pago === Number(seleccion.id_metodo_pago),
                )?.clave_concepto === 'tarjeta' && (
                  <p className="tg-muted">
                    Procesa el cobro en la terminal POS y luego confirma el pedido.
                  </p>
                )}
                {editar && puede(sesion, 'cobrar') && (
                  <label className="tg-check">
                    <input
                      type="checkbox"
                      checked={seleccion.cobrado}
                      onChange={(event) => cambiar('cobrado', event.target.checked)}
                    />{' '}
                    Registrar que ya se recibió el pago
                  </label>
                )}
              </section>
            </div>
            <aside className="tg-card tg-checkout-summary">
              <h2>Resumen del pedido</h2>
              <span className="tg-badge">
                {lineas.reduce((total, item) => total + item.cantidad, 0)} artículos
              </span>
              <div className="tg-review-lines">
                {lineas.map((item) => (
                  <div key={item.id_producto}>
                    <span>
                      <strong>{item.producto?.nombre}</strong>
                      <small>
                        {dinero((item.producto?.precioLocal || 0) / 100, moneda)} c/u
                      </small>
                      <small>{item.nota}</small>
                    </span>
                    <div className="tg-quantity">
                      <button
                        type="button"
                        aria-label={`Restar ${item.producto?.nombre}`}
                        onClick={() => cantidad(item.id_producto, item.cantidad - 1)}
                      >
                        −
                      </button>
                      <span>{item.cantidad}</span>
                      <button
                        type="button"
                        disabled={item.cantidad >= 99}
                        aria-label={`Añadir ${item.producto?.nombre}`}
                        onClick={() => cantidad(item.id_producto, item.cantidad + 1)}
                      >
                        +
                      </button>
                    </div>
                    <strong>
                      {dinero(
                        ((item.producto?.precioLocal || 0) * item.cantidad) / 100,
                        moneda,
                      )}
                    </strong>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="tg-link-button"
                disabled={enviando}
                onClick={() => (incrustado ? alCerrar?.() : setPaso('catalogo'))}
              >
                + Agregar más productos
              </button>
              <Campo label="Descuento">
                <select
                  value={seleccion.id_descuento}
                  onChange={(event) => cambiar('id_descuento', event.target.value)}
                >
                  <option value="">Sin descuento</option>
                  {d.descuentos.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre} ·{' '}
                      {item.tipo_descuento === 'Porcentaje'
                        ? `${item.valor}%`
                        : dinero(item.valor, moneda)}
                    </option>
                  ))}
                </select>
              </Campo>
              {calculando ? (
                <p role="status">Calculando total…</p>
              ) : (
                cotizacion && (
                  <>
                    <div className="tg-subtotal">
                      <span>Subtotal</span>
                      <strong>{dinero(cotizacion.subtotal, moneda)}</strong>
                    </div>
                    <div className="tg-subtotal">
                      <span>Descuento</span>
                      <span>− {dinero(cotizacion.descuento, moneda)}</span>
                    </div>
                    <div className="tg-subtotal">
                      <span>
                        Impuesto {cotizacion.impuesto_incluido ? 'incluido' : ''}
                      </span>
                      <span>{dinero(cotizacion.impuesto, moneda)}</span>
                    </div>
                    <div className="tg-subtotal">
                      <span>Total · {moneda}</span>
                      <strong>{dinero(cotizacion.total, moneda)}</strong>
                    </div>
                  </>
                )
              )}
              <Mensaje error={error} />
              {editar ? (
                <button
                  className="tg-button tg-primary tg-wide"
                  disabled={enviando || calculando || verificandoOperacion || !cotizacion}
                >
                  Guardar cambios
                </button>
              ) : (
                <div className="tg-checkout-actions">
                  <button
                    className="tg-button tg-secondary tg-wide"
                    type="submit"
                    value="pendiente"
                    disabled={
                      enviando ||
                      calculando ||
                      verificandoOperacion ||
                      !cotizacion ||
                      !carrito.length
                    }
                  >
                    Guardar como pendiente
                  </button>
                  <button
                    className="tg-button tg-primary tg-wide"
                    type="submit"
                    value="cobrar"
                    hidden={!puede(sesion, 'cobrar')}
                    disabled={
                      enviando ||
                      calculando ||
                      verificandoOperacion ||
                      !cotizacion ||
                      !carrito.length
                    }
                  >
                    {enviando
                      ? 'Guardando…'
                      : cotizacion
                        ? `Cobrar ${dinero(cotizacion.total, moneda)}`
                        : 'Cobrar'}
                  </button>
                </div>
              )}
            </aside>
          </form>
        )}
        {paso === 'registrando' && !modoRapido && (
          <RegistroPedido
            productos={productosRegistro}
            moneda={moneda}
            terminar={terminarAnimacion}
          />
        )}
        {paso === 'registrando' && modoRapido && <p role="status">Registrando venta…</p>}
        {paso === 'confirmado' && creado && (
          <ReciboPedido
            pedido={creado}
            productos={d.productos}
            sucursal={d.sucursal.nombre}
            pagos={d.pagos}
            servicios={d.servicios}
          >
            <div className="tg-form-actions">
              <Link
                className="tg-button tg-primary"
                href={`/panel/pedidos?pedido=${creado.id}`}
              >
                Ver pedido
              </Link>
              {!incrustado && (
                <Link
                  className="tg-button tg-secondary"
                  href="/nuevo-pedido"
                  onClick={() => {
                    claveOperacion.current = null;
                    setPaso('catalogo');
                    setCreado(null);
                    setCotizacion(null);
                  }}
                >
                  Nuevo pedido
                </Link>
              )}
              {incrustado ? (
                <button className="tg-button tg-secondary" onClick={alCerrar}>
                  Cerrar y seguir en el panel
                </button>
              ) : (
                <Link className="tg-button tg-secondary" href="/panel">
                  Volver al panel
                </Link>
              )}
            </div>
          </ReciboPedido>
        )}
        {confirmarCancelacion && (
          <Modal titulo="Cancelar carrito" cerrar={() => setConfirmarCancelacion(false)}>
            <p>Se quitarán todos los productos de este pedido. ¿Quieres continuar?</p>
            <div className="tg-cancel-actions">
              <button
                type="button"
                className="tg-button tg-secondary"
                onClick={() => setConfirmarCancelacion(false)}
              >
                Seguir con el pedido
              </button>
              <button
                type="button"
                className="tg-button tg-primary"
                onClick={() => {
                  setCarrito([]);
                  setConfirmarCancelacion(false);
                }}
              >
                Sí, vaciar carrito
              </button>
            </div>
          </Modal>
        )}
        {nota && (
          <Modal titulo="Nota de producto" cerrar={() => setNota(null)}>
            <form
              className="tg-form"
              onSubmit={(event) => {
                event.preventDefault();
                setCarrito(
                  carrito.map((item) =>
                    item.id_producto === nota.id_producto
                      ? { ...item, nota: nota.nota || null }
                      : item,
                  ),
                );
                setNota(null);
              }}
            >
              <Campo label="Nota libre para el producto">
                <textarea
                  maxLength={300}
                  rows={4}
                  value={nota.nota || ''}
                  onChange={(event) => setNota({ ...nota, nota: event.target.value })}
                />
              </Campo>
              <button className="tg-button tg-primary">Guardar nota</button>
            </form>
          </Modal>
        )}
      </Contenedor>
    </div>
  );
}
