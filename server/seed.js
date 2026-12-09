// Datos iniciales: carta de CCALI REST, usuarios, mesas, insumos, promociones
// y (opcional) historial de demostración para ver los reportes con datos.
//
//   npm run seed                 -> borra todo y vuelve a cargar (con demo)
//   SEED_DEMO=0 npm run seed     -> borra todo y carga solo lo esencial
import './util.js';
import bcrypt from 'bcryptjs';
import { db, tx, CONFIG_DEFECTO } from './db.js';
import { ahora, hoy, sumarDias, codigo, redondear } from './util.js';
import { fileURLToPath } from 'node:url';

const CARTA = [
  { nombre: 'Hamburguesas', icono: '🍔', productos: [
    ['Clásica de Carne', 'Hamburguesa de carne, tomate, lechuga orgánica y papas andinas', 10, null, 1],
    ['Clásica de Pollo', 'Hamburguesa de pollo, tomate, lechuga orgánica y papas andinas', 10],
    ['Choripán', 'Chorizo, tomate, lechuga orgánica y papas andinas', 10],
    ['Suprema', 'Hamburguesa de carne, tocino, tomate, lechuga orgánica y papas andinas', 12],
    ['Parrillera', 'Hamburguesa de carne, chorizo, tomate, lechuga orgánica y papas andinas', 15],
    ['Extrema', 'Hamburguesa de carne, tocino, chorizo, huevo frito, tomate, lechuga orgánica y papas andinas', 18, null, 1],
    ['Dúos', '2 hamburguesas de carne, tomate, lechuga orgánica y papas andinas', 18],
  ]},
  { nombre: 'Broaster', icono: '🍗', productos: [
    ['1 Pieza', 'Muslo, pierna o pecho enharinado, papas nativas', 10],
    ['2 Piezas', 'Muslo, pierna o pecho enharinadas, papas nativas', 18],
    ['3 Piezas', 'Muslo, pierna o pecho enharinadas, papas nativas', 24],
    ['Alitas Broaster', '6 pedazos de alitas enharinadas, papas nativas', 15],
  ]},
  { nombre: 'Salchipapas', icono: '🍟', productos: [
    ['Salchipapa Clásica', 'Salchichas fritas, papas nativas', 10],
    ['Choripapa', 'Chorizo frito, papas nativas', 15],
    ['Salchipapa Especial', 'Chorizo frito, salchichas fritas, nuggets, papas nativas', 15, null, 1],
    ['Pollipapa', '1/8 de pollo broaster o pollo deshilachado, salchicha frita, papas nativas', 15],
    ['Salchimontado', 'Salchicha frita, huevo frito, papas andinas', 12],
    ['Salchicharrón', 'Salchicha frita, chicharrón de pollo, papas nativas', 15],
    ['Salchipapa Mixta', 'Salchicha ahumada, salchicha clásica, papas nativas', 15],
  ]},
  { nombre: 'Alitas', icono: '🔥', productos: [
    ['Alitas BBQ Clásica', '6 pedazos de alitas BBQ, papas nativas', 15],
    ['Alitas BBQ Picante', '6 pedazos de alitas en salsa picante, papas nativas', 16],
    ['Alitas en Salsa de Maracuyá', '6 pedazos de alitas en salsa de maracuyá, papas nativas', 16],
    ['Alitas en Salsa Agridulce', '6 pedazos de alitas en salsa agridulce semi picante, papas nativas', 16],
    ['Trío de Alitas', '12 pedazos de alitas broaster, BBQ y agridulces, papas nativas', 30, null, 1],
  ]},
  { nombre: 'Criollos', icono: '🍛', productos: [
    ['Pollo a la Plancha', 'Filete de pechuga, papas fritas, arroz y ensalada', 14, 20],
    ['Pollo a la Plancha a lo Pobre', 'Filete de pechuga, plátano frito, chorizo, papas fritas, arroz y ensalada', 16, 22],
    ['Milanesa de Pollo', 'Filete de pechuga empanizado, papas fritas, arroz y ensalada', 14, 20],
    ['Milanesa de Pollo a lo Pobre', 'Filete de pechuga empanizado, plátano frito, chorizo, papas fritas, arroz y ensalada', 16, 22],
    ['Chuleta de Cerdo', 'Chuleta de cerdo, papas fritas, arroz y ensalada', 14, 20],
    ['Chuleta de Cerdo a lo Pobre', 'Chuleta de cerdo, plátano frito, chorizo, papas fritas, arroz y ensalada', 16, 22],
    ['Chicharrón de Pollo', 'Trozos de pechuga enharinados, papas fritas, arroz y ensalada', 14, 20],
    ['Alitas Anticucheras', '6 pedazos de alitas marinadas en salsa anticuchera, papas nativas y ensalada', 14, 20],
  ]},
  { nombre: 'Bebidas', icono: '🥤', cocina: 0, productos: [
    ['Gaseosa de medio litro', '', 5],
    ['Gaseosa de litro', '', 8],
    ['Gaseosa de 2 litros', '', 12],
    ['Agua', '', 3],
    ['Frugos', '', 6],
    ['Infusiones', 'Anís, manzanilla o té', 2],
    ['Café', '', 4],
  ]},
];

