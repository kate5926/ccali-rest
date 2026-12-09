import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useSesion } from '@ccali/shared/sesion.jsx';
import Inicio from './pages/publico/Inicio.jsx';
import Carta from './pages/publico/Carta.jsx';
import Login from './pages/publico/Login.jsx';
import Registro from './pages/publico/Registro.jsx';
import Encuesta from './pages/publico/Encuesta.jsx';
import Mesero from './pages/mesero/Mesero.jsx';
import Cocina from './pages/cocina/Cocina.jsx';
import Delivery from './pages/delivery/Delivery.jsx';
import Cliente from './pages/cliente/Cliente.jsx';
import Admin from './pages/admin/Admin.jsx';

export const INICIO_ROL = { admin: '/admin', mesero: '/mesero', cocinero: '/cocina', delivery: '/delivery', cliente: '/cliente' };

function Protegido({ roles, children }) {
  const { usuario } = useSesion();
  const loc = useLocation();
  if (!usuario) return <Navigate to={`/login?volver=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!roles.includes(usuario.rol)) return <Navigate to={INICIO_ROL[usuario.rol] || '/'} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Inicio />} />
      <Route path="/carta" element={<Carta />} />
      <Route path="/login" element={<Login />} />
      <Route path="/registro" element={<Registro />} />
      <Route path="/encuesta/:codigo" element={<Encuesta />} />
      <Route path="/mesero/*" element={<Protegido roles={['mesero', 'admin']}><Mesero /></Protegido>} />
      <Route path="/cocina" element={<Protegido roles={['cocinero', 'admin']}><Cocina /></Protegido>} />
      <Route path="/delivery/*" element={<Protegido roles={['delivery', 'admin']}><Delivery /></Protegido>} />
      <Route path="/cliente/*" element={<Protegido roles={['cliente']}><Cliente /></Protegido>} />
      <Route path="/admin/*" element={<Protegido roles={['admin']}><Admin /></Protegido>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
