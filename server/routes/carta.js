// Administración de la carta (categorías y productos) y mesas
import { Router } from 'express';
import { db } from '../db.js';
import { requiere, PERSONAL } from '../auth.js';
import { h, HttpError, hoy, ahora } from '../util.js';
import { emitir } from '../realtime.js';
import { costoReceta, ESTADOS_ABIERTOS } from '../servicios.js';

const r = Router();
const num = (v, d = 0) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? d : Number(v));
const avisarCarta = () => emitir('personal', 'carta', {});

/* ----------------------------- Categorías ----------------------------- */

r.get('/categorias', requiere(...PERSONAL), (_req, res) => {
  res.json(db.prepare('SELECT * FROM categorias ORDER BY orden, id').all());
});

r.post('/categorias', requiere('admin'), h(async (req, res) => {
  const { nombre, icono, orden, va_a_cocina = 1 } = req.body;
  if (!nombre?.trim()) throw new HttpError(400, 'Escribe el nombre de la categoría');
  const i = db.prepare('INSERT INTO categorias (nombre, icono, orden, va_a_cocina) VALUES (?,?,?,?)')
    .run(nombre.trim(), icono || '🍽️', num(orden), va_a_cocina ? 1 : 0);
  avisarCarta();
  res.status(201).json({ id: i.lastInsertRowid });
}));

r.put('/categorias/:id', requiere('admin'), h(async (req, res) => {
  const { nombre, icono, orden, va_a_cocina, activa } = req.body;
  db.prepare('UPDATE categorias SET nombre = ?, icono = ?, orden = ?, va_a_cocina = ?, activa = ? WHERE id = ?')
    .run(nombre, icono, num(orden), va_a_cocina ? 1 : 0, activa === 0 || activa === false ? 0 : 1, req.params.id);
  avisarCarta();
  res.json({ ok: true });
}));

r.delete('/categorias/:id', requiere('admin'), h(async (req, res) => {
  const n = db.prepare('SELECT COUNT(*) n FROM productos WHERE categoria_id = ? AND eliminado = 0').get(req.params.id).n;
  if (n) throw new HttpError(409, 'Primero mueve o elimina los productos de esta categoría');
  db.prepare('DELETE FROM categorias WHERE id = ?').run(req.params.id);
  avisarCarta();
  res.json({ ok: true });
}));

/* ------------------------------ Productos ------------------------------ */

r.get('/productos', requiere(...PERSONAL), (_req, res) => {
  const lista = db.prepare(
    `SELECT p.*, c.nombre AS categoria FROM productos p JOIN categorias c ON c.id = p.categoria_id
     WHERE p.eliminado = 0 ORDER BY c.orden, p.orden, p.id`
  ).all();
  res.json(lista.map((p) => ({ ...p, costo: costoReceta(p.id) })));
});

function datosProducto(b) {
  if (!b.nombre?.trim()) throw new HttpError(400, 'Escribe el nombre del producto');
  if (!(Number(b.precio) > 0)) throw new HttpError(400, 'El precio debe ser mayor a 0');
  return [
    Number(b.categoria_id), b.nombre.trim(), b.descripcion?.trim() || '', Number(b.precio),
    b.precio2 === '' || b.precio2 == null ? null : Number(b.precio2),
    b.nombre_precio1 || 'Regular', b.nombre_precio2 || 'Grande', b.imagen || null,
    b.disponible === false || b.disponible === 0 ? 0 : 1, b.destacado ? 1 : 0, num(b.orden),
  ];
}

