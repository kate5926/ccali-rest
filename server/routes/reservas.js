import { Router } from 'express';
import { db, getConfig, tx } from '../db.js';
import { requiere, PERSONAL } from '../auth.js';
import { h, HttpError, ahora, hoy } from '../util.js';
import { emitir } from '../realtime.js';
import { prepararItems, crearPedido, notificarPedido } from '../servicios.js';

const r = Router();

function cargar(id) {
  const x = db.prepare(
    `SELECT r.*, m.numero AS mesa_numero FROM reservas r LEFT JOIN mesas m ON m.id = r.mesa_id WHERE r.id = ?`
  ).get(id);
  if (!x) throw new HttpError(404, 'Reserva no encontrada');
  x.items = db.prepare('SELECT * FROM reserva_items WHERE reserva_id = ?').all(id);
  x.total_items = x.items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  return x;
}

const listar = (where, params) =>
  db.prepare(`SELECT id FROM reservas WHERE ${where} ORDER BY fecha, hora`).all(...params).map((x) => cargar(x.id));

const avisar = (x) => {
  emitir('personal', 'reserva', x);
  if (x.cliente_id) emitir(`usuario:${x.cliente_id}`, 'reserva', x);
};

// Personal: por rango de fechas
r.get('/', requiere(...PERSONAL), h(async (req, res) => {
  const desde = req.query.desde || hoy();
  const hasta = req.query.hasta || desde;
  res.json(listar('fecha BETWEEN ? AND ?', [desde, hasta]));
}));

// Lista de preparación para cocina: platos reservados para un día
r.get('/cocina', requiere('cocinero', 'admin'), h(async (req, res) => {
  const fecha = req.query.fecha || hoy();
  const reservas = listar(
    "fecha = ? AND estado IN ('pendiente','confirmada') AND pedido_id IS NULL AND EXISTS (SELECT 1 FROM reserva_items ri WHERE ri.reserva_id = reservas.id)",
    [fecha]
  );
  const totales = {};
  for (const x of reservas) for (const i of x.items) {
    const k = `${i.nombre}${i.variante ? ` (${i.variante})` : ''}`;
    totales[k] = (totales[k] || 0) + i.cantidad;
  }
  res.json({ fecha, reservas, totales: Object.entries(totales).map(([nombre, cantidad]) => ({ nombre, cantidad })) });
}));

r.get('/mias', requiere('cliente'), h(async (req, res) => {
  res.json(listar('cliente_id = ?', [req.usuario.id]).reverse());
}));

