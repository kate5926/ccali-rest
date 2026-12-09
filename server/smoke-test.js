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
  // Hasta 60 s: la primera vez carga los datos de ejemplo y en equipos lentos demora
  const limite = Date.now() + 60000;
  while (Date.now() < limite) {
    try { if ((await fetch(BASE + '/salud')).ok) return; } catch { /* aún no */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  await fallar('El servidor no arrancó (esperé 60 segundos)');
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
  const agregados = r.datos.items.filter((i) => i.agregado);
  check(agregados.length === 1 && agregados[0].estado === 'pendiente' && !r.datos.items.find((i) => i.nombre === 'Agua').agregado,
    'Lo que se suma a la cuenta llega a cocina marcado como AGREGADO');
  check((await api('PATCH', `/pedidos/${pid}/cocina`, mes, { accion: 'listo' })).status === 403, 'Un mesero no puede marcar platos como listos');
  await api('PATCH', `/pedidos/${pid}/cocina`, coc, { accion: 'listo' });

  const ptsAntes = (await api('GET', '/mis-puntos', cli)).datos.puntos;
  const promos = (await api('GET', `/pedidos/${pid}/promociones?codigo=BIENVENIDO`, mes)).datos;
  const cupon = promos.find((p) => p.codigo === 'BIENVENIDO');
  check(cupon?.aplica && cupon.descuento === 5, 'Cupón BIENVENIDO aplica S/ 5');
  r = await api('POST', `/pedidos/${pid}/cobrar`, mes, { metodo_pago: 'yape', promocion_id: cupon.id, codigo_promo: 'BIENVENIDO', cliente_telefono: '999888777' });
  check(r.datos.estado === 'cerrado' && r.datos.total === 72 && r.datos.puntos_ganados > 0, `Cobro con cupón: total S/ ${r.datos.total}, ${r.datos.puntos_ganados} puntos`);
  const ptsDesp = (await api('GET', '/mis-puntos', cli)).datos.puntos;
  check(ptsDesp - ptsAntes === r.datos.puntos_ganados, 'Los puntos llegan al cliente');

  // Cocina: configuración, agotados y permisos (bloque propio: no pisa `r`, que usa la encuesta)
  {
    let r;
    check(Number((await api('GET', '/publico/config')).datos.alerta_cocina_min) === 15, 'Cocina recibe los minutos de alerta (15 por defecto)');
    r = await api('PATCH', `/productos/${bebida.id}/disponible`, coc, { disponible: false });
    check(r.status === 200, 'Cocina marca un producto como agotado');
    check((await api('GET', '/publico/carta')).datos.flatMap((c) => c.productos).find((p) => p.id === bebida.id).disponible === 0, 'La carta muestra el producto agotado');
    r = await api('POST', '/pedidos', mes, { tipo: 'recojo', cliente_nombre: 'Prueba', items: [{ producto_id: bebida.id, cantidad: 1 }] });
    check(r.status === 409 && /agotado/.test(r.datos.error), 'No se puede pedir un producto agotado');
    await api('PATCH', `/productos/${bebida.id}/disponible`, coc, { disponible: true });
    check((await api('POST', `/pedidos/${pid}/cobrar`, coc, { metodo_pago: 'efectivo' })).status === 403, 'Cocina no puede cobrar');
    check((await api('GET', '/usuarios', coc)).status === 403, 'Cocina no ve la lista de usuarios');
  }

  // Encuesta
  const cobrado = r.datos;
  r = await api('POST', `/publico/encuesta/${cobrado.codigo}`, null, { comida: 5, servicio: 4, rapidez: 4, recomendaria: true, comentario: 'Todo bien' });
  check(r.status === 201, 'Encuesta registrada');
  check((await api('POST', `/publico/encuesta/${cobrado.codigo}`, null, { comida: 4, servicio: 4, rapidez: 4 })).status === 409, 'Solo una encuesta por pedido');

  // Delivery del cliente
  r = await api('POST', '/pedidos', cli, { tipo: 'delivery', direccion: 'Av. Prueba 123', items: [{ producto_id: hamb.id, cantidad: 2 }] });
  check(r.status === 201 && r.datos.costo_envio === 3, 'Cliente pide delivery con costo de envío');
  const did = r.datos.id;
  await api('PATCH', `/pedidos/${did}/cocina`, coc, { accion: 'listo' });
  r = await api('POST', `/pedidos/${did}/tomar`, del);
  check(r.datos.estado === 'en_camino', 'Repartidor toma el pedido');
  r = await api('POST', `/pedidos/${did}/cobrar`, del, { metodo_pago: 'efectivo' });
  check(r.datos.estado === 'cerrado', 'Repartidor entrega y cobra');

  // Delivery: dos repartidores, uno solo toma el pedido; historial del día por método
  {
    let r = await api('POST', '/usuarios', adm, { nombre: 'Luis Repartidor', usuario: 'delivery2', rol: 'delivery', password: 'delivery456' });
    check(r.status === 201, 'Admin crea un segundo repartidor');
    const del2 = await login('delivery2', 'delivery456');
    r = await api('POST', '/pedidos', cli, { tipo: 'delivery', direccion: 'Calle Jerusalén 300', items: [{ producto_id: criollo.id, cantidad: 1 }] });
    const pd = r.datos.id;
    check((await api('POST', `/pedidos/${pd}/tomar`, del)).status === 409, 'No se puede tomar un pedido que sigue en cocina');
    await api('PATCH', `/pedidos/${pd}/cocina`, coc, { accion: 'listo' });
    const [t1, t2] = await Promise.all([api('POST', `/pedidos/${pd}/tomar`, del), api('POST', `/pedidos/${pd}/tomar`, del2)]);
    check([t1.status, t2.status].sort().join() === '200,409', 'Dos repartidores a la vez: solo uno toma el pedido');
    const [gana, pierde] = t1.status === 200 ? [del, del2] : [del2, del];
    check((await api('POST', `/pedidos/${pd}/cobrar`, pierde, { metodo_pago: 'yape' })).status === 403, 'Otro repartidor no puede cobrar un pedido ajeno');
    r = await api('POST', `/pedidos/${pd}/cobrar`, gana, { metodo_pago: 'yape' });
    check(r.datos.estado === 'cerrado' && r.datos.puntos_ganados > 0, 'El repartidor entrega y cobra con Yape (el cliente gana puntos)');
    const hist = (await api('GET', '/pedidos/mis-entregas', gana)).datos;
    const yape = hist.porMetodo.find((m) => m.metodo === 'yape');
    check(hist.entregas.some((p) => p.id === pd) && yape?.total >= r.datos.total, `Historial del día: ${hist.cantidad} entrega(s), S/ ${hist.total}`);
    check((await api('GET', '/pedidos/mis-entregas', mes)).status === 403, 'Un mesero no ve el historial de entregas');
    const mesaPed = (await api('GET', '/pedidos/activos', adm)).datos.find((p) => p.tipo === 'mesa');
    if (mesaPed) check((await api('POST', `/pedidos/${mesaPed.id}/tomar`, del)).status === 409, 'Un repartidor no toma pedidos de mesa');
  }

  // Cliente: registro, cotización en el servidor, pedido con método de pago, cancelar, encuesta y privacidad
  {
    let r = await api('POST', '/auth/registro', null, { nombre: 'Ana Prueba', telefono: '98765', password: 'secreta1' });
    check(r.status === 400 && /9 dígitos/.test(r.datos.error), 'El registro exige celular de 9 dígitos');
    r = await api('POST', '/auth/registro', null, { nombre: 'Ana Prueba', telefono: '987650001', password: 'secreta1' });
    check(r.status === 201 && r.datos.usuario.rol === 'cliente', 'Un cliente nuevo se registra');
    const ana = r.datos.token;

    const items = [{ producto_id: hamb.id, cantidad: 2 }];
    let q = (await api('POST', '/pedidos/cotizar', ana, { tipo: 'delivery', items })).datos;
    check(q.subtotal === 36 && q.costo_envio === 3 && q.total === 39 && q.puntos === 39, 'Cotización del servidor: S/ 36 + envío S/ 3, gana 39 puntos');
    check(!q.promociones.some((p) => p.codigo), 'Las promociones con cupón no aparecen sin escribirlo');
    q = (await api('POST', '/pedidos/cotizar', ana, { tipo: 'delivery', items, codigo_promo: 'bienvenido' })).datos;
    check(q.cupon?.valido && q.promociones.some((p) => p.codigo === 'BIENVENIDO'), 'El cupón BIENVENIDO se valida en el servidor');
    q = (await api('POST', '/pedidos/cotizar', ana, { tipo: 'delivery', items, codigo_promo: 'BIENVENIDO', promocion_id: q.cupon.promocion_id })).datos;
    check(q.descuento === 5 && q.total === 34, 'Con el cupón: descuento S/ 5, total S/ 34');
    const idBienvenido = q.promocion.id;
    q = (await api('POST', '/pedidos/cotizar', ana, { tipo: 'delivery', items, codigo_promo: 'NOEXISTE' })).datos;
    check(q.cupon && !q.cupon.valido, 'Un cupón que no existe se rechaza con un mensaje claro');

    r = await api('POST', '/pedidos', ana, { tipo: 'delivery', direccion: 'Calle Prueba 1', items, metodo_pago: 'bitcoin' });
    check(r.status === 400, 'Solo se acepta efectivo, Yape, Plin o tarjeta');
    r = await api('POST', '/pedidos', ana, { tipo: 'delivery', direccion: '', items, metodo_pago: 'yape' });
    check(r.status === 400 && /dirección/.test(r.datos.error), 'Delivery sin dirección: "Escribe la dirección de entrega"');
    r = await api('POST', '/pedidos', ana, { tipo: 'delivery', direccion: 'Calle Prueba 1', referencia: 'Puerta azul', items, metodo_pago: 'yape', promocion_id: idBienvenido, codigo_promo: 'BIENVENIDO' });
    check(r.status === 201 && r.datos.metodo_pago === 'yape' && r.datos.total === 34, 'Pedido delivery con Yape y cupón: S/ 34');
    const pa = r.datos;
    check((await api('GET', `/pedidos/${pa.id}`, cli)).status === 403, 'Un cliente no ve el pedido de otro');
    check((await api('POST', `/pedidos/${pa.id}/cancelar`, cli)).status === 403, 'Un cliente no cancela el pedido de otro');
    check((await api('POST', `/publico/encuesta/${pa.codigo}`, null, { comida: 5, servicio: 5, rapidez: 5 })).status === 409, 'No se califica un pedido que no se entregó');
    r = await api('POST', `/pedidos/${pa.id}/cancelar`, ana);
    check(r.datos.estado === 'cancelado', 'El cliente cancela su pedido si cocina no empezó');

    r = await api('POST', '/pedidos', ana, { tipo: 'recojo', items });
    await api('PATCH', `/pedidos/${r.datos.id}/cocina`, coc, { accion: 'empezar' });
    check((await api('POST', `/pedidos/${r.datos.id}/cancelar`, ana)).status === 403, 'Ya no puede cancelar cuando cocina empezó');
    check((await api('GET', '/pedidos/mios', ana)).datos.length === 2, 'Mis pedidos muestra solo los suyos');
  }

  // Reserva con platos
  const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  r = await api('POST', '/reservas', cli, { fecha: manana, hora: '13:00', personas: 3, tipo: 'platos', items: [{ producto_id: criollo.id, cantidad: 3 }] });
  check(r.status === 201 && r.datos.items.length === 1, 'Cliente reserva platos para un día');
  const enCocina = (await api('GET', `/reservas/cocina?fecha=${manana}`, coc)).datos;
  check(enCocina.totales.some((t) => t.nombre.startsWith('Pollo a la Plancha') && t.cantidad >= 3), 'Cocina ve el total de platos reservados para mañana');
  r = await api('POST', `/reservas/${r.datos.id}/convertir`, mes, { mesa_id: mesas[0].id });
  check(r.status === 201 && r.datos.items[0].cantidad === 3, 'Reserva convertida en pedido de cocina');

  // Canje de puntos
  const recs = (await api('GET', '/recompensas', cli)).datos;
  r = await api('POST', '/canjes', cli, { recompensa_id: recs[0].id });
  check(r.status === 201 && r.datos.codigo, `Canje generado con código ${r.datos.codigo}`);

  // Asistencia
  r = await api('POST', '/asistencia/marcar', mes);
  check(r.datos.accion === 'entrada', 'Mesero marca entrada');

  // Mesero: llamados de mesa, anular, cancelar y canjes (bloque propio)
  {
    let r = await api('POST', '/publico/mesas/5/llamar', null, { motivo: 'Pedir la cuenta' });
    check(r.datos.ok && !r.datos.repetido, 'La mesa 5 llama al mesero');
    r = await api('POST', '/publico/mesas/5/llamar', null, { motivo: 'Pedir la cuenta' });
    check(r.datos.repetido, 'El mismo motivo no se repite en menos de 30 s');
    await api('POST', '/publico/mesas/5/llamar', null, { motivo: 'Servilletas / cubiertos' });
    let llamados = (await api('GET', '/llamados', mes)).datos;
    check(llamados.filter((l) => l.mesa === 5).length === 2, 'El mesero ve los 2 llamados pendientes');
    await api('PATCH', `/llamados/${llamados[0].id}/atender`, mes);
    llamados = (await api('GET', '/llamados', mes)).datos;
    check(llamados.length === 1, 'Al marcar "Atendido" el llamado sale de la lista');
    check((await api('GET', '/llamados', cli)).status === 403, 'Un cliente no ve los llamados');

    const m8 = mesas.find((m) => m.numero === 8);
    r = await api('POST', '/pedidos', mes, { tipo: 'mesa', mesa_id: m8.id, items: [{ producto_id: hamb.id, cantidad: 1 }, { producto_id: bebida.id, cantidad: 1 }] });
    const p8 = r.datos;
    const agua = p8.items.find((i) => i.nombre === 'Agua');
    const plato = p8.items.find((i) => i.nombre === 'Extrema');
    await api('PATCH', `/pedidos/${p8.id}/cocina`, coc, { accion: 'empezar' });
    check((await api('DELETE', `/pedidos/${p8.id}/items/${plato.id}`, mes)).status === 409, 'El mesero no puede anular un plato que cocina ya empezó');
    check((await api('DELETE', `/pedidos/${p8.id}/items/${agua.id}`, mes)).status === 200, 'El mesero sí puede anular una bebida');
    check((await api('POST', `/pedidos/${p8.id}/cancelar`, mes)).status === 403, 'No se cancela un pedido que cocina ya empezó');

    const m9 = mesas.find((m) => m.numero === 9);
    r = await api('POST', '/pedidos', mes, { tipo: 'mesa', mesa_id: m9.id, items: [{ producto_id: hamb.id, cantidad: 1 }, { producto_id: bebida.id, cantidad: 2 }] });
    r = await api('POST', `/pedidos/${r.datos.id}/cancelar`, mes, { motivo: 'Cliente se retiró' });
    check(r.status === 200 && r.datos.estado === 'cancelado', 'Se cancela un pedido con bebidas si cocina no empezó');

    const canje = (await api('GET', '/canjes', cli)).datos.find((c) => c.estado === 'pendiente');
    const buscado = (await api('GET', `/canjes?codigo=${canje.codigo.toLowerCase()}`, mes)).datos;
    check(buscado.length === 1 && buscado[0].id === canje.id, 'El mesero encuentra un canje por su código');
    check((await api('PATCH', `/canjes/${canje.id}`, mes, { estado: 'entregado' })).status === 200, 'El mesero entrega el premio');
    check((await api('PATCH', `/canjes/${canje.id}`, mes, { estado: 'entregado' })).status === 409, 'Un canje no se entrega dos veces');
    r = await api('POST', '/asistencia/marcar', mes);
    check(r.datos.accion === 'salida', 'Mesero marca salida');
    check((await api('POST', '/asistencia/marcar', mes)).status === 409, 'Solo una entrada y una salida por día');
  }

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
