import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useSesion } from '@ccali/shared/sesion.jsx';
import { FormLogin } from '@ccali/shared/componentes/Ingreso.jsx';
import { urlDeRol } from '@ccali/shared/apps.js';
import { CabeceraPublica } from './Inicio.jsx';

/** Lleva a cada uno a su lugar: el cliente a su cuenta, el personal a su app */
export function useIrACuenta() {
  const nav = useNavigate();
  return (u, volver) => {
    if (u.rol === 'cliente') nav(volver?.startsWith('/') ? volver : '/cuenta', { replace: true });
    else location.assign(urlDeRol(u.rol));
  };
}

export default function Login() {
  const { usuario } = useSesion();
  const [params] = useSearchParams();
  const volver = params.get('volver');
  const ir = useIrACuenta();

  // Solo redirige si ya había sesión al abrir; si recién entra, `ir` respeta ?volver=
  const [yaLogueado] = useState(!!usuario);
  useEffect(() => { if (yaLogueado && usuario) ir(usuario); }, []); // eslint-disable-line
  if (yaLogueado && usuario) return null;

  return (
    <div>
      <CabeceraPublica />
      <FormLogin
        onEntrar={(u) => ir(u, volver)}
        pie={<p className="centro mt">¿Eres cliente nuevo? <Link to={`/registro${volver ? `?volver=${encodeURIComponent(volver)}` : ''}`} className="negrita">Crea tu cuenta y gana puntos</Link></p>}
      />
    </div>
  );
}
