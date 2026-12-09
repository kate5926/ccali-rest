// App web actual (todos los roles en una sola web). Es temporal: en cada fase
// se separa una app (cocina, mesero, delivery, cliente, admin) y al final se elimina.
import { montarApp } from '@ccali/shared/montarApp.jsx';
import App from './App.jsx';

montarApp(<App />);
