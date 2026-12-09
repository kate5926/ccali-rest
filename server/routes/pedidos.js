import { Router } from 'express';
import { db, getConfig, tx } from '../db.js';
import { requiere, PERSONAL } from '../auth.js';
import { h, HttpError, ahora, hoy } from '../util.js';
import {
  cargarPedido, cargarPedidos, crearPedido, cotizarPedido, notificarPedido, prepararItems, insertarItems,
  recalcularEstado, recalcularTotales, promocionesAplicables, evaluarPromocion, moverPuntos,
  consumirInventario, ESTADOS_ABIERTOS,
} from '../servicios.js';
import { emitir } from '../realtime.js';

const r = Router();
const abiertos = ESTADOS_ABIERTOS.map((e) => `'${e}'`).join(',');

function obtener(id) {
  const p = cargarPedido(id);
  if (!p) throw new HttpError(404, 'Pedido no encontrado');
  return p;
}

function puedeVer(usuario, p) {
  if (PERSONAL.includes(usuario.rol)) return true;
  return p.cliente_id === usuario.id;
}

/* ------------------------------ Consultas ------------------------------ */

// Pedidos activos (cocina, meseros, delivery, admin)
r.get('/activos', requiere(...PERSONAL), h(async (_req, res) => {
  res.json(cargarPedidos(`p.estado IN (${abiertos})`));
}));

// Historial con filtros (admin)
r.get('/', requiere('admin', 'mesero'), h(async (req, res) => {
  const { desde = hoy(), hasta = hoy(), estado, tipo } = req.query;
  const cond = ['date(p.creado) BETWEEN ? AND ?'];
  const params = [desde, hasta];
  if (estado) { cond.push('p.estado = ?'); params.push(estado); }
  if (tipo) { cond.push('p.tipo = ?'); params.push(tipo); }
  if (req.usuario.rol === 'mesero') { cond.push('p.mesero_id = ?'); params.push(req.usuario.id); }
  res.json(cargarPedidos(cond.join(' AND '), params));
}));

// Pedidos del cliente que inició sesión
r.get('/mios', requiere('cliente'), h(async (req, res) => {
  res.json(cargarPedidos('p.cliente_id = ?', [req.usuario.id]).slice(0, 30));
}));

// Entregas del día del repartidor y lo cobrado por método de pago (para cuadrar con caja).
// El admin ve las de todos los repartidores.
r.get('/mis-entregas', requiere('delivery', 'admin'), h(async (req, res) => {
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha || '') ? req.query.fecha : hoy();
  const cond = ["p.tipo = 'delivery'", "p.estado = 'cerrado'", 'date(p.cerrado_en) = ?'];
  const params = [fecha];
  if (req.usuario.rol === 'delivery') { cond.push('p.repartidor_id = ?'); params.push(req.usuario.id); }
  const entregas = cargarPedidos(cond.join(' AND '), params);
  const porMetodo = {};
  for (const p of entregas) {
    const m = (porMetodo[p.metodo_pago] ||= { metodo: p.metodo_pago, cantidad: 0, total: 0 });
    m.cantidad++;
    m.total = Math.round((m.total + p.total) * 100) / 100;
  }
  res.json({
    fecha,
    entregas,
    cantidad: entregas.length,
    total: Math.round(entregas.reduce((t, p) => t + p.total, 0) * 100) / 100,
    porMetodo: Object.values(porMetodo).sort((a, b) => b.total - a.total),
  });
}));

r.get('/:id', requiere(), h(async (req, res) => {
  const p = obtener(req.params.id);
  if (!puedeVer(req.usuario, p)) throw new HttpError(403, 'No puedes ver este pedido');
  res.json(p);
}));

/* ------------------------------ Crear ------------------------------ */

// El cliente ve el total, el descuento y los puntos antes de confirmar (calculados aquí, no en el celular)
r.post('/cotizar', requiere(), h(async (req, res) => {
  const b = req.body || {};
  if (!['delivery', 'recojo', 'mesa'].includes(b.tipo)) throw new HttpError(400, 'Elige delivery o recojo en tienda');
  res.json(cotizarPedido(b));
}));

const METODOS_AL_RECIBIR = ['efectivo', 'yape', 'plin', 'tarjeta'];

