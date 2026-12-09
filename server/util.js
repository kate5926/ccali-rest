// Utilidades de fecha (hora local del restaurante) y códigos
import fs from 'node:fs';

// Carga variables de un archivo .env si existe (sin dependencias extra)
try {
  for (const linea of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* sin .env */ }

process.env.TZ = process.env.TZ || 'America/Lima';

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD HH:MM:SS' en hora local */
export function ahora(d = new Date()) {
  return `${hoy(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** 'YYYY-MM-DD' en hora local */
export function hoy(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return hoy(d);
}

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function codigo(n = 6) {
  let s = '';
  for (let i = 0; i < n; i++) s += ALFABETO[Math.floor(Math.random() * ALFABETO.length)];
  return s;
}

export const redondear = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Error con código HTTP, capturado por el manejador global */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Envuelve handlers async para enviar errores al manejador global */
export const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
