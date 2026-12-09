// Portal del cliente: delivery, seguimiento, reservas y puntos
import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, soles, hora, fechaCorta, hoyISO, TIPO } from '@ccali/shared/api.js';
import { useSesion, useDatos, useTiempoReal, sonar } from '@ccali/shared/sesion.jsx';
import { Boton, Modal, Campo, Cargando, Vacio, useAccion, useAviso, useConfirmar, Etiqueta, Progreso, Cantidad } from '@ccali/shared/ui.jsx';
import { LayoutPersonal } from '@ccali/shared/componentes/Personal.jsx';
import { SelectorCarta, ListaCarrito, useCarrito } from '@ccali/shared/componentes/Carta.jsx';
import { ItemsPedido, Totales, Seguimiento, TituloPedido } from '@ccali/shared/componentes/Pedido.jsx';
import { FormEncuesta } from './Encuesta.jsx';
import { PromoTarjeta } from './Inicio.jsx';
import { mascotaSaludo } from '@ccali/shared/marca.js';

/* ------------------------------ Pedir ------------------------------ */

const PAGOS = [['efectivo', '💵 Efectivo'], ['yape', '📱 Yape'], ['plin', '📱 Plin'], ['tarjeta', '💳 Tarjeta']];

function Checkout({ carrito, onCerrar, onHecho }) {
  const { usuario, config } = useSesion();
  const [d, setD] = useState({ tipo: config.delivery_activo === '1' ? 'delivery' : 'recojo', direccion: usuario.direccion || '', referencia: '', telefono: usuario.telefono || '', notas: '', metodo_pago: 'efectivo' });
  const [promo, setPromo] = useState(null);
  const [codigo, setCodigo] = useState('');
  const [cupon, setCupon] = useState(''); // código ya aplicado
  const [cot, setCot] = useState(null);
  const [errorCot, setErrorCot] = useState('');
  const [aviso, setAviso] = useState('');
  const [ejecutar, ocupado] = useAccion();
  const set = (k) => (e) => setD({ ...d, [k]: k === 'telefono' ? e.target.value.replace(/\D/g, '').slice(0, 9) : e.target.value });
  const firma = JSON.stringify(carrito.paraApi());

  // El servidor calcula precios, envío, descuento y puntos
  useEffect(() => {
    let vivo = true;
    if (!carrito.items.length) return;
    api.post('/pedidos/cotizar', { tipo: d.tipo, items: carrito.paraApi(), promocion_id: promo || undefined, codigo_promo: cupon || undefined })
      .then((q) => {
        if (!vivo) return;
        setCot(q); setErrorCot('');
        if (promo && !q.promocion) setPromo(null);
        if (q.cupon?.valido && !promo) setPromo(q.cupon.promocion_id);
      })
      .catch((e) => vivo && setErrorCot(e.message));
    return () => { vivo = false; };
  }, [d.tipo, firma, promo, cupon]); // eslint-disable-line

  const faltan = () => {
    if (d.tipo === 'delivery' && !d.direccion.trim()) return 'Escribe la dirección de entrega';
    if (d.telefono.length !== 9) return 'Escribe tu celular de 9 dígitos para que podamos llamarte';
    return '';
  };

  const confirmar = async () => {
    const f = faltan();
    if (f) { setAviso(f); return; }
    setAviso('');
    const r = await ejecutar(() => api.post('/pedidos', { ...d, items: carrito.paraApi(), promocion_id: promo || undefined, codigo_promo: cupon || undefined }), '¡Pedido recibido! Ya está en cocina 👨‍🍳');
    if (r) { carrito.vaciar(); onHecho(r); }
  };

  return (
    <Modal titulo="Confirmar pedido" onCerrar={onCerrar}
      pie={<Boton variante="exito" grande bloque cargando={ocupado} disabled={!carrito.items.length || !cot} onClick={confirmar}>
        {cot ? `Confirmar · ${soles(cot.total)}` : 'Calculando…'}
      </Boton>}>
      <ListaCarrito carrito={carrito} />
      <div className="opciones mt">
        {config.delivery_activo === '1' && <button className={`opcion ${d.tipo === 'delivery' ? 'activa' : ''}`} onClick={() => setD({ ...d, tipo: 'delivery' })}>🛵 Delivery (+{soles(config.costo_envio)})</button>}
        <button className={`opcion ${d.tipo === 'recojo' ? 'activa' : ''}`} onClick={() => setD({ ...d, tipo: 'recojo' })}>🛍️ Recojo en local</button>
      </div>
      <div className="mt">
        {d.tipo === 'delivery' && <>
          <Campo label="Dirección de entrega" value={d.direccion} onChange={set('direccion')} placeholder="Calle, número, distrito" autoComplete="street-address" />
          <Campo label="Referencia (opcional)" value={d.referencia} onChange={set('referencia')} placeholder="Ej: frente al parque, puerta roja" />
        </>}
        <Campo label="Celular de contacto (9 dígitos)" inputMode="numeric" value={d.telefono} onChange={set('telefono')} autoComplete="tel" />
        <Campo label="Nota para el pedido (opcional)" value={d.notas} onChange={set('notas')} placeholder="Ej: tocar el timbre 2 veces" />
      </div>
      <div className="tarjeta">
        <h4>¿Cómo pagarás al recibir?</h4>
        <div className="opciones">
          {PAGOS.map(([v, t]) => <button key={v} className={`opcion ${d.metodo_pago === v ? 'activa' : ''}`} onClick={() => setD({ ...d, metodo_pago: v })}>{t}</button>)}
        </div>
      </div>
      {cot?.promociones?.length > 0 && (
        <div className="tarjeta">
          <h4>🏷️ Usa una promoción</h4>
          <div className="opciones">
            <button className={`opcion ${!promo ? 'activa' : ''}`} onClick={() => setPromo(null)}>Ninguna</button>
            {cot.promociones.map((x) => <button key={x.id} className={`opcion ${promo === x.id ? 'activa' : ''}`} onClick={() => setPromo(x.id)}>{x.nombre}</button>)}
          </div>
        </div>
      )}
      <Campo label="¿Tienes un cupón? (opcional)">
        <div className="fila" style={{ flexWrap: 'nowrap' }}>
          <input className="input" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="Ej: BIENVENIDO" />
          <Boton variante="secundario" disabled={!codigo.trim()} onClick={() => setCupon(codigo.trim())}>Aplicar</Boton>
        </div>
      </Campo>
      {cot?.cupon && <p className={`negrita ${cot.cupon.valido ? 'txt-verde' : 'txt-rojo'}`} role="status">{cot.cupon.valido ? `✅ ${cot.cupon.mensaje || 'Cupón aplicado'}` : `❌ ${cot.cupon.mensaje}`}</p>}
      {errorCot && <p className="txt-rojo negrita" role="alert">{errorCot}</p>}
      {cot && (
        <div className="mt">
          <div className="fila-entre"><span>Productos</span><span>{soles(cot.subtotal)}</span></div>
          {cot.costo_envio > 0 && <div className="fila-entre"><span>Envío</span><span>{soles(cot.costo_envio)}</span></div>}
          {cot.descuento > 0 && <div className="fila-entre txt-verde negrita"><span>Descuento</span><span>− {soles(cot.descuento)}</span></div>}
          <div className="ticket-total"><span>Total</span><span>{soles(cot.total)}</span></div>
          <p className="txt-gris txt-chico">Pagas al recibir. Con este pedido ganas <b>{cot.puntos} puntos</b> ⭐</p>
        </div>
      )}
      {aviso && <p className="txt-rojo negrita centro" role="alert">{aviso}</p>}
    </Modal>
  );
}

