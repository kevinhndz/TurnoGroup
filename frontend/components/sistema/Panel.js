'use client';

import Link from 'next/link';
import { modulos } from '../../lib/modulos';
import Espacio from './Espacio';
import { usarSesion } from './Sesion';
import { Vacio } from './Controles';
import Operacion from './Operacion';
import { accesoRuta, puede } from '../../lib/capacidades';
import Inicio from './Inicio';
import Crud from './Crud';
import Configuracion from './Configuracion';
import Disponibilidad from './Disponibilidad';
import Equipo from './Equipo';
import Bitacora from './Bitacora';
import Pedidos from './Pedidos';
import Reservas from './Reservas';
import Salon from './Salon';
import Finanzas from './Finanzas';
import Asistencia from './Asistencia';
import Administracion from './Administracion';
import Catalogo from './Catalogo';
import Encuestas from './Encuestas';
import { EmpresasPlataforma, UsuariosPlataforma, AsignarGerente } from './Plataforma';

export default function Panel({ seccion }) {
  return (
    <Espacio>
      <Contenido seccion={seccion} />
    </Espacio>
  );
}

function Contenido({ seccion }) {
  const { sesion, mesasHabilitadas, reservasHabilitadas } = usarSesion();
  const superadmin = sesion.usuario.rol_plataforma === 'Superadministrador';
  const gerente = sesion.rol_empresa === 'Gerente';
  if (seccion === 'cuenta') return <Configuracion pestañaInicial="cuenta" />;
  if (seccion === 'configuracion')
    return <Configuracion pestañaInicial="operacion" />;
  if (seccion === 'suscripcion')
    return gerente ? <Configuracion pestañaInicial="suscripcion" /> : <SinPermiso />;
  if (!seccion) return <Inicio />;
  if (superadmin) {
    if (seccion === 'bitacora') return <Bitacora />;
    if (seccion === 'empresas') return <EmpresasPlataforma />;
    if (seccion === 'usuarios') return <UsuariosPlataforma />;
    if (seccion === 'asignar-gerente') return <AsignarGerente />;
    return <SinPermiso />;
  }
  if (!sesion.id_empresa)
    return (
      <Vacio
        titulo="Todavía no tienes una empresa asignada"
        detalle="Acepta la invitación de tu equipo para entrar a su espacio de trabajo."
      >
        <Link href="/invitacion" className="tg-button tg-primary">
          Aceptar invitación
        </Link>
      </Vacio>
    );
  if (!accesoRuta(sesion, `/panel/${seccion}`)) return <SinPermiso />;
  if (seccion === 'operacion') return gerente ? <Operacion /> : <SinPermiso />;
  if (seccion === 'asistencia')
    return gerente ||
      (sesion.modulos?.asistencia &&
        ['Administrador', 'Mesero'].includes(sesion.rol_empresa)) ? (
      <Asistencia />
    ) : (
      <SinPermiso />
    );
  if (['sucursales', 'equipo'].includes(seccion) && !gerente) return <SinPermiso />;
  if (seccion === 'mesas' && !mesasHabilitadas)
    return (
      <Vacio
        titulo="La gestión de mesas está deshabilitada"
        detalle="El gerente puede habilitarla en los servicios de esta sucursal."
      />
    );
  if (seccion === 'mesas') return <Salon />;
  if (seccion === 'sucursales')
    return gerente ? (
      <SeccionAdministrativa>
        <Crud key={seccion} modulo={seccion} />
      </SeccionAdministrativa>
    ) : (
      <SinPermiso />
    );
  if (seccion === 'catalogo')
    return puede(sesion, 'catalogo') ? <Catalogo /> : <SinPermiso />;
  if (modulos[seccion])
    return ['productos', 'categorias'].includes(seccion) ? (
      <SeccionCatalogo>
        <Crud key={seccion} modulo={seccion} />
      </SeccionCatalogo>
    ) : (
      <Crud key={seccion} modulo={seccion} />
    );
  if (seccion === 'disponibilidad')
    return puede(sesion, 'catalogo') ? (
      <SeccionCatalogo>
        <Disponibilidad />
      </SeccionCatalogo>
    ) : (
      <SinPermiso />
    );
  if (seccion === 'equipo')
    return (
      <SeccionAdministrativa>
        <Equipo />
      </SeccionAdministrativa>
    );
  if (seccion === 'encuestas')
    return gerente ? (
      <SeccionAdministrativa>
        <Encuestas />
      </SeccionAdministrativa>
    ) : (
      <SinPermiso />
    );
  if (seccion === 'administracion') return gerente ? <Administracion /> : <SinPermiso />;
  if (seccion === 'bitacora') return <Bitacora />;
  if (seccion === 'pedidos') return <Pedidos />;
  if (seccion === 'reservas')
    return reservasHabilitadas ? (
      <Reservas />
    ) : (
      <Vacio titulo="Las reservas están deshabilitadas" />
    );
  if (seccion === 'finanzas')
    return puede(sesion, 'finanzas') ? (
      <SeccionAdministrativa>
        <Finanzas />
      </SeccionAdministrativa>
    ) : (
      <SinPermiso />
    );
  return <SinPermiso />;
}

function SeccionAdministrativa({ children }) {
  return (
    <>
      <Link href="/panel/administracion?abierto=1" className="tg-admin-back">
        ← Volver a Administración
      </Link>
      {children}
    </>
  );
}

function SeccionCatalogo({ children }) {
  return (
    <>
      <Link href="/panel/catalogo" className="tg-admin-back">
        ← Volver a Catálogo
      </Link>
      {children}
    </>
  );
}

function SinPermiso() {
  return (
    <Vacio
      titulo="Esta sección no está disponible para tu rol"
      detalle="Puedes volver al inicio para ver las opciones de tu cuenta."
    >
      <Link href="/panel" className="tg-button tg-secondary">
        Volver a mi panel
      </Link>
    </Vacio>
  );
}
