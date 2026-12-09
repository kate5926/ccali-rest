import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { firmarToken, requiere } from '../auth.js';
import { h, HttpError, ahora } from '../util.js';

const r = Router();

// Freno simple a intentos de login repetidos (por IP)
const intentos = new Map();
function frenar(ip) {
  const ahoraMs = Date.now();
  const reg = intentos.get(ip) || { n: 0, desde: ahoraMs };
  if (ahoraMs - reg.desde > 10 * 60 * 1000) { reg.n = 0; reg.desde = ahoraMs; }
  reg.n++;
  intentos.set(ip, reg);
  if (reg.n > 20) throw new HttpError(429, 'Demasiados intentos. Espera unos minutos.');
}

const publico = (u) => ({
  id: u.id, nombre: u.nombre, usuario: u.usuario, email: u.email, telefono: u.telefono,
  direccion: u.direccion, rol: u.rol, puntos: u.puntos,
});

r.post('/login', h(async (req, res) => {
  frenar(req.ip);
  const { usuario, password } = req.body || {};
  if (!usuario || !password) throw new HttpError(400, 'Escribe tu usuario y contraseña');
  const u = db
    .prepare('SELECT * FROM usuarios WHERE (lower(usuario) = lower(?) OR lower(email) = lower(?) OR telefono = ?) AND activo = 1')
    .get(usuario.trim(), usuario.trim(), usuario.trim());
  if (!u || !bcrypt.compareSync(password, u.password_hash)) throw new HttpError(401, 'Usuario o contraseña incorrectos');
  res.json({ token: firmarToken(u), usuario: publico(u) });
}));

// Registro de clientes (los empleados los crea el administrador)
r.post('/registro', h(async (req, res) => {
  frenar(req.ip);
  const { nombre, email, telefono, password, direccion } = req.body || {};
  if (!nombre?.trim() || !telefono?.trim() || !password) throw new HttpError(400, 'Nombre, celular y contraseña son obligatorios');
  if (!/^\d{9}$/.test(telefono.trim())) throw new HttpError(400, 'El celular debe tener 9 dígitos');
  if (password.length < 6) throw new HttpError(400, 'La contraseña debe tener al menos 6 caracteres');
  const usuario = (email?.trim() || telefono.trim()).toLowerCase();
  const existe = db.prepare('SELECT 1 FROM usuarios WHERE lower(usuario) = ? OR telefono = ?').get(usuario, telefono.trim());
  if (existe) throw new HttpError(409, 'Ya existe una cuenta con ese correo o celular');
  const info = db
    .prepare(
      `INSERT INTO usuarios (nombre, usuario, email, telefono, direccion, password_hash, rol, creado)
       VALUES (?,?,?,?,?,?,'cliente',?)`
    )
    .run(nombre.trim(), usuario, email?.trim() || null, telefono.trim(), direccion?.trim() || null, bcrypt.hashSync(password, 10), ahora());
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ token: firmarToken(u), usuario: publico(u) });
}));

r.get('/yo', requiere(), h(async (req, res) => {
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(req.usuario.id);
  res.json(publico(u));
}));

r.put('/yo', requiere(), h(async (req, res) => {
  const { nombre, telefono, direccion, password } = req.body || {};
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(req.usuario.id);
  db.prepare('UPDATE usuarios SET nombre = ?, telefono = ?, direccion = ? WHERE id = ?')
    .run(nombre?.trim() || u.nombre, telefono?.trim() || u.telefono, direccion?.trim() ?? u.direccion, u.id);
  if (password) {
    if (password.length < 6) throw new HttpError(400, 'La contraseña debe tener al menos 6 caracteres');
    db.prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(password, 10), u.id);
  }
  res.json(publico(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(u.id)));
}));

export default r;
