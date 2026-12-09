// Pedidos y caja, mesas con QR, reservas
import { useState } from 'react';
import { api, soles, hora, fechaCorta, hoyISO, sumarDias, TIPO, ESTADO, METODOS } from '@ccali/shared/api.js';
import { useDatos, useTiempoReal } from '@ccali/shared/sesion.jsx';
import { Boton, Modal, Cargando, Vacio, Tabs, EtiquetaEstado, Etiqueta, useAccion, useConfirmar, QR, Stat } from '@ccali/shared/ui.jsx';
import { ItemsPedido, Totales, CobrarModal, TarjetaPedido, TituloPedido } from '@ccali/shared/componentes/Pedido.jsx';
import { Cab, RangoFechas, useRango, FormModal, exportarCSV } from './comun.jsx';

/* =============================== Pedidos =============================== */

function DetalleAdmin({ p, onCerrar, recargar }) {
  const { datos: reps } = useDatos('/repartidores');
  const [cobrar, setCobrar] = useState(false);
  const [ejecutar, ocupado] = useAccion();
  const confirmar = useConfirmar();
  const abierto = !['cerrado', 'cancelado'].includes(p.estado);
  if (cobrar) return <CobrarModal pedido={p} permitirForzar onCerrar={() => { setCobrar(false); recargar(); onCerrar(); }} onCobrado={recargar} />;
  return (
    <Modal titulo={<TituloPedido p={p} />} onCerrar={onCerrar}
      pie={abierto && <>
        <Boton variante="peligro" onClick={async () => {
          if (await confirmar('¿Cancelar este pedido? Esta acción no se puede deshacer.', { ok: 'Cancelar pedido', peligro: true }))
            ejecutar(() => api.post(`/pedidos/${p.id}/cancelar`, { motivo: 'Cancelado por administración' }), 'Pedido cancelado').then(() => { recargar(); onCerrar(); });
        }}>Cancelar</Boton>
        {p.estado === 'listo' && p.tipo === 'mesa' && <Boton variante="azul" cargando={ocupado} onClick={() => ejecutar(() => api.patch(`/pedidos/${p.id}/servido`), 'Servido').then(recargar)}>Servido</Boton>}
        <Boton variante="exito" onClick={() => setCobrar(true)}>💰 Cobrar</Boton>
      </>}>
      <div className="fila-entre mb">
        <EtiquetaEstado estado={p.estado} />
        <span className="txt-gris txt-chico">{fechaCorta(p.creado)} {hora(p.creado)}{p.mesero_nombre ? ` · ${p.mesero_nombre}` : ''}</span>
      </div>
      {p.tipo !== 'mesa' && (
        <div className="tarjeta mb">
          <div><b>{p.cliente_nombre}</b> {p.cliente_telefono && <a href={`tel:${p.cliente_telefono}`}>{p.cliente_telefono}</a>}</div>
          {p.direccion && <div>📍 {p.direccion} {p.referencia && <span className="txt-gris">({p.referencia})</span>}</div>}
          {p.tipo === 'delivery' && abierto && (
            <div className="fila mt">
              <span className="negrita">Repartidor:</span>
              <select className="input" style={{ maxWidth: 220 }} value={p.repartidor_id || ''} onChange={(e) => ejecutar(() => api.patch(`/pedidos/${p.id}/repartidor`, { repartidor_id: Number(e.target.value) || null }), 'Repartidor asignado').then(recargar)}>
                <option value="">— Sin asignar —</option>
                {reps?.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
      {p.notas && <p className="ticket-nota">📌 {p.notas}</p>}
      <ItemsPedido items={p.items} onAnular={abierto ? async (it) => {
        if (await confirmar(`¿Anular ${it.cantidad}× ${it.nombre}?`, { ok: 'Anular', peligro: true }))
          ejecutar(() => api.del(`/pedidos/${p.id}/items/${it.id}`), 'Anulado').then(recargar);
      } : null} />
      <Totales p={p} />
      {p.metodo_pago && <p className="mt">Pagado con <b>{METODOS.find((m) => m[0] === p.metodo_pago)?.[1]}</b> a las {hora(p.cerrado_en)}{p.puntos_ganados ? ` · +${p.puntos_ganados} puntos` : ''}</p>}
    </Modal>
  );
}

export function Pedidos() {
  const [tab, setTab] = useState('curso');
  const [rango, setRango] = useRango(0);
  const [filtro, setFiltro] = useState({ tipo: '', estado: '' });
  const [sel, setSel] = useState(null);
  const activos = useDatos('/pedidos/activos');
  const q = `desde=${rango.desde}&hasta=${rango.hasta}${filtro.tipo ? `&tipo=${filtro.tipo}` : ''}${filtro.estado ? `&estado=${filtro.estado}` : ''}`;
  const hist = useDatos(tab === 'historial' ? `/pedidos?${q}` : null, [q, tab]);
  const recargar = () => { activos.recargar(); if (tab === 'historial') hist.recargar(); };
  useTiempoReal({ pedido: recargar, pedido_nuevo: recargar }, recargar, 30);
  const actual = sel && ([...(activos.datos || []), ...(hist.datos || [])].find((x) => x.id === sel.id) || sel);
  const cerrados = (hist.datos || []).filter((p) => p.estado === 'cerrado');

  return (
    <>
      <Cab titulo="Pedidos y caja">
        <a className="btn btn-primario" href="/mesero/" target="_blank" rel="noreferrer">➕ Tomar pedido</a>
      </Cab>
      <Tabs valor={tab} onCambio={setTab} opciones={[['curso', 'En curso', activos.datos?.length || null], ['historial', 'Historial']]} />
      {tab === 'curso' && (!activos.datos ? <Cargando /> : !activos.datos.length ? <Vacio texto="No hay pedidos en curso." /> : (
        <div className="grid2">
          {activos.datos.map((p) => (
            <TarjetaPedido key={p.id} p={p} onClick={() => setSel(p)}>
              <Boton className="btn-mini" variante="exito" onClick={() => setSel(p)}>Ver / cobrar</Boton>
            </TarjetaPedido>
          ))}
        </div>
      ))}
      {tab === 'historial' && (
        <>
          <RangoFechas desde={rango.desde} hasta={rango.hasta} onCambio={setRango}>
            <select className="input" style={{ width: 'auto' }} value={filtro.tipo} onChange={(e) => setFiltro({ ...filtro, tipo: e.target.value })}>
              <option value="">Todos los tipos</option>{Object.entries(TIPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select className="input" style={{ width: 'auto' }} value={filtro.estado} onChange={(e) => setFiltro({ ...filtro, estado: e.target.value })}>
              <option value="">Todos los estados</option>{Object.entries(ESTADO).map(([k, v]) => <option key={k} value={k}>{v.txt}</option>)}
            </select>
            <Boton variante="suave" onClick={() => exportarCSV(`pedidos_${rango.desde}_${rango.hasta}`, hist.datos || [], [
              ['codigo', 'Código'], ['creado', 'Fecha'], [(p) => TIPO[p.tipo], 'Tipo'], ['mesa_numero', 'Mesa'], [(p) => ESTADO[p.estado]?.txt, 'Estado'],
              ['cliente_nombre', 'Cliente'], ['mesero_nombre', 'Mesero'], ['subtotal', 'Subtotal'], ['descuento', 'Descuento'], ['total', 'Total'], ['metodo_pago', 'Pago'], ['promocion_nombre', 'Promoción'],
            ])}>⬇️ Excel (CSV)</Boton>
          </RangoFechas>
          <div className="stats">
            <Stat titulo="Pedidos cobrados" valor={cerrados.length} />
            <Stat titulo="Total cobrado" valor={soles(cerrados.reduce((s, p) => s + p.total, 0))} color="verde" />
            {METODOS.map(([m, t]) => {
              const s = cerrados.filter((p) => p.metodo_pago === m).reduce((a, p) => a + p.total, 0);
              return s ? <Stat key={m} titulo={t} valor={soles(s)} color="oscuro" /> : null;
            })}
          </div>
          {!hist.datos ? <Cargando /> : (
            <div className="tabla-cont">
              <table className="tabla">
                <thead><tr><th>Código</th><th>Hora</th><th>Tipo</th><th>Cliente / Mesa</th><th>Estado</th><th>Pago</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {hist.datos.map((p) => (
                    <tr key={p.id} onClick={() => setSel(p)} style={{ cursor: 'pointer' }}>
                      <td><b>{p.codigo}</b></td><td>{fechaCorta(p.creado)} {hora(p.creado)}</td><td>{TIPO[p.tipo]}</td>
                      <td>{p.tipo === 'mesa' ? `Mesa ${p.mesa_numero}` : p.cliente_nombre}</td>
                      <td><EtiquetaEstado estado={p.estado} /></td><td>{p.metodo_pago || '—'}</td><td className="num">{soles(p.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!hist.datos.length && <Vacio texto="Sin pedidos en este rango." />}
            </div>
          )}
        </>
      )}
      {actual && <DetalleAdmin p={actual} recargar={recargar} onCerrar={() => setSel(null)} />}
    </>
  );
}

/* ================================ Mesas ================================ */

export function Mesas() {
  const { datos, recargar } = useDatos('/mesas');
  const [form, setForm] = useState(null);
  const [qr, setQr] = useState(false);
  const campos = [
    { k: 'numero', label: 'Número de mesa', tipo: 'number', req: true },
    { k: 'capacidad', label: 'Capacidad (personas)', tipo: 'number' },
    { k: 'zona', label: 'Zona', ayuda: 'Ej: Salón, Terraza, Segundo piso' },
    { k: 'activa', label: 'Mesa activa', tipo: 'check' },
  ];
  return (
    <>
      <Cab titulo="Mesas y códigos QR" sub="Cada mesa tiene un QR que abre la carta digital y permite llamar al mesero.">
        <Boton variante="secundario" onClick={() => setQr(true)}>🖨️ Imprimir QR</Boton>
        <Boton onClick={() => setForm({ numero: (datos?.length || 0) + 1, capacidad: 4, zona: 'Salón', activa: true })}>➕ Mesa</Boton>
      </Cab>
      {!datos ? <Cargando /> : (
        <div className="tabla-cont">
          <table className="tabla">
            <thead><tr><th>Mesa</th><th>Zona</th><th>Capacidad</th><th>Estado ahora</th><th></th></tr></thead>
            <tbody>{datos.map((m) => (
              <tr key={m.id}>
                <td><b>Mesa {m.numero}</b></td><td>{m.zona}</td><td>{m.capacidad}</td>
                <td>{!m.activa ? <Etiqueta>Inactiva</Etiqueta> : m.pedido ? <><EtiquetaEstado estado={m.pedido.estado} /> {soles(m.pedido.total)}</> : m.reserva ? <Etiqueta color="azul">Reserva {m.reserva.hora}</Etiqueta> : <Etiqueta color="verde">Libre</Etiqueta>}</td>
                <td className="derecha"><Boton variante="suave" className="btn-mini" onClick={() => setForm({ ...m, activa: !!m.activa })}>Editar</Boton></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {form && <FormModal titulo={form.id ? `Mesa ${form.numero}` : 'Nueva mesa'} campos={campos} inicial={form} onCerrar={() => setForm(null)}
        onGuardar={async (d) => { const b = { ...d, numero: Number(d.numero), capacidad: Number(d.capacidad) || 4 }; const r = form.id ? await api.put(`/mesas/${form.id}`, b) : await api.post('/mesas', b); recargar(); return r; }} />}
      {qr && (
        <Modal titulo="Códigos QR de mesas" onCerrar={() => setQr(false)} ancho="900px" pie={<Boton onClick={() => window.print()}>🖨️ Imprimir</Boton>}>
          <div className="grid3">
            {datos.filter((m) => m.activa).map((m) => (
              <div key={m.id} className="tarjeta centro" style={{ breakInside: 'avoid' }}>
                <h3 style={{ margin: 0 }}>Mesa {m.numero}</h3>
                <QR texto={`${location.origin}/carta?mesa=${m.numero}`} tam={160} />
                <div className="txt-chico negrita">Escanea para ver la carta<br />y llamar al mesero</div>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

/* =============================== Reservas =============================== */

export function Reservas() {
  const h = hoyISO();
  const [rango, setRango] = useState({ desde: h, hasta: sumarDias(h, 14) });
  const ruta = `/reservas?desde=${rango.desde}&hasta=${rango.hasta}`;
  const { datos, recargar } = useDatos(ruta, [ruta]);
  const mesas = useDatos('/mesas');
  const [nueva, setNueva] = useState(false);
  const [ejecutar] = useAccion();
  const confirmar = useConfirmar();
  useTiempoReal({ reserva: recargar }, recargar, 60);
  const color = { pendiente: 'amarillo', confirmada: 'verde', cancelada: 'rojo', completada: 'gris' };
  const cambiar = (r, cambios, msg) => ejecutar(() => api.patch(`/reservas/${r.id}`, cambios), msg).then(recargar);

  return (
    <>
      <Cab titulo="Reservas" sub="Reservas de mesa y de platos para un día específico.">
        <Boton onClick={() => setNueva(true)}>➕ Reserva por teléfono</Boton>
      </Cab>
      <RangoFechas desde={rango.desde} hasta={rango.hasta} onCambio={(desde, hasta) => setRango({ desde, hasta })} />
      {!datos ? <Cargando /> : !datos.length ? <Vacio texto="No hay reservas en estas fechas." /> : (
        <div className="grid2">
          {datos.map((r) => (
            <div key={r.id} className="tarjeta tarjeta-borde">
              <div className="fila-entre"><h3 style={{ margin: 0 }}>{fechaCorta(r.fecha)} · {r.hora}</h3><Etiqueta color={color[r.estado]}>{r.estado}</Etiqueta></div>
              <div className="negrita">{r.nombre} · <a href={`tel:${r.telefono}`}>{r.telefono}</a></div>
              <div>{r.personas} personas · {r.tipo === 'platos' ? '🍗 Reserva de platos' : '🍽️ Mesa'}{r.anticipo ? ` · Anticipo ${soles(r.anticipo)}` : ''}</div>
              {r.items.length > 0 && <div className="tarjeta mt" style={{ padding: 10 }}>{r.items.map((i) => <div key={i.id}>{i.cantidad}× {i.nombre}{i.variante ? ` (${i.variante})` : ''}</div>)}<b>{soles(r.total_items)}</b></div>}
              {r.notas && <p className="txt-gris txt-chico mt">📌 {r.notas}</p>}
              {['pendiente', 'confirmada'].includes(r.estado) && (
                <>
                  <div className="fila mt">
                    <span className="negrita">Mesa:</span>
                    <select className="input" style={{ width: 'auto' }} value={r.mesa_id || ''} onChange={(e) => cambiar(r, { mesa_id: Number(e.target.value) || null }, 'Mesa asignada')}>
                      <option value="">—</option>{mesas.datos?.map((m) => <option key={m.id} value={m.id}>Mesa {m.numero} ({m.capacidad})</option>)}
                    </select>
                  </div>
                  <div className="fila mt">
                    {r.estado === 'pendiente' && <Boton className="btn-mini" variante="exito" onClick={() => cambiar(r, { estado: 'confirmada' }, 'Reserva confirmada')}>✔ Confirmar</Boton>}
                    {r.items.length > 0 && !r.pedido_id && <Boton className="btn-mini" onClick={async () => {
                      if (await confirmar('¿Enviar los platos de esta reserva a cocina ahora?', { ok: 'Enviar a cocina' }))
                        ejecutar(() => api.post(`/reservas/${r.id}/convertir`, {}), 'Platos enviados a cocina').then(recargar);
                    }}>👨‍🍳 Enviar a cocina</Boton>}
                    {r.pedido_id && <Etiqueta color="azul">En cocina / pedido creado</Etiqueta>}
                    <Boton className="btn-mini" variante="suave" onClick={() => cambiar(r, { estado: 'completada' }, 'Reserva completada')}>Llegó ✔</Boton>
                    <Boton className="btn-mini" variante="peligro" onClick={async () => { if (await confirmar('¿Cancelar la reserva?', { peligro: true, ok: 'Cancelar reserva' })) cambiar(r, { estado: 'cancelada' }, 'Reserva cancelada'); }}>Cancelar</Boton>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {nueva && <FormModal titulo="Reserva por teléfono" onCerrar={() => setNueva(false)}
        inicial={{ fecha: h, hora: '19:00', personas: 2 }}
        campos={[
          { k: 'nombre', label: 'Nombre', req: true }, { k: 'telefono', label: 'Celular', req: true },
          { k: 'fecha', label: 'Fecha', tipo: 'date' }, { k: 'hora', label: 'Hora', tipo: 'time' },
          { k: 'personas', label: 'Personas', tipo: 'number' },
          { k: 'mesa_id', label: 'Mesa', tipo: 'select', opciones: (mesas.datos || []).map((m) => [m.id, `Mesa ${m.numero} (${m.capacidad} pers.)`]) },
          { k: 'anticipo', label: 'Anticipo recibido (S/)', tipo: 'number' }, { k: 'notas', label: 'Notas', tipo: 'textarea' },
        ]}
        onGuardar={async (d) => { const r = await api.post('/reservas', { ...d, mesa_id: Number(d.mesa_id) || null }); recargar(); return r; }} />}
    </>
  );
}