// [nombre, unidad, categoría, costo, stock, mínimo, proveedor(índice)]
const INSUMOS = [
  ['Pechuga de pollo', 'kg', 'Carnes', 18, 12, 4, 0],
  ['Piezas de pollo', 'unid', 'Carnes', 3.2, 80, 25, 0],
  ['Alitas de pollo', 'unid', 'Carnes', 0.9, 200, 60, 0],
  ['Carne de hamburguesa', 'unid', 'Carnes', 2.5, 60, 20, 0],
  ['Chuleta de cerdo', 'unid', 'Carnes', 4.5, 25, 8, 0],
  ['Salchicha', 'unid', 'Embutidos', 0.8, 150, 40, 0],
  ['Chorizo', 'unid', 'Embutidos', 1.5, 60, 20, 0],
  ['Tocino', 'kg', 'Embutidos', 30, 3, 1, 0],
  ['Pan de hamburguesa', 'unid', 'Panadería', 0.6, 70, 25, 1],
  ['Papa nativa', 'kg', 'Verduras', 3.5, 45, 15, 1],
  ['Arroz', 'kg', 'Abarrotes', 4, 25, 8, 1],
  ['Huevo', 'unid', 'Abarrotes', 0.5, 90, 30, 1],
  ['Lechuga orgánica', 'unid', 'Verduras', 1.5, 15, 5, 1],
  ['Tomate', 'kg', 'Verduras', 4, 8, 3, 1],
  ['Plátano de freír', 'unid', 'Verduras', 0.6, 30, 10, 1],
  ['Aceite vegetal', 'L', 'Abarrotes', 9, 20, 6, 1],
  ['Salsa BBQ', 'kg', 'Salsas', 15, 4, 1, 1],
  ['Gaseosa 500 ml', 'unid', 'Bebidas', 2.5, 48, 12, 2],
  ['Gaseosa 1 L', 'unid', 'Bebidas', 4.5, 24, 6, 2],
  ['Gaseosa 2 L', 'unid', 'Bebidas', 7, 12, 4, 2],
  ['Agua 625 ml', 'unid', 'Bebidas', 1.2, 36, 12, 2],
  ['Frugos', 'unid', 'Bebidas', 3, 24, 6, 2],
];

