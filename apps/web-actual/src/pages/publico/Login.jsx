import { useState } from 'react';
import { Link, useNavigate, useSearchParams, Navigate } from 'react-router-dom';
import { useSesion } from '@ccali/shared/sesion.jsx';
import { FormLogin } from '@ccali/shared/componentes/Ingreso.jsx';
import { INICIO_ROL } from '../../App.jsx';
import { CabeceraPublica } from './Inicio.jsx';

export default function Login() {
  const { usuario } = useSesion();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const volver = params.get('volver');

  const ir = (u) => nav(volver && (u.rol === 'admin' || volver.startsWith(INICIO_ROL[u.rol])) ? volver : INICIO_ROL[u.rol], { replace: true });

  // Solo redirige si ya había sesión al abrir; si recién entra, `ir` respeta ?volver=
  const [yaLogueado] = useState(!!usuario);
  if (yaLogueado && usuario) return <Navigate to={INICIO_ROL[usuario.rol]} replace />;

  return (
    <div>
      <CabeceraPublica />
      <FormLogin
        onEntrar={ir}
        pie={<p className="centro mt">¿Eres cliente nuevo? <Link to={`/registro${volver ? `?volver=${volver}` : ''}`} className="negrita">Crea tu cuenta y gana puntos</Link></p>}
      />
    </div>
  );
}