r.post('/', requiere(), h(async (req, res) => {
  const u = req.usuario;
  const b = req.body || {};
  const cfg = getConfig();
  let id;

  if (u.rol === 'cliente') {
    if (!['delivery', 'recojo'].includes(b.tipo)) throw new HttpError(400, 'Elige delivery o recojo en tienda');
    if (b.tipo === 'delivery' && cfg.delivery_activo !== '1') throw new HttpError(409, 'El delivery no está disponible ahora');
    if (b.tipo === 'delivery' && !b.direccion?.trim()) throw new HttpError(400, 'Escribe la dirección de entrega');
    const cli = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(u.id);
    const tel = String(b.telefono || cli.telefono || '').trim();
    if (!/^\d{9}$/.test(tel)) throw new HttpError(400, 'Escribe tu celular de 9 dígitos para que podamos llamarte');
    if (b.metodo_pago && !METODOS_AL_RECIBIR.includes(b.metodo_pago)) throw new HttpError(400, 'Elige cómo pagarás: efectivo, Yape, Plin o tarjeta');
    let promocionId = null;
    if (b.promocion_id) {
      const promo = db.prepare('SELECT * FROM promociones WHERE id = ?').get(b.promocion_id);
      const sub = prepararItems(b.items).reduce((s, i) => s + i.precio * i.cantidad, 0);
      const ev = promo && evaluarPromocion(promo, { tipo: b.tipo, subtotal: sub }, { codigo: b.codigo_promo });
      if (!ev?.aplica) throw new HttpError(409, `La promoción no aplica: ${ev?.motivo || ''}`);
      promocionId = promo.id;
    }
    id = tx(() => crearPedido({
      tipo: b.tipo, cliente_id: u.id, cliente_nombre: cli.nombre,
      cliente_telefono: tel, direccion: b.direccion || null,
      referencia: b.referencia || null, notas: b.notas || null, promocion_id: promocionId, metodo_pago: b.metodo_pago || null,
    }, b.items, u))();
  } else if (['admin', 'mesero'].includes(u.rol)) {
    const tipo = b.tipo || 'mesa';
    if (tipo === 'mesa') {
      const mesa = db.prepare('SELECT * FROM mesas WHERE id = ? AND activa = 1').get(b.mesa_id);
      if (!mesa) throw new HttpError(400, 'Selecciona una mesa');
      // Si la mesa ya tiene una cuenta abierta, los productos se agregan a esa cuenta
      const abierto = db.prepare(`SELECT id FROM pedidos WHERE mesa_id = ? AND estado IN (${abiertos})`).get(mesa.id);
      if (abierto) {
        tx(() => {
          insertarItems(abierto.id, prepararItems(b.items), { agregado: true });
          recalcularEstado(abierto.id);
          recalcularTotales(abierto.id);
        })();
        return res.json(notificarPedido(abierto.id));
      }
    }
    if (tipo === 'delivery' && !b.direccion?.trim()) throw new HttpError(400, 'Falta la dirección');
    id = tx(() => crearPedido({
      tipo, mesa_id: tipo === 'mesa' ? b.mesa_id : null, mesero_id: u.id,
      cliente_nombre: b.cliente_nombre || null, cliente_telefono: b.cliente_telefono || null,
      direccion: b.direccion || null, referencia: b.referencia || null, notas: b.notas || null,
    }, b.items, u))();
  } else {
    throw new HttpError(403, 'Tu rol no puede crear pedidos');
  }
  const p = notificarPedido(id, 'pedido_nuevo');
  res.status(201).json(p);
}));

// Agregar productos a un pedido abierto
r.post('/:id/items', requiere('admin', 'mesero'), h(async (req, res) => {
  const p = obtener(req.params.id);
  if (!ESTADOS_ABIERTOS.includes(p.estado)) throw new HttpError(409, 'El pedido ya está cerrado');
  tx(() => {
    insertarItems(p.id, prepararItems(req.body.items), { agregado: true });
    recalcularEstado(p.id);
    recalcularTotales(p.id);
  })();
  res.json(notificarPedido(p.id, 'pedido_nuevo'));
}));

// Anular un producto (solo si cocina aún no lo empezó, salvo admin)
r.delete('/:id/items/:itemId', requiere('admin', 'mesero'), h(async (req, res) => {
  const p = obtener(req.params.id);
  const it = p.items.find((i) => i.id === Number(req.params.itemId));
  if (!it) throw new HttpError(404, 'Producto no encontrado en el pedido');
  if (req.usuario.rol !== 'admin' && !(it.estado === 'pendiente' || (it.estado === 'listo' && !it.va_a_cocina)))
    throw new HttpError(409, 'Cocina ya empezó este plato. Pide al administrador que lo anule.');
  tx(() => {
    db.prepare("UPDATE pedido_items SET estado = 'anulado' WHERE id = ?").run(it.id);
    recalcularEstado(p.id);
    recalcularTotales(p.id);
  })();
  res.json(notificarPedido(p.id));
}));

