import jwt from 'jsonwebtoken';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, db } from './db.js';

// Si no se define JWT_SECRET, se genera uno y se guarda en data/ para que
// las sesiones sobrevivan a reinicios.
function obtenerSecreto() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const archivo = path.join(DATA_DIR, '.jwt_secret');
  if (fs.existsSync(archivo)) return fs.readFileSync(archivo, 'utf8').trim();
  const s = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(archivo, s);
  return s;
}
const SECRETO = obtenerSecreto();

export function firmarToken(u) {
  return jwt.sign({ id: u.id, rol: u.rol, nombre: u.nombre }, SECRETO, { expiresIn: '14h' });
}

export function verificarToken(token) {
  try {
    return jwt.verify(token, SECRETO);
  } catch {
    return null;
  }
}

/** Lee el token si existe (no obliga) */
export function autenticar(req, _res, next) {
  const cab = req.headers.authorization || '';
  const token = cab.startsWith('Bearer ') ? cab.slice(7) : null;
  const datos = token && verificarToken(token);
  if (datos) {
    const u = db.prepare('SELECT id, nombre, rol, activo FROM usuarios WHERE id = ?').get(datos.id);
    if (u && u.activo) req.usuario = u;
  }
  next();
}

/** Exige sesión y, opcionalmente, uno de los roles indicados */
export const requiere = (...roles) => (req, res, next) => {
  if (!req.usuario) return res.status(401).json({ error: 'Inicia sesión para continuar' });
  if (roles.length && !roles.includes(req.usuario.rol))
    return res.status(403).json({ error: 'No tienes permiso para esta acción' });
  next();
};

export const PERSONAL = ['admin', 'mesero', 'cocinero', 'delivery'];
