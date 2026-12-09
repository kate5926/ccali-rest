// Pantalla de cocina (tablet, laptop o TV): tablero Nuevos → Preparando → Listos
import { useEffect, useRef, useState } from 'react';
import { api, minutosDesde, hora } from '@ccali/shared/api.js';
import { useSesion, useDatos, useTiempoReal, sonar, activarSonido } from '@ccali/shared/sesion.jsx';
import { Boton, Modal, Cargando, ErrorCarga, IndicadorConexion, Marca, Tabs, Vacio, useAccion, useConfirmar } from '@ccali/shared/ui.jsx';
import { Asistencia } from '@ccali/shared/componentes/Personal.jsx';
import { mascota } from '@ccali/shared/marca.js';
import { Agotados, ReservasCocina, Resumen, platosEnCocina } from './Paneles.jsx';

const COLUMNAS = [['pendiente', '🆕 Nuevos'], ['preparando', '🔥 Preparando'], ['listo', '✅ Listos']];
const SEG_RESALTE_NUEVO = 30;

function Reloj() {
  const [t, setT] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 15000); return () => clearInterval(i); }, []);
  return <span className="kds-reloj">{t.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' })}</span>;
}

/** true si la pantalla es angosta (tablet vertical, celular): una columna con pestañas */
function usePantallaAngosta(ancho = 1000) {
  const consulta = `(max-width: ${ancho}px)`;
  const [angosta, setAngosta] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const mq = window.matchMedia(consulta);
    const f = () => setAngosta(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [consulta]);
  return angosta;
}

