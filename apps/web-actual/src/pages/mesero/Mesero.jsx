// App del mesero (pensada para celular)
import { useState } from 'react';
import { api, soles, hora, minutosDesde } from '@ccali/shared/api.js';
import { useSesion, useDatos, useTiempoReal, sonar } from '@ccali/shared/sesion.jsx';
import { Boton, Modal, Campo, Cargando, Vacio, useAviso, useAccion, useConfirmar, EtiquetaEstado, ErrorCarga } from '@ccali/shared/ui.jsx';
import { LayoutPersonal, Asistencia } from '@ccali/shared/componentes/Personal.jsx';
import { SelectorCarta, ListaCarrito, useCarrito } from '@ccali/shared/componentes/Carta.jsx';
import { ItemsPedido, Totales, CobrarModal, TarjetaPedido } from '@ccali/shared/componentes/Pedido.jsx';

/** Pantalla para armar un pedido y enviarlo a cocina */
export function TomaPedido({ titulo, clave, onEnviar, onVolver, textoEnviar = 'Enviar a cocina' }) {
  const carrito = useCarrito(clave);
  const [revisar, setRevisar] = useState(false);
  const [ejecutar, ocupado] = useAccion();
  const enviar = async () => {
    const r = await ejecutar(() => onEnviar(carrito.paraApi()), '¡Pedido enviado a cocina! 👨‍🍳');
    if (r) { carrito.vaciar(); setRevisar(false); }
  };
  return (
    <div>
      <div className="fila-entre mb">
        <Boton variante="suave" onClick={onVolver}>← Volver</Boton>
        <h2 style={{ margin: 0 }}>{titulo}</h2>
      </div>
      <SelectorCarta carrito={carrito} onAgregar={carrito.agregar} compacto rapido />
      <div style={{ height: 90 }} />
      {carrito.unidades > 0 && (
        <div className="barra-carrito">
          <div><div className="txt-chico">{carrito.unidades} producto(s)</div><b>{soles(carrito.total)}</b></div>
          <Boton grande onClick={() => setRevisar(true)}>Revisar y enviar →</Boton>
        </div>
      )}
      {revisar && (
        <Modal titulo={`Revisar · ${titulo}`} onCerrar={() => setRevisar(false)}
          pie={<>
            <Boton variante="suave" onClick={() => setRevisar(false)}>Seguir agregando</Boton>
            <Boton variante="exito" grande cargando={ocupado} disabled={!carrito.items.length} onClick={enviar}>✔ {textoEnviar}</Boton>
          </>}>
          <ListaCarrito carrito={carrito} />
        </Modal>
      )}
    </div>
  );
}

function DetalleMesa({ mesa, pedido, onAgregar, onCerrar, recargar }) {
  const [cobrar, setCobrar] = useState(false);
  const [ejecutar, ocupado] = useAccion();
  const confirmar = useConfirmar();
  const anular = async (it) => {
    if (await confirmar(`¿Anular ${it.cantidad}× ${it.nombre}?`, { ok: 'Anular', peligro: true }))
      ejecutar(() => api.del(`/pedidos/${pedido.id}/items/${it.id}`), 'Producto anulado').then(recargar);
  };
  const cancelar = async () => {
    if (await confirmar('¿Cancelar todo el pedido de esta mesa?', { ok: 'Cancelar pedido', peligro: true }))
      ejecutar(() => api.post(`/pedidos/${pedido.id}/cancelar`, { motivo: 'Cliente se retiró' }), 'Pedido cancelado').then(() => { recargar(); onCerrar(); });
  };
  if (cobrar) return <CobrarModal pedido={pedido} onCerrar={() => { setCobrar(false); recargar(); onCerrar(); }} onCobrado={recargar} />;
  return (
    <>
      <Modal titulo={`Mesa ${mesa.numero}`} onCerrar={onCerrar}
        pie={<>
          {pedido.estado === 'listo' && <Boton variante="azul" cargando={ocupado} onClick={() => ejecutar(() => api.patch(`/pedidos/${pedido.id}/servido`), 'Marcado como servido').then(recargar)}>🍽️ Servido</Boton>}
          <Boton variante="secundario" onClick={onAgregar}>➕ Agregar</Boton>
          <Boton variante="exito" onClick={() => setCobrar(true)}>💰 Cobrar</Boton>
        </>}>
        <div className="fila-entre mb">
          <EtiquetaEstado estado={pedido.estado} />
          <span className="txt-gris txt-chico">Abierta {hora(pedido.creado)} · {minutosDesde(pedido.creado)} min</span>
        </div>
        <ItemsPedido items={pedido.items} onAnular={anular} />
        <Totales p={pedido} />
        <Boton variante="peligro" bloque className="mt" onClick={cancelar}>Cancelar pedido</Boton>
      </Modal>
    </>
  );
}

