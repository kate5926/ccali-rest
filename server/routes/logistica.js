// Logística: insumos, stock, movimientos, proveedores y recetas
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requiere } from '../auth.js';
import { h, HttpError, ahora, hoy, redondear } from '../util.js';
import { emitir } from '../realtime.js';

const r = Router();
r.use(requiere('admin'));

/* ------------------------------- Insumos ------------------------------- */

r.get('/insumos', (_req, res) => {
  res.json(db.prepare(
    `SELECT i.*, p.nombre AS proveedor, (i.stock <= i.stock_minimo) AS bajo
     FROM insumos i LEFT JOIN proveedores p ON p.id = i.proveedor_id WHERE i.activo = 1 ORDER BY bajo DESC, i.nombre`
  ).all());
});

const datosInsumo = (b) => {
  if (!b.nombre?.trim()) throw new HttpError(400, 'Escribe el nombre del insumo');
  return [b.nombre.trim(), b.unidad || 'kg', b.categoria || 'General', Number(b.stock_minimo) || 0,
    Number(b.costo_unitario) || 0, b.proveedor_id || null];
};

r.post('/insumos', h(async (req, res) => {
  const i = db.prepare('INSERT INTO insumos (nombre, unidad, categoria, stock_minimo, costo_unitario, proveedor_id, stock) VALUES (?,?,?,?,?,?,?)')
    .run(...datosInsumo(req.body), Number(req.body.stock) || 0);
  res.status(201).json({ id: i.lastInsertRowid });
}));

r.put('/insumos/:id', h(async (req, res) => {
  db.prepare('UPDATE insumos SET nombre=?, unidad=?, categoria=?, stock_minimo=?, costo_unitario=?, proveedor_id=? WHERE id = ?')
    .run(...datosInsumo(req.body), req.params.id);
  res.json({ ok: true });
}));

r.delete('/insumos/:id', h(async (req, res) => {
  db.prepare('UPDATE insumos SET activo = 0 WHERE id = ?').run(req.params.id);
  db.prepare('DELETE FROM recetas WHERE insumo_id = ?').run(req.params.id);
  res.json({ ok: true });
}));

// Registrar entrada (compra), salida, merma o ajuste de inventario
r.post('/insumos/:id/movimiento', h(async (req, res) => {
  const ins = db.prepare('SELECT * FROM insumos WHERE id = ?').get(req.params.id);
  if (!ins) throw new HttpError(404, 'Insumo no encontrado');
  const { tipo, nota, registrar_gasto } = req.body;
  let cantidad = Number(req.body.cantidad);
  if (!['entrada', 'salida', 'merma', 'ajuste'].includes(tipo)) throw new HttpError(400, 'Tipo de movimiento no válido');
  if (!(cantidad >= 0) || (tipo !== 'ajuste' && cantidad === 0)) throw new HttpError(400, 'Cantidad no válida');

  tx(() => {
    let costoTotal = 0;
    if (tipo === 'entrada') {
      costoTotal = Number(req.body.costo_total) || redondear(cantidad * ins.costo_unitario);
      // Costo promedio ponderado
      const nuevoStock = ins.stock + cantidad;
      const nuevoCosto = nuevoStock > 0 ? (Math.max(ins.stock, 0) * ins.costo_unitario + costoTotal) / (Math.max(ins.stock, 0) + cantidad) : ins.costo_unitario;
      db.prepare('UPDATE insumos SET stock = ?, costo_unitario = ? WHERE id = ?').run(nuevoStock, Math.round(nuevoCosto * 10000) / 10000, ins.id);
      if (registrar_gasto && costoTotal > 0) {
        db.prepare('INSERT INTO gastos (categoria, descripcion, monto, fecha, usuario_id, creado) VALUES (?,?,?,?,?,?)')
          .run('Insumos', `Compra: ${cantidad} ${ins.unidad} de ${ins.nombre}`, costoTotal, hoy(), req.usuario.id, ahora());
      }
    } else if (tipo === 'ajuste') {
      // La cantidad es el stock contado físicamente
      const dif = cantidad - ins.stock;
      db.prepare('UPDATE insumos SET stock = ? WHERE id = ?').run(cantidad, ins.id);
      costoTotal = redondear(Math.abs(dif) * ins.costo_unitario);
      cantidad = dif;
    } else {
      db.prepare('UPDATE insumos SET stock = stock - ? WHERE id = ?').run(cantidad, ins.id);
      costoTotal = redondear(cantidad * ins.costo_unitario);
    }
    db.prepare('INSERT INTO movimientos (insumo_id, tipo, cantidad, costo_total, nota, usuario_id, fecha) VALUES (?,?,?,?,?,?,?)')
      .run(ins.id, tipo, cantidad, costoTotal, nota || null, req.usuario.id, ahora());
  })();
  const act = db.prepare('SELECT * FROM insumos WHERE id = ?').get(ins.id);
  if (act.stock <= act.stock_minimo) emitir('rol:admin', 'alerta_stock', act);
  res.json(act);
}));

