// Promociones (y si funcionan), puntos y premios, encuestas
import { useState } from 'react';
import { api, soles, fechaCorta, hora, DIAS } from '@ccali/shared/api.js';
import { useDatos, useTiempoReal } from '@ccali/shared/sesion.jsx';
import { Boton, Cargando, Tabs, Stat, Etiqueta, Vacio, Estrellas, Progreso, useAccion, useConfirmar } from '@ccali/shared/ui.jsx';
import { Cab, FormModal, RangoFechas, useRango, exportarCSV } from './comun.jsx';

/* ============================== Promociones ============================== */

const TIPO_PROMO = { porcentaje: '% Descuento', monto: 'S/ Descuento fijo', regalo: '🎁 Regalo', puntos_extra: '⭐ Puntos extra' };

function describir(p) {
  const v = p.tipo === 'porcentaje' ? `${p.valor}% de descuento` : p.tipo === 'monto' ? `S/ ${p.valor} de descuento` : p.tipo === 'regalo' ? `Regalo: ${p.regalo}` : `Puntos ×${p.valor}`;
  const dias = p.dias ? ` · ${p.dias.split(',').filter(Boolean).map((d) => DIAS[d]).join(', ')}` : ' · todos los días';
  return `${v}${dias}${p.monto_minimo ? ` · mín. S/ ${p.monto_minimo}` : ''}${p.canal !== 'todos' ? ` · solo ${p.canal}` : ''}${p.codigo ? ` · cupón ${p.codigo}` : ''}`;
}

function Efectividad() {
  const [rango, setRango] = useRango(29);
  const ruta = `/promociones/efectividad?desde=${rango.desde}&hasta=${rango.hasta}`;
  const { datos: d } = useDatos(ruta, [ruta]);
  const color = { Funciona: 'verde', Regular: 'amarillo', Revisar: 'rojo', 'Sin uso': 'gris' };
  return (
    <>
      <RangoFechas desde={rango.desde} hasta={rango.hasta} onCambio={setRango} />
      {!d ? <Cargando /> : (
        <>
          <div className="stats">
            <Stat titulo="Pedidos en el periodo" valor={d.pedidos} />
            <Stat titulo="Usaron alguna promoción" valor={`${d.porcentaje_con_promo}%`} sub={`${d.con_promo} pedidos`} color="amarillo" />
            <Stat titulo="Ticket promedio sin promoción" valor={soles(d.ticket_sin_promo)} color="oscuro" />
          </div>
          <div className="tabla-cont">
            <table className="tabla">
              <thead><tr><th>Promoción</th><th className="num">Usos</th><th className="num">Clientes</th><th className="num">Ventas</th><th className="num">Descuento dado</th><th className="num">Ticket prom.</th><th className="num">vs. normal</th><th>¿Funciona?</th></tr></thead>
              <tbody>{d.promociones.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.nombre}</b><div className="txt-chico txt-gris">{TIPO_PROMO[p.tipo]}{p.regalos ? ` · ${p.regalos} regalos entregados` : ''}{!p.activa ? ' · inactiva' : ''}</div></td>
                  <td className="num">{p.usos}</td><td className="num">{p.clientes}</td><td className="num">{soles(p.ventas)}</td>
                  <td className="num">{soles(p.descuento)}{p.retorno ? <div className="txt-chico">S/ {p.retorno} vendidos por cada S/ 1</div> : null}</td>
                  <td className="num">{soles(p.ticket)}</td>
                  <td className="num">{p.usos ? <span className={p.vs_ticket_normal >= 0 ? 'txt-verde negrita' : 'txt-rojo negrita'}>{p.vs_ticket_normal > 0 ? '+' : ''}{p.vs_ticket_normal}%</span> : '—'}</td>
                  <td><Etiqueta color={color[p.veredicto]}>{p.veredicto}</Etiqueta></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="tarjeta mt">
            <h4>¿Cómo leer esta tabla?</h4>
            <p className="txt-chico">• <b>Funciona</b>: se usa y el ticket promedio con la promoción es igual o mayor al normal (la gente compra más).<br />
              • <b>Regular</b>: se usa, pero el ticket es un poco menor (hasta 15% menos).<br />
              • <b>Revisar</b>: el ticket cae más de 15%: el descuento podría estar regalando margen.<br />
              • <b>Sin uso</b>: nadie la usó en el periodo; difúndela más o cámbiala.</p>
          </div>
        </>
      )}
    </>
  );
}