/* ------------------------------ Cocina ------------------------------ */

r.patch('/:id/cocina', requiere('cocinero', 'admin'), h(async (req, res) => {
  const p = obtener(req.params.id);
  const { accion } = req.body;
  if (!['empezar', 'listo'].includes(accion)) throw new HttpError(400, 'Acción no válida');
  tx(() => {
    if (accion === 'empezar') {
      db.prepare("UPDATE pedido_items SET estado = 'preparando' WHERE pedido_id = ? AND estado = 'pendiente'").run(p.id);
    } else {
      const saliendo = p.items.filter((i) => ['pendiente', 'preparando'].includes(i.estado));
      db.prepare("UPDATE pedido_items SET estado = 'listo' WHERE pedido_id = ? AND estado IN ('pendiente','preparando')").run(p.id);
      consumirInventario(saliendo, p.id, req.usuario.id);
    }
    recalcularEstado(p.id);
  })();
  const act = notificarPedido(p.id);
  if (accion === 'listo') {
    const aviso = { id: act.id, codigo: act.codigo, tipo: act.tipo, mesa_numero: act.mesa_numero };
    if (act.mesero_id) emitir(`usuario:${act.mesero_id}`, 'pedido_listo', aviso);
    else emitir('rol:mesero', 'pedido_listo', aviso);
    if (act.tipo === 'delivery') emitir('rol:delivery', 'pedido_listo', aviso);
  }
  res.json(act);
}));

/* --------------------------- Servir / Delivery --------------------------- */

r.patch('/:id/servido', requiere('admin', 'mesero'), h(async (req, res) => {
  const p = obtener(req.params.id);
  if (p.estado !== 'listo') throw new HttpError(409, 'El pedido aún no está listo');
  db.prepare("UPDATE pedidos SET estado = 'servido', entregado_en = ?, actualizado = ? WHERE id = ?").run(ahora(), ahora(), p.id);
  res.json(notificarPedido(p.id));
}));

// El repartidor toma un pedido listo
r.post('/:id/tomar', requiere('delivery', 'admin'), h(async (req, res) => {
  const p = obtener(req.params.id);
  if (p.tipo !== 'delivery') throw new HttpError(409, 'No es un pedido delivery');
  if (p.repartidor_id && p.repartidor_id !== req.usuario.id && req.usuario.rol !== 'admin')
    throw new HttpError(409, `Ya lo tomó ${p.repartidor_nombre}`);
  if (p.estado !== 'listo') throw new HttpError(409, 'El pedido aún está en cocina');
  const repartidor = req.usuario.rol === 'admin' && req.body.repartidor_id ? req.body.repartidor_id : req.usuario.id;
  // Una sola operación condicionada: si otro repartidor lo tomó un instante antes, no cambia nada
  const cambio = db.prepare(
    "UPDATE pedidos SET repartidor_id = ?, estado = 'en_camino', actualizado = ? WHERE id = ? AND estado = 'listo' AND (repartidor_id IS NULL OR repartidor_id = ? OR ? = 'admin')"
  ).run(repartidor, ahora(), p.id, req.usuario.id, req.usuario.rol);
  if (!cambio.changes) throw new HttpError(409, 'Otro repartidor acaba de tomar este pedido');
  res.json(notificarPedido(p.id));
}));

// Asignar repartidor sin cambiar estado (admin)
r.patch('/:id/repartidor', requiere('admin'), h(async (req, res) => {
  const p = obtener(req.params.id);
  db.prepare('UPDATE pedidos SET repartidor_id = ?, actualizado = ? WHERE id = ?').run(req.body.repartidor_id || null, ahora(), p.id);
  res.json(notificarPedido(p.id));
}));

/* ------------------------------ Cobro ------------------------------ */

r.get('/:id/promociones', requiere(), h(async (req, res) => {
  const p = obtener(req.params.id);
  if (!puedeVer(req.usuario, p)) throw new HttpError(403, 'Sin permiso');
  res.json(promocionesAplicables(p, req.query.codigo));
}));