function Pedir({ onPedido }) {
  const carrito = useCarrito('ccali_carrito_cliente');
  const [checkout, setCheckout] = useState(false);
  return (
    <>
      <h2>¿Qué se te antoja hoy?</h2>
      <SelectorCarta carrito={carrito} onAgregar={carrito.agregar} />
      <div style={{ height: 90 }} />
      {carrito.unidades > 0 && (
        <div className="barra-carrito">
          <div><div className="txt-chico">{carrito.unidades} producto(s)</div><b>{soles(carrito.total)}</b></div>
          <Boton grande onClick={() => setCheckout(true)}>Ver pedido →</Boton>
        </div>
      )}
      {checkout && <Checkout carrito={carrito} onCerrar={() => setCheckout(false)} onHecho={() => { setCheckout(false); onPedido(); }} />}
    </>
  );
}

/* ---------------------------- Mis pedidos ---------------------------- */

function MisPedidos({ datos, recargar }) {
  const [calificar, setCalificar] = useState(null);
  const [ejecutar] = useAccion();
  const confirmar = useConfirmar();
  if (!datos) return <Cargando />;
  if (!datos.length) return <Vacio texto="Aún no tienes pedidos. ¡Anímate a pedir!" />;
  return (
    <div className="lista">
      <h2>Mis pedidos</h2>
      {datos.map((p) => (
        <div key={p.id} className="tarjeta">
          <div className="fila-entre"><h4 style={{ margin: 0 }}><TituloPedido p={p} /></h4><span className="txt-gris txt-chico">{fechaCorta(p.creado)} {hora(p.creado)}</span></div>
          <Seguimiento p={p} />
          {p.estado === 'en_camino' && <p className="negrita txt-rojo">🛵 {p.repartidor_nombre || 'Tu repartidor'} va en camino</p>}
          {p.estado === 'pendiente' && <p className="txt-gris txt-chico">Puedes cancelarlo mientras cocina no empiece a prepararlo.</p>}
          {p.estado === 'listo' && p.tipo === 'recojo' && <p className="negrita txt-verde">¡Tu pedido está listo para recoger!</p>}
          <details>
            <summary className="negrita" style={{ cursor: 'pointer' }}>{TIPO[p.tipo]} · {soles(p.total)}</summary>
            <ItemsPedido items={p.items} />
            <Totales p={p} />
          </details>
          <div className="fila mt">
            {p.estado === 'pendiente' && <Boton variante="peligro" onClick={async () => {
              if (await confirmar('¿Seguro que quieres cancelar tu pedido?', { ok: 'Cancelar pedido', peligro: true })) ejecutar(() => api.post(`/pedidos/${p.id}/cancelar`), 'Pedido cancelado').then(recargar);
            }}>Cancelar</Boton>}
            {p.estado === 'cerrado' && !p.encuestado && <Boton variante="secundario" onClick={() => setCalificar(p)}>⭐ Calificar</Boton>}
            {p.puntos_ganados > 0 && <Etiqueta color="verde">+{p.puntos_ganados} puntos</Etiqueta>}
          </div>
        </div>
      ))}
      {calificar && <Modal titulo={`Califica tu pedido #${calificar.codigo}`} onCerrar={() => setCalificar(null)}>
        <FormEncuesta codigo={calificar.codigo} onListo={() => { setCalificar(null); recargar(); }} />
      </Modal>}
    </div>
  );
}

