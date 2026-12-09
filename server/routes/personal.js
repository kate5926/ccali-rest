// Encuestas, asistencia del personal, usuarios y configuración
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db, getConfig, CONFIG_DEFECTO } from '../db.js';
import { requiere, PERSONAL } from '../auth.js';
import { h, HttpError, ahora, hoy, sumarDias, redondear } from '../util.js';
import { emitir } from '../realtime.js';

const r = Router();

/* ------------------------------- Encuestas ------------------------------- */

r.get('/encuestas', requiere('admin'), (req, res) => {
  const hasta = req.query.hasta || hoy();
  const desde = req.query.desde || sumarDias(hasta, -29);
  const lista = db.prepare(
    `SELECT e.*, p.codigo, p.tipo, p.total, u.nombre AS cliente, m.nombre AS mesero
     FROM encuestas e JOIN pedidos p ON p.id = e.pedido_id
     LEFT JOIN usuarios u ON u.id = e.cliente_id LEFT JOIN usuarios m ON m.id = p.mesero_id
     WHERE date(e.fecha) BETWEEN ? AND ? ORDER BY e.id DESC`
  ).all(desde, hasta);
  const n = lista.length;
  const prom = (k) => (n ? redondear(lista.reduce((s, e) => s + e[k], 0) / n) : null);
  const porMesero = {};
  for (const e of lista) if (e.mesero) {
    porMesero[e.mesero] ??= { mesero: e.mesero, n: 0, servicio: 0 };
    porMesero[e.mesero].n++;
    porMesero[e.mesero].servicio += e.servicio;
  }
  const cerrados = db.prepare("SELECT COUNT(*) n FROM pedidos WHERE estado = 'cerrado' AND date(cerrado_en) BETWEEN ? AND ?").get(desde, hasta).n;
  res.json({
    desde, hasta, n, tasa_respuesta: cerrados ? redondear((n / cerrados) * 100) : 0,
    promedios: { comida: prom('comida'), servicio: prom('servicio'), rapidez: prom('rapidez') },
    recomiendan: n ? redondear((lista.filter((e) => e.recomendaria).length / n) * 100) : null,
    distribucion: [1, 2, 3, 4, 5].map((v) => ({ estrellas: v, n: lista.filter((e) => Math.round((e.comida + e.servicio + e.rapidez) / 3) === v).length })),
    por_mesero: Object.values(porMesero).map((m) => ({ ...m, servicio: redondear(m.servicio / m.n) })),
    lista,
  });
});

/* ------------------------------- Asistencia ------------------------------- */

const minutos = (hhmm) => { const [a, b] = hhmm.split(':').map(Number); return a * 60 + b; };

r.get('/asistencia/yo', requiere(...PERSONAL), (req, res) => {
  const hoyReg = db.prepare('SELECT * FROM asistencias WHERE usuario_id = ? AND fecha = ?').get(req.usuario.id, hoy());
  const ultimos = db.prepare('SELECT * FROM asistencias WHERE usuario_id = ? ORDER BY fecha DESC LIMIT 14').all(req.usuario.id);
  res.json({ hoy: hoyReg || null, ultimos, hora_entrada: getConfig().hora_entrada });
});

// Marca entrada o salida según corresponda
r.post('/asistencia/marcar', requiere(...PERSONAL), h(async (req, res) => {
  const f = hoy();
  const t = ahora();
  const reg = db.prepare('SELECT * FROM asistencias WHERE usuario_id = ? AND fecha = ?').get(req.usuario.id, f);
  let accion;
  if (!reg) {
    const cfg = getConfig();
    const hora = t.slice(11, 16);
    const tarde = minutos(hora) - minutos(cfg.hora_entrada || '11:30');
    const tardanza = tarde > (Number(cfg.tolerancia_min) || 0) ? tarde : 0;
    db.prepare('INSERT INTO asistencias (usuario_id, fecha, entrada, tardanza_min, nota) VALUES (?,?,?,?,?)')
      .run(req.usuario.id, f, t, tardanza, req.body?.nota || null);
    accion = 'entrada';
  } else if (!reg.salida) {
    db.prepare('UPDATE asistencias SET salida = ? WHERE id = ?').run(t, reg.id);
    accion = 'salida';
  } else {
    throw new HttpError(409, 'Ya marcaste tu entrada y salida de hoy');
  }
  emitir('rol:admin', 'asistencia', { nombre: req.usuario.nombre, accion, hora: t });
  res.json({ accion, hora: t, registro: db.prepare('SELECT * FROM asistencias WHERE usuario_id = ? AND fecha = ?').get(req.usuario.id, f) });
}));

