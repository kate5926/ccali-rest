// Configuración de Vite común a todas las apps.
//
//   import { configurarApp } from '@ccali/shared/vite';
//   export default configurarApp('mesero');
//
// - Compila en dist/<app>, que es la carpeta que sirve el servidor en producción.
// - En desarrollo cada app usa su puerto, con proxy a la API (/api y /socket.io).
// - Además, cada app reenvía las rutas de las otras apps a sus puertos. Así, abriendo
//   http://localhost:5173 se llega a todas por la misma dirección y comparten la sesión
//   (el navegador guarda la sesión por dirección + puerto).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS } from './src/apps.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const API = process.env.API_URL || 'http://localhost:3000';

/**
 * @param {string} nombre carpeta de la app en apps/
 * @param {{ base?: string, puerto?: number }} [extra] para apps fuera de la tabla APPS
 */
export function configurarApp(nombre, extra = {}) {
  const { base, puerto } = { ...APPS[nombre], ...extra };
  const proxy = {
    '/api': API,
    '/socket.io': { target: API, ws: true },
  };
  for (const [otra, app] of Object.entries(APPS)) {
    if (otra === nombre || app.base === '/' || app.base === base) continue;
    if (!fs.existsSync(path.join(RAIZ, 'apps', otra, 'package.json'))) continue;
    proxy[app.base.slice(0, -1)] = { target: `http://localhost:${app.puerto}`, ws: true };
  }
  return defineConfig({
    base,
    plugins: [react()],
    build: { outDir: path.join(RAIZ, 'dist', nombre), emptyOutDir: true },
    server: {
      host: true, // permite probar desde el celular en la misma red WiFi
      port: puerto,
      strictPort: true,
      proxy,
    },
  });
}