function NuevoParaLlevar({ onCrear, onCerrar }) {
  const [d, setD] = useState({ tipo: 'recojo', cliente_nombre: '', cliente_telefono: '', direccion: '', referencia: '' });
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });
  const ok = d.cliente_nombre.trim() && (d.tipo === 'recojo' || d.direccion.trim());
  return (
    <Modal titulo="Pedido para llevar / delivery" onCerrar={onCerrar}
      pie={<Boton grande bloque disabled={!ok} onClick={() => onCrear(d)}>Elegir productos →</Boton>}>
      <div className="opciones mb">
        <button className={`opcion ${d.tipo === 'recojo' ? 'activa' : ''}`} onClick={() => setD({ ...d, tipo: 'recojo' })}>🛍️ Recoge en local</button>
        <button className={`opcion ${d.tipo === 'delivery' ? 'activa' : ''}`} onClick={() => setD({ ...d, tipo: 'delivery' })}>🛵 Delivery</button>
      </div>
      <Campo label="Nombre del cliente" value={d.cliente_nombre} onChange={set('cliente_nombre')} />
      <Campo label="Celular" inputMode="numeric" value={d.cliente_telefono} onChange={set('cliente_telefono')} />
      {d.tipo === 'delivery' && <>
        <Campo label="Dirección" value={d.direccion} onChange={set('direccion')} />
        <Campo label="Referencia" value={d.referencia} onChange={set('referencia')} />
      </>}
    </Modal>
  );
}

