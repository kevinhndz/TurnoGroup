'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';
import { usarSesion } from './Sesion';
import { Campo, Mensaje, Modal } from './Controles';
import { api } from '../../lib/api';
import Icon from '../Icon';
import GoogleAcceso from './GoogleAcceso';
import {
  cuentaNueva,
  inicioSesion,
  confirmacionCorreo,
  validarAcceso,
} from '../../lib/validaciones/acceso';

const textos = {
  login: [
    'Bienvenido de vuelta',
    'Inicia sesión en tu negocio',
    'Tu equipo, tu catálogo y tus sucursales en un mismo espacio.',
    'Entrar a mi negocio',
  ],
  registro: [
    'Tu siguiente turno empieza aquí',
    'Crea tu cuenta',
    'Completa tus datos y los ocho pasos. Tu cuenta se creará al confirmar la suscripción.',
    'Continuar a la configuración',
  ],
  recuperar: [
    'Recupera el acceso',
    '¿Olvidaste tu contraseña?',
    'Escribe tu correo y solicita un código para crear una nueva contraseña.',
    'Solicitar código',
  ],
  restablecer: [
    'Volvamos a empezar',
    'Elige una nueva contraseña',
    'Usa el código de tu correo. Cada código se puede utilizar una sola vez.',
    'Guardar contraseña',
  ],
};