// Recetas: producto -> [[insumo, cantidad por plato]]
const RECETAS = {
  'Clásica de Carne': [['Carne de hamburguesa', 1], ['Pan de hamburguesa', 1], ['Papa nativa', 0.25], ['Lechuga orgánica', 0.1], ['Tomate', 0.04], ['Aceite vegetal', 0.03]],
  'Clásica de Pollo': [['Pechuga de pollo', 0.12], ['Pan de hamburguesa', 1], ['Papa nativa', 0.25], ['Lechuga orgánica', 0.1], ['Tomate', 0.04], ['Aceite vegetal', 0.03]],
  'Choripán': [['Chorizo', 1], ['Pan de hamburguesa', 1], ['Papa nativa', 0.25], ['Lechuga orgánica', 0.1], ['Tomate', 0.04], ['Aceite vegetal', 0.03]],
  'Suprema': [['Carne de hamburguesa', 1], ['Tocino', 0.03], ['Pan de hamburguesa', 1], ['Papa nativa', 0.25], ['Lechuga orgánica', 0.1], ['Tomate', 0.04], ['Aceite vegetal', 0.03]],
  'Parrillera': [['Carne de hamburguesa', 1], ['Chorizo', 1], ['Pan de hamburguesa', 1], ['Papa nativa', 0.25], ['Lechuga orgánica', 0.1], ['Tomate', 0.04], ['Aceite vegetal', 0.03]],
  'Extrema': [['Carne de hamburguesa', 1], ['Tocino', 0.03], ['Chorizo', 1], ['Huevo', 1], ['Pan de hamburguesa', 1], ['Papa nativa', 0.25], ['Lechuga orgánica', 0.1], ['Tomate', 0.04], ['Aceite vegetal', 0.04]],
  'Dúos': [['Carne de hamburguesa', 2], ['Pan de hamburguesa', 2], ['Papa nativa', 0.35], ['Lechuga orgánica', 0.15], ['Tomate', 0.06], ['Aceite vegetal', 0.04]],
  '1 Pieza': [['Piezas de pollo', 1], ['Papa nativa', 0.25], ['Aceite vegetal', 0.05]],
  '2 Piezas': [['Piezas de pollo', 2], ['Papa nativa', 0.3], ['Aceite vegetal', 0.08]],
  '3 Piezas': [['Piezas de pollo', 3], ['Papa nativa', 0.35], ['Aceite vegetal', 0.1]],
  'Alitas Broaster': [['Alitas de pollo', 6], ['Papa nativa', 0.25], ['Aceite vegetal', 0.06]],
  'Salchipapa Clásica': [['Salchicha', 2], ['Papa nativa', 0.3], ['Aceite vegetal', 0.04]],
  'Choripapa': [['Chorizo', 2], ['Papa nativa', 0.3], ['Aceite vegetal', 0.04]],
  'Salchipapa Especial': [['Chorizo', 1], ['Salchicha', 2], ['Pechuga de pollo', 0.06], ['Papa nativa', 0.3], ['Aceite vegetal', 0.05]],
  'Pollipapa': [['Piezas de pollo', 0.5], ['Salchicha', 1], ['Papa nativa', 0.3], ['Aceite vegetal', 0.05]],
  'Salchimontado': [['Salchicha', 2], ['Huevo', 1], ['Papa nativa', 0.3], ['Aceite vegetal', 0.04]],
  'Salchicharrón': [['Salchicha', 1], ['Pechuga de pollo', 0.1], ['Papa nativa', 0.3], ['Aceite vegetal', 0.05]],
  'Salchipapa Mixta': [['Salchicha', 3], ['Papa nativa', 0.3], ['Aceite vegetal', 0.04]],
  'Alitas BBQ Clásica': [['Alitas de pollo', 6], ['Salsa BBQ', 0.05], ['Papa nativa', 0.25], ['Aceite vegetal', 0.05]],
  'Alitas BBQ Picante': [['Alitas de pollo', 6], ['Salsa BBQ', 0.05], ['Papa nativa', 0.25], ['Aceite vegetal', 0.05]],
  'Alitas en Salsa de Maracuyá': [['Alitas de pollo', 6], ['Papa nativa', 0.25], ['Aceite vegetal', 0.05]],
  'Alitas en Salsa Agridulce': [['Alitas de pollo', 6], ['Papa nativa', 0.25], ['Aceite vegetal', 0.05]],
  'Trío de Alitas': [['Alitas de pollo', 12], ['Salsa BBQ', 0.06], ['Papa nativa', 0.4], ['Aceite vegetal', 0.1]],
  'Pollo a la Plancha': [['Pechuga de pollo', 0.2], ['Papa nativa', 0.2], ['Arroz', 0.15], ['Lechuga orgánica', 0.1], ['Tomate', 0.05], ['Aceite vegetal', 0.03]],
  'Pollo a la Plancha a lo Pobre': [['Pechuga de pollo', 0.2], ['Plátano de freír', 1], ['Chorizo', 1], ['Papa nativa', 0.2], ['Arroz', 0.15], ['Lechuga orgánica', 0.1], ['Aceite vegetal', 0.05]],
  'Milanesa de Pollo': [['Pechuga de pollo', 0.2], ['Huevo', 1], ['Papa nativa', 0.2], ['Arroz', 0.15], ['Lechuga orgánica', 0.1], ['Aceite vegetal', 0.06]],
  'Milanesa de Pollo a lo Pobre': [['Pechuga de pollo', 0.2], ['Huevo', 1], ['Plátano de freír', 1], ['Chorizo', 1], ['Papa nativa', 0.2], ['Arroz', 0.15], ['Aceite vegetal', 0.08]],
  'Chuleta de Cerdo': [['Chuleta de cerdo', 1], ['Papa nativa', 0.2], ['Arroz', 0.15], ['Lechuga orgánica', 0.1], ['Aceite vegetal', 0.04]],
  'Chuleta de Cerdo a lo Pobre': [['Chuleta de cerdo', 1], ['Plátano de freír', 1], ['Chorizo', 1], ['Papa nativa', 0.2], ['Arroz', 0.15], ['Aceite vegetal', 0.06]],
  'Chicharrón de Pollo': [['Pechuga de pollo', 0.2], ['Papa nativa', 0.2], ['Arroz', 0.15], ['Lechuga orgánica', 0.1], ['Aceite vegetal', 0.07]],
  'Alitas Anticucheras': [['Alitas de pollo', 6], ['Papa nativa', 0.25], ['Lechuga orgánica', 0.1]],
  'Gaseosa de medio litro': [['Gaseosa 500 ml', 1]],
  'Gaseosa de litro': [['Gaseosa 1 L', 1]],
  'Gaseosa de 2 litros': [['Gaseosa 2 L', 1]],
  'Agua': [['Agua 625 ml', 1]],
  'Frugos': [['Frugos', 1]],
};

