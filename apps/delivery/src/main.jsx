// App DELIVERY: pedidos para repartir, entrega y cobro, desde el celular del repartidor.
import { montarApp } from '@ccali/shared/montarApp.jsx';
import { PuertaRol } from '@ccali/shared/componentes/Ingreso.jsx';
import Delivery from './Delivery.jsx';

montarApp(
  <PuertaRol app="delivery">
    <Delivery />
  </PuertaRol>
);
