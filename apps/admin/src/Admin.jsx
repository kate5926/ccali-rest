// Panel del administrador: menú lateral, panel principal y rutas de módulos
import { useState } from 'react';
import { Routes, Route, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { soles, hora } from '@ccali/shared/api.js';
import { useSesion, useDatos, useTiempoReal, sonar } from '@ccali/shared/sesion.jsx';
import { Marca, IndicadorConexion, Stat, Barras, Cargando, Etiqueta, useAviso, useConfirmar, ErrorCarga } from '@ccali/shared/ui.jsx';
import { Cab } from './comun.jsx';
import { Pedidos, Mesas, Reservas } from './Operacion.jsx';
import CartaAdmin from './CartaAdmin.jsx';
import Logistica from './Logistica.jsx';
import Finanzas from './Finanzas.jsx';
import { Promociones, Fidelizacion, Encuestas } from './Marketing.jsx';
import { AsistenciaAdmin, Usuarios, Configuracion } from './Equipo.jsx';

const MENU = [
  ['Operación'],
  ['', '📊', 'Panel'],
  ['pedidos', '🧾', 'Pedidos y caja'],
  ['mesas', '🍽️', 'Mesas y QR'],
  ['reservas', '📅', 'Reservas'],
  ['Carta y almacén'],
  ['carta', '📖', 'Carta digital'],
  ['logistica', '📦', 'Logística'],
  ['finanzas', '💰', 'Costos y gastos'],
  ['Clientes'],
  ['promociones', '🏷️', 'Promociones'],
  ['fidelizacion', '⭐', 'Puntos y premios'],
  ['encuestas', '💬', 'Encuestas'],
  ['Equipo'],
  ['asistencia', '🕒', 'Asistencia'],
  ['usuarios', '👥', 'Usuarios'],
  ['config', '⚙️', 'Configuración'],
];

function Panel() {
  const { datos: d, recargar, error } = useDatos('/reportes/dashboard');
  const nav = useNavigate();
  useTiempoReal({ pedido: recargar, pedido_nuevo: recargar, asistencia: recargar, reserva: recargar }, recargar, 60);
  if (error) return <ErrorCarga error={error} onReintentar={recargar} />;
  if (!d) return <Cargando />;
  const activos = Object.fromEntries(d.activos.map((a) => [a.estado, a.n]));
  return (
    <>
      <Cab titulo="Panel del día" sub={new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })} />
      <div className="stats">
        <Stat icono="💵" titulo="Ventas de hoy" valor={soles(d.hoy.ventas)} sub={`${d.hoy.pedidos} pedidos cobrados`} color="verde" />
        <Stat icono="🧾" titulo="Ticket promedio" valor={soles(d.hoy.ticket)} />
        <Stat icono="📉" titulo="Gastos de hoy" valor={soles(d.hoy.gastos)} color="oscuro" />
        <Stat icono="🍽️" titulo="Mesas ocupadas" valor={`${d.ocupadas}/${d.mesas}`} color="azul" />
        <Stat icono="👨‍🍳" titulo="En cocina" valor={(activos.pendiente || 0) + (activos.preparando || 0)} sub={`${activos.listo || 0} listos · ${activos.en_camino || 0} en camino`} color="amarillo" />
        <Stat icono="😊" titulo="Satisfacción 30 días" valor={d.satisfaccion.promedio ? `${d.satisfaccion.promedio} ★` : '—'} sub={`${d.satisfaccion.n} encuestas`} />
      </div>
      <div className="grid2">
        <div className="tarjeta">
          <h3>Últimos 7 días</h3>
          <Barras datos={d.serie} series={[{ clave: 'ventas', nombre: 'Ventas', color: 'var(--rojo)' }, { clave: 'gastos', nombre: 'Gastos', color: '#1d1d1b' }]} alto={180} />
        </div>
        <div className="tarjeta">
          <h3>Más vendidos (7 días)</h3>
          {d.top.map((t, i) => <div key={t.nombre} className="ticket-linea"><span className="ticket-cant">{i + 1}</span><b className="crece">{t.nombre}</b><span>{t.cantidad} und.</span></div>)}
        </div>
        <div className="tarjeta" style={{ cursor: 'pointer' }} onClick={() => nav('logistica')}>
          <h3>⚠️ Stock bajo</h3>
          {d.stockBajo.length ? d.stockBajo.map((s) => (
            <div key={s.id} className="fila-entre ticket-linea"><b>{s.nombre}</b><Etiqueta color="rojo">{s.stock} / mín. {s.stock_minimo} {s.unidad}</Etiqueta></div>
          )) : <p className="txt-verde negrita">Todo el inventario está bien ✔</p>}
        </div>
        <div className="tarjeta">
          <h3>Personal de hoy</h3>
          {d.asistencia.length ? d.asistencia.map((a, i) => (
            <div key={i} className="fila-entre ticket-linea">
              <b>{a.nombre}</b>
              <span>{hora(a.entrada)}{a.salida ? ` – ${hora(a.salida)}` : ' · trabajando'}</span>
              {a.tardanza_min > 0 && <Etiqueta color="rojo">{a.tardanza_min} min tarde</Etiqueta>}
            </div>
          )) : <p className="txt-gris">Nadie marcó entrada todavía.</p>}
        </div>
        <div className="tarjeta" style={{ cursor: 'pointer' }} onClick={() => nav('reservas')}>
          <h3>📅 Reservas</h3>
          <p><b>{d.reservasHoy}</b> para hoy · <b>{d.reservasPend}</b> por confirmar</p>
          <p><b>{d.canjesPend}</b> canjes de premios pendientes de entregar</p>
        </div>
      </div>
    </>
  );
}

