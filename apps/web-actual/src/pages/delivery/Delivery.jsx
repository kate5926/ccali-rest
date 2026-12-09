// App del repartidor (celular)
import { useState } from 'react';
import { api, soles, hora, minutosDesde } from '@ccali/shared/api.js';
import { useSesion, useDatos, useTiempoReal, sonar } from '@ccali/shared/sesion.jsx';
import { Boton, Cargando, Vacio, useAviso, useAccion, EtiquetaEstado, ErrorCarga } from '@ccali/shared/ui.jsx';
import { LayoutPersonal, Asistencia } from '@ccali/shared/componentes/Personal.jsx';
import { CobrarModal } from '@ccali/shared/componentes/Pedido.jsx';

const mapa = (p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.direccion}, Arequipa`)}`;

function TarjetaDelivery({ p, children }) {
  return (
    <div className="tarjeta tarjeta-borde">
      <div className="fila-entre">
        <h3 style={{ margin: 0 }}>#{p.codigo}</h3>
        <EtiquetaEstado estado={p.estado} />
      </div>
      <div className="txt-gris txt-chico">Pedido a las {hora(p.creado)} · hace {minutosDesde(p.creado)} min</div>
      <div className="mt" style={{ marginTop: 8 }}>
        <div className="negrita" style={{ fontSize: '1.15rem' }}>👤 {p.cliente_nombre || 'Cliente'}</div>
        <div style={{ fontSize: '1.1rem' }}>📍 {p.direccion}</div>
        {p.referencia && <div className="txt-gris">Ref.: {p.referencia}</div>}
        {p.notas && <div className="ticket-nota">📌 {p.notas}</div>}
      </div>
      <div className="txt-chico mt" style={{ marginTop: 8 }}>
        {p.items.filter((i) => i.estado !== 'anulado').map((i) => `${i.cantidad}× ${i.nombre}`).join(' · ')}
      </div>
      <div className="fila-entre mt">
        <div><div className="txt-chico txt-gris">Cobrar</div><b style={{ fontSize: '1.6rem', fontFamily: 'var(--titulo)' }}>{soles(p.total)}</b></div>
        <div className="fila">
          {p.cliente_telefono && <a className="btn btn-suave" href={`tel:${p.cliente_telefono}`}>📞 Llamar</a>}
          <a className="btn btn-suave" href={mapa(p)} target="_blank" rel="noreferrer">🗺️ Mapa</a>
        </div>
      </div>
      {children && <div className="mt">{children}</div>}
    </div>
  );
}

export default function Delivery() {
  const { usuario } = useSesion();
  const avisar = useAviso();
  const [tab, setTab] = useState('disponibles');
  const [cobrar, setCobrar] = useState(null);
  const { datos, recargar, error } = useDatos('/pedidos/activos');
  const [ejecutar, ocupado] = useAccion();

  useTiempoReal({
    pedido: recargar,
    pedido_nuevo: recargar,
    pedido_listo: (p) => { if (p.tipo === 'delivery') { sonar('listo'); avisar(`Pedido #${p.codigo} listo para recoger 🛵`, 'info', 8000); } recargar(); },
  }, recargar);

  const deliv = (datos || []).filter((p) => p.tipo === 'delivery');
  const disponibles = deliv.filter((p) => p.estado === 'listo' && (!p.repartidor_id || p.repartidor_id === usuario.id));
  const enCocina = deliv.filter((p) => ['pendiente', 'preparando'].includes(p.estado));
  const mios = deliv.filter((p) => p.estado === 'en_camino' && p.repartidor_id === usuario.id);

  const tabs = [
    ['disponibles', '📦', 'Para llevar', disponibles.length || null],
    ['mios', '🛵', 'En camino', mios.length || null],
    ['asistencia', '🕒', 'Asistencia'],
  ];

  return (
    <LayoutPersonal tabs={tabs} tab={tab} onTab={setTab}>
      {error && <ErrorCarga error={error} onReintentar={recargar} />}
      {!datos ? <Cargando /> : (
        <>
          {tab === 'disponibles' && (
            <div className="lista">
              <h2>Listos para recoger</h2>
              {disponibles.map((p) => (
                <TarjetaDelivery key={p.id} p={p}>
                  <Boton grande bloque cargando={ocupado} onClick={() => ejecutar(() => api.post(`/pedidos/${p.id}/tomar`), '¡En camino! Buen viaje 🛵').then(() => { recargar(); setTab('mios'); })}>
                    🛵 Tomar pedido y salir
                  </Boton>
                </TarjetaDelivery>
              ))}
              {!disponibles.length && <Vacio texto="No hay pedidos listos. Te avisaremos con un sonido." />}
              {enCocina.length > 0 && (
                <>
                  <h3 className="mt">En cocina ({enCocina.length})</h3>
                  {enCocina.map((p) => (
                    <div key={p.id} className="tarjeta fila-entre">
                      <span><b>#{p.codigo}</b> · {p.direccion}</span><EtiquetaEstado estado={p.estado} />
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
          {tab === 'mios' && (
            <div className="lista">
              <h2>Mis entregas</h2>
              {mios.map((p) => (
                <TarjetaDelivery key={p.id} p={p}>
                  <Boton variante="exito" grande bloque onClick={() => setCobrar(p)}>✅ Entregado y cobrado</Boton>
                </TarjetaDelivery>
              ))}
              {!mios.length && <Vacio texto="No tienes entregas en curso." />}
            </div>
          )}
        </>
      )}
      {tab === 'asistencia' && <Asistencia />}
      {cobrar && <CobrarModal pedido={cobrar} onCerrar={() => { setCobrar(null); recargar(); }} onCobrado={recargar} />}
    </LayoutPersonal>
  );
}