export default function Acceso({
  modo = 'login',
  modal = false,
  cerrar,
  paginaCompleta = false,
}) {
  const router = useRouter();
  const { iniciar, iniciarGoogle, setRegistro } = usarSesion();
  const [visible, setVisible] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [terminado, setTerminado] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [reactivacion, setReactivacion] = useState(false);
  const [correoEnviado, setCorreoEnviado] = useState('');
  const [usarRespaldo, setUsarRespaldo] = useState(false);
  const [pedirSegundoFactor, setPedirSegundoFactor] = useState(false);
  const formulario = useRef(null);
  const confirmarReactivacion = useRef(false);
  useEffect(() => {
    setCodigo(new URLSearchParams(window.location.search).get('codigo') || '');
  }, []);
  const [ceja, titulo, detalle, boton] = textos[modo];

  function entrar(sesion) {
    const volver = new URLSearchParams(window.location.search).get('volver');
    const destino =
      volver &&
      /^\/(panel|configuracion-inicial|nuevo-pedido|invitacion)(\/|\?|$)/.test(volver)
        ? volver
        : null;
    router.replace(
      destino ||
        (sesion.id_empresa || sesion.usuario.rol_plataforma === 'Superadministrador'
          ? '/panel'
          : '/configuracion-inicial'),
    );
  }

  async function entrarConGoogle(credential) {
    setError('');
    setEnviando(true);
    try {
      entrar(await iniciarGoogle(credential));
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setEnviando(false);
    }
  }

  async function enviar(event) {
    event.preventDefault();
    const datos = new FormData(event.currentTarget);
    setError('');
    setAviso('');
    setEnviando(true);
    try {
      if (modo === 'recuperar') {
        await api('/recuperaciones-clave/solicitar', {
          method: 'POST',
          body: { correo: datos.get('correo') },
        });
        setAviso(
          'Si el correo está registrado, recibirás las instrucciones para recuperar el acceso.',
        );
        setTerminado(true);
      } else if (modo === 'restablecer') {
        const codigo =
          datos.get('codigo') ||
          new URLSearchParams(window.location.search).get('codigo');
        await api('/recuperaciones-clave/restablecer', {
          method: 'POST',
          body: { codigo, nueva_clave: datos.get('clave') },
        });
        setAviso('Tu contraseña quedó actualizada. Ya puedes iniciar sesión.');
        setTerminado(true);
      } else {
        if (modo === 'registro') {
          const cuenta = validarAcceso(cuentaNueva, {
            nombre: datos.get('nombre'),
            correo: datos.get('correo'),
            clave: datos.get('clave'),
          });
          const correo = cuenta.correo;
          if (correoEnviado !== correo) {
            await api('/usuarios/verificacion/solicitar', {
              method: 'POST',
              body: { correo },
            });
            setCorreoEnviado(correo);
            setAviso(
              'Revisa tu correo y copia el código recibido. Si ya tienes cuenta, inicia sesión.',
            );
            return;
          }
          const verificacion = await api('/usuarios/verificacion/confirmar', {
            method: 'POST',
            body: validarAcceso(confirmacionCorreo, {
              correo,
              codigo: datos.get('codigo_verificacion'),
            }),
          });
          setRegistro({
            comprobante_correo: verificacion.comprobante_correo,
            cuenta,
            negocio: null,
            sucursales: [],
            categorias: [],
            productos: [],
            descuentos: [],
            impuesto: null,
          });
          router.push('/configuracion-inicial');
          return;
        }
        const sesion = await iniciar(
          validarAcceso(inicioSesion, {
            correo: datos.get('correo'),
            clave: datos.get('clave'),
            reactivar: confirmarReactivacion.current,
            codigo_mfa: datos.get('codigo_mfa') || null,
            codigo_recuperacion_mfa: datos.get('codigo_recuperacion_mfa') || null,
          }),
        );
        entrar(sesion);
      }
    } catch (fallo) {
      if (modo === 'login' && fallo.message === 'Codigo de autenticador incorrecto') {
        setPedirSegundoFactor(true);
        setError('Ingresa el código de tu autenticador para continuar.');
      } else {
        setError(fallo.message);
      }
      if (fallo.codigo === 'CUENTA_DESACTIVADA') setReactivacion(true);
    } finally {
      setEnviando(false);
      confirmarReactivacion.current = false;
    }
  }

  return (
    <main
      id={modal && !paginaCompleta ? undefined : 'contenido'}
      className={`tg-auth${modal ? ' tg-auth-modal' : ''}${paginaCompleta ? ' tg-auth-stitch' : ''}`}
    >
      {reactivacion && (
        <Modal
          titulo="¿Quieres reactivar tu cuenta?"
          cerrar={() => setReactivacion(false)}
        >
          <p>
            Conservamos tus datos y la configuración de tu negocio. La renovación
            automática seguirá cancelada hasta que la actives en Plan y facturación.
          </p>
          <div className="tg-form-actions">
            <button
              className="tg-button tg-secondary"
              disabled={enviando}
              onClick={() => setReactivacion(false)}
            >
              Volver
            </button>
            <button
              className="tg-button tg-primary"
              disabled={enviando}
              onClick={() => {
                confirmarReactivacion.current = true;
                setReactivacion(false);
                formulario.current?.requestSubmit();
              }}
            >
              Sí, reactivar mi cuenta
            </button>
          </div>
        </Modal>
      )}
      {!modal && (
        <aside className="tg-auth-story">
          <Link href="/" className="tg-brand">
            Turno Group
            <span />
          </Link>
          <span className="tg-auth-eyebrow">
            GESTIÓN PRESENCIAL · RESTAURANTES Y CAFETERÍAS
          </span>
          <div className="tg-auth-quote">
            <span className="tg-tag">CADA DETALLE CUENTA</span>
            <h2>
              Más tiempo para
              <br />
              quienes se sientan
              <br />a tu mesa.
            </h2>
            <p>
              Un espacio para preparar tu negocio y acompañar la operación de cada local.
            </p>
          </div>
          <small>El orden detrás de un buen servicio.</small>
        </aside>
      )}
      <section className="tg-auth-form">
        {modal && (
          <button
            type="button"
            className="tg-auth-close"
            onClick={cerrar || (() => router.replace('/'))}
            aria-label="Cerrar acceso"
          >
            <Icon name="close" />
          </button>
        )}
        <div className="tg-auth-inner">
          <span className="tg-badge">{ceja}</span>
          <h1>{titulo}</h1>
          <p className="tg-muted">{detalle}</p>
          <Mensaje error={error} aviso={aviso} />
          {!terminado && (
            <form ref={formulario} method="post" onSubmit={enviar} className="tg-form">
              {modo === 'registro' && (
                <Campo label="Tu nombre">
                  <input
                    name="nombre"
                    autoComplete="name"
                    maxLength={100}
                    required
                    placeholder="¿Cómo te llamas?"
                  />
                </Campo>
              )}
              {modo !== 'restablecer' && (
                <Campo label="Correo electrónico">
                  <input
                    name="correo"
                    onChange={() => setCorreoEnviado('')}
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    required
                    placeholder="tu@negocio.com"
                  />
                </Campo>
              )}
              {modo === 'registro' && correoEnviado && (
                <Campo label="Código de verificación del correo">
                  <input
                    name="codigo_verificacion"
                    required
                    minLength={40}
                    maxLength={128}
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    className="tg-auth-recovery"
                    onClick={() => {
                      setCorreoEnviado('');
                      setAviso('Pulsa continuar para solicitar otro código.');
                    }}
                  >
                    Solicitar otro código
                  </button>
                </Campo>
              )}
              {modo === 'restablecer' && (
                <Campo
                  label="Código de recuperación"
                  ayuda="Copia el código que recibiste en tu correo."
                >
                  <input
                    name="codigo"
                    required
                    minLength={40}
                    maxLength={128}
                    autoComplete="off"
                    value={codigo}
                    onChange={(event) => setCodigo(event.target.value)}
                  />
                </Campo>
              )}
              {modo !== 'recuperar' && (
                <Campo
                  label={modo === 'restablecer' ? 'Nueva contraseña' : 'Contraseña'}
                  ayuda={modo !== 'login' ? 'Mínimo 12 caracteres.' : undefined}
                >
                  <span className="tg-password">
                    <input
                      name="clave"
                      type={visible ? 'text' : 'password'}
                      autoComplete={
                        modo === 'login' ? 'current-password' : 'new-password'
                      }
                      minLength={modo === 'login' ? 1 : 12}
                      maxLength={128}
                      required
                      placeholder="Escribe tu contraseña"
                    />
                    <button
                      type="button"
                      onClick={() => setVisible(!visible)}
                      aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {visible ? 'Ocultar' : 'Mostrar'}
                    </button>
                  </span>
                </Campo>
              )}
              {modo === 'login' && pedirSegundoFactor && (
                <>
                  <Campo
                    label={
                      usarRespaldo ? 'Código de respaldo' : 'Código del autenticador'
                    }
                    ayuda={
                      usarRespaldo
                        ? 'Cada código sirve una sola vez. Conserva los demás en un lugar seguro.'
                        : 'Solo si tu cuenta tiene segundo factor activado.'
                    }
                  >
                    {usarRespaldo ? (
                      <input
                        key="respaldo"
                        name="codigo_recuperacion_mfa"
                        required
                        minLength={24}
                        maxLength={24}
                        autoComplete="off"
                      />
                    ) : (
                      <input
                        key="autenticador"
                        name="codigo_mfa"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        placeholder="000000"
                      />
                    )}
                  </Campo>
                  <button
                    type="button"
                    className="tg-link"
                    onClick={() => setUsarRespaldo(!usarRespaldo)}
                  >
                    {usarRespaldo
                      ? 'Usar autenticador'
                      : 'Perdí mi autenticador: usar código de respaldo'}
                  </button>
                </>
              )}
              {modo === 'login' && (
                <Link href="/recuperar-clave" className="tg-forgot">
                  Olvidé mi contraseña
                </Link>
              )}
              <button className="tg-button tg-primary tg-wide" disabled={enviando}>
                {enviando ? 'Un momento…' : boton}
                <Icon name="arrow" size={18} />
              </button>
            </form>
          )}
          {modo === 'login' && (
            <>
              <div className="tg-auth-divider">
                <span>o continúa con</span>
              </div>
              <GoogleAcceso alRecibir={entrarConGoogle} alFallar={setError} />
            </>
          )}
          {modo === 'recuperar' && (
            <Link href="/restablecer-clave" className="tg-forgot">
              Ya tengo un código de recuperación
            </Link>
          )}
          <div className="tg-auth-switch">
            {modo === 'login' ? (
              <>
                ¿Aún no tienes cuenta? <Link href="/registro">Crear una cuenta</Link>
              </>
            ) : (
              <Link href="/login">Volver a iniciar sesión</Link>
            )}
          </div>
        </div>
        <footer>Turno Group · Tu negocio, en orden.</footer>
      </section>
      {modal && (
        <aside className="tg-auth-preview" aria-hidden="true">
          <span className="tg-auth-preview-brand">Turno Group</span>
          <div className="tg-auth-preview-copy">
            <span>UN TURNO MÁS ORDENADO</span>
            <h2>Todo listo para recibir a tus clientes.</h2>
            <p>Pedidos, equipo y sucursales en un mismo lugar.</p>
          </div>
        </aside>
      )}
    </main>
  );
}
