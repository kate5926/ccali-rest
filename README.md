# 🍔 CCALI REST — Sistema de gestión y logística para restaurantes

Sistema web para manejar todo el restaurante desde el celular, la tablet o la laptop:
pedidos de los meseros, pantalla de cocina, delivery propio, carta digital con QR,
reservas, logística de insumos, costos y gastos, puntos para clientes, promociones,
encuestas y asistencia del personal.

Colores rojo y blanco con cuadros, como la carta, y con la mascota del restaurante.

| Inicio | Mesero (celular) | Cocina (tablet / laptop) |
|---|---|---|
| ![Inicio](docs/capturas/01_inicio.png) | ![Mesero](docs/capturas/03_mesero_mesas.png) | ![Cocina](docs/capturas/08_cocina.png) |

| Panel del administrador | ¿Funcionan las promociones? |
|---|---|
| ![Panel](docs/capturas/14_admin_panel.png) | ![Promociones](docs/capturas/21_admin_promo_efectividad.png) |

---

## Módulos

| Módulo | Quién lo usa | Dónde | Qué hace |
|---|---|---|---|
| **Toma de pedidos** | Mesero | Celular | Mapa de mesas por colores, carta con buscador, tamaños, notas para cocina ("sin tomate"), envío a cocina, agregar productos a la misma cuenta, cobro. |
| **Pantalla de cocina** | Cocina | Tablet, laptop o TV | Pedidos en columnas *Nuevos → Preparando → Listos*, sonido y tiempo de espera, marca **agotados**, ve los platos reservados del día. |
| **Carta digital** | Clientes | QR en cada mesa | Carta con el diseño del restaurante y botón **"Llamar al mesero"** que avisa al celular del mesero. |
| **Delivery propio** | Repartidor y clientes | Celular | El cliente pide desde la web y sigue su pedido. El repartidor ve los pedidos listos, los toma, abre el mapa, llama al cliente y cobra al entregar. |
| **Reservas** | Clientes y admin | Web | Reserva de mesa o **de platos para un día específico** (cumpleaños, pedidos grandes). Cocina ve qué preparar. |
| **Logística** | Admin | Laptop | Inventario de insumos, compras, mermas, proveedores y **recetas**: cada plato vendido descuenta insumos solo. Alertas de stock bajo. |
| **Costos y gastos** | Admin | Laptop | Registro de gastos, utilidad (ventas − gastos), food cost y **rentabilidad por plato**. |
| **Puntos (fidelización)** | Clientes y admin | Web | 1 punto por cada S/ 1 (configurable). Premios canjeables con código. |
| **Promociones** | Admin | Laptop | % de descuento, monto fijo, regalo (ej. *"Sábados y domingos reclama tu Pepsi"*), puntos dobles, cupones. Reporte **"¿Funcionan?"** que compara el ticket con y sin promoción. |
| **Encuestas** | Clientes y admin | QR al cobrar | Calificación de comida, atención y rapidez; promedio por mesero; comentarios. |
| **Asistencia** | Meseros, cocina, delivery | Celular / cocina | Marcar entrada y salida; tardanzas y horas trabajadas. |

**Roles:** `admin`, `mesero`, `cocinero`, `delivery` y `cliente`. Cada uno entra a su propia pantalla.

## Pensado para no fallar

- **Tiempo real** con WebSockets: cocina, meseros y delivery se actualizan al instante. Si el WiFi se corta, se reconecta solo y vuelve a cargar los datos; además revisa cada 20-25 s por si se perdió algún aviso. Arriba se ve **"En línea" / "Reconectando…"**.
- **El carrito no se pierde** si se recarga la página o se cierra el navegador del celular.
- **Botones grandes** (mínimo 48 px) y confirmación antes de acciones que no se pueden deshacer.
- **Los precios los pone el servidor**, no el celular. No se puede cobrar si hay platos en cocina, ni pedir un producto agotado.
- **Funciona sin internet** dentro del local: si el servidor está en una laptop del restaurante, todo va por el WiFi (las fuentes vienen incluidas).
- La pantalla de cocina **no se apaga** (en navegadores que lo permiten) y **suena** con cada pedido nuevo.

## Tecnologías

- **Backend:** Node.js 20+, Express, Socket.IO, SQLite (`better-sqlite3`), JWT y bcrypt.
- **Frontend:** React 18 + Vite, React Router y CSS propio (sin frameworks). Se puede instalar en el celular como app (PWA).
- **Base de datos:** un solo archivo `data/ccali.db`, fácil de respaldar.

## Inicio rápido (en tu computadora)

Necesitas [Node.js 20 o superior](https://nodejs.org).

```bash
git clone https://github.com/TU-USUARIO/ccali-rest.git
cd ccali-rest
npm install
npm run build      # compila la web
npm start          # abre http://localhost:3000
```

La primera vez se crea la base de datos con **la carta real de CCALI REST**, 12 mesas, insumos con recetas,
promociones, premios y 20 días de ventas de ejemplo para ver los reportes con datos.

Para programar con recarga automática: `npm run dev` y abre http://localhost:5173.

### Cuentas de prueba

| Rol | Usuario | Contraseña |
|---|---|---|
| Administrador | `admin` | `admin123` |
| Mesero | `mesero1` | `mesero123` |
| Cocina | `cocina1` | `cocina123` |
| Delivery | `delivery1` | `delivery123` |
| Cliente | `cliente@demo.com` | `cliente123` |

> ⚠️ Cámbialas antes de usar el sistema de verdad (ver [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)).

### Comandos

| Comando | Para qué |
|---|---|
| `npm start` | Inicia el servidor (sirve la web compilada y la API) |
| `npm run dev` | Modo desarrollo (API + Vite con recarga) |
| `npm run build` | Compila la web en `dist/` |
| `npm test` | Prueba automática de los flujos principales (27 comprobaciones) |
| `npm run respaldo` | Copia de seguridad de la base de datos en `data/respaldos/` |
| `npm run reset-admin -- Clave` | Restablece la contraseña del usuario `admin` sin borrar datos |
| `npm run seed` | ⚠️ **Borra todo** y vuelve a cargar los datos de ejemplo |
| `SEED_DEMO=0 npm run seed` | ⚠️ Borra todo y carga solo lo esencial (sin ventas de ejemplo) |

## Estructura

```
ccali-rest/
├── server/                 API (Express + Socket.IO + SQLite)
│   ├── index.js            arranque del servidor
│   ├── db.js               tablas de la base de datos
│   ├── seed.js             carta, usuarios y datos de ejemplo
│   ├── servicios.js        lógica: pedidos, promociones, puntos, inventario
│   ├── realtime.js         avisos en tiempo real
│   ├── smoke-test.js       prueba automática
│   └── routes/             endpoints por módulo
├── client/                 Web (React + Vite)
│   ├── public/img/         mascota
│   └── src/pages/          admin · mesero · cocina · delivery · cliente · publico
├── docs/
│   ├── DESPLIEGUE.md       cómo instalarlo (local, nube, Docker)
│   ├── MANUAL.md           manual de uso por rol
│   └── capturas/
├── Dockerfile · docker-compose.yml · render.yaml
└── .github/workflows/ci.yml   prueba automática en cada push
```

## Documentación

- 📦 **[Despliegue](docs/DESPLIEGUE.md):** subir a GitHub, instalar en el local o en la nube, respaldos.
- 📖 **[Manual de uso](docs/MANUAL.md):** paso a paso para administrador, mesero, cocina, delivery y cliente.
- 🔌 **API:** todos los endpoints están en `server/routes/` (prefijo `/api`).
