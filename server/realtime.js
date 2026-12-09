import { Server } from 'socket.io';
import { verificarToken } from './auth.js';

let io = null;

export function iniciarTiempoReal(httpServer) {
  io = new Server(httpServer, { cors: { origin: true } });
  io.on('connection', (socket) => {
    const datos = verificarToken(socket.handshake.auth?.token);
    if (datos) {
      socket.join(`usuario:${datos.id}`);
      socket.join(`rol:${datos.rol}`);
      if (datos.rol !== 'cliente') socket.join('personal');
    }
  });
  return io;
}

/** Envía un evento a salas: 'personal', 'rol:cocinero', 'usuario:5', ... */
export function emitir(salas, evento, datos) {
  if (!io) return;
  let destino = io;
  for (const s of [].concat(salas)) destino = destino.to(s);
  destino.emit(evento, datos);
}
