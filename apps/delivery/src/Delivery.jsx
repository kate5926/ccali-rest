// App del repartidor (celular, pensada para usarse rápido antes de salir en moto)
import { useState } from 'react';
import { api, soles, hora, minutosDesde, METODOS } from '@ccali/shared/api.js';
import { useSesion, useDatos, useTiempoReal, sonar } from '@ccali/shared/sesion.jsx';
import { Boton, Campo, Modal, Cargando, Vacio, Stat, useAviso, useAccion, useConfirmar, EtiquetaEstado, ErrorCarga } from '@ccali/shared/ui.jsx';
import { LayoutPersonal, Asistencia } from '@ccali/shared/componentes/Personal.jsx';

const mapa = (p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.direccion}, Arequipa`)}`;
const nombreMetodo = (m) => METODOS.find(([v]) => v === m)?.[1] || m;

function TarjetaDelivery({ p, children }) {
  return (
    <article className="tarjeta tarjeta-borde">
      <div className="fila-entre">
        <h3 style={{ margin: 0 }}>#{p.codigo}</h3>
        <EtiquetaEstado estado={p.estado} />
      </div>
      <div className="txt-gris txt-chico">Pedido a las {hora(p.creado)} · hace {minutosDesde(p.creado)} min{p.repartidor_nombre ? ` · ${p.repartidor_nombre}` : ''}</div>
      <div className="mt" style={{ marginTop: 8 }}>
        <div className="negrita" style={{ fontSize: '1.15rem' }}>👤 {p.cliente_nombre || 'Cliente'}{p.cliente_telefono ? <span className="txt-gris"> · {p.cliente_telefono}</span> : null}</div>
        <div style={{ fontSize: '1.15rem' }}>📍 {p.direccion}</div>
        {p.referencia && <div className="txt-gris">Ref.: {p.referencia}</div>}
        {p.notas && <div className="ticket-nota">📌 {p.notas}</div>}
      </div>
      <div className="txt-chico mt" style={{ marginTop: 8 }}>
        {p.items.filter((i) => i.estado !== 'anulado').map((i) => `${i.cantidad}× ${i.nombre}${i.variante ? ` (${i.variante})` : ''}`).join(' · ')}
      </div>
      <div className="delivery-cobro mt">
        <div>
          <div className="txt-chico txt-gris">Cobrar al cliente</div>
          <b className="delivery-monto">{soles(p.total)}</b>
          {p.metodo_pago && <div className="txt-chico negrita">Pagará con {nombreMetodo(p.metodo_pago)}</div>}
        </div>
        <div className="fila">
          {p.cliente_telefono
            ? <a className="btn btn-suave" href={`tel:${p.cliente_telefono}`}>📞 Llamar</a>
            : <span className="txt-chico txt-gris">Sin celular</span>}
          <a className="btn btn-suave" href={mapa(p)} target="_blank" rel="noreferrer">🗺️ Mapa</a>
        </div>
      </div>
      {children && <div className="mt">{children}</div>}
    </article>
  );
}