/* ------------------------------ Reservas ------------------------------ */

function NuevaReserva({ onCerrar, onHecho }) {
  const { usuario } = useSesion();
  const carrito = useCarrito('ccali_carrito_reserva');
  const [d, setD] = useState({ fecha: hoyISO(), hora: '19:00', personas: 2, tipo: 'mesa', notas: '', telefono: usuario.telefono || '' });
  const [paso, setPaso] = useState(1);
  const [ejecutar, ocupado] = useAccion();
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });
  const enviar = async () => {
    const r = await ejecutar(() => api.post('/reservas', { ...d, items: carrito.paraApi() }), 'Reserva enviada. Te confirmaremos pronto 📅');
    if (r) { carrito.vaciar(); onHecho(); }
  };
  return (
    <Modal titulo="Nueva reserva" onCerrar={onCerrar} ancho="760px"
      pie={paso === 1 && d.tipo === 'platos'
        ? <Boton grande bloque onClick={() => setPaso(2)}>Elegir platos →</Boton>
        : <>
          {paso === 2 && <Boton variante="suave" onClick={() => setPaso(1)}>← Datos</Boton>}
          <Boton variante="exito" grande cargando={ocupado} disabled={d.tipo === 'platos' && !carrito.items.length} onClick={enviar}>Enviar reserva</Boton>
        </>}>
      {paso === 1 ? (
        <>
          <div className="opciones mb">
            <button className={`opcion ${d.tipo === 'mesa' ? 'activa' : ''}`} onClick={() => setD({ ...d, tipo: 'mesa' })}>🍽️ Reservar mesa</button>
            <button className={`opcion ${d.tipo === 'platos' ? 'activa' : ''}`} onClick={() => setD({ ...d, tipo: 'platos' })}>🍗 Reservar platos para un día</button>
          </div>
          {d.tipo === 'platos' && <p className="txt-gris">Ideal para cumpleaños o pedidos grandes: elige los platos y la fecha, y cocina los tendrá listos.</p>}
          <div className="grid2">
            <Campo label="Fecha" type="date" min={hoyISO()} value={d.fecha} onChange={set('fecha')} />
            <Campo label="Hora" type="time" min="12:00" max="22:00" value={d.hora} onChange={set('hora')} />
          </div>
          <div className="fila-entre mb"><span className="campo-label">Personas</span><Cantidad valor={Number(d.personas)} onCambio={(n) => setD({ ...d, personas: n })} max={60} /></div>
          <Campo label="Celular de contacto" value={d.telefono} onChange={set('telefono')} />
          <Campo label="Comentarios (opcional)" value={d.notas} onChange={set('notas')} placeholder="Ej: es un cumpleaños, traeremos torta" />
          {d.tipo === 'mesa' && <p className="txt-chico txt-gris">Si quieres, también puedes dejar platos reservados: elige “Reservar platos”.</p>}
        </>
      ) : (
        <>
          <SelectorCarta carrito={carrito} onAgregar={carrito.agregar} compacto />
          <div className="tarjeta mt"><h4>Platos reservados para el {fechaCorta(d.fecha)} a las {d.hora}</h4><ListaCarrito carrito={carrito} /></div>
        </>
      )}
    </Modal>
  );
}