r.post('/', requiere('cliente', 'admin', 'mesero'), h(async (req, res) => {
  const b = req.body || {};
  const u = req.usuario;
  if (getConfig().reservas_activas !== '1' && u.rol === 'cliente') throw new HttpError(409, 'Las reservas no están disponibles por ahora');
  const cli = u.rol === 'cliente' ? db.prepare('SELECT * FROM usuarios WHERE id = ?').get(u.id) : null;
  const nombre = b.nombre?.trim() || cli?.nombre;
  const telefono = b.telefono?.trim() || cli?.telefono;
  if (!nombre || !telefono) throw new HttpError(400, 'Nombre y teléfono son obligatorios');
  if (!b.fecha || !b.hora) throw new HttpError(400, 'Elige la fecha y la hora');
  if (b.fecha < hoy()) throw new HttpError(400, 'La fecha ya pasó');
  const tipo = b.tipo === 'platos' ? 'platos' : 'mesa';
  const items = Array.isArray(b.items) && b.items.length ? prepararItems(b.items) : [];
  if (tipo === 'platos' && !items.length) throw new HttpError(400, 'Agrega los platos que deseas reservar');

  const id = tx(() => {
    const i = db.prepare(
      `INSERT INTO reservas (cliente_id, nombre, telefono, fecha, hora, personas, mesa_id, tipo, notas, anticipo, estado, creado)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(cli?.id ?? null, nombre, telefono, b.fecha, b.hora, Math.max(1, parseInt(b.personas, 10) || 2),
      u.rol !== 'cliente' ? b.mesa_id || null : null, tipo, b.notas?.trim() || null,
      u.rol !== 'cliente' ? Number(b.anticipo) || 0 : 0, u.rol === 'cliente' ? 'pendiente' : 'confirmada', ahora());
    const ins = db.prepare('INSERT INTO reserva_items (reserva_id, producto_id, nombre, variante, precio, cantidad, notas) VALUES (?,?,?,?,?,?,?)');
    for (const it of items) ins.run(i.lastInsertRowid, it.producto_id, it.nombre, it.variante, it.precio, it.cantidad, it.notas);
    return i.lastInsertRowid;
  })();
  const x = cargar(id);
  avisar(x);
  res.status(201).json(x);
}));

// Confirmar / cancelar / asignar mesa / anticipo (personal)
r.patch('/:id', requiere('admin', 'mesero'), h(async (req, res) => {
  const x = cargar(req.params.id);
  const b = req.body || {};
  const estado = b.estado ?? x.estado;
  if (!['pendiente', 'confirmada', 'cancelada', 'completada'].includes(estado)) throw new HttpError(400, 'Estado no válido');
  db.prepare('UPDATE reservas SET estado = ?, mesa_id = ?, anticipo = ?, notas = ? WHERE id = ?')
    .run(estado, b.mesa_id !== undefined ? b.mesa_id || null : x.mesa_id, b.anticipo !== undefined ? Number(b.anticipo) || 0 : x.anticipo,
      b.notas !== undefined ? b.notas : x.notas, x.id);
  const act = cargar(x.id);
  avisar(act);
  res.json(act);
}));

// El cliente puede cancelar su reserva si aún no se cumplió
r.post('/:id/cancelar', requiere('cliente'), h(async (req, res) => {
  const x = cargar(req.params.id);
  if (x.cliente_id !== req.usuario.id) throw new HttpError(403, 'No es tu reserva');
  if (!['pendiente', 'confirmada'].includes(x.estado)) throw new HttpError(409, 'Ya no se puede cancelar');
  db.prepare("UPDATE reservas SET estado = 'cancelada' WHERE id = ?").run(x.id);
  const act = cargar(x.id);
  avisar(act);
  res.json(act);
}));

// Llegó el cliente / es hora de preparar: los platos reservados pasan a cocina
r.post('/:id/convertir', requiere('admin', 'mesero'), h(async (req, res) => {
  const x = cargar(req.params.id);
  if (!['pendiente', 'confirmada'].includes(x.estado)) throw new HttpError(409, 'La reserva no está activa');
  if (!x.items.length) throw new HttpError(409, 'La reserva no tiene platos. Toma el pedido normalmente desde la mesa.');
  const mesaId = req.body?.mesa_id || x.mesa_id;
  const id = tx(() => {
    const pid = crearPedido({
      tipo: mesaId ? 'mesa' : 'recojo', mesa_id: mesaId || null, mesero_id: req.usuario.id,
      cliente_id: x.cliente_id, cliente_nombre: x.nombre, cliente_telefono: x.telefono, reserva_id: x.id,
      notas: `Reserva #${x.id}${x.anticipo ? ` · anticipo S/ ${x.anticipo}` : ''}${x.notas ? ` · ${x.notas}` : ''}`,
    }, x.items.map((i) => ({ producto_id: i.producto_id, cantidad: i.cantidad, notas: i.notas,
      variante: i.variante && db.prepare('SELECT nombre_precio2 FROM productos WHERE id = ?').get(i.producto_id)?.nombre_precio2 === i.variante ? '2' : '1' })), req.usuario);
    db.prepare("UPDATE reservas SET estado = 'confirmada', pedido_id = ? WHERE id = ?").run(pid, x.id);
    return pid;
  })();
  avisar(cargar(x.id));
  res.status(201).json(notificarPedido(id, 'pedido_nuevo'));
}));

export default r;
