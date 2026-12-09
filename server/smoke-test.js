// Prueba de humo: levanta el servidor con una base temporal y recorre los flujos principales.
//   npm test
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3911;
const BASE = `http://127.0.0.1:${PORT}/api`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccali-test-'));
const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir }, stdio: 'inherit' });

let ok = 0;
// Cierra el servidor y espera a que termine antes de borrar la base temporal
// (en Windows no se puede borrar un archivo que otro proceso tiene abierto).
async function terminar(codigo) {
  if (srv.exitCode === null) {
    const salio = new Promise((r) => srv.once('exit', r));
    srv.kill();
    await salio;
  }
  try { fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* se limpia sola */ }
  process.exit(codigo);
}
const fallar = (m) => { console.error('✘', m); return terminar(1); };
const check = (cond, m) => { if (!cond) throw Object.assign(new Error(m), { comprobacion: true }); ok++; console.log('✔', m); };

async function api(metodo, ruta, token, body) {
  const r = await fetch(BASE + ruta, {
    method: metodo,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const datos = await r.json().catch(() => ({}));
  return { status: r.status, datos };
}
const login = async (usuario, password) => (await api('POST', '/auth/login', null, { usuario, password })).datos.token;

async function esperar() {
  for (let i = 0; i < 120; i++) { // hasta 30 s: la primera vez carga los datos de ejemplo
    try { if ((await fetch(BASE + '/salud')).ok) return; } catch { /* aún no */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  await fallar('El servidor no arrancó (esperé 30 segundos)');
}

try {
  await esperar();
  const [adm, mes, coc, del, cli] = await Promise.all([
    login('admin', 'admin123'), login('mesero1', 'mesero123'), login('cocina1', 'cocina123'),
    login('delivery1', 'delivery123'), login('cliente@demo.com', 'cliente123'),
  ]);
  check(adm && mes && coc && del && cli, 'Inician sesión los 5 roles');

  const carta = (await api('GET', '/publico/carta')).datos;
  check(carta.length === 6, 'Carta digital con 6 categorías');
  const prods = carta.flatMap((c) => c.productos);
  const hamb = prods.find((p) => p.nombre === 'Extrema');
  const criollo = prods.find((p) => p.nombre === 'Pollo a la Plancha');
  const bebida = prods.find((p) => p.nombre === 'Agua');

  // Mesero toma pedido en mesa 3
  const mesas = (await api('GET', '/mesas', mes)).datos;
  const mesa = mesas.find((m) => m.numero === 3);
  let r = await api('POST', '/pedidos', mes, { tipo: 'mesa', mesa_id: mesa.id, items: [
    { producto_id: hamb.id, cantidad: 2, notas: 'sin tomate' }, { producto_id: criollo.id, variante: '2', cantidad: 1 }, { producto_id: bebida.id, cantidad: 1 }] });
  check(r.status === 201 && r.datos.total === 2 * 18 + 20 + 3, `Pedido de mesa creado con total S/ ${r.datos.total}`);
  const pid = r.datos.id;
  check(r.datos.items.find((i) => i.nombre === 'Agua').estado === 'listo', 'La bebida no pasa por cocina');

  r = await api('POST', `/pedidos/${pid}/cobrar`, mes, { metodo_pago: 'efectivo' });
  check(r.status === 409, 'No deja cobrar con platos en cocina');

  const stockAntes = (await api('GET', '/logistica/insumos', adm)).datos.find((i) => i.nombre === 'Carne de hamburguesa').stock;
  r = await api('PATCH', `/pedidos/${pid}/cocina`, coc, { accion: 'empezar' });
  check(r.datos.estado === 'preparando', 'Cocina empieza a preparar');
  r = await api('PATCH', `/pedidos/${pid}/cocina`, coc, { accion: 'listo' });
  check(r.datos.estado === 'listo', 'Cocina marca listo');
  const stockDesp = (await api('GET', '/logistica/insumos', adm)).datos.find((i) => i.nombre === 'Carne de hamburguesa').stock;
  check(Math.abs(stockAntes - stockDesp - 2) < 1e-9, 'El inventario descuenta insumos por receta');

  r = await api('PATCH', `/pedidos/${pid}/servido`, mes);
  check(r.datos.estado === 'servido', 'Mesero sirve el pedido');
  // Agregar otro plato a la misma mesa reabre la cuenta en cocina
  r = await api('POST', '/pedidos', mes, { tipo: 'mesa', mesa_id: mesa.id, items: [{ producto_id: hamb.id, cantidad: 1 }] });
  check(r.datos.id === pid && r.datos.estado === 'pendiente', 'Agregar a la mesa usa la misma cuenta');
  await api('PATCH', `/pedidos/${pid}/cocina`, coc, { accion: 'listo' });

  const ptsAntes = (await api('GET', '/mis-puntos', cli)).datos.puntos;
  const promos = (await api('GET', `/pedidos/${pid}/promociones?codigo=BIENVENIDO`, mes)).datos;
  const cupon = promos.find((p) => p.codigo === 'BIENVENIDO');
  check(cupon?.aplica && cupon.descuento === 5, 'Cupón BIENVENIDO aplica S/ 5');
  r = await api('POST', `/pedidos/${pid}/cobrar`, mes, { metodo_pago: 'yape', promocion_id: cupon.id, codigo_promo: 'BIENVENIDO', cliente_telefono: '999888777' });
  check(r.datos.estado === 'cerrado' && r.datos.total === 72 && r.datos.puntos_ganados > 0, `Cobro con cupón: total S/ ${r.datos.total}, ${r.datos.puntos_ganados} puntos`);
  const ptsDesp = (await api('GET', '/mis-puntos', cli)).datos.puntos;
  check(ptsDesp - ptsAntes === r.datos.puntos_ganados, 'Los puntos llegan al cliente');

  // Encuesta
  r = await api('POST', `/publico/encuesta/${r.datos.codigo}`, null, { comida: 5, servicio: 4, rapidez: 4, recomendaria: true, comentario: 'Todo bien' });
  check(r.status === 201, 'Encuesta registrada');

  // Delivery del cliente
  r = await api('POST', '/pedidos', cli, { tipo: 'delivery', direccion: 'Av. Prueba 123', items: [{ producto_id: hamb.id, cantidad: 2 }] });
  check(r.status === 201 && r.datos.costo_envio === 3, 'Cliente pide delivery con costo de envío');
  const did = r.datos.id;
  await api('PATCH', `/pedidos/${did}/cocina`, coc, { accion: 'listo' });
  r = await api('POST', `/pedidos/${did}/tomar`, del);
  check(r.datos.estado === 'en_camino', 'Repartidor toma el pedido');
  r = await api('POST', `/pedidos/${did}/cobrar`, del, { metodo_pago: 'efectivo' });
  check(r.datos.estado === 'cerrado', 'Repartidor entrega y cobra');

  // Reserva con platos
  const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  r = await api('POST', '/reservas', cli, { fecha: manana, hora: '13:00', personas: 3, tipo: 'platos', items: [{ producto_id: criollo.id, cantidad: 3 }] });
  check(r.status === 201 && r.datos.items.length === 1, 'Cliente reserva platos para un día');
  r = await api('POST', `/reservas/${r.datos.id}/convertir`, mes, { mesa_id: mesas[0].id });
  check(r.status === 201 && r.datos.items[0].cantidad === 3, 'Reserva convertida en pedido de cocina');

  // Canje de puntos
  const recs = (await api('GET', '/recompensas', cli)).datos;
  r = await api('POST', '/canjes', cli, { recompensa_id: recs[0].id });
  check(r.status === 201 && r.datos.codigo, `Canje generado con código ${r.datos.codigo}`);

  // Asistencia
  r = await api('POST', '/asistencia/marcar', mes);
  check(r.datos.accion === 'entrada', 'Mesero marca entrada');

  // Reportes
  check((await api('GET', '/reportes/dashboard', adm)).status === 200, 'Dashboard');
  const fin = (await api('GET', '/reportes/finanzas', adm)).datos;
  check(fin.ventas.total > 0 && fin.totalGastos > 0, `Finanzas: ventas S/ ${fin.ventas.total}, gastos S/ ${fin.totalGastos}`);
  const ef = (await api('GET', '/promociones/efectividad', adm)).datos;
  check(ef.promociones.some((p) => p.usos > 0), 'Efectividad de promociones');
  check((await api('GET', '/encuestas', adm)).datos.n > 0, 'Resumen de encuestas');
  check((await api('GET', '/asistencia', adm)).datos.resumen.length > 0, 'Reporte de asistencia');
  check((await api('GET', '/reportes/dashboard', mes)).status === 403, 'Un mesero no ve reportes del admin');

  console.log(`\n${ok} comprobaciones correctas ✅`);
  await terminar(0);
} catch (e) {
  await fallar(e.comprobacion ? e.message : e.stack);
}