export function Promociones() {
  const [tab, setTab] = useState('lista');
  const { datos, recargar } = useDatos('/promociones');
  const [form, setForm] = useState(null);
  const [ejecutar] = useAccion();
  const confirmar = useConfirmar();
  const campos = [
    { k: 'nombre', label: 'Nombre', req: true, ayuda: 'Ej: Sábados y domingos reclama tu Pepsi' },
    { k: 'descripcion', label: 'Descripción para clientes', tipo: 'textarea' },
    { k: 'tipo', label: 'Tipo', tipo: 'select', vacio: false, opciones: Object.entries(TIPO_PROMO) },
    { k: 'valor', label: 'Valor', tipo: 'number', si: (d) => d.tipo !== 'regalo', ayuda: '% de descuento, soles de descuento o multiplicador de puntos (2 = doble)' },
    { k: 'regalo', label: '¿Qué se regala?', si: (d) => d.tipo === 'regalo', ayuda: 'Ej: Pepsi personal' },
    { k: 'monto_minimo', label: 'Consumo mínimo (S/)', tipo: 'number' },
    { k: 'dias', label: 'Días que aplica (ninguno = todos)', tipo: 'dias' },
    { k: 'fecha_inicio', label: 'Desde (opcional)', tipo: 'date' },
    { k: 'fecha_fin', label: 'Hasta (opcional)', tipo: 'date' },
    { k: 'canal', label: 'Aplica en', tipo: 'select', vacio: false, opciones: [['todos', 'Local y delivery'], ['mesa', 'Solo en el local'], ['delivery', 'Solo delivery / recojo']] },
    { k: 'codigo', label: 'Código de cupón (opcional)', ayuda: 'Si pones un código, solo aplica cuando el cliente lo dice.' },
    { k: 'activa', label: 'Activa', tipo: 'check' },
  ];
  return (
    <>
      <Cab titulo="Promociones" sub="Crea promociones y mide si realmente aumentan las ventas.">
        <Boton onClick={() => setForm({ tipo: 'porcentaje', canal: 'todos', activa: true, valor: 10, dias: '' })}>➕ Promoción</Boton>
      </Cab>
      <Tabs valor={tab} onCambio={setTab} opciones={[['lista', '🏷️ Promociones'], ['efectividad', '📈 ¿Funcionan?']]} />
      {tab === 'lista' && (!datos ? <Cargando /> : (
        <div className="grid2">
          {datos.map((p) => (
            <div key={p.id} className="tarjeta" style={{ opacity: p.activa ? 1 : 0.6 }}>
              <div className="fila-entre"><h3 style={{ margin: 0 }}>{p.nombre}</h3>{p.activa ? <Etiqueta color="verde">Activa</Etiqueta> : <Etiqueta>Inactiva</Etiqueta>}</div>
              <p className="txt-chico">{describir(p)}</p>
              {p.descripcion && <p className="txt-gris txt-chico">{p.descripcion}</p>}
              <div className="fila">
                <Boton className="btn-mini" variante="suave" onClick={() => setForm({ ...p, activa: !!p.activa })}>Editar</Boton>
                <Boton className="btn-mini" variante="suave" onClick={() => ejecutar(() => api.put(`/promociones/${p.id}`, { ...p, activa: !p.activa }), p.activa ? 'Desactivada' : 'Activada').then(recargar)}>{p.activa ? 'Pausar' : 'Activar'}</Boton>
                <Boton className="btn-mini" variante="peligro" onClick={async () => { if (await confirmar(`¿Eliminar "${p.nombre}"? Si ya se usó, solo se desactiva para conservar los reportes.`, { peligro: true, ok: 'Eliminar' })) ejecutar(() => api.del(`/promociones/${p.id}`), 'Listo').then(recargar); }}>✕</Boton>
              </div>
            </div>
          ))}
        </div>
      ))}
      {tab === 'efectividad' && <Efectividad />}
      {form && <FormModal titulo={form.id ? 'Editar promoción' : 'Nueva promoción'} campos={campos} inicial={form} onCerrar={() => setForm(null)}
        onGuardar={async (d) => { const b = { ...d, valor: Number(d.valor) || 0 }; const r = form.id ? await api.put(`/promociones/${form.id}`, b) : await api.post('/promociones', b); recargar(); return r; }} />}
    </>
  );
}

/* ============================ Puntos y premios ============================ */