function Reservas() {
  const { datos, recargar } = useDatos('/reservas/mias');
  const [nueva, setNueva] = useState(false);
  const [ejecutar] = useAccion();
  const confirmar = useConfirmar();
  useTiempoReal({ reserva: recargar }, recargar, 60);
  const color = { pendiente: 'amarillo', confirmada: 'verde', cancelada: 'rojo', completada: 'gris' };
  const texto = { pendiente: '⏳ Esperando confirmación', confirmada: '✅ Confirmada', cancelada: '❌ Cancelada', completada: '🍽️ Atendida' };
  return (
    <div className="lista">
      <div className="fila-entre"><h2 style={{ margin: 0 }}>Mis reservas</h2><Boton onClick={() => setNueva(true)}>➕ Reservar</Boton></div>
      {!datos ? <Cargando /> : !datos.length ? <Vacio texto="No tienes reservas." /> : datos.map((r) => (
        <div key={r.id} className="tarjeta">
          <div className="fila-entre"><h4 style={{ margin: 0 }}>📅 {fechaCorta(r.fecha)} · {r.hora}</h4><Etiqueta color={color[r.estado]}>{texto[r.estado] || r.estado}</Etiqueta></div>
          <div>{r.personas} personas{r.mesa_numero ? ` · Mesa ${r.mesa_numero}` : ''}</div>
          {r.items.length > 0 && <div className="txt-chico mt" style={{ marginTop: 6 }}>{r.items.map((i) => `${i.cantidad}× ${i.nombre}`).join(', ')} · {soles(r.total_items)}</div>}
          {r.notas && <div className="txt-gris txt-chico">{r.notas}</div>}
          {['pendiente', 'confirmada'].includes(r.estado) && r.fecha >= hoyISO() && (
            <Boton variante="peligro" className="btn-mini mt" onClick={async () => {
              if (await confirmar('¿Cancelar esta reserva?', { ok: 'Cancelar reserva', peligro: true })) ejecutar(() => api.post(`/reservas/${r.id}/cancelar`), 'Reserva cancelada').then(recargar);
            }}>Cancelar</Boton>
          )}
        </div>
      ))}
      {nueva && <NuevaReserva onCerrar={() => setNueva(false)} onHecho={() => { setNueva(false); recargar(); }} />}
    </div>
  );
}