export default function Mesero() {
  const { usuario } = useSesion();
  const avisar = useAviso();
  const [tab, setTab] = useState('mesas');
  const [vista, setVista] = useState(null); // {tipo:'mesa', mesa} | {tipo:'llevar', datos}
  const [detalle, setDetalle] = useState(null);
  const [llevar, setLlevar] = useState(false);
  const [llamados, setLlamados] = useState([]);
  const mesas = useDatos('/mesas');
  const activos = useDatos('/pedidos/activos');
  const [ejecutar] = useAccion();

  const recargar = () => { mesas.recargar(); activos.recargar(); };
  useTiempoReal({
    pedido: recargar,
    pedido_nuevo: recargar,
    mesas: mesas.recargar,
    pedido_listo: (p) => {
      sonar('listo');
      avisar(`${p.tipo === 'mesa' ? `Mesa ${p.mesa_numero}` : `Pedido #${p.codigo}`} está LISTO para servir`, 'info', 8000);
      recargar();
    },
    llamado_mesa: (l) => {
      sonar('aviso');
      avisar(`🙋 Mesa ${l.mesa} llama: ${l.motivo}`, 'info', 10000);
      setLlamados((x) => [{ ...l, id: Math.random() }, ...x].slice(0, 10));
    },
  }, recargar);

  const listos = (activos.datos || []).filter((p) => p.estado === 'listo' && p.tipo !== 'delivery');
  const llevarActivos = (activos.datos || []).filter((p) => p.tipo !== 'mesa');

  if (vista) {
    const esMesa = vista.tipo === 'mesa';
    return (
      <LayoutPersonal sinNav>
        <TomaPedido
          titulo={esMesa ? `Mesa ${vista.mesa.numero}` : vista.datos.tipo === 'delivery' ? `Delivery · ${vista.datos.cliente_nombre}` : `Recojo · ${vista.datos.cliente_nombre}`}
          clave={esMesa ? `ccali_carrito_mesa_${vista.mesa.id}` : 'ccali_carrito_llevar'}
          onVolver={() => setVista(null)}
          onEnviar={async (items) => {
            const r = await api.post('/pedidos', esMesa ? { tipo: 'mesa', mesa_id: vista.mesa.id, items } : { ...vista.datos, items });
            setVista(null);
            recargar();
            return r;
          }}
        />
      </LayoutPersonal>
    );
  }

  const tabs = [
    ['mesas', '🍽️', 'Mesas'],
    ['listos', '🔔', 'Listos', listos.length + llamados.length || null],
    ['llevar', '🛍️', 'Llevar'],
    ['asistencia', '🕒', 'Asistencia'],
  ];

  return (
    <LayoutPersonal tabs={tabs} tab={tab} onTab={setTab}>
      {tab === 'mesas' && (
        <>
          <div className="fila-entre"><h2 style={{ margin: 0 }}>Mesas</h2><span className="txt-gris">Hola, {usuario.nombre.split(' ')[0]}</span></div>
          <div className="leyenda">
            <span><i style={{ background: '#b9e6c9' }} />Libre</span><span><i style={{ background: 'var(--rojo)' }} />Ocupada</span>
            <span><i style={{ background: 'var(--verde)' }} />Pedido listo</span><span><i style={{ background: 'var(--azul)' }} />Reservada</span>
          </div>
          {mesas.error && <ErrorCarga error={mesas.error} onReintentar={mesas.recargar} />}
          {!mesas.datos ? <Cargando /> : (
            <div className="mesas">
              {mesas.datos.filter((m) => m.activa).map((m) => {
                const p = m.pedido;
                const clase = p ? (p.estado === 'listo' ? 'lista' : 'ocupada') : m.reserva ? 'reservada' : 'libre';
                return (
                  <button key={m.id} className={`mesa ${clase}`} onClick={() => {
                    if (!p) return setVista({ tipo: 'mesa', mesa: m });
                    const ped = activos.datos?.find((x) => x.id === p.id);
                    if (ped) setDetalle({ mesa: m, pedidoId: p.id, pedido: ped });
                    else activos.recargar();
                  }}>
                    <span className="mesa-num">{m.numero}</span>
                    <span className="mesa-info">
                      {p ? <>{soles(p.total)}<br />{p.estado === 'listo' ? '🔔 LISTO' : p.estado === 'servido' ? 'Servido' : `${minutosDesde(p.creado)} min`}</>
                        : m.reserva ? <>Reserva {m.reserva.hora}</> : <>{m.capacidad} pers.</>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'listos' && (
        <div className="lista">
          <h2>Para servir</h2>
          {llamados.map((l) => (
            <div key={l.id} className="tarjeta tarjeta-borde fila-entre">
              <div><b>🙋 Mesa {l.mesa}</b> — {l.motivo}<div className="txt-gris txt-chico">{hora(l.hora)}</div></div>
              <Boton variante="suave" className="btn-mini" onClick={() => setLlamados((x) => x.filter((y) => y.id !== l.id))}>Atendido</Boton>
            </div>
          ))}
          {listos.map((p) => (
            <TarjetaPedido key={p.id} p={p}>
              {p.tipo === 'mesa'
                ? <Boton variante="azul" onClick={() => ejecutar(() => api.patch(`/pedidos/${p.id}/servido`), 'Servido').then(recargar)}>🍽️ Servido</Boton>
                : <Boton variante="exito" onClick={() => setDetalle({ pedidoId: p.id, pedido: p, cobrar: true })}>💰 Entregar y cobrar</Boton>}
            </TarjetaPedido>
          ))}
          {!listos.length && !llamados.length && <Vacio texto="Nada pendiente por servir. ¡Todo al día!" />}
        </div>
      )}

      {tab === 'llevar' && (
        <div className="lista">
          <div className="fila-entre"><h2 style={{ margin: 0 }}>Para llevar</h2><Boton onClick={() => setLlevar(true)}>➕ Nuevo</Boton></div>
          {llevarActivos.map((p) => (
            <TarjetaPedido key={p.id} p={p}>
              {p.tipo === 'recojo' && ['listo', 'servido'].includes(p.estado) && <Boton variante="exito" onClick={() => setDetalle({ pedidoId: p.id, pedido: p, cobrar: true })}>💰 Cobrar</Boton>}
            </TarjetaPedido>
          ))}
          {!llevarActivos.length && <Vacio texto="No hay pedidos para llevar en curso." />}
        </div>
      )}

      {tab === 'asistencia' && <Asistencia />}

      {llevar && <NuevoParaLlevar onCerrar={() => setLlevar(false)} onCrear={(d) => { setLlevar(false); setVista({ tipo: 'llevar', datos: d }); }} />}

      {detalle && (() => {
        const ped = activos.datos?.find((x) => x.id === detalle.pedidoId) || detalle.pedido;
        if (detalle.cobrar) return <CobrarModal pedido={detalle.pedido} onCerrar={() => { setDetalle(null); recargar(); }} onCobrado={recargar} />;
        return <DetalleMesa mesa={detalle.mesa} pedido={ped} recargar={recargar} onCerrar={() => setDetalle(null)}
          onAgregar={() => { setVista({ tipo: 'mesa', mesa: detalle.mesa }); setDetalle(null); }} />;
      })()}
    </LayoutPersonal>
  );
}