const PROVEEDORES = [
  ['Distribuidora Avícola Arequipa', 'Sr. Quispe', '959000111'],
  ['Mercado - verduras y abarrotes', 'Sra. Mamani', '959000222'],
  ['Distribuidora de bebidas', 'Ventas', '959000333'],
];

const USUARIOS = [
  ['Administrador', 'admin', 'admin123', 'admin', '900000001'],
  ['Carla Mesera', 'mesero1', 'mesero123', 'mesero', '900000002'],
  ['Jorge Mesero', 'mesero2', 'mesero123', 'mesero', '900000003'],
  ['Rosa Cocinera', 'cocina1', 'cocina123', 'cocinero', '900000004'],
  ['Luis Repartidor', 'delivery1', 'delivery123', 'delivery', '900000005'],
];

const CLIENTES = [
  ['Cliente Demo', 'cliente@demo.com', '999888777', 'Av. Ejército 101, Cayma'],
  ['María Torres', 'maria@demo.com', '987654321', 'Calle Mercaderes 220'],
  ['Pedro Huamán', 'pedro@demo.com', '976543210', 'Urb. La Victoria B-4'],
  ['Lucía Flores', 'lucia@demo.com', '965432109', 'Av. Dolores 455'],
];

function limpiar() {
  const tablas = ['llamados', 'encuestas', 'canjes', 'movimientos_puntos', 'recompensas', 'pedido_items', 'pedidos', 'reserva_items', 'reservas',
    'recetas', 'movimientos', 'insumos', 'proveedores', 'gastos', 'promociones', 'asistencias', 'productos', 'categorias', 'mesas', 'usuarios', 'config'];
  db.pragma('foreign_keys = OFF');
  for (const t of tablas) db.exec(`DELETE FROM ${t}; DELETE FROM sqlite_sequence WHERE name = '${t}';`);
  db.pragma('foreign_keys = ON');
  const ins = db.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)');
  for (const [k, v] of Object.entries(CONFIG_DEFECTO)) ins.run(k, v);
}