r.get('/movimientos', (req, res) => {
  const desde = req.query.desde || hoy();
  const hasta = req.query.hasta || hoy();
  const params = [desde, hasta];
  let extra = '';
  if (req.query.insumo_id) { extra = ' AND m.insumo_id = ?'; params.push(req.query.insumo_id); }
  res.json(db.prepare(
    `SELECT m.*, i.nombre AS insumo, i.unidad, u.nombre AS usuario FROM movimientos m
     JOIN insumos i ON i.id = m.insumo_id LEFT JOIN usuarios u ON u.id = m.usuario_id
     WHERE date(m.fecha) BETWEEN ? AND ?${extra} ORDER BY m.id DESC LIMIT 500`
  ).all(...params));
});

/* ------------------------------ Proveedores ------------------------------ */

r.get('/proveedores', (_req, res) => res.json(db.prepare('SELECT * FROM proveedores ORDER BY nombre').all()));

r.post('/proveedores', h(async (req, res) => {
  const { nombre, contacto, telefono, notas } = req.body;
  if (!nombre?.trim()) throw new HttpError(400, 'Escribe el nombre del proveedor');
  const i = db.prepare('INSERT INTO proveedores (nombre, contacto, telefono, notas) VALUES (?,?,?,?)').run(nombre.trim(), contacto, telefono, notas);
  res.status(201).json({ id: i.lastInsertRowid });
}));

r.put('/proveedores/:id', h(async (req, res) => {
  const { nombre, contacto, telefono, notas } = req.body;
  db.prepare('UPDATE proveedores SET nombre=?, contacto=?, telefono=?, notas=? WHERE id = ?').run(nombre, contacto, telefono, notas, req.params.id);
  res.json({ ok: true });
}));

r.delete('/proveedores/:id', h(async (req, res) => {
  db.prepare('UPDATE insumos SET proveedor_id = NULL WHERE proveedor_id = ?').run(req.params.id);
  db.prepare('DELETE FROM proveedores WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
}));

/* -------------------------------- Recetas -------------------------------- */

r.get('/recetas/:productoId', (req, res) => {
  res.json(db.prepare(
    `SELECT r.insumo_id, r.cantidad, i.nombre, i.unidad, i.costo_unitario, ROUND(r.cantidad * i.costo_unitario, 2) AS costo
     FROM recetas r JOIN insumos i ON i.id = r.insumo_id WHERE r.producto_id = ?`
  ).all(req.params.productoId));
});

r.put('/recetas/:productoId', h(async (req, res) => {
  const lineas = Array.isArray(req.body.lineas) ? req.body.lineas : [];
  tx(() => {
    db.prepare('DELETE FROM recetas WHERE producto_id = ?').run(req.params.productoId);
    const ins = db.prepare('INSERT INTO recetas (producto_id, insumo_id, cantidad) VALUES (?,?,?)');
    for (const l of lineas) if (l.insumo_id && Number(l.cantidad) > 0) ins.run(req.params.productoId, l.insumo_id, Number(l.cantidad));
  })();
  res.json({ ok: true });
}));

export default r;
