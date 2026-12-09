// Lógica de negocio compartida: pedidos, promociones, puntos, inventario
import { db, getConfig } from './db.js';
import { ahora, hoy, redondear, HttpError, codigo } from './util.js';
import { emitir } from './realtime.js';

export const ESTADOS_ABIERTOS = ['pendiente', 'preparando', 'listo', 'servido', 'en_camino'];

/* ---------------------------- Pedidos ---------------------------- */

export function cargarPedido(id) {
  const p = db
    .prepare(
      `SELECT p.*, m.numero AS mesa_numero, me.nombre AS mesero_nombre, r.nombre AS repartidor_nombre,
              pr.nombre AS promocion_nombre, c.nombre AS cliente_registrado
       FROM pedidos p
       LEFT JOIN mesas m ON m.id = p.mesa_id
       LEFT JOIN usuarios me ON me.id = p.mesero_id
       LEFT JOIN usuarios r ON r.id = p.repartidor_id
       LEFT JOIN usuarios c ON c.id = p.cliente_id
       LEFT JOIN promociones pr ON pr.id = p.promocion_id
       WHERE p.id = ?`
    )
    .get(id);
  if (!p) return null;
  p.items = db
    .prepare(
      `SELECT i.*, COALESCE(c.va_a_cocina, 1) AS va_a_cocina FROM pedido_items i
       LEFT JOIN productos pr ON pr.id = i.producto_id LEFT JOIN categorias c ON c.id = pr.categoria_id
       WHERE i.pedido_id = ? ORDER BY i.id`
    )
    .all(id);
  p.encuestado = !!db.prepare('SELECT 1 FROM encuestas WHERE pedido_id = ?').get(id);
  return p;
}

export function cargarPedidos(where = '1=1', params = []) {
  const ids = db.prepare(`SELECT id FROM pedidos p WHERE ${where} ORDER BY p.id DESC LIMIT 500`).all(...params);
  return ids.map((r) => cargarPedido(r.id));
}

/** Avisa a todo el personal y al cliente dueño del pedido */
export function notificarPedido(id, evento = 'pedido') {
  const p = cargarPedido(id);
  if (!p) return null;
  emitir('personal', evento, p);
  if (p.cliente_id) emitir(`usuario:${p.cliente_id}`, evento, p);
  return p;
}

/** Convierte [{producto_id, variante, cantidad, notas}] a items con precio del servidor */
export function prepararItems(items) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'El pedido no tiene productos');
  const getProd = db.prepare(
    `SELECT p.*, c.va_a_cocina FROM productos p JOIN categorias c ON c.id = p.categoria_id
     WHERE p.id = ? AND p.eliminado = 0`
  );
  return items.map((it) => {
    const prod = getProd.get(it.producto_id);
    if (!prod) throw new HttpError(400, 'Producto no encontrado');
    if (!prod.disponible) throw new HttpError(409, `"${prod.nombre}" está agotado por hoy`);
    const cantidad = Math.max(1, Math.min(50, parseInt(it.cantidad, 10) || 1));
    const usarGrande = String(it.variante) === '2' && prod.precio2 != null;
    return {
      producto_id: prod.id,
      nombre: prod.nombre,
      variante: prod.precio2 != null ? (usarGrande ? prod.nombre_precio2 : prod.nombre_precio1) : null,
      precio: usarGrande ? prod.precio2 : prod.precio,
      cantidad,
      notas: (it.notas || '').toString().slice(0, 200) || null,
      va_a_cocina: prod.va_a_cocina,
    };
  });
}

