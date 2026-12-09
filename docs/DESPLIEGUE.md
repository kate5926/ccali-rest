# 📦 Despliegue de CCALI REST

Esta guía explica cómo subir el proyecto a GitHub y cómo ponerlo a funcionar.
Hay tres formas; para un restaurante, la **opción A** es la más estable.

| Opción | Ideal para | Internet | Costo |
|---|---|---|---|
| **A. Servidor en el local** (laptop o mini PC) | Uso diario en el restaurante | No hace falta para mesas y cocina | Gratis |
| **B. En la nube** (Render, Railway u otro) | Delivery y reservas desde cualquier lugar | Sí | Plan con disco persistente (de pago) |
| **C. VPS con Docker** | Control total | Sí | Según el VPS |

> **Requisito para A y B:** Node.js 20 o superior. Descárgalo de https://nodejs.org (versión LTS).

---

## 1. Subir el proyecto a GitHub

### Con la terminal (Git)

```bash
cd ccali-rest
git init
git add .
git commit -m "Sistema CCALI REST"
git branch -M main
# Crea un repositorio vacío en https://github.com/new llamado ccali-rest (sin README)
git remote add origin https://github.com/TU-USUARIO/ccali-rest.git
git push -u origin main
```

### Sin terminal (GitHub Desktop)

1. Instala GitHub Desktop: https://desktop.github.com
2. *File → Add local repository* → elige la carpeta `ccali-rest` → *Create repository*.
3. Escribe un mensaje como "Sistema CCALI REST" y pulsa **Commit to main**.
4. Pulsa **Publish repository**.

El archivo `.gitignore` ya evita subir `node_modules/`, `dist/` y la base de datos `data/`
(la base de datos **nunca** debe subirse: tiene datos de clientes).

Cada vez que hagas *push*, GitHub ejecuta la prueba automática (`.github/workflows/ci.yml`).
Si sale ✅ en la pestaña *Actions*, el sistema funciona.

---

## 2. Opción A — Servidor en el restaurante (recomendada)

Una laptop o mini PC queda encendida en el local y todos se conectan por el **WiFi del restaurante**:
los meseros con su celular, la cocina con una tablet o laptop y el delivery con su celular.

### Instalación (Windows)

1. Instala **Node.js LTS** (deja las opciones por defecto).
2. Descarga el proyecto: en GitHub, botón **Code → Download ZIP**, y descomprímelo en `C:\ccali-rest`
   (o usa `git clone`).
3. Abre **PowerShell** en esa carpeta (clic derecho en la carpeta → *Abrir en Terminal*) y ejecuta:

   ```powershell
   npm install
   npm run build
   npm start
   ```

4. Debe aparecer `🍔 CCALI REST listo en http://localhost:3000`. Si Windows pregunta por el
   **Firewall**, marca *Redes privadas* y pulsa **Permitir**.

### Conectar los celulares y la cocina

1. En la laptop servidor ejecuta `ipconfig` y busca **Dirección IPv4** (ejemplo `192.168.1.50`).
2. En cada celular o tablet conectada al mismo WiFi abre: `http://192.168.1.50:3000`
3. Para que parezca una app: en Chrome → menú ⋮ → **Agregar a pantalla principal**.

| Equipo | Dirección |
|---|---|
| Celular del mesero | `http://192.168.1.50:3000/mesero` |
| Tablet/laptop de cocina | `http://192.168.1.50:3000/cocina` |
| Celular del delivery | `http://192.168.1.50:3000/delivery` |
| Administración | `http://192.168.1.50:3000/admin` |

> 💡 **Fija la IP:** entra a la configuración del router y haz una *reserva DHCP* para la laptop
> servidor. Así la dirección no cambia y no hay que reconfigurar los celulares.

### Que se inicie solo al prender la laptop

```powershell
npm install -g pm2 pm2-windows-startup
pm2 start server/index.js --name ccali
pm2 save
pm2-startup install
```

- Ver si está funcionando: `pm2 status` · Ver errores: `pm2 logs ccali`
- En *Configuración → Energía*, pon **"Suspender: Nunca"** cuando está enchufada.
- En la tablet de cocina, desactiva el apagado automático de pantalla.

### Linux o Mac

Mismos comandos (`npm install`, `npm run build`, `npm start`). Para que inicie solo:
`pm2 start server/index.js --name ccali && pm2 save && pm2 startup`.

### Delivery y reservas desde fuera del local (opcional)

Con la opción A, el sistema solo se ve dentro del WiFi. Para que los clientes pidan desde su casa:
- usa la **opción B** (nube), o
- publica la laptop con un túnel seguro (por ejemplo *Cloudflare Tunnel*), que además da HTTPS.

---

## 3. Opción B — En la nube (Render)

El proyecto trae `render.yaml`, que configura todo solo.

1. Sube el proyecto a GitHub (paso 1).
2. Entra a https://render.com → **New → Blueprint** → elige tu repositorio.
3. Render lee `render.yaml`: compila (`npm ci && npm run build`), inicia (`npm start`),
   genera `JWT_SECRET` y monta un **disco** en `/var/data` para la base de datos.
