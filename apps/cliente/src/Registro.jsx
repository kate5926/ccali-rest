import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@ccali/shared/api.js';
import { useSesion } from '@ccali/shared/sesion.jsx';
import { Boton, Campo, useAccion } from '@ccali/shared/ui.jsx';
import { CabeceraPublica } from './Inicio.jsx';

export default function Registro() {
  const { entrar } = useSesion();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [d, setD] = useState({ nombre: '', telefono: '', email: '', direccion: '', password: '' });
  const [ejecutar, ocupado] = useAccion();
  const [error, setError] = useState('');
  const set = (k) => (e) => setD({ ...d, [k]: k === 'telefono' ? e.target.value.replace(/\D/g, '').slice(0, 9) : e.target.value });

  const enviar = async (e) => {
    e.preventDefault();
    if (d.telefono.length !== 9) { setError('Escribe tu celular completo: son 9 dígitos'); return; }
    if (d.password.length < 6) { setError('La contraseña debe tener al menos 6 caracteres'); return; }
    setError('');
    const r = await ejecutar(() => api.post('/auth/registro', d), '¡Bienvenido! Ya puedes acumular puntos ⭐');
    if (r) { entrar(r); nav(params.get('volver') || '/cuenta', { replace: true }); }
  };

  return (
    <div>
      <CabeceraPublica />
      <form className="login-caja" onSubmit={enviar}>
        <h1 className="centro">Crea tu cuenta</h1>
        <p className="centro txt-gris">Pide delivery, reserva y gana puntos en cada compra.</p>
        <Campo label="Nombre y apellido" value={d.nombre} onChange={set('nombre')} autoComplete="name" required />
        <Campo label="Celular (9 dígitos)" inputMode="numeric" value={d.telefono} onChange={set('telefono')} autoComplete="tel" required ayuda="Con tu celular el mesero te suma puntos en el local." />
        <Campo label="Correo (opcional)" type="email" value={d.email} onChange={set('email')} autoComplete="email" />
        <Campo label="Dirección para delivery (opcional)" value={d.direccion} onChange={set('direccion')} autoComplete="street-address" />
        <Campo label="Contraseña (mínimo 6)" type="password" value={d.password} onChange={set('password')} autoComplete="new-password" required />
        {error && <p className="txt-rojo negrita centro" role="alert">{error}</p>}
        <Boton grande bloque type="submit" cargando={ocupado}>Crear cuenta</Boton>
        <p className="centro mt">¿Ya tienes cuenta? <Link to="/login" className="negrita">Ingresa</Link></p>
      </form>
    </div>
  );
}
