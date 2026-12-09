import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { PuertaRol } from '@ccali/shared/componentes/Ingreso.jsx';
import Inicio from './Inicio.jsx';
import Carta from './Carta.jsx';
import Login from './Login.jsx';
import Registro from './Registro.jsx';
import Encuesta from './Encuesta.jsx';
import Cliente from './Cliente.jsx';

// Los enlaces antiguos /cliente/... siguen funcionando
function RedirigirCuenta() {
  const loc = useLocation();
  return <Navigate to={loc.pathname.replace(/^\/cliente/, '/cuenta') + loc.search} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Inicio />} />
      <Route path="/carta" element={<Carta />} />
      <Route path="/login" element={<Login />} />
      <Route path="/registro" element={<Registro />} />
      <Route path="/encuesta/:codigo" element={<Encuesta />} />
      <Route path="/cuenta/*" element={<PuertaRol app="cliente"><Cliente /></PuertaRol>} />
      <Route path="/cliente/*" element={<RedirigirCuenta />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