function base() {
  const t = ahora();
  const insU = db.prepare('INSERT INTO usuarios (nombre, usuario, email, telefono, direccion, password_hash, rol, creado) VALUES (?,?,?,?,?,?,?,?)');
  for (const [n, u, p, rol, tel] of USUARIOS) insU.run(n, u, null, tel, null, bcrypt.hashSync(p, 10), rol, t);
  for (const [n, email, tel, dir] of CLIENTES) insU.run(n, email, email, tel, dir, bcrypt.hashSync('cliente123', 10), 'cliente', t);

  const insC = db.prepare('INSERT INTO categorias (nombre, icono, orden, va_a_cocina) VALUES (?,?,?,?)');
  const insP = db.prepare(
    `INSERT INTO productos (categoria_id, nombre, descripcion, precio, precio2, nombre_precio1, nombre_precio2, destacado, orden)
     VALUES (?,?,?,?,?,?,?,?,?)`
  );
  CARTA.forEach((c, ci) => {
    const cid = insC.run(c.nombre, c.icono, ci + 1, c.cocina === 0 ? 0 : 1).lastInsertRowid;
    c.productos.forEach(([n, d, p1, p2, dest], pi) => insP.run(cid, n, d, p1, p2 ?? null, 'Regular', 'Grande', dest ? 1 : 0, pi + 1));
  });

  const insM = db.prepare('INSERT INTO mesas (numero, capacidad, zona) VALUES (?,?,?)');
  for (let i = 1; i <= 12; i++) insM.run(i, i <= 8 ? 4 : 6, i <= 8 ? 'Salón' : 'Terraza');

  const provIds = PROVEEDORES.map(([n, c, tel]) => db.prepare('INSERT INTO proveedores (nombre, contacto, telefono) VALUES (?,?,?)').run(n, c, tel).lastInsertRowid);
  const insI = db.prepare('INSERT INTO insumos (nombre, unidad, categoria, costo_unitario, stock, stock_minimo, proveedor_id) VALUES (?,?,?,?,?,?,?)');
  for (const [n, u, cat, costo, stock, min, prov] of INSUMOS) insI.run(n, u, cat, costo, stock, min, provIds[prov]);

  const idInsumo = (n) => db.prepare('SELECT id FROM insumos WHERE nombre = ?').get(n).id;
  const insR = db.prepare('INSERT INTO recetas (producto_id, insumo_id, cantidad) VALUES (?,?,?)');
  for (const [prod, lineas] of Object.entries(RECETAS)) {
    const p = db.prepare('SELECT id FROM productos WHERE nombre = ?').get(prod);
    if (p) for (const [ins, cant] of lineas) insR.run(p.id, idInsumo(ins), cant);
  }

  const insPr = db.prepare(
    `INSERT INTO promociones (nombre, descripcion, tipo, valor, regalo, monto_minimo, dias, canal, codigo, creado) VALUES (?,?,?,?,?,?,?,?,?,?)`
  );
  insPr.run('Sábados y domingos: reclama tu Pepsi', '¡En todos los platos! Gaseosa personal de regalo los fines de semana', 'regalo', 0, 'Pepsi personal', 10, '0,6', 'todos', null, t);
  insPr.run('10% en delivery', '10% de descuento en pedidos delivery desde S/ 30', 'porcentaje', 10, null, 30, '', 'delivery', null, t);
  insPr.run('Martes de puntos dobles', 'Acumula el doble de puntos todos los martes', 'puntos_extra', 2, null, 0, '2', 'todos', null, t);
  insPr.run('Cupón BIENVENIDO', 'S/ 5 de descuento en compras desde S/ 20', 'monto', 5, null, 20, '', 'todos', 'BIENVENIDO', t);

  const insRec = db.prepare('INSERT INTO recompensas (nombre, descripcion, puntos) VALUES (?,?,?)');
  insRec.run('Gaseosa de medio litro', 'Canjéala en tu próxima visita', 50);
  insRec.run('Salchipapa Clásica', 'Una salchipapa clásica gratis', 100);
  insRec.run('Alitas BBQ Clásica', '6 alitas BBQ con papas', 150);
  insRec.run('Hamburguesa Extrema', 'Nuestra hamburguesa más completa', 200);
}

