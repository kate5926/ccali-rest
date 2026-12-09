import './util.js'; // fija la zona horaria antes que todo
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { autenticar } from './auth.js';
import { iniciarTiempoReal } from './realtime.js';
import { sembrarSiVacio } from './seed.js';
import rutasAuth from './routes/auth.js';
import rutasPublico from './routes/publico.js';
import rutasCarta from './routes/carta.js';
import rutasPedidos from './routes/pedidos.js';
import rutasReservas from './routes/reservas.js';
import rutasLogistica from './routes/logistica.js';
import rutasFinanzas from './routes/finanzas.js';
import rutasFidelizacion from './routes/fidelizacion.js';
import rutasPersonal from './routes/personal.js';

sembrarSiVacio();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(autenticar);

app.get('/api/salud', (_req, res) => res.json({ ok: true, hora: new Date().toISOString(), db: !!db.open }));
app.use('/api/auth', rutasAuth);
app.use('/api/publico', rutasPublico);
app.use('/api/pedidos', rutasPedidos);
app.use('/api/reservas', rutasReservas);
app.use('/api/logistica', rutasLogistica);
app.use('/api', rutasCarta);
app.use('/api', rutasFinanzas);
app.use('/api', rutasFidelizacion);
app.use('/api', rutasPersonal);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

// Errores: siempre responden JSON con un mensaje entendible
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Ocurrió un error en el servidor. Intenta de nuevo.' : err.message });
});

// Frontend compilado (npm run build)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  app.get('/', (_req, res) => res.send('API de CCALI REST funcionando. Ejecuta "npm run build" para servir la web, o "npm run dev" para desarrollo.'));
}

const server = http.createServer(app);
iniciarTiempoReal(server);

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🍔 CCALI REST listo en http://localhost:${PORT}`);
});

const cerrar = () => { server.close(); db.close(); process.exit(0); };
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
