import { configurarApp } from '@ccali/shared/vite';

// Temporal: ocupa la ruta "/" hasta que exista la app cliente.
export default configurarApp('web-actual', { base: '/', puerto: 5173 });
