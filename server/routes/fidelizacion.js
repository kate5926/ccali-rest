// Promociones, puntos, recompensas y canjes
import { Router } from 'express';
import { db, tx } from '../db.js';
import { requiere, PERSONAL } from '../auth.js';
import { h, HttpError, ahora, hoy, sumarDias, codigo, redondear } from '../util.js';
import { moverPuntos } from '../servicios.js';
import { emitir } from '../realtime.js';

const r = Router();

/* ------------------------------ Promociones ------------------------------ */

r.get('/promociones', requiere(...PERSONAL), (_req, res) => {
  res.json(db.prepare('SELECT * FROM promociones ORDER BY activa DESC, id DESC').all());
});

function datosPromo(b) {
  if (!b.nombre?.trim()) throw new HttpError(400, 'Escribe el nombre de la promoción');
  if (!['porcentaje', 'monto', 'regalo', 'puntos_extra'].includes(b.tipo)) throw new HttpError(400, 'Tipo no válido');
  if (b.tipo === 'porcentaje' && !(b.valor > 0 && b.valor <= 100)) throw new HttpError(400, 'El porcentaje debe estar entre 1 y 100');
  if (b.tipo === 'regalo' && !b.regalo?.trim()) throw new HttpError(400, 'Indica qué se regala');
  const dias = Array.isArray(b.dias) ? b.dias.join(',') : b.dias || '';
  return [b.nombre.trim(), b.descripcion?.trim() || null, b.tipo, Number(b.valor) || 0, b.regalo?.trim() || null,
    Number(b.monto_minimo) || 0, dias, b.fecha_inicio || null, b.fecha_fin || null, b.canal || 'todos',
    b.codigo?.trim().toUpperCase() || null, b.activa === false || b.activa === 0 ? 0 : 1];
}