function Ticket({ p, nuevo, alertaMin, onAccion, ocupado }) {
  const [, refrescar] = useState(0);
  useEffect(() => { const i = setInterval(() => refrescar((x) => x + 1), 30000); return () => clearInterval(i); }, []);
  const items = platosEnCocina(p);
  const base = p.estado === 'listo' ? p.listo_en : items.filter((i) => i.estado !== 'listo').map((i) => i.creado).sort()[0] || p.creado;
  const min = minutosDesde(base);
  const demora = p.estado !== 'listo' && min >= alertaMin;
  const titulo = p.tipo === 'mesa' ? `MESA ${p.mesa_numero}` : p.tipo === 'delivery' ? '🛵 DELIVERY' : '🛍️ RECOJO';
  return (
    <article className={`kds-ticket ${nuevo ? 'nuevo' : ''} ${demora ? 'demora' : ''}`} aria-label={titulo}>
      <div className="kds-ticket-cab">
        <b>{titulo}</b>
        <span className={`kds-tiempo ${demora ? 'alerta' : ''}`} title={demora ? `Lleva más de ${alertaMin} minutos` : 'Minutos de espera'}>
          {p.estado === 'listo' ? `✔ ${hora(p.listo_en)}` : `${min}′`}
        </span>
      </div>
      <div className="txt-chico txt-gris" style={{ padding: '6px 14px 0' }}>
        #{p.codigo} · {hora(p.creado)}{p.mesero_nombre ? ` · ${p.mesero_nombre}` : ''}{p.cliente_nombre && p.tipo !== 'mesa' ? ` · ${p.cliente_nombre}` : ''}
      </div>
      {p.notas && <div className="ticket-nota" style={{ padding: '4px 14px 0' }}>📌 {p.notas}</div>}
      <div className="kds-items">
        {items.map((i) => {
          const agregado = !!i.agregado && i.estado !== 'listo'; // !! evita que React dibuje un "0"
          return (
            <div key={i.id} className={`kds-item ${i.estado === 'listo' && p.estado !== 'listo' ? 'hecho' : ''} ${agregado ? 'agregado' : ''}`}>
              <span className="ticket-cant">{i.cantidad}</span>
              <div className="crece">
                {i.nombre}{i.variante ? <span className="txt-gris"> ({i.variante})</span> : null}
                {i.notas && <div className="ticket-nota" style={{ fontSize: '1.05rem' }}>⚠️ {i.notas}</div>}
                {agregado && <div className="kds-agregado">➕ AGREGADO</div>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="kds-acciones">
        {p.estado === 'pendiente' && (
          <div className="fila">
            <Boton variante="secundario" grande className="crece" cargando={ocupado} onClick={() => onAccion(p, 'empezar')}>🔥 Empezar</Boton>
            <Boton variante="exito" grande className="crece" cargando={ocupado} onClick={() => onAccion(p, 'listo')}>✔ ¡LISTO!</Boton>
          </div>
        )}
        {p.estado === 'preparando' && <Boton variante="exito" grande bloque cargando={ocupado} onClick={() => onAccion(p, 'listo')}>✔ ¡LISTO!</Boton>}
        {p.estado === 'listo' && <div className="centro negrita txt-verde">Esperando {p.tipo === 'delivery' ? 'repartidor' : p.tipo === 'recojo' ? 'al cliente' : 'al mesero'}…</div>}
      </div>
    </article>
  );
}

function Inicio({ usuario, onEmpezar }) {
  return (
    <div className="kds-inicio">
      <img src={mascota} alt="" className="rebote" />
      <h1>Cocina</h1>
      <p>Hola {usuario.nombre}. Toca el botón para empezar: se activará el sonido de pedidos nuevos y la pantalla no se apagará.</p>
      <Boton grande onClick={() => onEmpezar(false)}>👨‍🍳 Empezar turno en cocina</Boton>
      <Boton variante="suave" onClick={() => onEmpezar(true)}>⛶ Empezar en pantalla completa</Boton>
    </div>
  );
}

/** Mantiene la pantalla encendida mientras la cocina está abierta (si el navegador lo permite) */
function usePantallaEncendida(activo) {
  useEffect(() => {
    if (!activo) return;
    let lock = null;
    const pedir = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* no soportado */ } };
    pedir();
    const vis = () => document.visibilityState === 'visible' && pedir();
    document.addEventListener('visibilitychange', vis);
    return () => { lock?.release?.(); document.removeEventListener('visibilitychange', vis); };
  }, [activo]);
}

export default function Cocina() {
  const { salir, usuario, config } = useSesion();
  const confirmar = useConfirmar();
  const angosta = usePantallaAngosta();
  const [iniciado, setIniciado] = useState(false);
  const [vista, setVista] = useState('tablero');
  const [colActiva, setColActiva] = useState('pendiente');
  const [modal, setModal] = useState(null);
  const { datos, recargar, error } = useDatos('/pedidos/activos');
  const vistos = useRef(null);
  const [nuevos, setNuevos] = useState(new Set());
  const [ejecutar, ocupado] = useAccion();
  const alertaMin = Number(config.alerta_cocina_min) || 15;

  // Detecta pedidos nuevos (o con productos agregados) para resaltarlos y sonar
  useEffect(() => {
    if (!datos) return;
    const firmas = new Map(datos.map((p) => [p.id, p.items.filter((i) => i.estado === 'pendiente' && i.va_a_cocina).length]));
    if (vistos.current) {
      const n = [...firmas].filter(([id, pend]) => pend > 0 && (vistos.current.get(id) ?? 0) < pend).map(([id]) => id);
      if (n.length) {
        sonar('nuevo');
        setNuevos((s) => new Set([...s, ...n]));
        setTimeout(() => setNuevos((s) => { const c = new Set(s); n.forEach((x) => c.delete(x)); return c; }), SEG_RESALTE_NUEVO * 1000);
      }
    }
    vistos.current = firmas;
  }, [datos]);

  useTiempoReal({ pedido: recargar, pedido_nuevo: recargar }, recargar, 20);
  usePantallaEncendida(iniciado);

  const empezar = (completa) => {
    if (completa) document.documentElement.requestFullscreen?.().catch(() => {});
    activarSonido();
    sonar('listo');
    setIniciado(true);
  };
  const accion = (p, a) => ejecutar(
    () => api.patch(`/pedidos/${p.id}/cocina`, { accion: a }),
    a === 'listo' ? `${p.tipo === 'mesa' ? `Mesa ${p.mesa_numero}` : `#${p.codigo}`} lista ✔` : null
  ).then(recargar);
  const cerrarSesion = async () => { if (await confirmar('¿Cerrar la sesión de cocina en esta pantalla?', { ok: 'Cerrar sesión' })) salir(); };

  if (!iniciado) return <Inicio usuario={usuario} onEmpezar={empezar} />;

  // Solo pedidos con algo que cocinar (los de solo bebidas no aparecen)
  const lista = (datos || []).filter((p) => platosEnCocina(p).length);
  const col = {
    pendiente: lista.filter((p) => p.estado === 'pendiente').sort((a, b) => a.id - b.id),
    preparando: lista.filter((p) => p.estado === 'preparando').sort((a, b) => a.id - b.id),
    listo: lista.filter((p) => p.estado === 'listo').sort((a, b) => (b.listo_en || '').localeCompare(a.listo_en || '')).slice(0, 12),
  };
  const columnas = angosta ? COLUMNAS.filter(([k]) => k === colActiva) : COLUMNAS;

  let cuerpo;
  if (!datos && error) cuerpo = <ErrorCarga error={error} onReintentar={recargar} />;
  else if (!datos) cuerpo = <Cargando texto="Cargando pedidos…" />;
  else if (vista === 'resumen') cuerpo = <Resumen pedidos={lista} />;
  else {
    cuerpo = (
      <>
        {angosta && (
          <div style={{ padding: '12px 14px 0' }}>
            <Tabs valor={colActiva} onCambio={setColActiva} opciones={COLUMNAS.map(([k, t]) => [k, `${t} (${col[k].length})`])} />
          </div>
        )}
        <div className={`kds-cols ${angosta ? 'una' : ''}`}>
          {columnas.map(([k, t]) => (
            <section key={k} className="kds-col">
              {!angosta && <h2>{t}<span>{col[k].length}</span></h2>}
              <div className="kds-tickets">
                {col[k].map((p) => <Ticket key={p.id} p={p} nuevo={nuevos.has(p.id)} alertaMin={alertaMin} onAccion={accion} ocupado={ocupado} />)}
                {!col[k].length && (k === 'pendiente' && !lista.length
                  ? <Vacio texto="No hay pedidos en cocina. ¡Todo al día!" />
                  : <p className="centro txt-gris">—</p>)}
              </div>
            </section>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className="kds">
      <header className="kds-cab">
        <Marca chico />
        <Reloj />
        <div className="fila">
          <IndicadorConexion />
          <Boton variante="suave" className="btn-mini" onClick={() => setVista(vista === 'tablero' ? 'resumen' : 'tablero')}>
            {vista === 'tablero' ? '📋 Resumen' : '🧾 Tablero'}
          </Boton>
          <Boton variante="suave" className="btn-mini" onClick={() => setModal('agotados')}>⛔ Agotados</Boton>
          <Boton variante="suave" className="btn-mini" onClick={() => setModal('reservas')}>📅 Reservas</Boton>
          <Boton variante="suave" className="btn-mini" onClick={() => setModal('asistencia')}>🕒 Asistencia</Boton>
          <Boton variante="suave" className="btn-mini" title="Pantalla completa" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>⛶</Boton>
          {usuario.rol === 'admin' && <a className="btn btn-suave btn-mini" href="/admin/" title="Volver al panel">🏠</a>}
          <Boton variante="suave" className="btn-mini" onClick={cerrarSesion}>Salir</Boton>
        </div>
      </header>
      {datos && error && <p className="centro txt-rojo negrita" style={{ padding: 8 }}>⚠️ {error}</p>}
      {cuerpo}
      {modal === 'agotados' && <Agotados onCerrar={() => setModal(null)} />}
      {modal === 'reservas' && <ReservasCocina onCerrar={() => setModal(null)} />}
      {modal === 'asistencia' && <Modal titulo="Asistencia" onCerrar={() => setModal(null)}><Asistencia /></Modal>}
    </div>
  );
}