4. Al terminar te da una dirección como `https://ccali-rest.onrender.com`.

> ⚠️ **Importante:** la base de datos es un archivo. Sin **disco persistente** (que requiere un plan
> de pago), los datos se borran en cada reinicio o despliegue. Para una **demo o la sustentación**
> puedes usar el plan gratuito borrando las líneas `plan` y `disk` de `render.yaml`: la carta y las
> cuentas de prueba se vuelven a crear solas en cada arranque, pero los pedidos nuevos se pierden.
> En el plan gratuito el servicio además se "duerme" si nadie lo usa y tarda en despertar.

**Otras nubes** (Railway, Fly.io, un VPS): la idea es la misma.

| Ajuste | Valor |
|---|---|
| Comando de build | `npm ci && npm run build` |
| Comando de inicio | `npm start` |
| Variables | `DATA_DIR` = carpeta de un volumen persistente · `JWT_SECRET` = texto largo y secreto · `TZ=America/Lima` |
| Health check | `/api/salud` |

---

## 4. Opción C — VPS con Docker

```bash
git clone https://github.com/TU-USUARIO/ccali-rest.git
cd ccali-rest
export JWT_SECRET="una-frase-larga-y-secreta"
docker compose up -d --build
```

- La web queda en el puerto `3000` y los datos en la carpeta `./data` del servidor.
- Para HTTPS con tu dominio, pon delante un proxy como **Caddy** (`reverse_proxy localhost:3000`)
  o Nginx. Si usas Nginx, habilita WebSockets (`Upgrade`/`Connection`) para `/socket.io/`.
- Actualizar: `git pull && docker compose up -d --build`.

---

## 5. Antes de abrir al público ✅

1. **Cambia las contraseñas** de las cuentas de prueba (Admin → Usuarios → Editar), o desactiva las que no uses.
2. Si no quieres las ventas de ejemplo, empieza limpio **una sola vez y antes de usarlo** (borra todo):
   ```bash
   SEED_DEMO=0 npm run seed          # Linux/Mac
   $env:SEED_DEMO=0; npm run seed     # Windows PowerShell
   ```
3. Oculta las "cuentas de prueba" de la pantalla de ingreso compilando con `VITE_OCULTAR_DEMO=1`:
   ```bash
   VITE_OCULTAR_DEMO=1 npm run build          # Linux/Mac
   $env:VITE_OCULTAR_DEMO=1; npm run build     # Windows
   ```
4. Revisa **Admin → Configuración**: teléfono, horario, costo de envío, puntos por sol y hora de entrada del personal.
5. Revisa la carta, los precios y los nombres de tamaños de los criollos (vienen como *Regular / Grande*).
6. Imprime los **QR de las mesas** (Admin → Mesas y QR → Imprimir QR).
   Los QR usan la dirección con la que abriste el panel, así que imprímelos desde la dirección final.

---

## 6. Copias de seguridad 💾

Todo está en `data/ccali.db`. Para crear un respaldo, incluso con el sistema funcionando:

```bash
npm run respaldo
```

Se guarda en `data/respaldos/` (se conservan los últimos 30). Copia esa carpeta a un USB o a
Google Drive cada semana.

**Restaurar:** detén el servidor, reemplaza `data/ccali.db` por el respaldo y vuelve a iniciar.

Respaldo diario automático en Windows: *Programador de tareas → Crear tarea básica → Diario* →
programa `npm` con argumentos `run respaldo` e *Iniciar en* `C:\ccali-rest`.

---

## 7. Actualizar a una nueva versión

```bash
npm run respaldo     # primero, un respaldo
git pull             # o descarga el ZIP nuevo
npm install
npm run build
pm2 restart ccali    # o vuelve a ejecutar npm start
```

La base de datos se conserva. Las tablas se crean solas si faltan.

---

## 8. Problemas frecuentes

| Problema | Solución |
|---|---|
| El celular no abre la página | Debe estar en el **mismo WiFi**. Revisa la IP con `ipconfig` y que el Firewall permita Node.js. |
| Arriba dice **"Reconectando…"** | El WiFi se cortó o el servidor se apagó. Vuelve solo; los pedidos no se pierden. |
| La cocina no suena | Toca la pantalla una vez (el navegador lo exige) y sube el volumen de la tablet. |
| La pantalla de cocina se apaga | Desactiva el apagado automático en la tablet. Mantener la pantalla encendida desde el navegador solo funciona con HTTPS. |
| `npm install` falla en `better-sqlite3` | Usa Node.js 20 o 22 LTS. En Windows, instala las *Build Tools* si te lo pide. |
| Olvidé la contraseña del admin | En el servidor ejecuta `npm run reset-admin -- NuevaClave` (no borra datos) y entra con el usuario `admin`. |
| Puerto 3000 ocupado | Inicia con otro puerto: `PORT=8080 npm start` (Windows: `$env:PORT=8080; npm start`). |
