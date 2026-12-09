// App COCINA: tablero de pedidos para tablet, laptop o TV.
import { montarApp } from '@ccali/shared/montarApp.jsx';
import { PuertaRol } from '@ccali/shared/componentes/Ingreso.jsx';
import Cocina from './Cocina.jsx';

montarApp(
  <PuertaRol app="cocina">
    <Cocina />
  </PuertaRol>
);