export function Fidelizacion() {
  const [tab, setTab] = useState('canjes');
  const [q, setQ] = useState('');
  const resumen = useDatos('/fidelizacion/resumen');
  const clientes = useDatos(`/clientes?q=${encodeURIComponent(q)}`, [q]);
  const recs = useDatos('/recompensas');
  const canjes = useDatos('/canjes');
  const [formRec, setFormRec] = useState(null);
  const [ajuste, setAjuste] = useState(null);
  const [ejecutar] = useAccion();
  useTiempoReal({ canje: canjes.recargar }, canjes.recargar, 60);
  const r = resumen.datos;
  const pendientes = (canjes.datos || []).filter((c) => c.estado === 'pendiente');
  const procesar = (c, estado) => ejecutar(() => api.patch(`/canjes/${c.id}`, { estado }), estado === 'entregado' ? 'Premio entregado ✔' : 'Canje anulado, puntos devueltos').then(() => { canjes.recargar(); resumen.recargar(); });
  return (
    <>
      <Cab titulo="Puntos y premios" sub="Los clientes ganan puntos por cada compra y los canjean por premios." />
      {r && (
        <div className="stats">
          <Stat titulo="Clientes registrados" valor={r.clientes} />
          <Stat titulo="Clientes que volvieron (2+ compras)" valor={r.recurrentes} sub={r.clientes ? `${Math.round((r.recurrentes / r.clientes) * 100)}% del total` : ''} color="verde" />
          <Stat titulo="Puntos entregados" valor={r.emitidos} color="amarillo" />
          <Stat titulo="Puntos canjeados" valor={r.canjeados} sub={`${r.canjes} canjes`} color="oscuro" />
        </div>
      )}
      <Tabs valor={tab} onCambio={setTab} opciones={[['canjes', '🎁 Canjes', pendientes.length || null], ['clientes', '👥 Clientes'], ['premios', '⭐ Premios']]} />
      {tab === 'canjes' && (!canjes.datos ? <Cargando /> : !canjes.datos.length ? <Vacio texto="Aún no hay canjes." /> : (
        <div className="tabla-cont">
          <table className="tabla">
            <thead><tr><th>Código</th><th>Cliente</th><th>Premio</th><th className="num">Puntos</th><th>Fecha</th><th>Estado</th><th></th></tr></thead>
            <tbody>{canjes.datos.map((c) => (
              <tr key={c.id}>
                <td><b style={{ fontSize: '1.2rem', letterSpacing: 2 }}>{c.codigo}</b></td><td>{c.cliente}<div className="txt-chico txt-gris">{c.telefono}</div></td>
                <td>{c.recompensa}</td><td className="num">{c.puntos}</td><td>{fechaCorta(c.creado)} {hora(c.creado)}</td>
                <td><Etiqueta color={c.estado === 'pendiente' ? 'amarillo' : c.estado === 'entregado' ? 'verde' : 'rojo'}>{c.estado}</Etiqueta></td>
                <td className="derecha" style={{ whiteSpace: 'nowrap' }}>{c.estado === 'pendiente' && <>
                  <Boton className="btn-mini" variante="exito" onClick={() => procesar(c, 'entregado')}>Entregar</Boton>{' '}
                  <Boton className="btn-mini" variante="peligro" onClick={() => procesar(c, 'anulado')}>Anular</Boton></>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ))}
      {tab === 'clientes' && (
        <>
          <div className="filtros">
            <input className="input" style={{ maxWidth: 320 }} placeholder="Buscar por nombre, celular o correo" value={q} onChange={(e) => setQ(e.target.value)} />
            {clientes.datos && <Boton variante="suave" onClick={() => exportarCSV('clientes', clientes.datos, [['nombre', 'Nombre'], ['telefono', 'Celular'], ['email', 'Correo'], ['puntos', 'Puntos'], ['pedidos', 'Pedidos'], ['consumo', 'Consumo total'], ['ultima_visita', 'Última compra']])}>⬇️ Excel</Boton>}
          </div>
          {!clientes.datos ? <Cargando /> : (
            <div className="tabla-cont">
              <table className="tabla">
                <thead><tr><th>Cliente</th><th>Celular</th><th className="num">Pedidos</th><th className="num">Consumo</th><th>Última compra</th><th className="num">Puntos</th><th></th></tr></thead>
                <tbody>{clientes.datos.map((c) => (
                  <tr key={c.id}>
                    <td><b>{c.nombre}</b><div className="txt-chico txt-gris">{c.email}</div></td><td>{c.telefono}</td>
                    <td className="num">{c.pedidos}</td><td className="num">{soles(c.consumo)}</td><td>{c.ultima_visita ? fechaCorta(c.ultima_visita) : '—'}</td>
                    <td className="num"><b>⭐ {c.puntos}</b></td>
                    <td><Boton className="btn-mini" variante="suave" onClick={() => setAjuste(c)}>± Puntos</Boton></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
      {tab === 'premios' && (
        <>
          <div className="filtros"><Boton onClick={() => setFormRec({ activa: true })}>➕ Premio</Boton></div>
          {!recs.datos ? <Cargando /> : (
            <div className="grid2">{recs.datos.map((x) => (
              <div key={x.id} className="tarjeta fila-entre" style={{ opacity: x.activa ? 1 : 0.55 }}>
                <div><h3 style={{ margin: 0 }}>{x.nombre}</h3><div className="txt-gris txt-chico">{x.descripcion}</div><Etiqueta color="amarillo">⭐ {x.puntos} puntos</Etiqueta> {!x.activa && <Etiqueta>Inactivo</Etiqueta>}</div>
                <Boton className="btn-mini" variante="suave" onClick={() => setFormRec({ ...x, activa: !!x.activa })}>Editar</Boton>
              </div>
            ))}</div>
          )}
        </>
      )}
      {formRec && <FormModal titulo={formRec.id ? 'Editar premio' : 'Nuevo premio'} inicial={formRec} onCerrar={() => setFormRec(null)}
        campos={[{ k: 'nombre', label: 'Premio', req: true }, { k: 'descripcion', label: 'Descripción' }, { k: 'puntos', label: 'Puntos necesarios', tipo: 'number', req: true }, { k: 'activa', label: 'Disponible para canjear', tipo: 'check' }]}
        onGuardar={async (d) => { const b = { ...d, puntos: Number(d.puntos) }; const res = formRec.id ? await api.put(`/recompensas/${formRec.id}`, b) : await api.post('/recompensas', b); recs.recargar(); return res; }} />}
      {ajuste && <FormModal titulo={`Ajustar puntos · ${ajuste.nombre} (${ajuste.puntos})`} inicial={{ puntos: '', motivo: '' }} onCerrar={() => setAjuste(null)}
        campos={[{ k: 'puntos', label: 'Puntos (+ para sumar, − para restar)', tipo: 'number', req: true }, { k: 'motivo', label: 'Motivo', ayuda: 'Ej: compensación por demora' }]}
        onGuardar={async (d) => { const res = await api.post(`/clientes/${ajuste.id}/puntos`, d); clientes.recargar(); return res; }} />}
    </>
  );
}

/* ================================ Encuestas ================================ */

export function Encuestas() {
  const [rango, setRango] = useRango(29);
  const ruta = `/encuestas?desde=${rango.desde}&hasta=${rango.hasta}`;
  const { datos: d } = useDatos(ruta, [ruta]);
  return (
    <>
      <Cab titulo="Encuestas de satisfacción" sub="Al cobrar se muestra un QR para que el cliente califique. Los clientes registrados también califican desde su app." />
      <RangoFechas desde={rango.desde} hasta={rango.hasta} onCambio={setRango} />
      {!d ? <Cargando /> : !d.n ? <Vacio texto="Sin encuestas en estas fechas." /> : (
        <>
          <div className="stats">
            <Stat titulo="Respuestas" valor={d.n} sub={`${d.tasa_respuesta}% de los pedidos`} />
            <Stat titulo="🍔 Comida" valor={`${d.promedios.comida} ★`} color="verde" />
            <Stat titulo="😊 Atención" valor={`${d.promedios.servicio} ★`} color="azul" />
            <Stat titulo="⏱️ Rapidez" valor={`${d.promedios.rapidez} ★`} color="amarillo" />
            <Stat titulo="👍 Nos recomiendan" valor={`${d.recomiendan}%`} color="oscuro" />
          </div>
          <div className="grid2 mb">
            <div className="tarjeta">
              <h3>Distribución de calificaciones</h3>
              {[...d.distribucion].reverse().map((x) => (
                <div key={x.estrellas} className="fila mb" style={{ flexWrap: 'nowrap' }}>
                  <span style={{ width: 70 }}>{x.estrellas} ★</span>
                  <div className="crece"><Progreso valor={x.n} max={d.n} color="var(--amarillo)" /></div>
                  <b style={{ width: 40 }} className="derecha">{x.n}</b>
                </div>
              ))}
            </div>
            <div className="tarjeta">
              <h3>Atención por mesero</h3>
              {d.por_mesero.map((m) => <div key={m.mesero} className="fila-entre ticket-linea"><b>{m.mesero}</b><span>{m.servicio} ★ · {m.n} encuestas</span></div>)}
              {!d.por_mesero.length && <p className="txt-gris">Sin datos de meseros.</p>}
            </div>
          </div>
          <h3>Comentarios</h3>
          <div className="lista">
            {d.lista.filter((e) => e.comentario).map((e) => (
              <div key={e.id} className="tarjeta">
                <div className="fila-entre">
                  <Estrellas valor={Math.round((e.comida + e.servicio + e.rapidez) / 3)} tam="1.2rem" />
                  <span className="txt-chico txt-gris">{fechaCorta(e.fecha)} · #{e.codigo} · {e.cliente || 'Anónimo'}{e.mesero ? ` · atendió ${e.mesero}` : ''}</span>
                </div>
                <p style={{ margin: '6px 0 0' }}>“{e.comentario}”</p>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