r.post('/promociones', requiere('admin'), h(async (req, res) => {
  const i = db.prepare(
    `INSERT INTO promociones (nombre, descripcion, tipo, valor, regalo, monto_minimo, dias, fecha_inicio, fecha_fin, canal, codigo, activa, creado)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(...datosPromo(req.body), ahora());
  res.status(201).json({ id: i.lastInsertRowid });
}));

r.put('/promociones/:id', requiere('admin'), h(async (req, res) => {
  db.prepare(
    `UPDATE promociones SET nombre=?, descripcion=?, tipo=?, valor=?, regalo=?, monto_minimo=?, dias=?, fecha_inicio=?, fecha_fin=?,
     canal=?, codigo=?, activa=? WHERE id = ?`
  ).run(...datosPromo(req.body), req.params.id);
  res.json({ ok: true });
}));

r.delete('/promociones/:id', requiere('admin'), h(async (req, res) => {
  const usada = db.prepare('SELECT 1 FROM pedidos WHERE promocion_id = ?').get(req.params.id);
  if (usada) db.prepare('UPDATE promociones SET activa = 0 WHERE id = ?').run(req.params.id); // se conserva para reportes
  else db.prepare('DELETE FROM promociones WHERE id = ?').run(req.params.id);
  res.json({ ok: true, desactivada: !!usada });
}));

// ¿Funcionan las promociones? Compara pedidos con y sin promoción en el periodo
r.get('/promociones/efectividad', requiere('admin'), (req, res) => {
  const hasta = req.query.hasta || hoy();
  const desde = req.query.desde || sumarDias(hasta, -29);
  const base = "estado = 'cerrado' AND date(cerrado_en) BETWEEN ? AND ?";
  const sin = db.prepare(`SELECT COUNT(*) n, COALESCE(AVG(total),0) ticket, COALESCE(SUM(total),0) total FROM pedidos WHERE ${base} AND promocion_id IS NULL`).get(desde, hasta);
  const todos = db.prepare(`SELECT COUNT(*) n FROM pedidos WHERE ${base}`).get(desde, hasta).n;
  const promos = db.prepare('SELECT * FROM promociones ORDER BY id DESC').all().map((p) => {
    const st = db.prepare(
      `SELECT COUNT(*) usos, COALESCE(SUM(total),0) ventas, COALESCE(SUM(descuento),0) descuento, COALESCE(AVG(total),0) ticket,
        COUNT(DISTINCT cliente_id) clientes
       FROM pedidos WHERE ${base} AND promocion_id = ?`
    ).get(desde, hasta, p.id);
    const regalos = db.prepare(
      `SELECT COUNT(*) n FROM pedido_items i JOIN pedidos pe ON pe.id = i.pedido_id WHERE i.es_regalo = 1 AND pe.promocion_id = ? AND ${base.replaceAll('estado', 'pe.estado').replace('cerrado_en', 'pe.cerrado_en')}`
    ).get(p.id, desde, hasta).n;
    const diff = sin.ticket ? ((st.ticket - sin.ticket) / sin.ticket) * 100 : 0;
    let veredicto = 'Sin uso';
    if (st.usos > 0) veredicto = diff >= 0 ? 'Funciona' : diff > -15 ? 'Regular' : 'Revisar';
    return {
      id: p.id, nombre: p.nombre, tipo: p.tipo, activa: p.activa, usos: st.usos, clientes: st.clientes, regalos,
      ventas: redondear(st.ventas), descuento: redondear(st.descuento), ticket: redondear(st.ticket),
      vs_ticket_normal: redondear(diff), retorno: st.descuento ? redondear(st.ventas / st.descuento) : null, veredicto,
    };
  });
  res.json({
    desde, hasta, pedidos: todos, con_promo: todos - sin.n, porcentaje_con_promo: todos ? redondear(((todos - sin.n) / todos) * 100) : 0,
    ticket_sin_promo: redondear(sin.ticket), promociones: promos,
  });
});

/* ------------------------------ Recompensas ------------------------------ */

r.get('/recompensas', requiere(), (req, res) => {
  const soloActivas = req.usuario.rol === 'cliente';
  res.json(db.prepare(`SELECT * FROM recompensas ${soloActivas ? 'WHERE activa = 1' : ''} ORDER BY puntos`).all());
});

r.post('/recompensas', requiere('admin'), h(async (req, res) => {
  const { nombre, descripcion, puntos } = req.body;
  if (!nombre?.trim() || !(puntos > 0)) throw new HttpError(400, 'Nombre y puntos son obligatorios');
  db.prepare('INSERT INTO recompensas (nombre, descripcion, puntos) VALUES (?,?,?)').run(nombre.trim(), descripcion, parseInt(puntos, 10));
  res.status(201).json({ ok: true });
}));

r.put('/recompensas/:id', requiere('admin'), h(async (req, res) => {
  const { nombre, descripcion, puntos, activa } = req.body;
  db.prepare('UPDATE recompensas SET nombre=?, descripcion=?, puntos=?, activa=? WHERE id = ?')
    .run(nombre, descripcion, parseInt(puntos, 10), activa ? 1 : 0, req.params.id);
  res.json({ ok: true });
}));

/* -------------------------------- Canjes -------------------------------- */

// El cliente canjea sus puntos y recibe un código para mostrar en caja
r.post('/canjes', requiere('cliente'), h(async (req, res) => {
  const rec = db.prepare('SELECT * FROM recompensas WHERE id = ? AND activa = 1').get(req.body.recompensa_id);
  if (!rec) throw new HttpError(404, 'Recompensa no disponible');
  const cod = tx(() => {
    const u = db.prepare('SELECT puntos FROM usuarios WHERE id = ?').get(req.usuario.id);
    if (u.puntos < rec.puntos) throw new HttpError(409, `Te faltan ${rec.puntos - u.puntos} puntos`);
    const c = codigo(6);
    db.prepare('INSERT INTO canjes (cliente_id, recompensa_id, puntos, codigo, creado) VALUES (?,?,?,?,?)').run(req.usuario.id, rec.id, rec.puntos, c, ahora());
    moverPuntos(req.usuario.id, -rec.puntos, `Canje: ${rec.nombre}`);
    return c;
  })();
  emitir('personal', 'canje', { codigo: cod });
  res.status(201).json({ codigo: cod, recompensa: rec.nombre });
}));

r.get('/canjes', requiere(), (req, res) => {
  const esCliente = req.usuario.rol === 'cliente';
  const filtro = esCliente ? 'WHERE c.cliente_id = ?' : req.query.codigo ? 'WHERE c.codigo = ?' : '';
  const params = esCliente ? [req.usuario.id] : req.query.codigo ? [String(req.query.codigo).toUpperCase()] : [];
  res.json(db.prepare(
    `SELECT c.*, r.nombre AS recompensa, u.nombre AS cliente, u.telefono FROM canjes c
     JOIN recompensas r ON r.id = c.recompensa_id JOIN usuarios u ON u.id = c.cliente_id ${filtro}
     ORDER BY c.estado = 'pendiente' DESC, c.id DESC LIMIT 200`
  ).all(...params));
});

// El personal entrega el premio (o lo anula y devuelve los puntos)
r.patch('/canjes/:id', requiere('admin', 'mesero'), h(async (req, res) => {
  const c = db.prepare('SELECT * FROM canjes WHERE id = ?').get(req.params.id);
  if (!c) throw new HttpError(404, 'Canje no encontrado');
  if (c.estado !== 'pendiente') throw new HttpError(409, 'Este canje ya fue procesado');
  const { estado } = req.body;
  tx(() => {
    if (estado === 'entregado') db.prepare("UPDATE canjes SET estado = 'entregado', entregado_en = ? WHERE id = ?").run(ahora(), c.id);
    else if (estado === 'anulado') {
      db.prepare("UPDATE canjes SET estado = 'anulado' WHERE id = ?").run(c.id);
      moverPuntos(c.cliente_id, c.puntos, `Devolución canje ${c.codigo}`);
    } else throw new HttpError(400, 'Estado no válido');
  })();
  emitir(`usuario:${c.cliente_id}`, 'canje', {});
  res.json({ ok: true });
}));

/* -------------------------------- Clientes -------------------------------- */

r.get('/clientes', requiere('admin', 'mesero'), (req, res) => {
  const q = `%${(req.query.q || '').trim()}%`;
  res.json(db.prepare(
    `SELECT u.id, u.nombre, u.telefono, u.email, u.puntos, u.creado,
       (SELECT COUNT(*) FROM pedidos p WHERE p.cliente_id = u.id AND p.estado = 'cerrado') AS pedidos,
       (SELECT COALESCE(SUM(total),0) FROM pedidos p WHERE p.cliente_id = u.id AND p.estado = 'cerrado') AS consumo,
       (SELECT MAX(cerrado_en) FROM pedidos p WHERE p.cliente_id = u.id AND p.estado = 'cerrado') AS ultima_visita
     FROM usuarios u WHERE u.rol = 'cliente' AND (u.nombre LIKE ? OR u.telefono LIKE ? OR u.email LIKE ?)
     ORDER BY consumo DESC LIMIT 200`
  ).all(q, q, q));
});

r.post('/clientes/:id/puntos', requiere('admin'), h(async (req, res) => {
  const puntos = parseInt(req.body.puntos, 10);
  if (!puntos) throw new HttpError(400, 'Indica los puntos (+ o -)');
  moverPuntos(Number(req.params.id), puntos, req.body.motivo || 'Ajuste manual');
  res.json({ ok: true });
}));

r.get('/mis-puntos', requiere('cliente'), (req, res) => {
  const u = db.prepare('SELECT puntos FROM usuarios WHERE id = ?').get(req.usuario.id);
  const historial = db.prepare('SELECT * FROM movimientos_puntos WHERE cliente_id = ? ORDER BY id DESC LIMIT 50').all(req.usuario.id);
  res.json({ puntos: u.puntos, historial });
});

r.get('/fidelizacion/resumen', requiere('admin'), (_req, res) => {
  const emitidos = db.prepare('SELECT COALESCE(SUM(puntos),0) s FROM movimientos_puntos WHERE puntos > 0').get().s;
  const canjeados = db.prepare("SELECT COALESCE(SUM(puntos),0) s, COUNT(*) n FROM canjes WHERE estado != 'anulado'").get();
  const clientes = db.prepare("SELECT COUNT(*) n FROM usuarios WHERE rol = 'cliente'").get().n;
  const recurrentes = db.prepare(
    "SELECT COUNT(*) n FROM (SELECT cliente_id FROM pedidos WHERE estado = 'cerrado' AND cliente_id IS NOT NULL GROUP BY cliente_id HAVING COUNT(*) >= 2)"
  ).get().n;
  res.json({ emitidos, canjeados: canjeados.s, canjes: canjeados.n, clientes, recurrentes });
});

export default r;
