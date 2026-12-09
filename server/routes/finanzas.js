// Costos, gastos y reportes del negocio
import { Router } from 'express';
import { db } from '../db.js';
import { requiere } from '../auth.js';
import { h, HttpError, ahora, hoy, sumarDias, redondear } from '../util.js';
import { costoReceta, ESTADOS_ABIERTOS } from '../servicios.js';

const r = Router();
const adm = requiere('admin');

export const CATEGORIAS_GASTO = ['Insumos', 'Servicios (luz, agua, gas)', 'Planilla', 'Alquiler', 'Mantenimiento', 'Marketing', 'Delivery', 'Otros'];

/* -------------------------------- Gastos -------------------------------- */

r.get('/gastos/categorias', adm, (_req, res) => res.json(CATEGORIAS_GASTO));

r.get('/gastos', adm, (req, res) => {
  const desde = req.query.desde || hoy();
  const hasta = req.query.hasta || hoy();
  res.json(db.prepare(
    `SELECT g.*, u.nombre AS usuario FROM gastos g LEFT JOIN usuarios u ON u.id = g.usuario_id
     WHERE g.fecha BETWEEN ? AND ? ORDER BY g.fecha DESC, g.id DESC`
  ).all(desde, hasta));
});

r.post('/gastos', adm, h(async (req, res) => {
  const { categoria, descripcion, monto, fecha } = req.body;
  if (!categoria) throw new HttpError(400, 'Elige la categoría');
  if (!(Number(monto) > 0)) throw new HttpError(400, 'El monto debe ser mayor a 0');
  const i = db.prepare('INSERT INTO gastos (categoria, descripcion, monto, fecha, usuario_id, creado) VALUES (?,?,?,?,?,?)')
    .run(categoria, descripcion?.trim() || null, Number(monto), fecha || hoy(), req.usuario.id, ahora());
  res.status(201).json({ id: i.lastInsertRowid });
}));

r.put('/gastos/:id', adm, h(async (req, res) => {
  const { categoria, descripcion, monto, fecha } = req.body;
  if (!(Number(monto) > 0)) throw new HttpError(400, 'El monto debe ser mayor a 0');
  db.prepare('UPDATE gastos SET categoria=?, descripcion=?, monto=?, fecha=? WHERE id = ?').run(categoria, descripcion, Number(monto), fecha, req.params.id);
  res.json({ ok: true });
}));