r.get('/asistencia', requiere('admin'), (req, res) => {
  const hasta = req.query.hasta || hoy();
  const desde = req.query.desde || sumarDias(hasta, -6);
  const lista = db.prepare(
    `SELECT a.*, u.nombre, u.rol FROM asistencias a JOIN usuarios u ON u.id = a.usuario_id
     WHERE a.fecha BETWEEN ? AND ? ORDER BY a.fecha DESC, u.nombre`
  ).all(desde, hasta).map((a) => ({
    ...a,
    horas: a.entrada && a.salida ? redondear((new Date(a.salida.replace(' ', 'T')) - new Date(a.entrada.replace(' ', 'T'))) / 3600000) : null,
  }));
  const resumen = {};
  for (const a of lista) {
    resumen[a.usuario_id] ??= { usuario_id: a.usuario_id, nombre: a.nombre, rol: a.rol, dias: 0, tardanzas: 0, min_tarde: 0, horas: 0, sin_salida: 0 };
    const s = resumen[a.usuario_id];
    s.dias++;
    if (a.tardanza_min > 0) { s.tardanzas++; s.min_tarde += a.tardanza_min; }
    if (a.horas) s.horas = redondear(s.horas + a.horas); else s.sin_salida++;
  }
  res.json({ desde, hasta, lista, resumen: Object.values(resumen) });
});

// Corrección manual por el administrador
r.put('/asistencia/:id', requiere('admin'), h(async (req, res) => {
  const { entrada, salida, tardanza_min, nota } = req.body;
  db.prepare('UPDATE asistencias SET entrada = ?, salida = ?, tardanza_min = ?, nota = ? WHERE id = ?')
    .run(entrada || null, salida || null, parseInt(tardanza_min, 10) || 0, nota || null, req.params.id);
  res.json({ ok: true });
}));

/* -------------------------------- Usuarios -------------------------------- */

r.get('/usuarios', requiere('admin'), (req, res) => {
  const rol = req.query.rol;
  const lista = rol
    ? db.prepare('SELECT id, nombre, usuario, email, telefono, rol, activo, puntos, creado FROM usuarios WHERE rol = ? ORDER BY nombre').all(rol)
    : db.prepare("SELECT id, nombre, usuario, email, telefono, rol, activo, puntos, creado FROM usuarios WHERE rol != 'cliente' ORDER BY rol, nombre").all();
  res.json(lista);
});

r.get('/repartidores', requiere('admin'), (_req, res) => {
  res.json(db.prepare("SELECT id, nombre, telefono FROM usuarios WHERE rol = 'delivery' AND activo = 1 ORDER BY nombre").all());
});

r.post('/usuarios', requiere('admin'), h(async (req, res) => {
  const { nombre, usuario, telefono, email, rol, password } = req.body;
  if (!nombre?.trim() || !usuario?.trim() || !password) throw new HttpError(400, 'Nombre, usuario y contraseña son obligatorios');
  if (!['admin', 'mesero', 'cocinero', 'delivery'].includes(rol)) throw new HttpError(400, 'Rol no válido');
  if (password.length < 6) throw new HttpError(400, 'La contraseña debe tener al menos 6 caracteres');
  if (db.prepare('SELECT 1 FROM usuarios WHERE lower(usuario) = lower(?)').get(usuario.trim())) throw new HttpError(409, 'Ese usuario ya existe');
  db.prepare('INSERT INTO usuarios (nombre, usuario, telefono, email, rol, password_hash, creado) VALUES (?,?,?,?,?,?,?)')
    .run(nombre.trim(), usuario.trim().toLowerCase(), telefono || null, email || null, rol, bcrypt.hashSync(password, 10), ahora());
  res.status(201).json({ ok: true });
}));

r.put('/usuarios/:id', requiere('admin'), h(async (req, res) => {
  const { nombre, telefono, email, rol, activo, password } = req.body;
  const id = Number(req.params.id);
  if (id === req.usuario.id && (activo === false || activo === 0 || (rol && rol !== 'admin')))
    throw new HttpError(409, 'No puedes desactivarte ni quitarte el rol de administrador');
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
  if (!u) throw new HttpError(404, 'Usuario no encontrado');
  db.prepare('UPDATE usuarios SET nombre = ?, telefono = ?, email = ?, rol = ?, activo = ? WHERE id = ?')
    .run(nombre ?? u.nombre, telefono ?? u.telefono, email ?? u.email, rol ?? u.rol, activo === undefined ? u.activo : activo ? 1 : 0, id);
  if (password) {
    if (password.length < 6) throw new HttpError(400, 'La contraseña debe tener al menos 6 caracteres');
    db.prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(password, 10), id);
  }
  res.json({ ok: true });
}));

/* ------------------------------ Configuración ------------------------------ */

r.get('/config', requiere('admin'), (_req, res) => res.json(getConfig()));

r.put('/config', requiere('admin'), h(async (req, res) => {
  const up = db.prepare('INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor');
  for (const k of Object.keys(CONFIG_DEFECTO)) if (req.body[k] !== undefined) up.run(k, String(req.body[k]));
  emitir('personal', 'config', {});
  res.json(getConfig());
}));

export default r;