/* ------------------------------- Puntos ------------------------------- */

function Puntos() {
  const { actualizar } = useSesion();
  const pts = useDatos('/mis-puntos');
  const recs = useDatos('/recompensas');
  const canjes = useDatos('/canjes');
  const { datos: promos } = useDatos('/publico/promociones');
  const [ejecutar, ocupado] = useAccion();
  const confirmar = useConfirmar();
  const recargar = () => { pts.recargar(); canjes.recargar(); };
  useTiempoReal({ puntos: recargar, canje: recargar }, recargar, 60);
  useEffect(() => { if (pts.datos) actualizar({ puntos: pts.datos.puntos }); }, [pts.datos]); // eslint-disable-line
  if (!pts.datos || !recs.datos) return <Cargando />;
  const mis = pts.datos.puntos;
  const siguiente = recs.datos.find((r) => r.puntos > mis);
  const canjear = async (r) => {
    if (!(await confirmar(`¿Canjear ${r.puntos} puntos por "${r.nombre}"?`, { ok: 'Canjear' }))) return;
    const res = await ejecutar(() => api.post('/canjes', { recompensa_id: r.id }));
    if (res) { sonar('listo'); recargar(); }
  };
  return (
    <div className="col">
      <div className="tarjeta centro">
        <img src={mascotaSaludo} alt="" style={{ height: 100 }} />
        <div className="txt-gris negrita">Tienes</div>
        <div className="puntos-grande">{mis}</div>
        <div className="negrita">puntos</div>
        {siguiente && <div className="mt"><Progreso valor={mis} max={siguiente.puntos} /><p className="txt-chico txt-gris">Te faltan {siguiente.puntos - mis} para “{siguiente.nombre}”</p></div>}
      </div>
      {canjes.datos?.filter((c) => c.estado === 'pendiente').map((c) => (
        <div key={c.id} className="promo-tarjeta centro">
          <h4>🎁 {c.recompensa}</h4>
          <p>Muestra este código en caja:</p>
          <div style={{ fontFamily: 'var(--titulo)', fontSize: '3rem', letterSpacing: 4 }}>{c.codigo}</div>
        </div>
      ))}
      <h3>Premios</h3>
      <div className="grid2">
        {recs.datos.map((r) => (
          <div key={r.id} className="tarjeta fila-entre">
            <div><b>{r.nombre}</b><div className="txt-gris txt-chico">{r.descripcion}</div><Etiqueta color="amarillo">⭐ {r.puntos} pts</Etiqueta></div>
            <Boton disabled={mis < r.puntos} cargando={ocupado} onClick={() => canjear(r)}>Canjear</Boton>
          </div>
        ))}
      </div>
      {promos?.length > 0 && <><h3>Promociones vigentes</h3><div className="grid2">{promos.map((p) => <PromoTarjeta key={p.id} p={p} />)}</div></>}
      <details className="tarjeta">
        <summary className="negrita" style={{ cursor: 'pointer' }}>Historial de puntos</summary>
        {pts.datos.historial.map((h) => (
          <div key={h.id} className="fila-entre ticket-linea"><span>{h.motivo}<div className="txt-chico txt-gris">{fechaCorta(h.fecha)}</div></span><b className={h.puntos > 0 ? 'txt-verde' : 'txt-rojo'}>{h.puntos > 0 ? '+' : ''}{h.puntos}</b></div>
        ))}
      </details>
    </div>
  );
}