r.post('/productos', requiere('admin'), h(async (req, res) => {
  const i = db.prepare(
    `INSERT INTO productos (categoria_id, nombre, descripcion, precio, precio2, nombre_precio1, nombre_precio2, imagen, disponible, destacado, orden)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(...datosProducto(req.body));
  avisarCarta();
  res.status(201).json({ id: i.lastInsertRowid });
}));

r.put('/productos/:id', requiere('admin'), h(async (req, res) => {
  db.prepare(
    `UPDATE productos SET categoria_id=?, nombre=?, descripcion=?, precio=?, precio2=?, nombre_precio1=?, nombre_precio2=?,
     imagen=?, disponible=?, destacado=?, orden=? WHERE id = ?`
  ).run(...datosProducto(req.body), req.params.id);
  avisarCarta();
  res.json({ ok: true });
}));

// Marcar agotado / disponible (cocina y admin)
r.patch('/productos/:id/disponible', requiere('admin', 'cocinero'), h(async (req, res) => {
  db.prepare('UPDATE productos SET disponible = ? WHERE id = ?').run(req.body.disponible ? 1 : 0, req.params.id);
  avisarCarta();
  res.json({ ok: true });
}));

r.delete('/productos/:id', requiere('admin'), h(async (req, res) => {
  db.prepare('UPDATE productos SET eliminado = 1 WHERE id = ?').run(req.params.id);
  avisarCarta();
  res.json({ ok: true });
}));

/* -------------------------------- Mesas -------------------------------- */

r.get('/mesas', requiere(...PERSONAL), (_req, res) => {
  const mesas = db.prepare('SELECT * FROM mesas ORDER BY numero').all();
  const estados = ESTADOS_ABIERTOS.map((e) => `'${e}'`).join(',');
  const abiertos = db.prepare(
    `SELECT p.id, p.mesa_id, p.estado, p.total, p.creado, u.nombre AS mesero_nombre,
       (SELECT COUNT(*) FROM pedido_items i WHERE i.pedido_id = p.id AND i.estado != 'anulado') AS n_items
     FROM pedidos p LEFT JOIN usuarios u ON u.id = p.mesero_id
     WHERE p.tipo = 'mesa' AND p.estado IN (${estados})`
  ).all();
  const reservas = db.prepare(
    "SELECT mesa_id, hora, nombre FROM reservas WHERE fecha = ? AND estado IN ('pendiente','confirmada') AND mesa_id IS NOT NULL"
  ).all(hoy());
  res.json(mesas.map((m) => ({
    ...m,
    pedido: abiertos.find((p) => p.mesa_id === m.id) || null,
    reserva: reservas.find((x) => x.mesa_id === m.id) || null,
  })));
});

r.post('/mesas', requiere('admin'), h(async (req, res) => {
  const { numero, capacidad = 4, zona = 'Salón' } = req.body;
  if (!numero) throw new HttpError(400, 'Indica el número de mesa');
  if (db.prepare('SELECT 1 FROM mesas WHERE numero = ?').get(numero)) throw new HttpError(409, 'Ya existe esa mesa');
  db.prepare('INSERT INTO mesas (numero, capacidad, zona) VALUES (?,?,?)').run(numero, capacidad, zona);
  emitir('personal', 'mesas', {});
  res.status(201).json({ ok: true });
}));

r.put('/mesas/:id', requiere('admin'), h(async (req, res) => {
  const { numero, capacidad, zona, activa } = req.body;
  db.prepare('UPDATE mesas SET numero = ?, capacidad = ?, zona = ?, activa = ? WHERE id = ?')
    .run(numero, capacidad, zona, activa ? 1 : 0, req.params.id);
  emitir('personal', 'mesas', {});
  res.json({ ok: true });
}));

/* ------------------------------ Llamados de mesa ------------------------------ */

// Llamados pendientes de hoy (los de días anteriores ya no importan)
r.get('/llamados', requiere('admin', 'mesero'), (_req, res) => {
  res.json(db.prepare(
    `SELECT l.id, m.numero AS mesa, l.motivo, l.creado AS hora FROM llamados l JOIN mesas m ON m.id = l.mesa_id
     WHERE l.atendido_en IS NULL AND date(l.creado) = ? ORDER BY l.id`
  ).all(hoy()));
});

r.patch('/llamados/:id/atender', requiere('admin', 'mesero'), h(async (req, res) => {
  const l = db.prepare('SELECT * FROM llamados WHERE id = ?').get(req.params.id);
  if (!l) throw new HttpError(404, 'Llamado no encontrado');
  if (!l.atendido_en) db.prepare('UPDATE llamados SET atendido_por = ?, atendido_en = ? WHERE id = ?').run(req.usuario.id, ahora(), l.id);
  emitir(['rol:mesero'], 'llamado_atendido', { id: l.id, por: req.usuario.nombre });
  emitir(['rol:admin'], 'llamado_atendido', { id: l.id, por: req.usuario.nombre });
  res.json({ ok: true });
}));

export default r;
