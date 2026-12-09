// Pantalla de cocina (tablet, laptop o TV)
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, minutosDesde, hora, fechaCorta, hoyISO, sumarDias } from '@ccali/shared/api.js';
import { useSesion, useDatos, useTiempoReal, sonar, activarSonido } from '@ccali/shared/sesion.jsx';
import { Boton, Modal, Cargando, IndicadorConexion, Marca, useAccion, useAviso, useConfirmar, Tabs, Vacio } from '@ccali/shared/ui.jsx';
import { Asistencia } from '@ccali/shared/componentes/Personal.jsx';
import { mascota } from '@ccali/shared/marca.js';

function Reloj() {
  const [t, setT] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 15000); return () => clearInterval(i); }, []);
  return <span className="kds-reloj">{t.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}</span>;
}

function Ticket({ p, nuevo, onAccion, ocupado }) {
  const [, refrescar] = useState(0);
  useEffect(() => { const i = setInterval(() => refrescar((x) => x + 1), 30000); return () => clearInterval(i); }, []);
  const items = p.items.filter((i) => i.estado !== 'anulado' && !i.es_regalo && i.va_a_cocina);
  const hayListos = items.some((i) => i.estado === 'listo');
  const base = p.estado === 'listo' ? p.listo_en : items.filter((i) => i.estado !== 'listo').map((i) => i.creado).sort()[0] || p.creado;
  const min = minutosDesde(base);
  const demora = p.estado !== 'listo' && min >= 15;
  return (
    <div className={`kds-ticket ${nuevo ? 'nuevo' : ''} ${demora ? 'demora' : ''}`}>
      <div className="kds-ticket-cab">
        <b>{p.tipo === 'mesa' ? `MESA ${p.mesa_numero}` : p.tipo === 'delivery' ? '🛵 DELIVERY' : '🛍️ RECOJO'}</b>
        <span className={`kds-tiempo ${demora ? 'alerta' : ''}`}>{p.estado === 'listo' ? `✔ ${hora(p.listo_en)}` : `${min}′`}</span>
      </div>
      <div className="txt-chico txt-gris" style={{ padding: '6px 14px 0' }}>
        #{p.codigo} · {hora(p.creado)}{p.mesero_nombre ? ` · ${p.mesero_nombre}` : ''}{p.cliente_nombre && p.tipo !== 'mesa' ? ` · ${p.cliente_nombre}` : ''}
      </div>
      {p.notas && <div className="ticket-nota" style={{ padding: '4px 14px 0' }}>📌 {p.notas}</div>}
      <div className="kds-items">
        {items.map((i) => (
          <div key={i.id} className={`kds-item ${i.estado === 'listo' && p.estado !== 'listo' ? 'hecho' : ''} ${hayListos && i.estado !== 'listo' ? 'agregado' : ''}`}>
            <span className="ticket-cant">{i.cantidad}</span>
            <div className="crece">
              {i.nombre}{i.variante ? <span className="txt-gris"> ({i.variante})</span> : null}
              {i.notas && <div className="ticket-nota" style={{ fontSize: '1rem' }}>⚠️ {i.notas}</div>}
              {hayListos && i.estado !== 'listo' && <div className="txt-chico" style={{ color: '#7a5b00' }}>➕ AGREGADO</div>}
            </div>
          </div>
        ))}
      </div>
      <div className="kds-acciones">
        {p.estado === 'pendiente' && (
          <div className="fila">
            <Boton variante="secundario" grande className="crece" cargando={ocupado} onClick={() => onAccion(p, 'empezar')}>🔥 Empezar</Boton>
            <Boton variante="exito" grande className="crece" cargando={ocupado} onClick={() => onAccion(p, 'listo')}>✔ Listo</Boton>
          </div>
        )}
        {p.estado === 'preparando' && <Boton variante="exito" grande bloque cargando={ocupado} onClick={() => onAccion(p, 'listo')}>✔ ¡LISTO!</Boton>}
        {p.estado === 'listo' && <div className="centro negrita txt-verde">Esperando {p.tipo === 'delivery' ? 'repartidor' : p.tipo === 'recojo' ? 'al cliente' : 'al mesero'}…</div>}
      </div>
    </div>
  );
}