/* ------------------------------- Perfil ------------------------------- */

function Perfil() {
  const { usuario, actualizar, salir } = useSesion();
  const confirmar = useConfirmar();
  const nav = useNavigate();
  const [d, setD] = useState({ nombre: usuario.nombre, telefono: usuario.telefono || '', direccion: usuario.direccion || '', password: '' });
  const [ejecutar, ocupado] = useAccion();
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });
  return (
    <div className="tarjeta">
      <h2>Mi perfil</h2>
      <Campo label="Nombre" value={d.nombre} onChange={set('nombre')} />
      <Campo label="Celular" value={d.telefono} onChange={set('telefono')} />
      <Campo label="Dirección para delivery" value={d.direccion} onChange={set('direccion')} />
      <Campo label="Nueva contraseña (déjalo vacío para no cambiar)" type="password" value={d.password} onChange={set('password')} />
      <Boton bloque cargando={ocupado} onClick={() => ejecutar(() => api.put('/auth/yo', d), 'Datos guardados').then((u) => u && actualizar(u))}>Guardar</Boton>
      <Boton variante="peligro" bloque className="mt" onClick={async () => { if (await confirmar('¿Cerrar tu sesión?', { ok: 'Cerrar sesión' })) { salir(); nav('/'); } }}>Cerrar sesión</Boton>
    </div>
  );
}

/* ------------------------------ Principal ------------------------------ */

export default function Cliente() {
  const loc = useLocation();
  const nav = useNavigate();
  const avisar = useAviso();
  const tab = loc.pathname.split('/')[2] || 'pedir';
  const pedidos = useDatos('/pedidos/mios');
  useTiempoReal({
    pedido: (p) => {
      pedidos.recargar();
      if (p.estado === 'listo' && p.tipo === 'recojo') { sonar('listo'); avisar('¡Tu pedido está listo para recoger!', 'info', 8000); }
      if (p.estado === 'cancelado') { sonar('aviso'); avisar(`Tu pedido #${p.codigo} fue cancelado`, 'error', 8000); }
      if (p.estado === 'en_camino') { sonar('listo'); avisar('🛵 ¡Tu pedido va en camino!', 'info', 8000); }
    },
  }, pedidos.recargar, 45);
  const activos = (pedidos.datos || []).filter((p) => !['cerrado', 'cancelado'].includes(p.estado)).length;
  const tabs = [['pedir', '🍔', 'Pedir'], ['pedidos', '🧾', 'Pedidos', activos || null], ['reservas', '📅', 'Reservas'], ['puntos', '⭐', 'Puntos'], ['perfil', '👤', 'Perfil']];
  return (
    <LayoutPersonal tabs={tabs} tab={tab} onTab={(t) => nav(t === 'pedir' ? '/cuenta' : `/cuenta/${t}`)}>
      {tab === 'pedir' && <Pedir onPedido={() => { pedidos.recargar(); nav('/cuenta/pedidos'); }} />}
      {tab === 'pedidos' && <MisPedidos datos={pedidos.datos} recargar={pedidos.recargar} />}
      {tab === 'reservas' && <Reservas />}
      {tab === 'puntos' && <Puntos />}
      {tab === 'perfil' && <Perfil />}
    </LayoutPersonal>
  );
}
