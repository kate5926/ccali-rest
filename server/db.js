import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, 'ccali.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  usuario TEXT NOT NULL UNIQUE,
  email TEXT,
  telefono TEXT,
  direccion TEXT,
  password_hash TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('admin','mesero','cocinero','delivery','cliente')),
  puntos INTEGER NOT NULL DEFAULT 0,
  activo INTEGER NOT NULL DEFAULT 1,
  creado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_usuarios_tel ON usuarios(telefono);

CREATE TABLE IF NOT EXISTS categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  icono TEXT DEFAULT '🍽️',
  orden INTEGER NOT NULL DEFAULT 0,
  va_a_cocina INTEGER NOT NULL DEFAULT 1,  -- bebidas: 0 (las sirve el mesero)
  activa INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS productos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id),
  nombre TEXT NOT NULL,
  descripcion TEXT DEFAULT '',
  precio REAL NOT NULL,
  precio2 REAL,                         -- segundo tamaño opcional
  nombre_precio1 TEXT DEFAULT 'Regular',
  nombre_precio2 TEXT DEFAULT 'Grande',
  imagen TEXT,
  disponible INTEGER NOT NULL DEFAULT 1,
  destacado INTEGER NOT NULL DEFAULT 0,
  orden INTEGER NOT NULL DEFAULT 0,
  eliminado INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mesas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  numero INTEGER NOT NULL UNIQUE,
  capacidad INTEGER NOT NULL DEFAULT 4,
  zona TEXT DEFAULT 'Salón',
  activa INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  tipo TEXT NOT NULL CHECK (tipo IN ('mesa','delivery','recojo')),
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente','preparando','listo','servido','en_camino','entregado','cerrado','cancelado')),
  mesa_id INTEGER REFERENCES mesas(id),
  mesero_id INTEGER REFERENCES usuarios(id),
  cliente_id INTEGER REFERENCES usuarios(id),
  repartidor_id INTEGER REFERENCES usuarios(id),
  reserva_id INTEGER,
  cliente_nombre TEXT,
  cliente_telefono TEXT,
  direccion TEXT,
  referencia TEXT,
  notas TEXT,
  subtotal REAL NOT NULL DEFAULT 0,
  costo_envio REAL NOT NULL DEFAULT 0,
  descuento REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  promocion_id INTEGER REFERENCES promociones(id),
  metodo_pago TEXT,
  pagado INTEGER NOT NULL DEFAULT 0,
  puntos_ganados INTEGER NOT NULL DEFAULT 0,
  creado TEXT NOT NULL,
  actualizado TEXT NOT NULL,
  listo_en TEXT,
  entregado_en TEXT,
  cerrado_en TEXT
);
CREATE INDEX IF NOT EXISTS ix_pedidos_estado ON pedidos(estado);
CREATE INDEX IF NOT EXISTS ix_pedidos_creado ON pedidos(creado);

CREATE TABLE IF NOT EXISTS pedido_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  producto_id INTEGER REFERENCES productos(id),
  nombre TEXT NOT NULL,
  variante TEXT,
  precio REAL NOT NULL,
  cantidad INTEGER NOT NULL DEFAULT 1,
  notas TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','preparando','listo','anulado')),
  es_regalo INTEGER NOT NULL DEFAULT 0,
  agregado INTEGER NOT NULL DEFAULT 0,      -- 1: se sumó después de enviar el pedido (cocina lo resalta)
  creado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_items_pedido ON pedido_items(pedido_id);

CREATE TABLE IF NOT EXISTS reservas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER REFERENCES usuarios(id),
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL,
  fecha TEXT NOT NULL,
  hora TEXT NOT NULL,
  personas INTEGER NOT NULL DEFAULT 2,
  mesa_id INTEGER REFERENCES mesas(id),
  tipo TEXT NOT NULL DEFAULT 'mesa' CHECK (tipo IN ('mesa','platos')),
  notas TEXT,
  anticipo REAL NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','confirmada','cancelada','completada')),
  pedido_id INTEGER,
  creado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_reservas_fecha ON reservas(fecha);

CREATE TABLE IF NOT EXISTS reserva_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reserva_id INTEGER NOT NULL REFERENCES reservas(id) ON DELETE CASCADE,
  producto_id INTEGER REFERENCES productos(id),
  nombre TEXT NOT NULL,
  variante TEXT,
  precio REAL NOT NULL,
  cantidad INTEGER NOT NULL DEFAULT 1,
  notas TEXT
);

CREATE TABLE IF NOT EXISTS proveedores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  contacto TEXT,
  telefono TEXT,
  notas TEXT
);