r.delete('/gastos/:id', adm, h(async (req, res) => {
  db.prepare('DELETE FROM gastos WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
}));

/* ------------------------------- Reportes ------------------------------- */

function rango(req) {
  const hasta = req.query.hasta || hoy();
  const desde = req.query.desde || sumarDias(hasta, -29);
  return [desde, hasta];
}

// Panel principal
r.get('/reportes/dashboard', adm, (_req, res) => {
  const f = hoy();
  const estados = ESTADOS_ABIERTOS.map((e) => `'${e}'`).join(',');
  const ventasHoy = db.prepare(
    "SELECT COUNT(*) n, COALESCE(SUM(total),0) total FROM pedidos WHERE estado = 'cerrado' AND date(cerrado_en) = ?"
  ).get(f);
  const activos = db.prepare(`SELECT estado, COUNT(*) n FROM pedidos WHERE estado IN (${estados}) GROUP BY estado`).all();
  const mesas = db.prepare('SELECT COUNT(*) n FROM mesas WHERE activa = 1').get().n;
  const ocupadas = db.prepare(`SELECT COUNT(DISTINCT mesa_id) n FROM pedidos WHERE tipo='mesa' AND estado IN (${estados})`).get().n;
  const gastosHoy = db.prepare('SELECT COALESCE(SUM(monto),0) s FROM gastos WHERE fecha = ?').get(f).s;
  const desde7 = sumarDias(f, -6);
  const serie = [];
  for (let i = 0; i < 7; i++) {
    const d = sumarDias(desde7, i);
    const v = db.prepare("SELECT COALESCE(SUM(total),0) s, COUNT(*) n FROM pedidos WHERE estado='cerrado' AND date(cerrado_en) = ?").get(d);
    const g = db.prepare('SELECT COALESCE(SUM(monto),0) s FROM gastos WHERE fecha = ?').get(d).s;
    serie.push({ fecha: d, ventas: redondear(v.s), pedidos: v.n, gastos: redondear(g) });
  }
  const top = db.prepare(
    `SELECT i.nombre, SUM(i.cantidad) cantidad FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id
     WHERE p.estado = 'cerrado' AND date(p.cerrado_en) BETWEEN ? AND ? AND i.es_regalo = 0 AND i.estado != 'anulado'
     GROUP BY i.nombre ORDER BY cantidad DESC LIMIT 5`
  ).all(desde7, f);
  const encuesta = db.prepare(
    'SELECT COUNT(*) n, AVG((comida+servicio+rapidez)/3.0) prom FROM encuestas WHERE date(fecha) >= ?'
  ).get(sumarDias(f, -29));
  const stockBajo = db.prepare('SELECT id, nombre, stock, stock_minimo, unidad FROM insumos WHERE activo = 1 AND stock <= stock_minimo ORDER BY nombre').all();
  const reservasHoy = db.prepare("SELECT COUNT(*) n FROM reservas WHERE fecha = ? AND estado IN ('pendiente','confirmada')").get(f).n;
  const reservasPend = db.prepare("SELECT COUNT(*) n FROM reservas WHERE fecha >= ? AND estado = 'pendiente'").get(f).n;
  const asistencia = db.prepare(
    `SELECT u.nombre, u.rol, a.entrada, a.salida, a.tardanza_min FROM asistencias a JOIN usuarios u ON u.id = a.usuario_id
     WHERE a.fecha = ? ORDER BY a.entrada`
  ).all(f);
  const canjesPend = db.prepare("SELECT COUNT(*) n FROM canjes WHERE estado = 'pendiente'").get().n;
  res.json({
    hoy: {
      ventas: redondear(ventasHoy.total), pedidos: ventasHoy.n,
      ticket: ventasHoy.n ? redondear(ventasHoy.total / ventasHoy.n) : 0, gastos: redondear(gastosHoy),
    },
    activos, mesas, ocupadas, serie, top, stockBajo, reservasHoy, reservasPend, asistencia, canjesPend,
    satisfaccion: { n: encuesta.n, promedio: encuesta.prom ? redondear(encuesta.prom) : null },
  });
});

// Estado de resultados: ventas vs gastos
r.get('/reportes/finanzas', adm, (req, res) => {
  const [desde, hasta] = rango(req);
  const ventas = db.prepare(
    "SELECT COUNT(*) n, COALESCE(SUM(total),0) total, COALESCE(SUM(descuento),0) desc, COALESCE(SUM(costo_envio),0) envio FROM pedidos WHERE estado='cerrado' AND date(cerrado_en) BETWEEN ? AND ?"
  ).get(desde, hasta);
  const porMetodo = db.prepare(
    "SELECT metodo_pago, COUNT(*) n, SUM(total) total FROM pedidos WHERE estado='cerrado' AND date(cerrado_en) BETWEEN ? AND ? GROUP BY metodo_pago ORDER BY total DESC"
  ).all(desde, hasta);
  const porTipo = db.prepare(
    "SELECT tipo, COUNT(*) n, SUM(total) total FROM pedidos WHERE estado='cerrado' AND date(cerrado_en) BETWEEN ? AND ? GROUP BY tipo ORDER BY total DESC"
  ).all(desde, hasta);
  const gastos = db.prepare('SELECT categoria, SUM(monto) total, COUNT(*) n FROM gastos WHERE fecha BETWEEN ? AND ? GROUP BY categoria ORDER BY total DESC').all(desde, hasta);
  const totalGastos = gastos.reduce((s, g) => s + g.total, 0);
  const costoInsumos = db.prepare("SELECT COALESCE(SUM(costo_total),0) s FROM movimientos WHERE tipo='consumo' AND date(fecha) BETWEEN ? AND ?").get(desde, hasta).s;
  const mermas = db.prepare("SELECT COALESCE(SUM(costo_total),0) s FROM movimientos WHERE tipo IN ('merma','salida') AND date(fecha) BETWEEN ? AND ?").get(desde, hasta).s;
  const serie = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) {
    serie.push({
      fecha: d,
      ventas: redondear(db.prepare("SELECT COALESCE(SUM(total),0) s FROM pedidos WHERE estado='cerrado' AND date(cerrado_en) = ?").get(d).s),
      gastos: redondear(db.prepare('SELECT COALESCE(SUM(monto),0) s FROM gastos WHERE fecha = ?').get(d).s),
    });
    if (serie.length > 366) break;
  }
  const v = ventas.total;
  res.json({
    desde, hasta,
    ventas: { pedidos: ventas.n, total: redondear(v), descuentos: redondear(ventas.desc), envios: redondear(ventas.envio), ticket: ventas.n ? redondear(v / ventas.n) : 0 },
    gastos: gastos.map((g) => ({ ...g, total: redondear(g.total) })), totalGastos: redondear(totalGastos),
    utilidad: redondear(v - totalGastos), margen: v ? redondear(((v - totalGastos) / v) * 100) : 0,
    costoInsumos: redondear(costoInsumos), foodCost: v ? redondear((costoInsumos / v) * 100) : 0, mermas: redondear(mermas),
    porMetodo, porTipo, serie,
  });
});

// Rentabilidad por plato (ventas, costo de receta, margen)
r.get('/reportes/platos', adm, (req, res) => {
  const [desde, hasta] = rango(req);
  const vendidos = db.prepare(
    `SELECT i.producto_id, i.nombre, SUM(i.cantidad) cantidad, SUM(i.cantidad * i.precio) ingresos
     FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id
     WHERE p.estado = 'cerrado' AND date(p.cerrado_en) BETWEEN ? AND ? AND i.estado != 'anulado' AND i.es_regalo = 0 AND i.producto_id IS NOT NULL
     GROUP BY i.producto_id ORDER BY cantidad DESC`
  ).all(desde, hasta);
  res.json(vendidos.map((x) => {
    const costo = costoReceta(x.producto_id);
    const precioProm = x.cantidad ? x.ingresos / x.cantidad : 0;
    return {
      ...x, ingresos: redondear(x.ingresos), costo_unit: costo, costo_total: redondear(costo * x.cantidad),
      margen: precioProm && costo ? redondear(((precioProm - costo) / precioProm) * 100) : null,
    };
  }));
});

export default r;
