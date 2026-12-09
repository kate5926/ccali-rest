// Rutas sin sesión: carta digital, promociones vigentes, llamar al mesero y encuestas
import { Router } from 'express';
import { db, getConfig } from '../db.js';
import { h, HttpError, ahora } from '../util.js';
import { emitir } from '../realtime.js';
import { evaluarPromocion } from '../servicios.js';

const r = Router();

const CFG_PUBLICA = ['nombre', 'eslogan', 'telefono', 'direccion', 'horario', 'puntos_por_sol', 'costo_envio', 'delivery_activo', 'reservas_activas', 'alerta_cocina_min'];

r.get('/config', (_req, res) => {
  const cfg = getConfig();
  res.json(Object.fromEntries(CFG_PUBLICA.map((k) => [k, cfg[k]])));
});

r.get('/carta', (_req, res) => {
  const categorias = db.prepare('SELECT * FROM categorias WHERE activa = 1 ORDER BY orden, id').all();
  const productos = db.prepare('SELECT * FROM productos WHERE eliminado = 0 ORDER BY orden, id').all();
  res.json(categorias.map((c) => ({ ...c, productos: productos.filter((p) => p.categoria_id === c.id) })));
});

// Promociones vigentes hoy (sin las que requieren código secreto)
r.get('/promociones', (_req, res) => {
  const lista = db.prepare("SELECT * FROM promociones WHERE activa = 1 AND (codigo IS NULL OR codigo = '')").all();
  const vigentes = lista.filter((p) => {
    const ev = evaluarPromocion({ ...p, monto_minimo: 0, canal: 'todos' }, { tipo: 'mesa', subtotal: 0 });
    return ev.aplica;
  });
  res.json(vigentes.map(({ id, nombre, descripcion, tipo, valor, regalo, monto_minimo, canal, dias }) =>
    ({ id, nombre, descripcion, tipo, valor, regalo, monto_minimo, canal, dias })));
});

// Botón "Llamar al mesero" de la carta digital (QR en la mesa).
// El llamado queda pendiente hasta que un mesero lo atiende. El mismo motivo
// de la misma mesa no se repite en menos de 30 segundos.
const SEG_ENTRE_LLAMADOS = 30;
r.post('/mesas/:numero/llamar', h(async (req, res) => {
  const mesa = db.prepare('SELECT * FROM mesas WHERE numero = ? AND activa = 1').get(req.params.numero);
  if (!mesa) throw new HttpError(404, 'No encontramos esa mesa. Pide ayuda al personal.');
  const motivo = String(req.body?.motivo || 'Atención').trim().slice(0, 40) || 'Atención';
  const ultimo = db.prepare('SELECT creado FROM llamados WHERE mesa_id = ? AND motivo = ? ORDER BY id DESC LIMIT 1').get(mesa.id, motivo);
  if (ultimo && Date.now() - new Date(ultimo.creado.replace(' ', 'T')).getTime() < SEG_ENTRE_LLAMADOS * 1000) {
    return res.json({ ok: true, repetido: true });
  }
  const t = ahora();
  const id = db.prepare('INSERT INTO llamados (mesa_id, motivo, creado) VALUES (?,?,?)').run(mesa.id, motivo, t).lastInsertRowid;
  const llamado = { id, mesa: mesa.numero, motivo, hora: t };
  emitir(['rol:mesero'], 'llamado_mesa', llamado);
  emitir(['rol:admin'], 'llamado_mesa', llamado);
  res.json({ ok: true });
}));

// Encuesta de satisfacción por código de pedido (sirve con o sin cuenta)
r.get('/encuesta/:codigo', h(async (req, res) => {
  const p = db.prepare('SELECT id, codigo, tipo, total, estado, creado FROM pedidos WHERE codigo = ?').get(req.params.codigo.toUpperCase());
  if (!p) throw new HttpError(404, 'No encontramos ese pedido');
  const hecha = db.prepare('SELECT 1 FROM encuestas WHERE pedido_id = ?').get(p.id);
  res.json({ ...p, respondida: !!hecha });
}));

r.post('/encuesta/:codigo', h(async (req, res) => {
  const p = db.prepare('SELECT * FROM pedidos WHERE codigo = ?').get(req.params.codigo.toUpperCase());
  if (!p) throw new HttpError(404, 'No encontramos ese pedido');
  if (p.estado !== 'cerrado') throw new HttpError(409, 'Podrás calificar cuando tu pedido esté entregado');
  if (db.prepare('SELECT 1 FROM encuestas WHERE pedido_id = ?').get(p.id)) throw new HttpError(409, 'Esta encuesta ya fue respondida. ¡Gracias!');
  const n = (v) => Math.max(1, Math.min(5, parseInt(v, 10) || 0));
  const { comida, servicio, rapidez, recomendaria, comentario } = req.body || {};
  if (!comida || !servicio || !rapidez) throw new HttpError(400, 'Califica las tres preguntas');
  db.prepare(
    `INSERT INTO encuestas (pedido_id, cliente_id, comida, servicio, rapidez, recomendaria, comentario, fecha)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(p.id, p.cliente_id, n(comida), n(servicio), n(rapidez), recomendaria ? 1 : 0, (comentario || '').slice(0, 500) || null, ahora());
  emitir('rol:admin', 'encuesta', { codigo: p.codigo });
  res.status(201).json({ ok: true });
}));

export default r;