CREATE TABLE IF NOT EXISTS insumos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  unidad TEXT NOT NULL DEFAULT 'kg',
  categoria TEXT DEFAULT 'General',
  stock REAL NOT NULL DEFAULT 0,
  stock_minimo REAL NOT NULL DEFAULT 0,
  costo_unitario REAL NOT NULL DEFAULT 0,
  proveedor_id INTEGER REFERENCES proveedores(id),
  activo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS movimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  insumo_id INTEGER NOT NULL REFERENCES insumos(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('entrada','salida','merma','ajuste','consumo')),
  cantidad REAL NOT NULL,
  costo_total REAL NOT NULL DEFAULT 0,
  nota TEXT,
  pedido_id INTEGER,
  usuario_id INTEGER,
  fecha TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_mov_fecha ON movimientos(fecha);

CREATE TABLE IF NOT EXISTS recetas (
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  insumo_id INTEGER NOT NULL REFERENCES insumos(id),
  cantidad REAL NOT NULL,
  PRIMARY KEY (producto_id, insumo_id)
);

CREATE TABLE IF NOT EXISTS gastos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  categoria TEXT NOT NULL,
  descripcion TEXT,
  monto REAL NOT NULL,
  fecha TEXT NOT NULL,
  usuario_id INTEGER,
  creado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_gastos_fecha ON gastos(fecha);

CREATE TABLE IF NOT EXISTS promociones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  descripcion TEXT,
  tipo TEXT NOT NULL CHECK (tipo IN ('porcentaje','monto','regalo','puntos_extra')),
  valor REAL NOT NULL DEFAULT 0,
  regalo TEXT,
  monto_minimo REAL NOT NULL DEFAULT 0,
  dias TEXT DEFAULT '',          -- '0,6' = domingo y sábado; vacío = todos
  fecha_inicio TEXT,
  fecha_fin TEXT,
  canal TEXT NOT NULL DEFAULT 'todos' CHECK (canal IN ('todos','mesa','delivery')),
  codigo TEXT,
  activa INTEGER NOT NULL DEFAULT 1,
  creado TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recompensas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  descripcion TEXT,
  puntos INTEGER NOT NULL,
  activa INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS canjes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES usuarios(id),
  recompensa_id INTEGER NOT NULL REFERENCES recompensas(id),
  puntos INTEGER NOT NULL,
  codigo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','entregado','anulado')),
  creado TEXT NOT NULL,
  entregado_en TEXT
);

CREATE TABLE IF NOT EXISTS movimientos_puntos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES usuarios(id),
  puntos INTEGER NOT NULL,
  motivo TEXT NOT NULL,
  pedido_id INTEGER,
  fecha TEXT NOT NULL
);

-- "Llamar al mesero" desde la carta QR: quedan pendientes hasta que un mesero los atiende
CREATE TABLE IF NOT EXISTS llamados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mesa_id INTEGER NOT NULL REFERENCES mesas(id),
  motivo TEXT NOT NULL,
  creado TEXT NOT NULL,
  atendido_por INTEGER REFERENCES usuarios(id),
  atendido_en TEXT
);
CREATE INDEX IF NOT EXISTS ix_llamados_pend ON llamados(atendido_en);

CREATE TABLE IF NOT EXISTS encuestas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id INTEGER NOT NULL UNIQUE REFERENCES pedidos(id),
  cliente_id INTEGER,
  comida INTEGER NOT NULL,
  servicio INTEGER NOT NULL,
  rapidez INTEGER NOT NULL,
  recomendaria INTEGER NOT NULL,
  comentario TEXT,
  fecha TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS asistencias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  fecha TEXT NOT NULL,
  entrada TEXT,
  salida TEXT,
  tardanza_min INTEGER NOT NULL DEFAULT 0,
  nota TEXT,
  UNIQUE (usuario_id, fecha)
);

CREATE TABLE IF NOT EXISTS config (
  clave TEXT PRIMARY KEY,
  valor TEXT
);
`);

/* ---- Actualizaciones de bases de datos creadas con versiones anteriores ---- */
const tieneColumna = (tabla, col) => db.prepare(`PRAGMA table_info(${tabla})`).all().some((c) => c.name === col);
if (!tieneColumna('pedido_items', 'agregado')) db.exec('ALTER TABLE pedido_items ADD COLUMN agregado INTEGER NOT NULL DEFAULT 0');

export const CONFIG_DEFECTO = {
  nombre: 'CCALI REST',
  eslogan: 'Nuevas delicias que descubrir',
  telefono: '986012709',
  direccion: 'Arequipa, Perú',
  horario: 'Lunes a Domingo de 12:00 PM a 10:00 PM',
  puntos_por_sol: '1',
  costo_envio: '3',
  hora_entrada: '11:30',
  tolerancia_min: '10',
  delivery_activo: '1',
  reservas_activas: '1',
  alerta_cocina_min: '15', // minutos de espera desde los que el ticket de cocina se pone en rojo
};

const insCfg = db.prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)');
for (const [k, v] of Object.entries(CONFIG_DEFECTO)) insCfg.run(k, v);

export function getConfig() {
  const filas = db.prepare('SELECT clave, valor FROM config').all();
  return Object.fromEntries(filas.map((f) => [f.clave, f.valor]));
}

export const tx = (fn) => db.transaction(fn);