/** Confirmar la entrega: método de pago y vuelto. El monto lo calcula el servidor. */
function Entregar({ p, onCerrar, onHecho }) {
  const [metodo, setMetodo] = useState(p.metodo_pago || '');
  const [pagaCon, setPagaCon] = useState('');
  const [ejecutar, ocupado] = useAccion();
  const confirmar = useConfirmar();
  const vuelto = metodo === 'efectivo' && Number(pagaCon) > p.total ? Number(pagaCon) - p.total : 0;
  const falta = metodo === 'efectivo' && pagaCon && Number(pagaCon) < p.total;
  const entregar = async () => {
    if (!(await confirmar(`¿Entregaste el pedido #${p.codigo} y cobraste ${soles(p.total)} con ${nombreMetodo(metodo)}?`, { ok: 'Sí, entregado' }))) return;
    const r = await ejecutar(() => api.post(`/pedidos/${p.id}/cobrar`, { metodo_pago: metodo }), `Pedido #${p.codigo} entregado ✔`);
    if (r) onHecho(r);
  };
  return (
    <Modal titulo={`Entregar #${p.codigo}`} onCerrar={onCerrar}
      pie={<Boton variante="exito" grande bloque cargando={ocupado} disabled={!metodo || falta} onClick={entregar}>
        {!metodo ? 'Elige cómo pagó el cliente' : falta ? 'El monto no alcanza' : `✅ Entregado y cobrado ${soles(p.total)}`}
      </Boton>}>
      <div className="centro">
        <div className="txt-gris">Monto a cobrar</div>
        <div className="puntos-grande">{soles(p.total)}</div>
        <div className="txt-gris txt-chico">👤 {p.cliente_nombre} · 📍 {p.direccion}</div>
      </div>
      <h4 className="mt">¿Cómo pagó?</h4>
      <div className="opciones">
        {METODOS.filter(([v]) => v !== 'transferencia').map(([v, t]) => (
          <button key={v} className={`opcion ${metodo === v ? 'activa' : ''}`} onClick={() => setMetodo(v)}>{t}</button>
        ))}
      </div>
      {metodo === 'efectivo' && (
        <div className="mt">
          <Campo label="¿Con cuánto pagó? (opcional)" inputMode="decimal" placeholder="Ej: 50" value={pagaCon} onChange={(e) => setPagaCon(e.target.value.replace(/[^\d.]/g, ''))} />
          {vuelto > 0 && <div className="negrita centro" style={{ fontSize: '1.5rem' }}>Vuelto: {soles(vuelto)}</div>}
          {falta && <p className="txt-rojo negrita centro">Faltan {soles(p.total - Number(pagaCon))}</p>}
        </div>
      )}
    </Modal>
  );
}

/** Entregas del día y lo cobrado por método, para cuadrar con caja */
function Historial() {
  const { datos, error, recargar } = useDatos('/pedidos/mis-entregas');
  useTiempoReal({ pedido: recargar }, recargar, 60);
  if (!datos && error) return <ErrorCarga error={error} onReintentar={recargar} />;
  if (!datos) return <Cargando />;
  return (
    <div className="lista">
      <h2>Mis entregas de hoy</h2>
      <div className="grid2">
        <Stat icono="🛵" titulo="Entregas" valor={datos.cantidad} />
        <Stat icono="💰" titulo="Total cobrado" valor={soles(datos.total)} color="verde" />
      </div>
      {datos.porMetodo.length > 0 && (
        <div className="tarjeta">
          <h3>Para cuadrar con caja</h3>
          {datos.porMetodo.map((m) => (
            <div key={m.metodo} className="fila-entre ticket-linea">
              <span>{nombreMetodo(m.metodo)} <small className="txt-gris">· {m.cantidad} pedido(s)</small></span>
              <b>{soles(m.total)}</b>
            </div>
          ))}
          <div className="ticket-total"><span>Total</span><span>{soles(datos.total)}</span></div>
        </div>
      )}
      {!datos.entregas.length && <Vacio texto="Aún no tienes entregas hoy." />}
      {datos.entregas.map((p) => (
        <div key={p.id} className="tarjeta fila-entre">
          <div><b>#{p.codigo}</b> · {hora(p.cerrado_en)}<div className="txt-chico txt-gris">{p.direccion}</div></div>
          <div className="derecha"><b>{soles(p.total)}</b><div className="txt-chico">{nombreMetodo(p.metodo_pago)}</div></div>
        </div>
      ))}
    </div>
  );
}

