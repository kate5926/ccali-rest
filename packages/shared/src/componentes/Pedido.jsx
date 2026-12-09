// Detalle de pedido, cobro y seguimiento
import { useEffect, useState } from 'react';
import { api, soles, hora, TIPO, METODOS, minutosDesde } from '../api.js';
import { Boton, Modal, Campo, EtiquetaEstado, useAccion, QR, Etiqueta } from '../ui.jsx';

export function TituloPedido({ p }) {
  return (
    <span>
      {p.tipo === 'mesa' ? `Mesa ${p.mesa_numero}` : p.tipo === 'delivery' ? '🛵 Delivery' : '🛍️ Para recoger'}
      <span className="txt-gris txt-chico"> · #{p.codigo}</span>
    </span>
  );
}

/** `puedeAnular(item)`: decide en qué platos se ofrece el botón Anular (por defecto, en todos) */
export function ItemsPedido({ items, onAnular, puedeAnular = () => true }) {
  return (
    <div>
      {items.filter((i) => i.estado !== 'anulado').map((i) => (
        <div key={i.id} className="ticket-linea">
          <span className="ticket-cant">{i.cantidad}</span>
          <div className="crece">
            <div className="negrita">{i.nombre}{i.variante ? <span className="txt-gris"> · {i.variante}</span> : null}</div>
            {i.notas && <div className="ticket-nota">📝 {i.notas}</div>}
            <div className="fila" style={{ gap: 6, marginTop: 2 }}>
              {i.estado === 'pendiente' && <Etiqueta color="amarillo">En cola</Etiqueta>}
              {i.estado === 'preparando' && <Etiqueta color="naranja">Preparando</Etiqueta>}
              {i.estado === 'listo' && <Etiqueta color="verde">Listo</Etiqueta>}
            </div>
          </div>
          <div className="derecha">
            <div className="negrita">{soles(i.precio * i.cantidad)}</div>
            {onAnular && !i.es_regalo && puedeAnular(i) && <button className="btn btn-peligro btn-mini mt" style={{ marginTop: 6 }} onClick={() => onAnular(i)}>Anular</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Totales({ p }) {
  return (
    <div className="mt">
      <div className="fila-entre"><span>Subtotal</span><span>{soles(p.subtotal)}</span></div>
      {p.costo_envio > 0 && <div className="fila-entre"><span>Envío</span><span>{soles(p.costo_envio)}</span></div>}
      {p.descuento > 0 && <div className="fila-entre txt-verde negrita"><span>Descuento {p.promocion_nombre ? `(${p.promocion_nombre})` : ''}</span><span>− {soles(p.descuento)}</span></div>}
      <div className="ticket-total"><span>Total</span><span>{soles(p.total)}</span></div>
    </div>
  );
}

const PASOS_MESA = [['pendiente', 'Recibido'], ['preparando', 'Cocina'], ['listo', 'Listo'], ['cerrado', 'Pagado']];
const PASOS_DEL = [['pendiente', 'Recibido'], ['preparando', 'Cocinando'], ['listo', 'Listo'], ['en_camino', 'En camino'], ['cerrado', 'Entregado']];
const PASOS_REC = [['pendiente', 'Recibido'], ['preparando', 'Cocinando'], ['listo', 'Listo para recoger'], ['cerrado', 'Entregado']];
const ORDEN = ['pendiente', 'preparando', 'listo', 'servido', 'en_camino', 'entregado', 'cerrado'];

export function Seguimiento({ p }) {
  if (p.estado === 'cancelado') return <Etiqueta color="rojo">Pedido cancelado</Etiqueta>;
  const pasos = p.tipo === 'delivery' ? PASOS_DEL : p.tipo === 'recojo' ? PASOS_REC : PASOS_MESA;
  const actual = ORDEN.indexOf(p.estado);
  return (
    <div className="seguimiento">
      {pasos.map(([e, txt]) => <div key={e} className={ORDEN.indexOf(e) <= actual ? 'hecho' : ''}>{txt}</div>)}
    </div>
  );
}

/** Cobro: promociones, puntos del cliente y método de pago */
export function CobrarModal({ pedido, onCerrar, onCobrado, permitirForzar }) {
  const [promos, setPromos] = useState([]);
  const [codigo, setCodigo] = useState('');
  const [promoId, setPromoId] = useState(pedido.promocion_id || null);
  const [metodo, setMetodo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [pagaCon, setPagaCon] = useState('');
  const [hecho, setHecho] = useState(null);
  const [ejecutar, ocupado] = useAccion();

  useEffect(() => {
    api.get(`/pedidos/${pedido.id}/promociones${codigo ? `?codigo=${encodeURIComponent(codigo)}` : ''}`).then(setPromos).catch(() => {});
  }, [pedido.id, codigo]);

  const promo = promos.find((x) => x.id === promoId);
  const descuento = promo?.aplica ? promo.descuento : 0;
  const total = Math.max(0, pedido.subtotal + pedido.costo_envio - descuento);
  const vuelto = metodo === 'efectivo' && Number(pagaCon) > total ? Number(pagaCon) - total : 0;
  const aplicables = promos.filter((x) => x.aplica);

  const cobrar = () => ejecutar(async () => {
    const r = await api.post(`/pedidos/${pedido.id}/cobrar`, {
      metodo_pago: metodo, promocion_id: promoId || null, codigo_promo: codigo || undefined,
      cliente_telefono: !pedido.cliente_id && telefono ? telefono : undefined, forzar: permitirForzar || undefined,
    });
    setHecho(r);
    onCobrado?.(r);
  }, 'Cobro registrado');

  if (hecho) {
    const url = `${location.origin}/encuesta/${hecho.codigo}`;
    return (
      <Modal titulo="¡Cobrado! 🎉" onCerrar={onCerrar} pie={<Boton grande bloque onClick={onCerrar}>Listo</Boton>}>
        <div className="centro">
          <div className="puntos-grande">{soles(hecho.total)}</div>
          <p className="negrita">{METODOS.find((m) => m[0] === hecho.metodo_pago)?.[1]}</p>
          {hecho.puntos_ganados > 0 && <p className="txt-verde negrita">⭐ El cliente ganó {hecho.puntos_ganados} puntos</p>}
          {hecho.items.some((i) => i.es_regalo) && <p className="negrita">🎁 Entregar: {hecho.items.filter((i) => i.es_regalo).map((i) => i.nombre.replace('🎁 ', '')).join(', ')}</p>}
          <p className="mt">Pide al cliente que califique su experiencia:</p>
          <QR texto={url} />
          <p className="txt-chico txt-gris">{url}</p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal titulo={`Cobrar · ${pedido.tipo === 'mesa' ? `Mesa ${pedido.mesa_numero}` : `#${pedido.codigo}`}`} onCerrar={onCerrar}
      pie={<Boton variante="exito" grande bloque cargando={ocupado} disabled={!metodo} onClick={cobrar}>
        {metodo ? `Cobrar ${soles(total)}` : 'Elige el método de pago'}
      </Boton>}>
      <ItemsPedido items={pedido.items} />
      <div className="tarjeta mt">
        <h4>🏷️ Promoción</h4>
        <div className="opciones">
          <button className={`opcion ${!promoId ? 'activa' : ''}`} onClick={() => setPromoId(null)}>Ninguna</button>
          {aplicables.map((x) => (
            <button key={x.id} className={`opcion ${promoId === x.id ? 'activa' : ''}`} onClick={() => setPromoId(x.id)}>
              {x.nombre}{x.descuento ? ` (−${soles(x.descuento)})` : x.tipo === 'regalo' ? ` 🎁` : x.tipo === 'puntos_extra' ? ` ⭐×${x.valor}` : ''}
            </button>
          ))}
        </div>
        {!aplicables.length && <p className="txt-gris txt-chico mt">No hay promociones que apliquen hoy a este pedido.</p>}
        <div className="fila mt">
          <input className="input crece" placeholder="¿Tiene un cupón? Escríbelo" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} />
        </div>
      </div>
      {!pedido.cliente_id && (
        <div className="tarjeta mt">
          <h4>⭐ Puntos del cliente</h4>
          <Campo label="Celular del cliente registrado (opcional)" inputMode="numeric" maxLength={9} placeholder="9 dígitos" value={telefono}
            onChange={(e) => setTelefono(e.target.value.replace(/\D/g, ''))} ayuda="Si el cliente tiene cuenta, acumula puntos con esta compra." />
        </div>
      )}
      {pedido.cliente_id && <p className="mt negrita txt-verde">⭐ Cliente registrado: {pedido.cliente_registrado || pedido.cliente_nombre} — acumulará puntos</p>}
      <div className="mt">
        <div className="fila-entre"><span>Subtotal</span><span>{soles(pedido.subtotal)}</span></div>
        {pedido.costo_envio > 0 && <div className="fila-entre"><span>Envío</span><span>{soles(pedido.costo_envio)}</span></div>}
        {descuento > 0 && <div className="fila-entre txt-verde negrita"><span>Descuento</span><span>− {soles(descuento)}</span></div>}
        <div className="ticket-total"><span>A cobrar</span><span>{soles(total)}</span></div>
      </div>
      <h4 className="mt">💰 Método de pago</h4>
      <div className="opciones">
        {METODOS.map(([v, t]) => <button key={v} className={`opcion ${metodo === v ? 'activa' : ''}`} onClick={() => setMetodo(v)}>{t}</button>)}
      </div>
      {metodo === 'efectivo' && (
        <div className="fila mt">
          <Campo label="Paga con (opcional)" inputMode="decimal" value={pagaCon} onChange={(e) => setPagaCon(e.target.value)} />
          {vuelto > 0 && <div className="negrita" style={{ fontSize: '1.3rem' }}>Vuelto: {soles(vuelto)}</div>}
        </div>
      )}
    </Modal>
  );
}

/** Tarjeta compacta para listas */
export function TarjetaPedido({ p, children, onClick }) {
  const min = minutosDesde(p.creado);
  return (
    <div className="tarjeta" onClick={onClick} style={onClick ? { cursor: 'pointer' } : undefined}>
      <div className="fila-entre">
        <h4 style={{ margin: 0 }}><TituloPedido p={p} /></h4>
        <EtiquetaEstado estado={p.estado} />
      </div>
      <div className="txt-gris txt-chico">
        {TIPO[p.tipo]} · {hora(p.creado)} {['pendiente', 'preparando', 'listo'].includes(p.estado) ? `· hace ${min} min` : ''}
        {p.mesero_nombre ? ` · ${p.mesero_nombre}` : ''}{p.cliente_nombre ? ` · ${p.cliente_nombre}` : ''}
      </div>
      <div className="txt-chico mt" style={{ marginTop: 6 }}>
        {p.items.filter((i) => i.estado !== 'anulado').map((i) => `${i.cantidad}× ${i.nombre}`).join(', ')}
      </div>
      <div className="fila-entre mt" style={{ marginTop: 8 }}>
        <b style={{ fontSize: '1.2rem' }}>{soles(p.total)}</b>
        <div className="fila" onClick={(e) => e.stopPropagation()}>{children}</div>
      </div>
    </div>
  );
}
