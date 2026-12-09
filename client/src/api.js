// Cliente HTTP con token y mensajes de error entendibles
const CLAVE = 'ccali_sesion';

export function leerSesion() {
  try { return JSON.parse(localStorage.getItem(CLAVE)) || null; } catch { return null; }
}
export function guardarSesion(s) {
  try { s ? localStorage.setItem(CLAVE, JSON.stringify(s)) : localStorage.removeItem(CLAVE); } catch { /* modo privado */ }
}

export async function api(ruta, { method = 'GET', body } = {}) {
  const ses = leerSesion();
  let r;
  try {
    r = await fetch(`/api${ruta}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(ses?.token ? { Authorization: `Bearer ${ses.token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Sin conexión con el servidor. Revisa tu internet o WiFi e intenta otra vez.');
  }
  const datos = await r.json().catch(() => ({}));
  if (r.status === 401 && ses?.token) {
    guardarSesion(null);
    window.dispatchEvent(new Event('sesion-expirada'));
  }
  if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);
  return datos;
}

api.get = (ruta) => api(ruta);
api.post = (ruta, body = {}) => api(ruta, { method: 'POST', body });
api.put = (ruta, body = {}) => api(ruta, { method: 'PUT', body });
api.patch = (ruta, body = {}) => api(ruta, { method: 'PATCH', body });
api.del = (ruta) => api(ruta, { method: 'DELETE' });

/* ---------------------------- Formatos ---------------------------- */

export const soles = (n) => `S/ ${(Number(n) || 0).toFixed(2)}`;
export const hora = (t) => (t ? t.slice(11, 16) : '');
export const fechaCorta = (t) => {
  if (!t) return '';
  const [a, m, d] = t.slice(0, 10).split('-');
  return `${d}/${m}/${a.slice(2)}`;
};
export const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const sumarDias = (f, n) => {
  const d = new Date(`${f}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** minutos transcurridos desde 'YYYY-MM-DD HH:MM:SS' */
export const minutosDesde = (t) => (t ? Math.max(0, Math.floor((Date.now() - new Date(t.replace(' ', 'T')).getTime()) / 60000)) : 0);

export const ESTADO = {
  pendiente: { txt: 'En cola', color: 'amarillo' },
  preparando: { txt: 'Preparando', color: 'naranja' },
  listo: { txt: 'Listo', color: 'verde' },
  servido: { txt: 'Servido', color: 'azul' },
  en_camino: { txt: 'En camino', color: 'azul' },
  entregado: { txt: 'Entregado', color: 'gris' },
  cerrado: { txt: 'Pagado', color: 'gris' },
  cancelado: { txt: 'Cancelado', color: 'rojo' },
};
export const TIPO = { mesa: 'Mesa', delivery: 'Delivery', recojo: 'Para recoger' };
export const ROL = { admin: 'Administrador', mesero: 'Mesero', cocinero: 'Cocina', delivery: 'Delivery', cliente: 'Cliente' };
export const METODOS = [
  ['efectivo', '💵 Efectivo'], ['yape', '📱 Yape'], ['plin', '📱 Plin'], ['tarjeta', '💳 Tarjeta'], ['transferencia', '🏦 Transferencia'],
];
export const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
