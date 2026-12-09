import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { api, leerSesion, guardarSesion } from './api.js';

const Ctx = createContext(null);
export const useSesion = () => useContext(Ctx);

export function SesionProvider({ children }) {
  const [sesion, setSesion] = useState(leerSesion);
  const [config, setConfig] = useState({ nombre: 'CCALI REST' });

  useEffect(() => {
    api.get('/publico/config').then(setConfig).catch(() => {});
    const expirar = () => setSesion(null);
    window.addEventListener('sesion-expirada', expirar);
    return () => window.removeEventListener('sesion-expirada', expirar);
  }, []);

  // Refresca datos del usuario (p. ej. puntos) al abrir
  useEffect(() => {
    if (sesion?.token) api.get('/auth/yo').then((u) => actualizar(u)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesion?.token]);

  const entrar = (datos) => { guardarSesion(datos); setSesion(datos); };
  const salir = () => { guardarSesion(null); setSesion(null); };
  const actualizar = (usuario) => setSesion((s) => { const n = { ...s, usuario: { ...s?.usuario, ...usuario } }; guardarSesion(n); return n; });

  return <Ctx.Provider value={{ sesion, usuario: sesion?.usuario, config, entrar, salir, actualizar }}>{children}</Ctx.Provider>;
}

/* --------------------------- Tiempo real --------------------------- */

let socket = null;
let tokenSocket = null;
const oyentesEstado = new Set();

function obtenerSocket() {
  const ses = leerSesion();
  if (!socket || tokenSocket !== ses?.token) {
    socket?.disconnect();
    tokenSocket = ses?.token;
    socket = io({ auth: { token: ses?.token }, transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
    const avisar = () => oyentesEstado.forEach((f) => f(socket.connected));
    socket.on('connect', avisar);
    socket.on('disconnect', avisar);
  }
  return socket;
}

/**
 * Escucha eventos en tiempo real. `recargar` se llama al reconectar y,
 * como respaldo, cada `respaldoSeg` segundos por si se perdió algún aviso.
 */
export function useTiempoReal(eventos, recargar, respaldoSeg = 25) {
  const ref = useRef({ eventos, recargar });
  ref.current = { eventos, recargar };
  useEffect(() => {
    const s = obtenerSocket();
    const handlers = Object.entries(ref.current.eventos || {}).map(([ev]) => {
      const fn = (d) => ref.current.eventos[ev]?.(d);
      s.on(ev, fn);
      return [ev, fn];
    });
    const alConectar = () => ref.current.recargar?.();
    s.on('connect', alConectar);
    const t = respaldoSeg ? setInterval(() => ref.current.recargar?.(), respaldoSeg * 1000) : null;
    const visible = () => document.visibilityState === 'visible' && ref.current.recargar?.();
    document.addEventListener('visibilitychange', visible);
    return () => {
      handlers.forEach(([ev, fn]) => s.off(ev, fn));
      s.off('connect', alConectar);
      if (t) clearInterval(t);
      document.removeEventListener('visibilitychange', visible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Object.keys(eventos || {}).join(',')]);
}

export function useConectado() {
  const [ok, setOk] = useState(() => obtenerSocket().connected);
  useEffect(() => {
    const f = (v) => setOk(v);
    oyentesEstado.add(f);
    setOk(obtenerSocket().connected);
    return () => oyentesEstado.delete(f);
  }, []);
  return ok;
}

/** Carga datos con estado de carga/error y función para recargar */
export function useDatos(ruta, deps = []) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(true);
  const cargar = useCallback(async () => {
    if (!ruta) return;
    try {
      const d = await api.get(ruta);
      setDatos(d);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruta, ...deps]);
  useEffect(() => { setCargando(true); cargar(); }, [cargar]);
  return { datos, error, cargando, recargar: cargar, setDatos };
}

/* ------------------------------ Sonido ------------------------------ */

let ctxAudio = null;
export function activarSonido() {
  try {
    ctxAudio ??= new (window.AudioContext || window.webkitAudioContext)();
    ctxAudio.resume();
  } catch { /* sin audio */ }
}
/** Pitido corto. tipo: 'nuevo' (3 tonos) | 'listo' (2 tonos) | 'aviso' */
export function sonar(tipo = 'nuevo') {
  try {
    activarSonido();
    const notas = tipo === 'nuevo' ? [880, 1100, 1320] : tipo === 'listo' ? [660, 990] : [520];
    notas.forEach((f, i) => {
      const o = ctxAudio.createOscillator();
      const g = ctxAudio.createGain();
      o.frequency.value = f;
      o.type = 'square';
      g.gain.setValueAtTime(0.0001, ctxAudio.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctxAudio.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctxAudio.currentTime + i * 0.18 + 0.16);
      o.connect(g).connect(ctxAudio.destination);
      o.start(ctxAudio.currentTime + i * 0.18);
      o.stop(ctxAudio.currentTime + i * 0.18 + 0.17);
    });
    navigator.vibrate?.(tipo === 'nuevo' ? [200, 100, 200] : 150);
  } catch { /* sin audio */ }
}

// Los navegadores solo permiten sonido después de que el usuario toca la pantalla:
// se desbloquea con el primer toque en cualquier parte.
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', activarSonido, { once: true, capture: true });
}
