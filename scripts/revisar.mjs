// Revisión visual con Playwright: abre cada pantalla en el tamaño del equipo donde
// se usa, guarda una captura en revision/ y falla si hay errores de consola o de red.
//
//   npm run build && npm run revisar           → todas las pantallas
//   npm run revisar -- cocina                  → solo las que contienen "cocina"
//
// Usa Microsoft Edge o Google Chrome instalados en el equipo (no descarga navegadores).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3920;
const BASE = `http://127.0.0.1:${PORT}`;
const SALIDA = path.join(raiz, 'revision');

const CELULAR = [390, 844];
const TABLET = [1280, 800];
const LAPTOP = [1366, 860];

const CUENTAS = {
  admin: ['admin', 'admin123'], mesero: ['mesero1', 'mesero123'], cocinero: ['cocina1', 'cocina123'],
  delivery: ['delivery1', 'delivery123'], cliente: ['cliente@demo.com', 'cliente123'],
};

// [nombre de la captura, ruta, rol con sesión (o null), tamaño]
const PANTALLAS = [
  ['publico-inicio', '/', null, CELULAR],
  ['publico-carta', '/carta', null, CELULAR],
  ['publico-carta-mesa', '/carta?mesa=5', null, CELULAR],
  ['publico-login', '/login', null, CELULAR],
  ['publico-registro', '/registro', null, CELULAR],
  ['mesero', '/mesero', 'mesero', CELULAR],
  ['cocina', '/cocina', 'cocinero', TABLET],
  ['delivery', '/delivery', 'delivery', CELULAR],
  ['cliente', '/cliente', 'cliente', CELULAR],
  ['admin-panel', '/admin', 'admin', LAPTOP],
  ...['pedidos', 'mesas', 'reservas', 'carta', 'logistica', 'finanzas', 'promociones', 'fidelizacion', 'encuestas', 'asistencia', 'usuarios', 'config']
    .map((m) => [`admin-${m}`, `/admin/${m}`, 'admin', LAPTOP]),
  ['admin-celular', '/admin', 'admin', CELULAR],
];

const filtro = process.argv[2];
const lista = PANTALLAS.filter(([n]) => !filtro || n.includes(filtro));

if (!fs.existsSync(path.join(raiz, 'dist'))) {
  console.error('Primero compila las apps: npm run build');
  process.exit(1);
}

// Servidor con una base temporal (no toca tus datos)
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccali-revision-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: raiz, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir }, stdio: 'ignore' });
let navegador;

async function terminar(codigo) {
  await navegador?.close().catch(() => {});
  if (srv.exitCode === null) { const s = new Promise((r) => srv.once('exit', r)); srv.kill(); await s; }
  try { fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* se limpia sola */ }
  process.exit(codigo);
}

async function abrirNavegador() {
  for (const channel of ['msedge', 'chrome', undefined]) {
    try { return await chromium.launch({ channel }); } catch { /* probar el siguiente */ }
  }
  throw new Error('No encontré Microsoft Edge ni Google Chrome. Instala uno o ejecuta: npx playwright install chromium');
}

try {
  let listo = false;
  for (let i = 0; i < 120 && !listo; i++) {
    try { listo = (await fetch(`${BASE}/api/salud`)).ok; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  if (!listo) throw new Error('El servidor no arrancó');

  const sesiones = {};
  for (const [rol, [usuario, password]] of Object.entries(CUENTAS)) {
    const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario, password }) });
    sesiones[rol] = await r.json();
  }

  fs.mkdirSync(SALIDA, { recursive: true });
  navegador = await abrirNavegador();
  let conErrores = 0;

  for (const [nombre, ruta, rol, [ancho, alto]] of lista) {
    const ctx = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: 'es-PE', timezoneId: 'America/Lima' });
    if (rol) await ctx.addInitScript((s) => localStorage.setItem('ccali_sesion', s), JSON.stringify(sesiones[rol]));
    const pagina = await ctx.newPage();
    const errores = [];
    pagina.on('console', (m) => { if (m.type() === 'error') errores.push(`consola: ${m.text()}`); });
    pagina.on('pageerror', (e) => errores.push(`error: ${e.message}`));
    pagina.on('response', (r) => { if (r.status() >= 400) errores.push(`HTTP ${r.status()} ${r.url().replace(BASE, '')}`); });

    await pagina.goto(BASE + ruta, { waitUntil: 'load' });
    await pagina.waitForTimeout(1500); // deja cargar datos y conectar el tiempo real
    const anchoPagina = await pagina.evaluate(() => document.documentElement.scrollWidth);
    if (anchoPagina > ancho + 1) errores.push(`la página se sale de la pantalla (${anchoPagina}px de ancho en una pantalla de ${ancho}px)`);
    await pagina.screenshot({ path: path.join(SALIDA, `${nombre}.png`), fullPage: true });
    await ctx.close();

    if (errores.length) {
      conErrores++;
      console.log(`✘ ${nombre} (${ruta}, ${ancho}×${alto})`);
      for (const e of [...new Set(errores)]) console.log(`    ${e}`);
    } else {
      console.log(`✔ ${nombre} (${ruta}, ${ancho}×${alto})`);
    }
  }

  console.log(`\n${lista.length - conErrores}/${lista.length} pantallas sin errores. Capturas en revision/`);
  await terminar(conErrores ? 1 : 0);
} catch (e) {
  console.error('✘', e.message);
  await terminar(1);
}
