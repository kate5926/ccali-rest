// Genera el ícono de cada app (192 y 512 px) con la mascota y el nombre del perfil.
//   node scripts/iconos.mjs            → todas las apps que existan en apps/
//   node scripts/iconos.mjs cocina     → solo una
// Usa Microsoft Edge o Google Chrome instalados (Playwright), sin servicios externos.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const datos = (archivo, tipo) => `data:${tipo};base64,${fs.readFileSync(archivo).toString('base64')}`;
const mascota = datos(path.join(raiz, 'packages/shared/src/img/mascota.png'), 'image/png');
const fuente = datos(path.join(raiz, 'node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2'), 'font/woff2');

// Color de la franja inferior de cada app, para distinguirlas en la pantalla del celular
const ICONOS = {
  cliente: { texto: 'CCALI', franja: '#E11D2A' },
  mesero: { texto: 'MESERO', franja: '#1D4ED8' },
  cocina: { texto: 'COCINA', franja: '#EA580C' },
  delivery: { texto: 'DELIVERY', franja: '#15803D' },
  admin: { texto: 'ADMIN', franja: '#1D1D1B' },
};

const html = ({ texto, franja }, tam) => `<!doctype html><html><head><style>
@font-face { font-family: Bebas; src: url(${fuente}) format('woff2'); }
* { margin: 0; box-sizing: border-box; }
body { width: ${tam}px; height: ${tam}px; overflow: hidden; }
.icono { position: relative; width: 100%; height: 100%; background: #FBF5EA;
  background-image: conic-gradient(#E11D2A 25%, #fff 0 50%, #E11D2A 0 75%, #fff 0);
  background-size: ${tam / 8}px ${tam / 8}px; }
.centro { position: absolute; inset: 12%; border-radius: 50%; background: #FBF5EA; border: ${tam * 0.025}px solid #E11D2A; }
img { position: absolute; left: 50%; top: 13%; height: 58%; transform: translateX(-50%); }
.franja { position: absolute; left: 0; right: 0; bottom: 10%; height: 24%; background: ${franja}; color: #fff;
  font-family: Bebas; font-size: ${texto.length > 6 ? tam * 0.15 : tam * 0.18}px; letter-spacing: ${tam * 0.008}px;
  display: flex; align-items: center; justify-content: center; border-top: ${tam * 0.012}px solid #fff; border-bottom: ${tam * 0.012}px solid #fff; }
</style></head><body><div class="icono"><div class="centro"></div><img src="${mascota}"><div class="franja">${texto}</div></div></body></html>`;

async function abrirNavegador() {
  for (const channel of ['msedge', 'chrome', undefined]) {
    try { return await chromium.launch({ channel }); } catch { /* probar el siguiente */ }
  }
  throw new Error('No encontré Microsoft Edge ni Google Chrome.');
}

const pedidas = process.argv.slice(2);
const apps = (pedidas.length ? pedidas : Object.keys(ICONOS)).filter((a) => fs.existsSync(path.join(raiz, 'apps', a, 'package.json')));
const navegador = await abrirNavegador();
for (const app of apps) {
  const destino = path.join(raiz, 'apps', app, 'public');
  fs.mkdirSync(destino, { recursive: true });
  for (const tam of [192, 512]) {
    const pagina = await navegador.newPage({ viewport: { width: tam, height: tam } });
    await pagina.setContent(html(ICONOS[app], tam));
    await pagina.evaluate(() => document.fonts.ready);
    await pagina.screenshot({ path: path.join(destino, `icon-${tam}.png`) });
    await pagina.close();
  }
  console.log(`✔ ${app}: icon-192.png e icon-512.png`);
}
await navegador.close();
