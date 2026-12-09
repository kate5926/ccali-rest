// Copia de seguridad de la base de datos (se puede hacer con el sistema funcionando)
//   npm run respaldo   ->  data/respaldos/ccali-AAAA-MM-DD_HH-MM.db
import './util.js';
import path from 'node:path';
import fs from 'node:fs';
import { db, DATA_DIR } from './db.js';
import { ahora } from './util.js';

const carpeta = process.env.RESPALDO_DIR || path.join(DATA_DIR, 'respaldos');
fs.mkdirSync(carpeta, { recursive: true });
const nombre = `ccali-${ahora().replace(' ', '_').replace(/:/g, '-').slice(0, 16)}.db`;
const destino = path.join(carpeta, nombre);

await db.backup(destino);
console.log(`✔ Respaldo creado: ${destino}`);

// Conserva solo los últimos 30 respaldos
const viejos = fs.readdirSync(carpeta).filter((f) => f.startsWith('ccali-') && f.endsWith('.db')).sort().slice(0, -30);
for (const f of viejos) fs.unlinkSync(path.join(carpeta, f));
db.close();
