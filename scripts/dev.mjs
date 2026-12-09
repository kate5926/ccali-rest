// Modo desarrollo: levanta la API y las apps con recarga automática.
//   npm run dev              → API + todas las apps de apps/
//   npm run dev:cocina       → API + solo la app cocina
import concurrently from 'concurrently';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS } from '../packages/shared/src/apps.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const existentes = fs.readdirSync(path.join(raiz, 'apps')).filter((a) => fs.existsSync(path.join(raiz, 'apps', a, 'package.json')));
const pedidas = process.argv.slice(2);
const apps = pedidas.length ? pedidas : existentes;

for (const a of apps) {
  if (!existentes.includes(a)) {
    console.error(`No existe la app "${a}". Apps disponibles: ${existentes.join(', ')}`);
    process.exit(1);
  }
}

const colores = ['white', 'yellow', 'green', 'cyan', 'magenta', 'blue'];
const { result } = concurrently(
  [
    { command: 'node --watch server/index.js', name: 'API', prefixColor: 'red' },
    ...apps.map((a, i) => ({ command: `npm run dev -w apps/${a}`, name: a.toUpperCase(), prefixColor: colores[i % colores.length] })),
  ],
  { killOthers: ['failure', 'success'], cwd: raiz }
);

const entrada = apps.includes('cliente') || apps.includes('web-actual') ? 5173 : APPS[apps[0]]?.puerto;
console.log(`\n▶ Abre http://localhost:${entrada}  (la API corre en http://localhost:3000)\n`);
result.catch(() => process.exit(1));
