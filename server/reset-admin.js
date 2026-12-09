// Restablece el acceso del administrador sin borrar datos:
//   npm run reset-admin            -> usuario "admin", contraseña "admin123"
//   npm run reset-admin -- MiClave -> usuario "admin", contraseña "MiClave"
import './util.js';
import bcrypt from 'bcryptjs';
import { db } from './db.js';
import { ahora } from './util.js';

const clave = process.argv[2] || 'admin123';
const hash = bcrypt.hashSync(clave, 10);
const u = db.prepare("SELECT id FROM usuarios WHERE usuario = 'admin'").get();
if (u) db.prepare("UPDATE usuarios SET password_hash = ?, rol = 'admin', activo = 1 WHERE id = ?").run(hash, u.id);
else db.prepare("INSERT INTO usuarios (nombre, usuario, password_hash, rol, creado) VALUES ('Administrador', 'admin', ?, 'admin', ?)").run(hash, ahora());
console.log(`✔ Usuario "admin" listo con la contraseña indicada. Cámbiala al entrar.`);
db.close();
