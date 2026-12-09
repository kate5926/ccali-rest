// Logística: inventario de insumos, movimientos y proveedores
import { useState } from 'react';
import { api, soles, fechaCorta, hora } from '@ccali/shared/api.js';
import { useDatos, useTiempoReal } from '@ccali/shared/sesion.jsx';
import { Boton, Cargando, Tabs, Etiqueta, Stat, Vacio, useAccion, useConfirmar } from '@ccali/shared/ui.jsx';
import { Cab, FormModal, RangoFechas, useRango, exportarCSV } from './comun.jsx';

const TIPOS_MOV = { entrada: ['🟢 Entrada / compra', 'verde'], salida: ['🔴 Salida', 'rojo'], merma: ['🗑️ Merma / pérdida', 'rojo'], ajuste: ['📝 Ajuste por conteo', 'azul'], consumo: ['🍳 Consumo (ventas)', 'naranja'] };

function Insumos() {
  const { datos, recargar } = useDatos('/logistica/insumos');
  const provs = useDatos('/logistica/proveedores');
  const [form, setForm] = useState(null);
  const [mov, setMov] = useState(null);
  const [q, setQ] = useState('');
  const [ejecutar] = useAccion();
  const confirmar = useConfirmar();
  useTiempoReal({ alerta_stock: recargar }, recargar, 60);
  if (!datos) return <Cargando />;
  const lista = datos.filter((i) => i.nombre.toLowerCase().includes(q.toLowerCase()));
  const bajos = datos.filter((i) => i.bajo);
  const valor = datos.reduce((s, i) => s + Math.max(0, i.stock) * i.costo_unitario, 0);
  const campos = [
    { k: 'nombre', label: 'Nombre', req: true },
    { k: 'unidad', label: 'Unidad', tipo: 'select', vacio: false, opciones: [['kg', 'kg'], ['g', 'g'], ['L', 'L'], ['ml', 'ml'], ['unid', 'unidades'], ['paquete', 'paquete']] },
    { k: 'categoria', label: 'Categoría', ayuda: 'Ej: Carnes, Verduras, Bebidas' },
    { k: 'costo_unitario', label: 'Costo por unidad (S/)', tipo: 'number' },
    { k: 'stock_minimo', label: 'Stock mínimo (alerta)', tipo: 'number' },
    { k: 'stock', label: 'Stock inicial', tipo: 'number', si: () => !form?.id },
    { k: 'proveedor_id', label: 'Proveedor', tipo: 'select', opciones: (provs.datos || []).map((p) => [p.id, p.nombre]) },
  ];
  return (
    <>
      <div className="stats">
        <Stat titulo="Insumos" valor={datos.length} />
        <Stat titulo="Con stock bajo" valor={bajos.length} color={bajos.length ? '' : 'verde'} sub={bajos.map((b) => b.nombre).join(', ').slice(0, 60)} />
        <Stat titulo="Valor del almacén" valor={soles(valor)} color="oscuro" />
      </div>
      <div className="filtros">
        <input className="input" style={{ maxWidth: 300 }} placeholder="Buscar insumo…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Boton onClick={() => setForm({ unidad: 'kg', categoria: 'General' })}>➕ Insumo</Boton>
        <Boton variante="suave" onClick={() => exportarCSV('inventario', datos, [['nombre', 'Insumo'], ['categoria', 'Categoría'], ['stock', 'Stock'], ['unidad', 'Unidad'], ['stock_minimo', 'Mínimo'], ['costo_unitario', 'Costo unit.'], ['proveedor', 'Proveedor']])}>⬇️ Excel</Boton>
      </div>
      <div className="tabla-cont">
        <table className="tabla">
          <thead><tr><th>Insumo</th><th className="num">Stock</th><th className="num">Mínimo</th><th className="num">Costo unit.</th><th>Proveedor</th><th></th></tr></thead>
          <tbody>
            {lista.map((i) => (
              <tr key={i.id}>
                <td><b>{i.nombre}</b><div className="txt-chico txt-gris">{i.categoria}</div></td>
                <td className="num">{i.bajo ? <Etiqueta color="rojo">⚠️ {+i.stock.toFixed(3)} {i.unidad}</Etiqueta> : <b>{+i.stock.toFixed(3)} {i.unidad}</b>}</td>
                <td className="num">{i.stock_minimo} {i.unidad}</td>
                <td className="num">{soles(i.costo_unitario)}</td>
                <td>{i.proveedor || '—'}</td>
                <td className="derecha" style={{ whiteSpace: 'nowrap' }}>
                  <Boton className="btn-mini" variante="exito" onClick={() => setMov({ insumo: i, tipo: 'entrada', registrar_gasto: true })}>+ Compra</Boton>{' '}
                  <Boton className="btn-mini" variante="suave" onClick={() => setMov({ insumo: i, tipo: 'merma' })}>− Salida</Boton>{' '}
                  <Boton className="btn-mini" variante="suave" onClick={() => setForm({ ...i })}>Editar</Boton>{' '}
                  <Boton className="btn-mini" variante="peligro" onClick={async () => { if (await confirmar(`¿Eliminar ${i.nombre}? También se quita de las recetas.`, { peligro: true, ok: 'Eliminar' })) ejecutar(() => api.del(`/logistica/insumos/${i.id}`), 'Eliminado').then(recargar); }}>✕</Boton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && <FormModal titulo={form.id ? 'Editar insumo' : 'Nuevo insumo'} campos={campos} inicial={form} onCerrar={() => setForm(null)}
        onGuardar={async (d) => { const b = { ...d, proveedor_id: Number(d.proveedor_id) || null }; const r = form.id ? await api.put(`/logistica/insumos/${form.id}`, b) : await api.post('/logistica/insumos', b); recargar(); return r; }} />}
      {mov && <FormModal titulo={`${mov.insumo.nombre} · stock actual ${+mov.insumo.stock.toFixed(3)} ${mov.insumo.unidad}`} inicial={mov} onCerrar={() => setMov(null)} textoOk="Registrar"
        campos={[
          { k: 'tipo', label: 'Tipo de movimiento', tipo: 'select', vacio: false, opciones: ['entrada', 'salida', 'merma', 'ajuste'].map((t) => [t, TIPOS_MOV[t][0]]) },
          { k: 'cantidad', label: `Cantidad (${mov.insumo.unidad})`, tipo: 'number', req: true, ayuda: 'En “ajuste”, escribe el stock que contaste físicamente.' },
          { k: 'costo_total', label: 'Costo total de la compra (S/)', tipo: 'number', si: (d) => d.tipo === 'entrada', ayuda: 'Actualiza el costo promedio del insumo.' },
          { k: 'registrar_gasto', label: 'Registrar también como gasto (Costos y gastos)', tipo: 'check', si: (d) => d.tipo === 'entrada' },
          { k: 'nota', label: 'Nota', ayuda: 'Ej: N° de boleta, motivo de la merma' },
        ]}
        onGuardar={async (d) => { const r = await api.post(`/logistica/insumos/${mov.insumo.id}/movimiento`, d); recargar(); return r; }} />}
    </>
  );
}

function Movimientos() {
  const [rango, setRango] = useRango(6);
  const ruta = `/logistica/movimientos?desde=${rango.desde}&hasta=${rango.hasta}`;
  const { datos } = useDatos(ruta, [ruta]);
  const [tipo, setTipo] = useState('');
  const lista = (datos || []).filter((m) => !tipo || m.tipo === tipo);
  return (
    <>
      <RangoFechas desde={rango.desde} hasta={rango.hasta} onCambio={setRango}>
        <select className="input" style={{ width: 'auto' }} value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Todos</option>{Object.entries(TIPOS_MOV).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
        </select>
        <Boton variante="suave" onClick={() => exportarCSV('movimientos', lista, [['fecha', 'Fecha'], ['insumo', 'Insumo'], ['tipo', 'Tipo'], ['cantidad', 'Cantidad'], ['unidad', 'Unidad'], ['costo_total', 'Costo'], ['nota', 'Nota'], ['usuario', 'Usuario']])}>⬇️ Excel</Boton>
      </RangoFechas>
      {!datos ? <Cargando /> : !lista.length ? <Vacio texto="Sin movimientos." /> : (
        <div className="tabla-cont">
          <table className="tabla">
            <thead><tr><th>Fecha</th><th>Insumo</th><th>Tipo</th><th className="num">Cantidad</th><th className="num">Costo</th><th>Detalle</th></tr></thead>
            <tbody>{lista.map((m) => (
              <tr key={m.id}>
                <td>{fechaCorta(m.fecha)} {hora(m.fecha)}</td><td><b>{m.insumo}</b></td>
                <td><Etiqueta color={TIPOS_MOV[m.tipo][1]}>{TIPOS_MOV[m.tipo][0]}</Etiqueta></td>
                <td className="num">{+Number(m.cantidad).toFixed(3)} {m.unidad}</td><td className="num">{soles(m.costo_total)}</td>
                <td className="txt-chico">{m.nota}{m.usuario ? ` · ${m.usuario}` : ''}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Proveedores() {
  const { datos, recargar } = useDatos('/logistica/proveedores');
  const [form, setForm] = useState(null);
  const [ejecutar] = useAccion();
  if (!datos) return <Cargando />;
  return (
    <>
      <div className="filtros"><Boton onClick={() => setForm({})}>➕ Proveedor</Boton></div>
      <div className="grid2">
        {datos.map((p) => (
          <div key={p.id} className="tarjeta">
            <h3>{p.nombre}</h3>
            <div>{p.contacto}</div>
            {p.telefono && <div>📞 <a href={`tel:${p.telefono}`}>{p.telefono}</a> · <a href={`https://wa.me/51${p.telefono}`} target="_blank" rel="noreferrer">WhatsApp</a></div>}
            {p.notas && <div className="txt-gris txt-chico">{p.notas}</div>}
            <div className="fila mt">
              <Boton className="btn-mini" variante="suave" onClick={() => setForm(p)}>Editar</Boton>
              <Boton className="btn-mini" variante="peligro" onClick={() => ejecutar(() => api.del(`/logistica/proveedores/${p.id}`), 'Eliminado').then(recargar)}>Eliminar</Boton>
            </div>
          </div>
        ))}
      </div>
      {form && <FormModal titulo={form.id ? 'Editar proveedor' : 'Nuevo proveedor'} inicial={form} onCerrar={() => setForm(null)}
        campos={[{ k: 'nombre', label: 'Nombre', req: true }, { k: 'contacto', label: 'Persona de contacto' }, { k: 'telefono', label: 'Celular' }, { k: 'notas', label: 'Notas', tipo: 'textarea' }]}
        onGuardar={async (d) => { const r = form.id ? await api.put(`/logistica/proveedores/${form.id}`, d) : await api.post('/logistica/proveedores', d); recargar(); return r; }} />}
    </>
  );
}

export default function Logistica() {
  const [tab, setTab] = useState('insumos');
  return (
    <>
      <Cab titulo="Logística" sub="Almacén de insumos. Los platos vendidos descuentan insumos automáticamente según su receta." />
      <Tabs valor={tab} onCambio={setTab} opciones={[['insumos', '📦 Inventario'], ['movimientos', '🔁 Movimientos'], ['proveedores', '🚚 Proveedores']]} />
      {tab === 'insumos' && <Insumos />}
      {tab === 'movimientos' && <Movimientos />}
      {tab === 'proveedores' && <Proveedores />}
    </>
  );
}
