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

const TABLET_VERTICAL = [800, 1280];
const empezarCocina = (p) => p.getByRole('button', { name: /Empezar turno en cocina/ }).click();
const tocar = (texto) => (p) => p.getByRole('button', { name: texto }).first().click();
const luego = (...pasos) => async (p) => { for (const paso of pasos) { await paso(p); await p.waitForTimeout(400); } };

// [nombre de la captura, ruta, rol con sesión (o null), tamaño, acciones antes de la captura]
const PANTALLAS = [
  ['publico-inicio', '/', null, CELULAR],
  ['publico-carta', '/carta', null, CELULAR],
  ['publico-carta-mesa', '/carta?mesa=5', null, CELULAR],
  ['publico-login', '/login', null, CELULAR],
  ['publico-registro', '/registro', null, CELULAR],
  ['mesero-mesas', '/mesero/', 'mesero', CELULAR],
  ['mesero-tomar', '/mesero/', 'mesero', CELULAR, luego(tocar('Mesa 1'), tocar(/Extrema/), tocar(/Agua/))],
  ['mesero-revisar', '/mesero/', 'mesero', CELULAR, luego(tocar('Mesa 1'), tocar(/Extrema/), tocar(/Agua/), tocar(/Revisar y enviar/))],
  ['mesero-tamano', '/mesero/', 'mesero', CELULAR, luego(tocar('Mesa 3'), tocar(/Pollo a la Plancha/))],
  ['mesero-detalle', '/mesero/', 'mesero', CELULAR, luego(tocar('Mesa 4'))],
  ['mesero-cobrar', '/mesero/', 'mesero', CELULAR, luego(tocar('Mesa 2'), tocar(/Cobrar/))],
  ['mesero-listos', '/mesero/', 'mesero', CELULAR, tocar(/Listos/)],
  ['mesero-llevar', '/mesero/', 'mesero', CELULAR, luego(tocar(/Llevar/), tocar(/Nuevo/))],
  ['mesero-canjes', '/mesero/', 'mesero', CELULAR, tocar(/Canjes/)],
  ['mesero-asistencia', '/mesero/', 'mesero', CELULAR, tocar(/Asistencia/)],
  ['mesero-sin-sesion', '/mesero/', null, CELULAR],
  ['mesero-otro-rol', '/mesero/', 'cocinero', CELULAR],
  ['cocina-inicio', '/cocina/', 'cocinero', TABLET],
  ['cocina-tablero', '/cocina/', 'cocinero', TABLET, empezarCocina],
  ['cocina-resumen', '/cocina/', 'cocinero', TABLET, luego(empezarCocina, tocar(/Resumen/))],
  ['cocina-agotados', '/cocina/', 'cocinero', TABLET, luego(empezarCocina, tocar(/Agotados/))],
  ['cocina-reservas', '/cocina/', 'cocinero', TABLET, luego(empezarCocina, tocar(/Reservas/))],
  ['cocina-asistencia', '/cocina/', 'cocinero', TABLET, luego(empezarCocina, tocar(/Asistencia/))],
  ['cocina-vertical', '/cocina/', 'cocinero', TABLET_VERTICAL, empezarCocina],
  ['cocina-laptop', '/cocina/', 'cocinero', LAPTOP, empezarCocina],
  ['cocina-sin-sesion', '/cocina/', null, TABLET],
  ['cocina-otro-rol', '/cocina/', 'mesero', TABLET],
  ['cocina-admin', '/cocina/', 'admin', TABLET, empezarCocina],
  ['delivery-recoger', '/delivery/', 'delivery', CELULAR],
  ['delivery-en-camino', '/delivery/', 'delivery', CELULAR, tocar(/En camino/)],
  ['delivery-entregar', '/delivery/', 'delivery', CELULAR, luego(tocar(/En camino/), tocar(/Entregado y cobrado/), tocar(/Efectivo/))],
  ['delivery-hoy', '/delivery/', 'delivery', CELULAR, tocar(/Hoy/)],
  ['delivery-asistencia', '/delivery/', 'delivery', CELULAR, tocar(/Asistencia/)],
  ['delivery-sin-sesion', '/delivery/', null, CELULAR],
  ['delivery-otro-rol', '/delivery/', 'cliente', CELULAR],
  ['publico-inicio-mesa', '/?mesa=5', null, CELULAR],
  ['publico-carta-buscar', '/carta', null, CELULAR, async (p) => { await p.getByLabel('Buscar en la carta').fill('pollo'); }],
  ['publico-llamar', '/carta?mesa=5', null, CELULAR, tocar(/Llamar al mesero/)],
  ['publico-llamado-enviado', '/carta?mesa=5', null, CELULAR, luego(tocar(/Llamar al mesero/), tocar(/Pedir la cuenta/))],
  ['publico-encuesta-no-existe', '/encuesta/NOEXISTE', null, CELULAR],
  ['cliente-pedir', '/cuenta', 'cliente', CELULAR],
  ['cliente-carrito', '/cuenta', 'cliente', CELULAR, luego(tocar(/Extrema/), tocar(/^Agregar/), tocar(/Agua/))],
  ['cliente-checkout', '/cuenta', 'cliente', CELULAR, luego(tocar(/Extrema/), tocar(/^Agregar/), tocar(/Ver pedido/))],
  ['cliente-cupon', '/cuenta', 'cliente', CELULAR, luego(tocar(/Extrema/), tocar(/^Agregar/), tocar(/Ver pedido/), async (p) => { await p.getByPlaceholder('Ej: BIENVENIDO').fill('NOEXISTE'); }, tocar('Aplicar'))],
  ['cliente-pedidos', '/cuenta/pedidos', 'cliente', CELULAR],
  ['cliente-reservas', '/cuenta/reservas', 'cliente', CELULAR],
  ['cliente-reserva-nueva', '/cuenta/reservas', 'cliente', CELULAR, tocar(/Reservar/)],
  ['cliente-puntos', '/cuenta/puntos', 'cliente', CELULAR],
  ['cliente-perfil', '/cuenta/perfil', 'cliente', CELULAR],
  ['cliente-enlace-antiguo', '/cliente/puntos', 'cliente', CELULAR],
  ['cliente-sin-sesion', '/cuenta', null, CELULAR],
  ['cliente-otro-rol', '/cuenta', 'mesero', CELULAR],
  ['admin-sin-sesion', '/admin/', null, LAPTOP],
  ['admin-otro-rol', '/admin/', 'mesero', CELULAR],
  ['admin-panel', '/admin/', 'admin', LAPTOP],
  ...['pedidos', 'mesas', 'reservas', 'carta', 'logistica', 'finanzas', 'promociones', 'fidelizacion', 'encuestas', 'asistencia', 'usuarios', 'config']
    .map((m) => [`admin-${m}`, `/admin/${m}`, 'admin', LAPTOP]),
  ['admin-celular', '/admin/', 'admin', CELULAR],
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

/** Crea pedidos y reservas de ejemplo para que las pantallas tengan contenido */
async function prepararDatos(sesiones) {
  const api = async (metodo, ruta, rol, body) => {
    const r = await fetch(`${BASE}/api${ruta}`, {
      method: metodo,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${sesiones[rol].token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await r.json();
    if (!r.ok) throw new Error(`Preparando datos: ${metodo} ${ruta} → ${d.error}`);
    return d;
  };
  const prods = (await (await fetch(`${BASE}/api/publico/carta`)).json()).flatMap((c) => c.productos);
  const id = (nombre) => prods.find((p) => p.nombre === nombre).id;
  const mesas = await api('GET', '/mesas', 'mesero');
  const mesa = (n) => mesas.find((m) => m.numero === n).id;

  const p1 = await api('POST', '/pedidos', 'mesero', { tipo: 'mesa', mesa_id: mesa(4), items: [
    { producto_id: id('Extrema'), cantidad: 2, notas: 'sin ensalada' }, { producto_id: id('Pollo a la Plancha'), variante: '2', cantidad: 1 }, { producto_id: id('Agua'), cantidad: 2 }] });
  await api('PATCH', `/pedidos/${p1.id}/cocina`, 'cocinero', { accion: 'empezar' });
  await api('POST', '/pedidos', 'mesero', { tipo: 'mesa', mesa_id: mesa(4), items: [{ producto_id: id('Extrema'), cantidad: 1, notas: 'bien cocido' }] });
  await api('POST', '/pedidos', 'mesero', { tipo: 'mesa', mesa_id: mesa(7), items: [{ producto_id: id('Extrema'), cantidad: 3 }, { producto_id: id('Agua'), cantidad: 1 }] });
  const p3 = await api('POST', '/pedidos', 'cliente', { tipo: 'delivery', direccion: 'Calle Mercaderes 120, Cercado', referencia: 'Frente a la farmacia', items: [{ producto_id: id('Pollo a la Plancha'), cantidad: 2, notas: 'picante aparte' }] });
  await api('PATCH', `/pedidos/${p3.id}/cocina`, 'cocinero', { accion: 'listo' });
  await api('POST', '/pedidos', 'mesero', { tipo: 'recojo', cliente_nombre: 'Rosa', cliente_telefono: '987654321', items: [{ producto_id: id('Extrema'), cantidad: 1 }] });
  // Delivery: uno en camino y otro entregado hoy (para "En camino" e historial)
  for (const [dir, entregar] of [['Av. Ejército 710, Yanahuara', false], ['Calle Santa Catalina 210', true]]) {
    const d = await api('POST', '/pedidos', 'cliente', { tipo: 'delivery', direccion: dir, items: [{ producto_id: id('Extrema'), cantidad: 1 }] });
    await api('PATCH', `/pedidos/${d.id}/cocina`, 'cocinero', { accion: 'listo' });
    await api('POST', `/pedidos/${d.id}/tomar`, 'delivery');
    if (entregar) await api('POST', `/pedidos/${d.id}/cobrar`, 'delivery', { metodo_pago: 'efectivo' });
  }
  // Mesa 2 solo con bebidas: queda "lista" (verde) para cobrar. Mesa 5 llama al mesero.
  await api('POST', '/pedidos', 'mesero', { tipo: 'mesa', mesa_id: mesa(2), items: [{ producto_id: id('Agua'), cantidad: 3 }] });
  await fetch(`${BASE}/api/publico/mesas/5/llamar`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ motivo: 'Pedir la cuenta' }) });
  const premios = await api('GET', '/recompensas', 'cliente');
  try { await api('POST', '/canjes', 'cliente', { recompensa_id: premios.sort((a, b) => a.puntos - b.puntos)[0].id }); } catch { /* sin puntos suficientes */ }
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  await api('POST', '/reservas', 'cliente', { fecha: hoy, hora: '20:00', personas: 8, tipo: 'platos', notas: 'Cumpleaños', items: [{ producto_id: id('Extrema'), cantidad: 8 }] });
}

async function abrirNavegador() {
  for (const channel of ['msedge', 'chrome', undefined]) {
    try { return await chromium.launch({ channel }); } catch { /* probar el siguiente */ }
  }
  throw new Error('No encontré Microsoft Edge ni Google Chrome. Instala uno o ejecuta: npx playwright install chromium');
}

try {
  // Espera hasta 60 s: la primera vez carga los datos de ejemplo y en equipos lentos demora
  let listo = false;
  const limite = Date.now() + 60000;
  while (!listo && Date.now() < limite) {
    try { listo = (await fetch(`${BASE}/api/salud`)).ok; } catch { await new Promise((r) => setTimeout(r, 300)); }
  }
  if (!listo) throw new Error('El servidor no arrancó (esperé 60 segundos)');

  const sesiones = {};
  for (const [rol, [usuario, password]] of Object.entries(CUENTAS)) {
    const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario, password }) });
    sesiones[rol] = await r.json();
  }

  fs.mkdirSync(SALIDA, { recursive: true });
  navegador = await abrirNavegador();
  let conErrores = 0;

  await prepararDatos(sesiones);

  for (const [nombre, ruta, rol, [ancho, alto], acciones] of lista) {
    const ctx = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: 'es-PE', timezoneId: 'America/Lima' });
    if (rol) await ctx.addInitScript((s) => localStorage.setItem('ccali_sesion', s), JSON.stringify(sesiones[rol]));
    const pagina = await ctx.newPage();
    const errores = [];
    // Un 404 de un código inventado (NOEXISTE) es lo esperado: se comprueba que la pantalla lo explique
    const esperado = (t) => /NOEXISTE|status of 404/.test(t) && ruta.includes('NOEXISTE');
    pagina.on('console', (m) => { if (m.type() === 'error' && !esperado(m.text())) errores.push(`consola: ${m.text()}`); });
    pagina.on('pageerror', (e) => errores.push(`error: ${e.message}`));
    pagina.on('response', (r) => { if (r.status() >= 400 && !esperado(r.url())) errores.push(`HTTP ${r.status()} ${r.url().replace(BASE, '')}`); });

    await pagina.goto(BASE + ruta, { waitUntil: 'load' });
    await pagina.waitForTimeout(1500); // deja cargar datos y conectar el tiempo real
    if (acciones) {
      // Si un paso falla (no aparece un botón), se anota como error de esa pantalla y se sigue con las demás
      pagina.setDefaultTimeout(8000);
      try { await acciones(pagina); } catch (e) { errores.push(`no se pudo completar el recorrido: ${e.message.split('\n')[0]}`); }
      await pagina.waitForTimeout(1000);
    }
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