function Agotados({ onCerrar }) {
  const { datos, recargar } = useDatos('/productos');
  const [ejecutar] = useAccion();
  return (
    <Modal titulo="Productos agotados" onCerrar={onCerrar} ancho="720px">
      <p className="txt-gris">Toca un producto para marcarlo como agotado. Desaparece de la carta y nadie podrá pedirlo.</p>
      {!datos ? <Cargando /> : (
        <div className="grid3">
          {datos.map((p) => (
            <button key={p.id} className={`opcion ${p.disponible ? '' : 'activa'}`} style={{ textAlign: 'left' }}
              onClick={() => ejecutar(() => api.patch(`/productos/${p.id}/disponible`, { disponible: !p.disponible })).then(recargar)}>
              {p.disponible ? '✅' : '⛔'} {p.nombre}
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

function ReservasCocina({ onCerrar }) {
  const [fecha, setFecha] = useState(hoyISO());
  const { datos } = useDatos(`/reservas/cocina?fecha=${fecha}`, [fecha]);
  return (
    <Modal titulo="Platos reservados" onCerrar={onCerrar} ancho="720px">
      <Tabs valor={fecha} onCambio={setFecha} opciones={[[hoyISO(), 'Hoy'], [sumarDias(hoyISO(), 1), 'Mañana'], [sumarDias(hoyISO(), 2), 'Pasado mañana']]} />
      {!datos ? <Cargando /> : !datos.reservas.length ? <Vacio texto={`No hay platos reservados para el ${fechaCorta(fecha)}.`} /> : (
        <>
          <div className="tarjeta mb">
            <h3>Total a preparar</h3>
            {datos.totales.map((t) => <div key={t.nombre} className="ticket-linea"><span className="ticket-cant">{t.cantidad}</span><b>{t.nombre}</b></div>)}
          </div>
          {datos.reservas.map((r) => (
            <div key={r.id} className="tarjeta mb">
              <div className="fila-entre"><b>🕒 {r.hora} · {r.nombre}</b><span>{r.personas} pers. {r.mesa_numero ? `· Mesa ${r.mesa_numero}` : ''}</span></div>
              {r.items.map((i) => <div key={i.id}>{i.cantidad}× {i.nombre}{i.notas ? ` — ${i.notas}` : ''}</div>)}
              {r.notas && <div className="ticket-nota">📌 {r.notas}</div>}
            </div>
          ))}
        </>
      )}
    </Modal>
  );
}

export default function Cocina() {
  const { salir, usuario } = useSesion();
  const nav = useNavigate();
  const confirmar = useConfirmar();
  const avisar = useAviso();
  const [iniciado, setIniciado] = useState(false);
  const [modal, setModal] = useState(null);
  const { datos, recargar, error } = useDatos('/pedidos/activos');
  const vistos = useRef(null);
  const [nuevos, setNuevos] = useState(new Set());
  const [ejecutar, ocupado] = useAccion();

  // Detecta pedidos nuevos (o con productos agregados) para resaltarlos y sonar
  useEffect(() => {
    if (!datos) return;
    const firmas = new Map(datos.map((p) => [p.id, p.items.filter((i) => i.estado === 'pendiente' && i.va_a_cocina).length]));
    if (vistos.current) {
      const n = [...firmas].filter(([id, pend]) => pend > 0 && (vistos.current.get(id) ?? 0) < pend).map(([id]) => id);
      if (n.length) {
        sonar('nuevo');
        setNuevos((s) => new Set([...s, ...n]));
        setTimeout(() => setNuevos((s) => { const c = new Set(s); n.forEach((x) => c.delete(x)); return c; }), 30000);
      }
    }
    vistos.current = firmas;
  }, [datos]);

  useTiempoReal({ pedido: recargar, pedido_nuevo: recargar, carta: () => {} }, recargar, 20);

  // Mantener la pantalla encendida
  useEffect(() => {
    if (!iniciado) return;
    let lock = null;
    const pedir = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* no soportado */ } };
    pedir();
    const vis = () => document.visibilityState === 'visible' && pedir();
    document.addEventListener('visibilitychange', vis);
    return () => { lock?.release?.(); document.removeEventListener('visibilitychange', vis); };
  }, [iniciado]);

  const accion = (p, a) => ejecutar(() => api.patch(`/pedidos/${p.id}/cocina`, { accion: a }), a === 'listo' ? `${p.tipo === 'mesa' ? `Mesa ${p.mesa_numero}` : `#${p.codigo}`} lista ✔` : null).then(recargar);

  if (!iniciado) {
    return (
      <div className="kds-inicio">
        <img src={mascota} alt="" className="rebote" />
        <h1>Cocina</h1>
        <p>Hola {usuario.nombre}. Toca el botón para empezar: se activará el sonido de pedidos nuevos y la pantalla no se apagará.</p>
        <Boton grande onClick={() => { activarSonido(); sonar('listo'); setIniciado(true); }}>👨‍🍳 Empezar turno en cocina</Boton>
        <Boton variante="suave" onClick={() => { document.documentElement.requestFullscreen?.().catch(() => {}); activarSonido(); setIniciado(true); }}>Empezar en pantalla completa</Boton>
      </div>
    );
  }

  // Solo pedidos con algo que cocinar (los de solo bebidas no aparecen)
  const lista = (datos || []).filter((p) => p.items.some((i) => i.estado !== 'anulado' && !i.es_regalo && i.va_a_cocina));
  const col = {
    pendiente: lista.filter((p) => p.estado === 'pendiente').sort((a, b) => a.id - b.id),
    preparando: lista.filter((p) => p.estado === 'preparando').sort((a, b) => a.id - b.id),
    listo: lista.filter((p) => p.estado === 'listo').sort((a, b) => (b.listo_en || '').localeCompare(a.listo_en || '')).slice(0, 12),
  };

  return (
    <div className="kds">
      <div className="kds-cab">
        <Marca chico />
        <Reloj />
        <div className="fila">
          <IndicadorConexion />
          <Boton variante="suave" className="btn-mini" onClick={() => setModal('agotados')}>⛔ Agotados</Boton>
          <Boton variante="suave" className="btn-mini" onClick={() => setModal('reservas')}>📅 Reservas</Boton>
          <Boton variante="suave" className="btn-mini" onClick={() => setModal('asistencia')}>🕒 Asistencia</Boton>
          <Boton variante="suave" className="btn-mini" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>⛶</Boton>
          {usuario.rol === 'admin' && <Boton variante="suave" className="btn-mini" onClick={() => nav('/admin')}>🏠</Boton>}
          <Boton variante="suave" className="btn-mini" onClick={async () => { if (await confirmar('¿Cerrar sesión de cocina?')) { salir(); nav('/login'); } }}>Salir</Boton>
        </div>
      </div>
      {error && <p className="centro txt-rojo negrita" style={{ padding: 8 }}>⚠️ {error}</p>}
      {!datos ? <Cargando /> : (
        <div className="kds-cols">
          {[['pendiente', '🆕 Nuevos'], ['preparando', '🔥 Preparando'], ['listo', '✅ Listos']].map(([k, t]) => (
            <section key={k} className="kds-col">
              <h2>{t}<span>{col[k].length}</span></h2>
              <div className="kds-tickets">
                {col[k].map((p) => <Ticket key={p.id} p={p} nuevo={nuevos.has(p.id)} onAccion={accion} ocupado={ocupado} />)}
                {!col[k].length && <p className="centro txt-gris">—</p>}
              </div>
            </section>
          ))}
        </div>
      )}
      {modal === 'agotados' && <Agotados onCerrar={() => { setModal(null); avisar('Carta actualizada'); }} />}
      {modal === 'reservas' && <ReservasCocina onCerrar={() => setModal(null)} />}
      {modal === 'asistencia' && <Modal titulo="Asistencia" onCerrar={() => setModal(null)}><Asistencia /></Modal>}
    </div>
  );
}