// Generador pseudoaleatorio con semilla (resultados repetibles)
function prng(semilla) {
  let s = semilla;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function demo() {
  const rnd = prng(42);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const productos = db.prepare(
    'SELECT p.*, c.va_a_cocina FROM productos p JOIN categorias c ON c.id = p.categoria_id'
  ).all();
  const comidas = productos.filter((p) => p.va_a_cocina);
  const bebidas = productos.filter((p) => !p.va_a_cocina);
  const meseros = db.prepare("SELECT id FROM usuarios WHERE rol = 'mesero'").all().map((x) => x.id);
  const personal = db.prepare("SELECT id FROM usuarios WHERE rol IN ('mesero','cocinero','delivery')").all().map((x) => x.id);
  const repartidor = db.prepare("SELECT id FROM usuarios WHERE rol = 'delivery'").get().id;
  const clientes = db.prepare("SELECT id, nombre, telefono, direccion FROM usuarios WHERE rol = 'cliente'").all();
  const mesas = db.prepare('SELECT id FROM mesas').all().map((x) => x.id);
  const promos = db.prepare('SELECT * FROM promociones').all();
  const receta = db.prepare('SELECT r.insumo_id, r.cantidad, i.costo_unitario FROM recetas r JOIN insumos i ON i.id = r.insumo_id WHERE r.producto_id = ?');
  const insPed = db.prepare(
    `INSERT INTO pedidos (codigo, tipo, estado, mesa_id, mesero_id, cliente_id, repartidor_id, cliente_nombre, cliente_telefono, direccion,
       subtotal, costo_envio, descuento, total, promocion_id, metodo_pago, pagado, puntos_ganados, creado, actualizado, listo_en, entregado_en, cerrado_en)
     VALUES (?,?,'cerrado',?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?)`
  );
  const insIt = db.prepare(
    `INSERT INTO pedido_items (pedido_id, producto_id, nombre, variante, precio, cantidad, estado, es_regalo, creado) VALUES (?,?,?,?,?,?,'listo',?,?)`
  );
  const insMov = db.prepare(`INSERT INTO movimientos (insumo_id, tipo, cantidad, costo_total, nota, pedido_id, fecha) VALUES (?, 'consumo', ?, ?, ?, ?, ?)`);
  const insPts = db.prepare('INSERT INTO movimientos_puntos (cliente_id, puntos, motivo, pedido_id, fecha) VALUES (?,?,?,?,?)');
  const insEnc = db.prepare('INSERT INTO encuestas (pedido_id, cliente_id, comida, servicio, rapidez, recomendaria, comentario, fecha) VALUES (?,?,?,?,?,?,?,?)');
  const insGasto = db.prepare('INSERT INTO gastos (categoria, descripcion, monto, fecha, usuario_id, creado) VALUES (?,?,?,?,1,?)');
  const insAsis = db.prepare('INSERT INTO asistencias (usuario_id, fecha, entrada, salida, tardanza_min) VALUES (?,?,?,?,?)');
  const comentarios = ['Muy rico todo', 'Las alitas BBQ son lo máximo', 'Demoró un poco pero valió la pena', 'Excelente atención',
    'Las papas nativas buenísimas', null, null, 'Volveremos pronto', 'Podrían tener más salsas', 'El delivery llegó calientito'];

  const hoyStr = hoy();
  for (let d = 20; d >= 1; d--) {
    const fecha = sumarDias(hoyStr, -d);
    const dia = new Date(`${fecha}T12:00:00`).getDay();
    const finde = dia === 0 || dia === 6;
    const n = Math.floor((finde ? 14 : 7) + rnd() * 6);
    for (let k = 0; k < n; k++) {
      const hora = 12 + Math.floor(rnd() * 10);
      const min = Math.floor(rnd() * 60);
      const t0 = `${fecha} ${String(hora).padStart(2, '0')}:${String(min).padStart(2, '0')}:00`;
      const mas = (m) => { const x = new Date(t0.replace(' ', 'T')); x.setMinutes(x.getMinutes() + m); return ahora(x); };
      const r = rnd();
      const tipo = r < 0.62 ? 'mesa' : r < 0.9 ? 'delivery' : 'recojo';
      const cli = rnd() < (tipo === 'mesa' ? 0.35 : 0.85) ? pick(clientes) : null;
      const items = [];
      const nPlatos = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < nPlatos; i++) {
        const p = pick(comidas);
        const grande = p.precio2 != null && rnd() < 0.3;
        items.push({ p, cant: rnd() < 0.8 ? 1 : 2, variante: p.precio2 != null ? (grande ? p.nombre_precio2 : p.nombre_precio1) : null, precio: grande ? p.precio2 : p.precio });
      }
      if (rnd() < 0.6) { const b = pick(bebidas); items.push({ p: b, cant: 1, variante: null, precio: b.precio }); }
      const subtotal = items.reduce((s, i) => s + i.precio * i.cant, 0);
      const envio = tipo === 'delivery' ? 3 : 0;
      // promociones que aplicaban ese día
      let promo = null;
      let descuento = 0;
      const pepsi = promos.find((x) => x.tipo === 'regalo');
      const delivery10 = promos.find((x) => x.tipo === 'porcentaje');
      const martes = promos.find((x) => x.tipo === 'puntos_extra');
      if (finde && subtotal >= 10 && rnd() < 0.8) promo = pepsi;
      else if (tipo === 'delivery' && subtotal >= 30 && rnd() < 0.7) { promo = delivery10; descuento = redondear(subtotal * 0.1); }
      else if (dia === 2 && cli && rnd() < 0.8) promo = martes;
      const total = redondear(subtotal + envio - descuento);
      const puntos = cli ? Math.floor(total * (promo?.tipo === 'puntos_extra' ? 2 : 1)) : 0;
      const pedId = insPed.run(
        codigo(6), tipo, tipo === 'mesa' ? pick(mesas) : null, tipo === 'mesa' ? pick(meseros) : null, cli?.id ?? null,
        tipo === 'delivery' ? repartidor : null, cli?.nombre ?? null, cli?.telefono ?? null, tipo === 'delivery' ? cli?.direccion || 'Dirección demo' : null,
        redondear(subtotal), envio, descuento, total, promo?.id ?? null, pick(['efectivo', 'efectivo', 'yape', 'yape', 'plin', 'tarjeta']),
        puntos, t0, mas(40), mas(15 + Math.floor(rnd() * 15)), mas(25 + Math.floor(rnd() * 20)), mas(45 + Math.floor(rnd() * 20))
      ).lastInsertRowid;
      for (const it of items) {
        insIt.run(pedId, it.p.id, it.p.nombre, it.variante, it.precio, it.cant, 0, t0);
        for (const rc of receta.all(it.p.id)) {
          const cant = rc.cantidad * it.cant;
          insMov.run(rc.insumo_id, cant, redondear(cant * rc.costo_unitario), `${it.cant}× ${it.p.nombre}`, pedId, mas(20));
        }
      }
      if (promo?.tipo === 'regalo') insIt.run(pedId, null, '🎁 Pepsi personal', null, 0, 1, 1, t0);
      if (cli && puntos) {
        db.prepare('UPDATE usuarios SET puntos = puntos + ? WHERE id = ?').run(puntos, cli.id);
        insPts.run(cli.id, puntos, 'Compra (demo)', pedId, mas(60));
      }
      if (rnd() < 0.45) {
        const base = rnd() < 0.75 ? 4 : 3;
        const v = () => Math.min(5, Math.max(1, base + (rnd() < 0.5 ? 1 : 0) - (rnd() < 0.15 ? 2 : 0)));
        const comida = v(); const servicio = v(); const rapidez = v();
        insEnc.run(pedId, cli?.id ?? null, comida, servicio, rapidez, (comida + servicio + rapidez) / 3 >= 3.5 ? 1 : 0, pick(comentarios), mas(90));
      }
    }
    // Gastos del día
    insGasto.run('Insumos', 'Compra de pollo y papas', redondear(70 + rnd() * 50), fecha, ahora());
    if (rnd() < 0.4) insGasto.run('Insumos', 'Verduras y abarrotes', redondear(25 + rnd() * 30), fecha, ahora());
    if (rnd() < 0.3) insGasto.run('Delivery', 'Gasolina moto', 20, fecha, ahora());
    if (dia === 1) insGasto.run('Planilla', 'Pago semanal del personal', 900, fecha, ahora());
    if (fecha.endsWith('-05') || d === 15) insGasto.run('Servicios (luz, agua, gas)', 'Gas, luz y agua', 380, fecha, ahora());
    if (d === 18) insGasto.run('Alquiler', 'Alquiler del local', 1500, fecha, ahora());
    if (d === 10) insGasto.run('Marketing', 'Publicidad en redes', 80, fecha, ahora());

    // Asistencia del personal (entrada esperada 11:30)
    for (const uid of personal) {
      if (rnd() < 0.1) continue; // día libre
      const tarde = rnd() < 0.2 ? 12 + Math.floor(rnd() * 25) : 0;
      const ent = new Date(`${fecha}T11:${String(20 + Math.floor(rnd() * 10)).padStart(2, '0')}:00`);
      ent.setMinutes(ent.getMinutes() + tarde);
      const sal = new Date(`${fecha}T22:${String(Math.floor(rnd() * 30)).padStart(2, '0')}:00`);
      const m = (ent.getHours() * 60 + ent.getMinutes()) - (11 * 60 + 30);
      insAsis.run(uid, fecha, ahora(ent), ahora(sal), m > 10 ? m : 0);
    }
  }
  // Algunas reservas futuras (una con platos para un día específico)
  const cli = clientes[0];
  const r1 = db.prepare(
    `INSERT INTO reservas (cliente_id, nombre, telefono, fecha, hora, personas, mesa_id, tipo, notas, estado, creado) VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(cli.id, cli.nombre, cli.telefono, sumarDias(hoyStr, 2), '19:00', 6, 9, 'platos', 'Cumpleaños, traerán torta', 'confirmada', ahora()).lastInsertRowid;
  const p1 = productos.find((p) => p.nombre === 'Trío de Alitas');
  const p2 = productos.find((p) => p.nombre === 'Gaseosa de 2 litros');
  const insRI = db.prepare('INSERT INTO reserva_items (reserva_id, producto_id, nombre, precio, cantidad) VALUES (?,?,?,?,?)');
  insRI.run(r1, p1.id, p1.nombre, p1.precio, 2);
  insRI.run(r1, p2.id, p2.nombre, p2.precio, 1);
  db.prepare(
    `INSERT INTO reservas (cliente_id, nombre, telefono, fecha, hora, personas, tipo, estado, creado) VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(clientes[1].id, clientes[1].nombre, clientes[1].telefono, sumarDias(hoyStr, 1), '20:00', 4, 'mesa', 'pendiente', ahora());
  // Un insumo bajo de stock para ver la alerta
  db.prepare("UPDATE insumos SET stock = 2 WHERE nombre = 'Tomate'").run();
}

export function sembrar({ conDemo = process.env.SEED_DEMO !== '0' } = {}) {
  tx(() => {
    limpiar();
    base();
    if (conDemo) demo();
  })();
}

export function sembrarSiVacio() {
  const n = db.prepare('SELECT COUNT(*) n FROM usuarios').get().n;
  if (!n) {
    console.log('Base de datos vacía: cargando datos iniciales…');
    sembrar();
  }
}

// Ejecución directa: node server/seed.js --reset
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--reset')) {
    console.log('Usa: npm run seed   (BORRA todos los datos y vuelve a cargar)');
    process.exit(1);
  }
  sembrar();
  console.log('✔ Datos cargados. Usuarios: admin/admin123, mesero1/mesero123, cocina1/cocina123, delivery1/delivery123, cliente@demo.com/cliente123');
}