/** `agregado`: true cuando se suman a un pedido ya enviado (cocina los marca como AGREGADO) */
export function insertarItems(pedidoId, items, { agregado = false } = {}) {
  const ins = db.prepare(
    `INSERT INTO pedido_items (pedido_id, producto_id, nombre, variante, precio, cantidad, notas, estado, es_regalo, agregado, creado)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  );
  const t = ahora();
  for (const it of items) {
    ins.run(pedidoId, it.producto_id ?? null, it.nombre, it.variante ?? null, it.precio, it.cantidad, it.notas ?? null,
      it.va_a_cocina === 0 ? 'listo' : 'pendiente', it.es_regalo ? 1 : 0, agregado ? 1 : 0, t);
  }
}

/** Recalcula el estado del pedido a partir de sus items (cuando entran o salen de cocina) */
export function recalcularEstado(pedidoId) {
  const p = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(pedidoId);
  if (!p || ['cerrado', 'cancelado'].includes(p.estado)) return;
  const items = db.prepare("SELECT estado FROM pedido_items WHERE pedido_id = ? AND estado != 'anulado'").all(pedidoId);
  const hayPend = items.some((i) => i.estado === 'pendiente');
  const hayPrep = items.some((i) => i.estado === 'preparando');
  let estado = p.estado;
  if (hayPrep) estado = 'preparando';
  else if (hayPend) estado = 'pendiente';
  else if (['pendiente', 'preparando'].includes(p.estado)) estado = 'listo';
  if (estado !== p.estado) {
    db.prepare('UPDATE pedidos SET estado = ?, actualizado = ?, listo_en = CASE WHEN ? = ? THEN ? ELSE listo_en END WHERE id = ?')
      .run(estado, ahora(), estado, 'listo', ahora(), pedidoId);
  }
}

/** Recalcula subtotal, descuento y total. Si la promoción ya no aplica, se quita. */
export function recalcularTotales(pedidoId) {
  const p = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(pedidoId);
  const { s } = db
    .prepare("SELECT COALESCE(SUM(precio * cantidad), 0) AS s FROM pedido_items WHERE pedido_id = ? AND estado != 'anulado'")
    .get(pedidoId);
  const subtotal = redondear(s);
  let descuento = 0;
  let promocionId = p.promocion_id;
  if (promocionId) {
    const promo = db.prepare('SELECT * FROM promociones WHERE id = ?').get(promocionId);
    const res = promo && evaluarPromocion(promo, { tipo: p.tipo, subtotal }, { ignorarCodigo: true });
    if (res?.aplica) descuento = res.descuento;
    else promocionId = null;
  }
  const total = redondear(Math.max(0, subtotal + p.costo_envio - descuento));
  db.prepare('UPDATE pedidos SET subtotal = ?, descuento = ?, total = ?, promocion_id = ?, actualizado = ? WHERE id = ?')
    .run(subtotal, descuento, total, promocionId, ahora(), pedidoId);
}

export function crearPedido(datos, items, usuario) {
  const cfg = getConfig();
  const listos = prepararItems(items);
  const t = ahora();
  let cod;
  do cod = codigo(6);
  while (db.prepare('SELECT 1 FROM pedidos WHERE codigo = ?').get(cod));

  const envio = datos.tipo === 'delivery' ? Number(cfg.costo_envio) || 0 : 0;
  const r = db
    .prepare(
      `INSERT INTO pedidos (codigo, tipo, mesa_id, mesero_id, cliente_id, reserva_id, cliente_nombre, cliente_telefono,
        direccion, referencia, notas, costo_envio, promocion_id, metodo_pago, creado, actualizado)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(cod, datos.tipo, datos.mesa_id ?? null, datos.mesero_id ?? null, datos.cliente_id ?? null, datos.reserva_id ?? null,
      datos.cliente_nombre ?? null, datos.cliente_telefono ?? null, datos.direccion ?? null, datos.referencia ?? null,
      datos.notas ?? null, envio, datos.promocion_id ?? null, datos.metodo_pago ?? null, t, t);
  const id = r.lastInsertRowid;
  insertarItems(id, listos);
  recalcularEstado(id);
  recalcularTotales(id);
  return id;
}

/* -------------------------- Promociones -------------------------- */

/** ¿Aplica la promoción a este pedido hoy? Devuelve {aplica, descuento, motivo} */
export function evaluarPromocion(promo, pedido, { codigo: cod, ignorarCodigo = false, fecha = new Date() } = {}) {
  const f = hoy(fecha);
  const no = (motivo) => ({ aplica: false, descuento: 0, motivo });
  if (!promo.activa) return no('Promoción desactivada');
  if (promo.fecha_inicio && f < promo.fecha_inicio) return no('Aún no empieza');
  if (promo.fecha_fin && f > promo.fecha_fin) return no('Ya terminó');
  if (promo.dias) {
    const dias = promo.dias.split(',').filter(Boolean).map(Number);
    if (dias.length && !dias.includes(fecha.getDay())) return no('No aplica hoy');
  }
  const canal = pedido.tipo === 'mesa' ? 'mesa' : 'delivery';
  if (promo.canal !== 'todos' && promo.canal !== canal) return no(`Solo para ${promo.canal}`);
  if (pedido.subtotal < promo.monto_minimo) return no(`Consumo mínimo S/ ${promo.monto_minimo}`);
  if (promo.codigo && !ignorarCodigo && (cod || '').toUpperCase() !== promo.codigo.toUpperCase())
    return no('Requiere código');
  let descuento = 0;
  if (promo.tipo === 'porcentaje') descuento = (pedido.subtotal * promo.valor) / 100;
  if (promo.tipo === 'monto') descuento = Math.min(promo.valor, pedido.subtotal);
  return { aplica: true, descuento: redondear(descuento), motivo: '' };
}

export function promocionesAplicables(pedido, cod) {
  return db
    .prepare('SELECT * FROM promociones WHERE activa = 1 ORDER BY id DESC')
    .all()
    .map((pr) => ({ ...pr, ...evaluarPromocion(pr, pedido, { codigo: cod }) }));
}

/**
 * Cotiza un pedido del cliente antes de enviarlo: subtotal, envío, promociones que
 * aplican, descuento, total y puntos que ganará. Todo lo calcula el servidor.
 */
export function cotizarPedido({ tipo, items, promocion_id, codigo_promo }) {
  const cfg = getConfig();
  const listos = prepararItems(items);
  const subtotal = redondear(listos.reduce((s, i) => s + i.precio * i.cantidad, 0));
  const costo_envio = tipo === 'delivery' ? Number(cfg.costo_envio) || 0 : 0;
  const base = { tipo, subtotal };
  const cod = (codigo_promo || '').trim().toUpperCase();
  const todas = db.prepare('SELECT * FROM promociones WHERE activa = 1 ORDER BY id').all();
  // Las que piden cupón solo aparecen si el cliente escribió ese cupón
  const promociones = todas
    .filter((p) => !p.codigo || p.codigo.toUpperCase() === cod)
    .map((p) => ({ id: p.id, nombre: p.nombre, descripcion: p.descripcion, tipo: p.tipo, valor: p.valor, regalo: p.regalo, codigo: p.codigo, ...evaluarPromocion(p, base, { codigo: cod }) }));
  let cupon = null;
  if (cod) {
    const conCodigo = todas.find((p) => p.codigo && p.codigo.toUpperCase() === cod);
    const ev = conCodigo && promociones.find((p) => p.id === conCodigo.id);
    cupon = !conCodigo ? { valido: false, mensaje: `El cupón ${cod} no existe. Revisa que esté bien escrito.` }
      : ev.aplica ? { valido: true, mensaje: `Cupón ${cod} aplicado`, promocion_id: conCodigo.id }
        : { valido: false, mensaje: `El cupón ${cod} no aplica: ${ev.motivo}` };
  }
  const elegida = promocion_id ? promociones.find((p) => p.id === Number(promocion_id) && p.aplica) : null;
  const descuento = elegida?.descuento || 0;
  const total = redondear(Math.max(0, subtotal + costo_envio - descuento));
  const mult = elegida?.tipo === 'puntos_extra' ? Math.max(1, elegida.valor) : 1;
  return {
    subtotal, costo_envio, descuento, total,
    puntos: Math.floor(total * (Number(cfg.puntos_por_sol) || 0) * mult),
    promocion: elegida || null,
    promociones: promociones.filter((p) => p.aplica),
    cupon,
  };
}

/* ---------------------------- Puntos ---------------------------- */

export function moverPuntos(clienteId, puntos, motivo, pedidoId = null) {
  if (!puntos) return;
  db.prepare('UPDATE usuarios SET puntos = MAX(0, puntos + ?) WHERE id = ?').run(puntos, clienteId);
  db.prepare('INSERT INTO movimientos_puntos (cliente_id, puntos, motivo, pedido_id, fecha) VALUES (?,?,?,?,?)')
    .run(clienteId, puntos, motivo, pedidoId, ahora());
  emitir(`usuario:${clienteId}`, 'puntos', {});
}

/* --------------------------- Inventario --------------------------- */

/** Descuenta insumos según la receta de los platos que salieron de cocina */
export function consumirInventario(items, pedidoId, usuarioId) {
  const receta = db.prepare(
    'SELECT r.insumo_id, r.cantidad, i.costo_unitario FROM recetas r JOIN insumos i ON i.id = r.insumo_id WHERE r.producto_id = ?'
  );
  const bajar = db.prepare('UPDATE insumos SET stock = stock - ? WHERE id = ?');
  const mov = db.prepare(
    `INSERT INTO movimientos (insumo_id, tipo, cantidad, costo_total, nota, pedido_id, usuario_id, fecha)
     VALUES (?, 'consumo', ?, ?, ?, ?, ?, ?)`
  );
  const tocados = new Set();
  for (const it of items) {
    if (!it.producto_id) continue;
    for (const r of receta.all(it.producto_id)) {
      const cant = r.cantidad * it.cantidad;
      bajar.run(cant, r.insumo_id);
      mov.run(r.insumo_id, cant, redondear(cant * r.costo_unitario), `${it.cantidad}× ${it.nombre}`, pedidoId, usuarioId, ahora());
      tocados.add(r.insumo_id);
    }
  }
  for (const id of tocados) {
    const ins = db.prepare('SELECT * FROM insumos WHERE id = ?').get(id);
    if (ins.stock <= ins.stock_minimo) emitir('rol:admin', 'alerta_stock', ins);
  }
}

/** Costo teórico de un plato según su receta */
export function costoReceta(productoId) {
  const r = db
    .prepare(
      'SELECT COALESCE(SUM(r.cantidad * i.costo_unitario), 0) AS c FROM recetas r JOIN insumos i ON i.id = r.insumo_id WHERE r.producto_id = ?'
    )
    .get(productoId);
  return redondear(r.c);
}
