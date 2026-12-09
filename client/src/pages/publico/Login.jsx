import { useState } from 'react';
import { Link, useNavigate, useSearchParams, Navigate } from 'react-router-dom';
import { api } from '../../api.js';
import { useSesion } from '../../sesion.jsx';
import { Boton, Campo, useAccion } from '../../ui.jsx';
import { INICIO_ROL } from '../../App.jsx';
import { CabeceraPublica } from './Inicio.jsx';

const DEMO = [
  ['Administrador', 'admin', 'admin123'], ['Mesero', 'mesero1', 'mesero123'], ['Cocina', 'cocina1', 'cocina123'],
  ['Delivery', 'delivery1', 'delivery123'], ['Cliente', 'cliente@demo.com', 'cliente123'],
];

export default function Login() {
  const { entrar, usuario } = useSesion();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const volver = params.get('volver');
  const [d, setD] = useState({ usuario: '', password: '' });
  const [ver, setVer] = useState(false);
  const [ejecutar, ocupado] = useAccion();
  const [yaLogueado] = useState(!!usuario);

  const ir = (u) => nav(volver && (u.rol === 'admin' || volver.startsWith(INICIO_ROL[u.rol])) ? volver : INICIO_ROL[u.rol], { replace: true });

  if (yaLogueado && usuario) return <Navigate to={INICIO_ROL[usuario.rol]} replace />;

  const enviar = async (e) => {
    e.preventDefault();
    const r = await ejecutar(() => api.post('/auth/login', d));
    if (r) { entrar(r); ir(r.usuario); }
  };

  return (
    <div>
      <CabeceraPublica />
      <form className="login-caja" onSubmit={enviar}>
        <img className="mascota rebote" src="/img/mascota-saludo.png" alt="" />
        <h1 className="centro">Ingresar</h1>
        <Campo label="Usuario, correo o celular" autoComplete="username" value={d.usuario} onChange={(e) => setD({ ...d, usuario: e.target.value })} autoFocus />
        <Campo label="Contraseña">
          <div className="fila" style={{ flexWrap: 'nowrap' }}>
            <input className="input" type={ver ? 'text' : 'password'} autoComplete="current-password" value={d.password} onChange={(e) => setD({ ...d, password: e.target.value })} />
            <button type="button" className="btn btn-suave" onClick={() => setVer(!ver)} aria-label="Mostrar contraseña">{ver ? '🙈' : '👁️'}</button>
          </div>
        </Campo>
        <Boton grande bloque type="submit" cargando={ocupado} disabled={!d.usuario || !d.password}>Entrar</Boton>
        <p className="centro mt">¿Eres cliente nuevo? <Link to={`/registro${volver ? `?volver=${volver}` : ''}`} className="negrita">Crea tu cuenta y gana puntos</Link></p>
        {import.meta.env.VITE_OCULTAR_DEMO !== '1' && (
          <details className="tarjeta mt">
            <summary className="negrita" style={{ cursor: 'pointer' }}>Cuentas de prueba</summary>
            <div className="opciones mt">
              {DEMO.map(([rol, u, p]) => <button key={u} type="button" className="opcion btn-mini" onClick={() => setD({ usuario: u, password: p })}>{rol}</button>)}
            </div>
            <p className="txt-chico txt-gris mt">Cámbialas en producción (ver DESPLIEGUE.md).</p>
          </details>
        )}
      </form>
    </div>
  );
}
