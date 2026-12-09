// App de administración: panel, operación, carta, logística, finanzas, marketing y equipo.
import { Routes, Route } from 'react-router-dom';
import { montarApp } from '@ccali/shared/montarApp.jsx';
import { PuertaRol } from '@ccali/shared/componentes/Ingreso.jsx';
import Admin from './Admin.jsx';

montarApp(
  <PuertaRol app="admin">
    <Routes><Route path="/*" element={<Admin />} /></Routes>
  </PuertaRol>,
);
