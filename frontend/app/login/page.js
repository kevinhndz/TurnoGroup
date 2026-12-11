import Acceso from '../../components/sistema/Acceso';
export const metadata = { title: 'Iniciar sesión | Turno Group' };
export default function Page() {
  return (
    <div className="tg-stitch-login-page">
      <Acceso modal paginaCompleta />
    </div>
  );
}