r.post('/:id/cobrar', requiere('admin', 'mesero', 'delivery'), h(async (req, res) => {
  const p = obtener(req.params.id);
  const u = req.usuario;
  const b = req.body || {};
  if (!ESTADOS_ABIERTOS.includes(p.estado)) throw new HttpError(409, 'Este pedido ya fue cobrado o cancelado');
  if (u.rol === 'delivery' && p.repartidor_id !== u.id) throw new HttpError(403, 'Este pedido no es tuyo');
  if (['pendiente', 'preparando'].includes(p.estado) && !(u.rol === 'admin' && b.forzar))
    throw new HttpError(409, 'Aún hay platos en cocina. Espera a que estén listos.');
  if (!['efectivo', 'yape', 'plin', 'tarjeta', 'transferencia'].includes(b.metodo_pago))
    throw new HttpError(400, 'Elige el método de pago');

  const cfg = getConfig();
  tx(() => {
    // Promoción elegida al cobrar
    if (b.promocion_id !== undefined) {
      let promoId = null;
      if (b.promocion_id) {
        const promo = db.prepare('SELECT * FROM promociones WHERE id = ?').get(b.promocion_id);
        const ev = promo && evaluarPromocion(promo, p, { codigo: b.codigo_promo });
        if (!ev?.aplica) throw new HttpError(409, `La promoción no aplica: ${ev?.motivo || ''}`);
        promoId = promo.id;
        if (promo.tipo === 'regalo' && promo.regalo && !p.items.some((i) => i.es_regalo)) {
          insertarItems(p.id, [{ nombre: `🎁 ${promo.regalo}`, precio: 0, cantidad: 1, notas: promo.nombre, es_regalo: 1, va_a_cocina: 0 }]);
        }
      }
      db.prepare('UPDATE pedidos SET promocion_id = ? WHERE id = ?').run(promoId, p.id);
    }
    recalcularTotales(p.id);

    // Cliente para acumular puntos (por teléfono, si no estaba vinculado)
    let clienteId = p.cliente_id;
    if (!clienteId && b.cliente_telefono) {
      const c = db.prepare("SELECT id FROM usuarios WHERE rol = 'cliente' AND telefono = ?").get(String(b.cliente_telefono).trim());
      if (!c) throw new HttpError(404, 'No hay un cliente registrado con ese teléfono');
      clienteId = c.id;
    }
    const act = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(p.id);
    let puntos = 0;
    if (clienteId) {
      let mult = 1;
      if (act.promocion_id) {
        const promo = db.prepare('SELECT * FROM promociones WHERE id = ?').get(act.promocion_id);
        if (promo?.tipo === 'puntos_extra') mult = Math.max(1, promo.valor);
      }
      puntos = Math.floor(act.total * (Number(cfg.puntos_por_sol) || 0) * mult);
      moverPuntos(clienteId, puntos, `Compra pedido ${p.codigo}`, p.id);
    }
    const t = ahora();
    db.prepare(
      `UPDATE pedidos SET estado = 'cerrado', pagado = 1, metodo_pago = ?, cliente_id = ?, puntos_ganados = ?,
        cerrado_en = ?, entregado_en = COALESCE(entregado_en, ?), actualizado = ? WHERE id = ?`
    ).run(b.metodo_pago, clienteId, puntos, t, t, t, p.id);
    // Cierra la reserva vinculada
    if (p.reserva_id) db.prepare("UPDATE reservas SET estado = 'completada' WHERE id = ?").run(p.reserva_id);
  })();
  res.json(notificarPedido(p.id));
}));

/* ------------------------------ Cancelar ------------------------------ */

r.post('/:id/cancelar', requiere(), h(async (req, res) => {
  const p = obtener(req.params.id);
  const u = req.usuario;
  if (!ESTADOS_ABIERTOS.includes(p.estado)) throw new HttpError(409, 'El pedido ya no se puede cancelar');
  const sinEmpezar = p.items.every((i) => ['pendiente', 'anulado'].includes(i.estado) || i.es_regalo || !i.va_a_cocina);
  const permitido =
    u.rol === 'admin' ||
    (u.rol === 'mesero' && sinEmpezar) ||
    (u.rol === 'cliente' && p.cliente_id === u.id && p.estado === 'pendiente' && sinEmpezar);
  if (!permitido) throw new HttpError(403, 'Solo se puede cancelar si cocina no empezó (o pídelo al administrador)');
  db.prepare("UPDATE pedidos SET estado = 'cancelado', notas = TRIM(COALESCE(notas,'') || ' ' || ?), actualizado = ? WHERE id = ?")
    .run(req.body?.motivo ? `[Cancelado: ${req.body.motivo}]` : '[Cancelado]', ahora(), p.id);
  res.json(notificarPedido(p.id));
}));

export default r;
