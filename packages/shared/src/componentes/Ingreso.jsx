// Inicio de sesión y control de acceso por rol, comunes a todas las apps.
import { useState } from 'react';
import { api, ROL } from '../api.js';
import { useSesion } from '../sesion.jsx';
import { Boton, Campo, Marca, useAccion, useConfirmar } from '../ui.jsx';
import { mascota, mascotaSaludo } from '../marca.js';
import { APPS, urlDeRol } from '../apps.js';

const DEMO = [
  ['Administrador', 'admin', 'admin123'], ['Mesero', 'mesero1', 'mesero123'], ['Cocina', 'cocina1', 'cocina123'],
  ['Delivery', 'delivery1', 'delivery123'], ['Cliente', 'cliente@demo.com', 'cliente123'],
];

/**
 * Formulario de ingreso. `demo`: roles cuyas cuentas de prueba se ofrecen
 * (se ocultan si VITE_OCULTAR_DEMO=1). `pie`: contenido extra bajo el botón.
 */
export function FormLogin({ onEntrar, titulo = 'Ingresar', demo, pie }) {
  const { entrar } = useSesion();
  const [d, setD] = useState({ usuario: '', password: '' });
  const [ver, setVer] = useState(false);
  const [ejecutar, ocupado] = useAccion();
  const cuentas = DEMO.filter(([rol]) => !demo || demo.includes(rol));

  const enviar = async (e) => {
    e.preventDefault();
    const r = await ejecutar(() => api.post('/auth/login', d));
    if (r) { entrar(r); onEntrar?.(r.usuario); }
  };

  return (
    <form className="login-caja" onSubmit={enviar}>
      <img className="mascota rebote" src={mascotaSaludo} alt="" />
      <h1 className="centro">{titulo}</h1>
      <Campo label="Usuario, correo o celular" autoComplete="username" value={d.usuario} onChange={(e) => setD({ ...d, usuario: e.target.value })} autoFocus />
      <Campo label="Contraseña">
        <div className="fila" style={{ flexWrap: 'nowrap' }}>
          <input className="input" type={ver ? 'text' : 'password'} autoComplete="current-password" value={d.password} onChange={(e) => setD({ ...d, password: e.target.value })} />
          <button type="button" className="btn btn-suave" onClick={() => setVer(!ver)} aria-label="Mostrar contraseña">{ver ? '🙈' : '👁️'}</button>
        </div>
      </Campo>
      <Boton grande bloque type="submit" cargando={ocupado} disabled={!d.usuario || !d.password}>Entrar</Boton>
      {pie}
      {import.meta.env.VITE_OCULTAR_DEMO !== '1' && cuentas.length > 0 && (
        <details className="tarjeta mt">
          <summary className="negrita" style={{ cursor: 'pointer' }}>Cuentas de prueba</summary>
          <div className="opciones mt">
            {cuentas.map(([rol, u, p]) => <button key={u} type="button" className="opcion btn-mini" onClick={() => setD({ usuario: u, password: p })}>{rol}</button>)}
          </div>
          <p className="txt-chico txt-gris mt">Cámbialas en producción (ver DESPLIEGUE.md).</p>
        </details>
      )}
    </form>
  );
}

/**
 * Deja pasar solo a los roles de esta app (el admin puede abrir todas).
 * Sin sesión muestra el ingreso; con otro rol, un mensaje y un botón a su app.
 */
export function PuertaRol({ app, roles = APPS[app]?.roles || [], children }) {
  const { usuario, salir } = useSesion();
  const confirmar = useConfirmar();

  if (!usuario) {
    return (
      <div>
        <header className="cabecera"><Marca chico /></header>
        <FormLogin titulo={`Ingresar · ${APPS[app]?.nombre || ''}`} demo={roles.map((r) => ROL[r]).concat('Administrador')} />
      </div>
    );
  }
  if (usuario.rol === 'admin' || roles.includes(usuario.rol)) return children;

  const cambiar = async () => {
    if (await confirmar('¿Cerrar tu sesión para entrar con otra cuenta?', { ok: 'Cerrar sesión' })) salir();
  };
  return (
    <div>
      <header className="cabecera"><Marca chico /></header>
      <div className="vacio" style={{ minHeight: '70vh', justifyContent: 'center' }}>
        <img src={mascota} alt="" />
        <h2>Esta app es para {APPS[app]?.nombre?.toLowerCase() || 'otro perfil'}</h2>
        <p>Entraste como <b>{usuario.nombre}</b> ({ROL[usuario.rol]}). Tu app es otra.</p>
        <a className="btn btn-primario btn-grande" href={urlDeRol(usuario.rol)}>Ir a mi app</a>
        <button className="btn btn-suave mt" onClick={cambiar}>Entrar con otra cuenta</button>
      </div>
    </div>
  );
}
