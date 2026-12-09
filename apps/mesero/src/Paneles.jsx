// Ventanas y pestañas del mesero: detalle de mesa, para llevar y canjes
import { useState } from 'react';
import { api, hora, minutosDesde, fechaCorta } from '@ccali/shared/api.js';
import { useDatos, useTiempoReal } from '@ccali/shared/sesion.jsx';
import { Boton, Modal, Campo, Cargando, Vacio, Etiqueta, EtiquetaEstado, ErrorCarga, useAccion, useConfirmar } from '@ccali/shared/ui.jsx';
import { ItemsPedido, Totales, CobrarModal } from '@ccali/shared/componentes/Pedido.jsx';

/** El mesero puede anular lo que cocina no empezó, y las bebidas (no pasan por cocina) */
const puedeAnular = (i) => i.estado === 'pendiente' || (i.estado === 'listo' && !i.va_a_cocina);
/** Se puede cancelar todo el pedido si cocina no empezó ningún plato */
const sinEmpezar = (p) => p.items.every((i) => ['pendiente', 'anulado'].includes(i.estado) || i.es_regalo || !i.va_a_cocina);
const enCocina = (p) => ['pendiente', 'preparando'].includes(p.estado);

export function DetalleMesa({ mesa, pedido, onAgregar, onCerrar, recargar }) {
  const [cobrar, setCobrar] = useState(false);
  const [ejecutar, ocupado] = useAccion();
  const confirmar = useConfirmar();
  const anular = async (it) => {
    if (await confirmar(`¿Anular ${it.cantidad}× ${it.nombre}? Se quita de la cuenta.`, { ok: 'Anular', peligro: true }))
      ejecutar(() => api.del(`/pedidos/${pedido.id}/items/${it.id}`), 'Producto anulado').then(recargar);
  };
  const cancelar = async () => {
    if (await confirmar(`¿Cancelar todo el pedido de la mesa ${mesa.numero}? No se puede deshacer.`, { ok: 'Cancelar pedido', peligro: true }))
      ejecutar(() => api.post(`/pedidos/${pedido.id}/cancelar`, { motivo: 'Cliente se retiró' }), 'Pedido cancelado').then(() => { recargar(); onCerrar(); });
  };
  if (cobrar) return <CobrarModal pedido={pedido} onCerrar={() => { setCobrar(false); recargar(); onCerrar(); }} onCobrado={recargar} />;
  const cocinando = enCocina(pedido);
  return (
    <Modal titulo={`Mesa ${mesa.numero}`} onCerrar={onCerrar}
      pie={<>
        {pedido.estado === 'listo' && <Boton variante="azul" cargando={ocupado} onClick={() => ejecutar(() => api.patch(`/pedidos/${pedido.id}/servido`), 'Marcado como servido').then(recargar)}>🍽️ Servido</Boton>}
        <Boton variante="secundario" onClick={onAgregar}>➕ Agregar</Boton>
        <Boton variante="exito" disabled={cocinando} onClick={() => setCobrar(true)}>💰 Cobrar</Boton>
      </>}>
      <div className="fila-entre mb">
        <EtiquetaEstado estado={pedido.estado} />
        <span className="txt-gris txt-chico">Abierta {hora(pedido.creado)} · {minutosDesde(pedido.creado)} min</span>
      </div>
      <ItemsPedido items={pedido.items} onAnular={anular} puedeAnular={puedeAnular} />
      <Totales p={pedido} />
      {cocinando && <p className="txt-chico txt-gris mt">💡 Podrás cobrar cuando cocina termine todos los platos.</p>}
      {sinEmpezar(pedido)
        ? <Boton variante="peligro" bloque className="mt" onClick={cancelar}>Cancelar pedido</Boton>
        : <p className="txt-chico txt-gris mt">Cocina ya empezó: para anular un plato que se está preparando o cancelar el pedido, pídelo al administrador.</p>}
    </Modal>
  );
}

