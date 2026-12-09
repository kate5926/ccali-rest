// App MESERO: mapa de mesas, toma de pedidos y cobro, pensada para el celular.
import { montarApp } from '@ccali/shared/montarApp.jsx';
import { PuertaRol } from '@ccali/shared/componentes/Ingreso.jsx';
import Mesero from './Mesero.jsx';

montarApp(
  <PuertaRol app="mesero">
    <Mesero />
  </PuertaRol>
);