export default function Admin() {
  const { usuario, salir } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();
  const avisar = useAviso();
  const confirmar = useConfirmar();

  useTiempoReal({
    pedido_nuevo: (p) => { if (p.cliente_id && p.tipo !== 'mesa' && p.estado === 'pendiente') { sonar('aviso'); avisar(`Nuevo pedido web (${p.tipo}) #${p.codigo}`, 'info'); } },
    alerta_stock: (i) => avisar(`Stock bajo: ${i.nombre} (${i.stock} ${i.unidad})`, 'error', 7000),
    llamado_mesa: (l) => avisar(`🙋 Mesa ${l.mesa}: ${l.motivo}`, 'info', 7000),
    reserva: (r) => r.estado === 'pendiente' && avisar(`Nueva reserva de ${r.nombre} para el ${r.fecha}`, 'info'),
  }, null, 0);

  const titulo = MENU.find((m) => m.length > 1 && m[0] === loc.pathname.split('/')[1])?.[2] || 'Panel';

  return (
    <div className="admin">
      {abierto && <div className="velo" onClick={() => setAbierto(false)} />}
      <aside className={`admin-menu ${abierto ? 'abierto' : ''}`}>
        <div className="admin-menu-cab"><Marca chico /></div>
        <nav onClick={() => setAbierto(false)}>
          {MENU.map((m) => (m.length === 1
            ? <div key={m[0]} className="sep">{m[0]}</div>
            : <NavLink key={m[0]} to={m[0] ? `/${m[0]}` : '/'} end><span>{m[1]}</span>{m[2]}</NavLink>))}
          <div className="sep">Pantallas</div>
          <a href="/mesero/" target="_blank" rel="noreferrer">📱 App mesero ↗</a>
          <a href="/cocina/" target="_blank" rel="noreferrer">👨‍🍳 Pantalla cocina ↗</a>
          <a href="/delivery/" target="_blank" rel="noreferrer">🛵 App delivery ↗</a>
          <a href="/carta" target="_blank" rel="noreferrer">📖 Carta pública ↗</a>
          <a href="/" target="_blank" rel="noreferrer">🌐 Web de clientes ↗</a>
        </nav>
      </aside>
      <div className="admin-cuerpo">
        <div className="admin-top no-imprimir">
          <div className="fila">
            <button className="btn btn-suave solo-movil" onClick={() => setAbierto(true)} aria-label="Menú">☰</button>
            <b>{titulo}</b>
          </div>
          <div className="fila">
            <span className="oculto-movil" style={{ background: 'var(--rojo)', borderRadius: 999 }}><IndicadorConexion /></span>
            <span className="oculto-movil negrita">{usuario.nombre}</span>
            <button className="btn btn-suave btn-mini" onClick={async () => { if (await confirmar('¿Cerrar sesión?')) salir(); }}>Salir</button>
          </div>
        </div>
        <div className="admin-pagina">
          <Routes>
            <Route index element={<Panel />} />
            <Route path="pedidos" element={<Pedidos />} />
            <Route path="mesas" element={<Mesas />} />
            <Route path="reservas" element={<Reservas />} />
            <Route path="carta" element={<CartaAdmin />} />
            <Route path="logistica" element={<Logistica />} />
            <Route path="finanzas" element={<Finanzas />} />
            <Route path="promociones" element={<Promociones />} />
            <Route path="fidelizacion" element={<Fidelizacion />} />
            <Route path="encuestas" element={<Encuestas />} />
            <Route path="asistencia" element={<AsistenciaAdmin />} />
            <Route path="usuarios" element={<Usuarios />} />
            <Route path="config" element={<Configuracion />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}