export function NuevoParaLlevar({ onCrear, onCerrar }) {
  const [d, setD] = useState({ tipo: 'recojo', cliente_nombre: '', cliente_telefono: '', direccion: '', referencia: '' });
  const set = (k) => (e) => setD({ ...d, [k]: k === 'cliente_telefono' ? e.target.value.replace(/\D/g, '').slice(0, 9) : e.target.value });
  const falta = !d.cliente_nombre.trim() ? 'Escribe el nombre del cliente'
    : d.tipo === 'delivery' && d.cliente_telefono.length !== 9 ? 'Escribe el celular de 9 dígitos (el repartidor lo llamará)'
      : d.tipo === 'delivery' && !d.direccion.trim() ? 'Escribe la dirección de entrega' : null;
  return (
    <Modal titulo="Para llevar o por teléfono" onCerrar={onCerrar}
      pie={<Boton grande bloque disabled={!!falta} onClick={() => onCrear(d)}>{falta || 'Elegir productos →'}</Boton>}>
      <div className="opciones mb">
        <button className={`opcion ${d.tipo === 'recojo' ? 'activa' : ''}`} onClick={() => setD({ ...d, tipo: 'recojo' })}>🛍️ Recoge en el local</button>
        <button className={`opcion ${d.tipo === 'delivery' ? 'activa' : ''}`} onClick={() => setD({ ...d, tipo: 'delivery' })}>🛵 Delivery</button>
      </div>
      <Campo label="Nombre del cliente" value={d.cliente_nombre} onChange={set('cliente_nombre')} />
      <Campo label={d.tipo === 'delivery' ? 'Celular' : 'Celular (opcional)'} inputMode="numeric" placeholder="9 dígitos" value={d.cliente_telefono} onChange={set('cliente_telefono')} />
      {d.tipo === 'delivery' && <>
        <Campo label="Dirección" value={d.direccion} onChange={set('direccion')} />
        <Campo label="Referencia (opcional)" placeholder="Ej: frente al parque" value={d.referencia} onChange={set('referencia')} />
      </>}
    </Modal>
  );
}

const ESTADO_CANJE = { pendiente: ['amarillo', 'Por entregar'], entregado: ['verde', 'Entregado'], anulado: ['gris', 'Anulado'] };

function TarjetaCanje({ c, onEntregar, ocupado }) {
  const [color, txt] = ESTADO_CANJE[c.estado] || ['gris', c.estado];
  return (
    <div className="tarjeta">
      <div className="fila-entre">
        <b style={{ fontSize: '1.3rem', letterSpacing: 2 }}>{c.codigo}</b>
        <Etiqueta color={color}>{txt}</Etiqueta>
      </div>
      <div className="negrita mt" style={{ marginTop: 6 }}>🎁 {c.recompensa}</div>
      <div className="txt-gris txt-chico">{c.cliente}{c.telefono ? ` · ${c.telefono}` : ''} · {fechaCorta(c.creado)} {hora(c.creado)} · {c.puntos} pts</div>
      {c.estado === 'pendiente' && <Boton variante="exito" bloque className="mt" cargando={ocupado} onClick={() => onEntregar(c)}>✔ Entregar premio</Boton>}
    </div>
  );
}

/** Buscar un código de premio y marcarlo como entregado */
export function Canjes() {
  const [codigo, setCodigo] = useState('');
  const [encontrado, setEncontrado] = useState(undefined);
  const pendientes = useDatos('/canjes');
  const [ejecutar, ocupado] = useAccion();
  const confirmar = useConfirmar();
  useTiempoReal({ canje: pendientes.recargar }, pendientes.recargar, 60);

  const buscar = async (e) => {
    e.preventDefault();
    const r = await ejecutar(() => api.get(`/canjes?codigo=${encodeURIComponent(codigo.trim())}`));
    if (r) setEncontrado(r[0] || null);
  };
  const entregar = async (c) => {
    if (!(await confirmar(`¿Entregar "${c.recompensa}" a ${c.cliente}? No se puede deshacer.`, { ok: 'Entregar premio' }))) return;
    const r = await ejecutar(() => api.patch(`/canjes/${c.id}`, { estado: 'entregado' }), '🎁 Premio entregado');
    if (r) { setEncontrado((x) => (x?.id === c.id ? { ...x, estado: 'entregado' } : x)); pendientes.recargar(); }
  };
  const lista = (pendientes.datos || []).filter((c) => c.estado === 'pendiente');

  return (
    <div className="lista">
      <h2>Canjes de premios</h2>
      <form className="tarjeta" onSubmit={buscar}>
        <Campo label="Código que muestra el cliente" placeholder="Ej: AB12CD" autoCapitalize="characters" maxLength={6}
          value={codigo} onChange={(e) => { setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setEncontrado(undefined); }} />
        <Boton grande bloque type="submit" cargando={ocupado} disabled={codigo.length < 6}>{codigo.length < 6 ? 'Escribe los 6 caracteres' : '🔎 Buscar'}</Boton>
      </form>
      {encontrado === null && <div className="tarjeta tarjeta-borde">No hay ningún canje con el código <b>{codigo}</b>. Revisa que esté bien escrito.</div>}
      {encontrado && <TarjetaCanje c={encontrado} onEntregar={entregar} ocupado={ocupado} />}
      <h3 className="mt">Por entregar</h3>
      {!pendientes.datos && pendientes.error ? <ErrorCarga error={pendientes.error} onReintentar={pendientes.recargar} />
        : !pendientes.datos ? <Cargando />
          : !lista.length ? <Vacio texto="No hay premios por entregar." />
            : lista.map((c) => <TarjetaCanje key={c.id} c={c} onEntregar={entregar} ocupado={ocupado} />)}
    </div>
  );
}