export default function Delivery() {
  const { usuario } = useSesion();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [tab, setTab] = useState('recoger');
  const [entregar, setEntregar] = useState(null);
  const { datos, recargar, error } = useDatos('/pedidos/activos');
  const [ejecutar, ocupado] = useAccion();

  useTiempoReal({
    pedido: recargar,
    pedido_nuevo: recargar,
    pedido_listo: (p) => { if (p.tipo === 'delivery') { sonar('listo'); avisar(`Pedido #${p.codigo} listo para recoger 🛵`, 'info', 8000); } recargar(); },
  }, recargar);

  const deliv = (datos || []).filter((p) => p.tipo === 'delivery');
  const esAdmin = usuario.rol === 'admin';
  const disponibles = deliv.filter((p) => p.estado === 'listo' && (!p.repartidor_id || p.repartidor_id === usuario.id));
  const enCocina = deliv.filter((p) => ['pendiente', 'preparando'].includes(p.estado));
  const enCamino = deliv.filter((p) => p.estado === 'en_camino' && (esAdmin || p.repartidor_id === usuario.id));

  const tomar = async (p) => {
    if (!(await confirmar(`¿Tomar el pedido #${p.codigo} para ${p.direccion}?`, { ok: '🛵 Tomar y salir' }))) return;
    const r = await ejecutar(() => api.post(`/pedidos/${p.id}/tomar`), '¡En camino! Buen viaje 🛵');
    recargar();
    if (r) setTab('camino');
  };

  const tabs = [
    ['recoger', '📦', 'Recoger', disponibles.length || null],
    ['camino', '🛵', 'En camino', enCamino.length || null],
    ['hoy', '💰', 'Hoy'],
    ['asistencia', '🕒', 'Asistencia'],
  ];

  let cuerpo = null;
  if (['recoger', 'camino'].includes(tab)) {
    if (!datos && error) cuerpo = <ErrorCarga error={error} onReintentar={recargar} />;
    else if (!datos) cuerpo = <Cargando texto="Cargando pedidos…" />;
  }

  return (
    <LayoutPersonal tabs={tabs} tab={tab} onTab={setTab}>
      {datos && error && <p className="centro txt-rojo negrita">⚠️ {error}</p>}
      {cuerpo}
      {!cuerpo && tab === 'recoger' && (
        <div className="lista">
          <h2>Listos para recoger</h2>
          {disponibles.map((p) => (
            <TarjetaDelivery key={p.id} p={p}>
              <Boton grande bloque cargando={ocupado} onClick={() => tomar(p)}>🛵 Tomar pedido y salir</Boton>
            </TarjetaDelivery>
          ))}
          {!disponibles.length && <Vacio texto="No hay pedidos listos. Te avisaremos con un sonido." />}
          {enCocina.length > 0 && (
            <>
              <h3 className="mt">Todavía en cocina ({enCocina.length})</h3>
              {enCocina.map((p) => (
                <div key={p.id} className="tarjeta fila-entre">
                  <span><b>#{p.codigo}</b> · {p.direccion}<div className="txt-chico txt-gris">hace {minutosDesde(p.creado)} min · {soles(p.total)}</div></span>
                  <EtiquetaEstado estado={p.estado} />
                </div>
              ))}
            </>
          )}
        </div>
      )}
      {!cuerpo && tab === 'camino' && (
        <div className="lista">
          <h2>{esAdmin ? 'Pedidos en camino' : 'Mis entregas en curso'}</h2>
          {enCamino.map((p) => (
            <TarjetaDelivery key={p.id} p={p}>
              {p.repartidor_id === usuario.id || esAdmin
                ? <Boton variante="exito" grande bloque onClick={() => setEntregar(p)}>✅ Entregado y cobrado</Boton>
                : null}
            </TarjetaDelivery>
          ))}
          {!enCamino.length && <Vacio texto="No tienes entregas en curso." />}
        </div>
      )}
      {tab === 'hoy' && <Historial />}
      {tab === 'asistencia' && <Asistencia />}
      {entregar && <Entregar p={entregar} onCerrar={() => setEntregar(null)} onHecho={() => { setEntregar(null); recargar(); setTab('hoy'); }} />}
    </LayoutPersonal>
  );
}
