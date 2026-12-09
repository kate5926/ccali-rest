// Administración de la carta digital: categorías, productos, precios y recetas
import { useState, useEffect } from 'react';
import { api, soles } from '@ccali/shared/api.js';
import { useDatos } from '@ccali/shared/sesion.jsx';
import { Boton, Modal, Cargando, Etiqueta, useAccion, useConfirmar } from '@ccali/shared/ui.jsx';
import { Cab, FormModal } from './comun.jsx';

function Receta({ producto, onCerrar }) {
  const insumos = useDatos('/logistica/insumos');
  const [lineas, setLineas] = useState(null);
  const [ejecutar, ocupado] = useAccion();
  useEffect(() => { api.get(`/logistica/recetas/${producto.id}`).then((r) => setLineas(r.map((x) => ({ insumo_id: x.insumo_id, cantidad: x.cantidad })))); }, [producto.id]);
  if (!lineas || !insumos.datos) return <Modal titulo="Receta" onCerrar={onCerrar}><Cargando /></Modal>;
  const info = (id) => insumos.datos.find((i) => i.id === Number(id));
  const costo = lineas.reduce((s, l) => s + (info(l.insumo_id)?.costo_unitario || 0) * (Number(l.cantidad) || 0), 0);
  const margen = producto.precio ? ((producto.precio - costo) / producto.precio) * 100 : 0;
  const cambiar = (i, k, v) => setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  return (
    <Modal titulo={`Receta: ${producto.nombre}`} onCerrar={onCerrar} ancho="680px"
      pie={<><Boton variante="suave" onClick={onCerrar}>Cerrar</Boton>
        <Boton cargando={ocupado} onClick={() => ejecutar(() => api.put(`/logistica/recetas/${producto.id}`, { lineas }), 'Receta guardada').then((r) => r && onCerrar())}>Guardar receta</Boton></>}>
      <p className="txt-gris">Indica cuánto de cada insumo usa <b>una porción</b>. Al marcar “listo” en cocina, el sistema descuenta estos insumos del almacén y calcula el costo del plato.</p>
      {lineas.map((l, i) => (
        <div key={i} className="fila mb" style={{ flexWrap: 'nowrap' }}>
          <select className="input crece" value={l.insumo_id} onChange={(e) => cambiar(i, 'insumo_id', Number(e.target.value))}>
            <option value="">— Insumo —</option>
            {insumos.datos.map((x) => <option key={x.id} value={x.id}>{x.nombre} ({x.unidad})</option>)}
          </select>
          <input className="input" style={{ width: 100 }} type="number" step="any" min="0" value={l.cantidad} onChange={(e) => cambiar(i, 'cantidad', e.target.value)} />
          <span style={{ width: 70 }} className="txt-chico">{info(l.insumo_id)?.unidad}</span>
          <button className="btn btn-peligro btn-mini" onClick={() => setLineas((ls) => ls.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <Boton variante="suave" onClick={() => setLineas([...lineas, { insumo_id: '', cantidad: '' }])}>➕ Agregar insumo</Boton>
      <div className="stats mt">
        <div className="stat"><div className="stat-tit">Costo por porción</div><div className="stat-val">{soles(costo)}</div></div>
        <div className="stat stat-verde"><div className="stat-tit">Precio de venta</div><div className="stat-val">{soles(producto.precio)}</div></div>
        <div className={`stat ${margen < 50 ? '' : 'stat-verde'}`}><div className="stat-tit">Margen</div><div className="stat-val">{margen.toFixed(0)}%</div><div className="stat-sub">{margen < 50 ? 'Bajo: revisa precio o porciones' : 'Saludable'}</div></div>
      </div>
    </Modal>
  );
}

export default function CartaAdmin() {
  const cats = useDatos('/categorias');
  const prods = useDatos('/productos');
  const [form, setForm] = useState(null);
  const [formCat, setFormCat] = useState(null);
  const [receta, setReceta] = useState(null);
  const [ejecutar] = useAccion();
  const confirmar = useConfirmar();
  const recargar = () => { cats.recargar(); prods.recargar(); };
  if (!cats.datos || !prods.datos) return <Cargando />;

  const camposProd = [
    { k: 'categoria_id', label: 'Categoría', tipo: 'select', opciones: cats.datos.map((c) => [c.id, `${c.icono} ${c.nombre}`]), req: true },
    { k: 'nombre', label: 'Nombre', req: true },
    { k: 'descripcion', label: 'Descripción (lo que lleva)', tipo: 'textarea' },
    { k: 'precio', label: 'Precio (S/)', tipo: 'number', req: true },
    { k: 'precio2', label: 'Segundo precio (opcional, para otro tamaño)', tipo: 'number', ayuda: 'Ej.: los criollos tienen dos precios. Déjalo vacío si solo hay uno.' },
    { k: 'nombre_precio1', label: 'Nombre del primer tamaño', si: (d) => d.precio2 },
    { k: 'nombre_precio2', label: 'Nombre del segundo tamaño', si: (d) => d.precio2 },
    { k: 'orden', label: 'Orden en la carta', tipo: 'number' },
    { k: 'destacado', label: '⭐ Destacado (recomendado)', tipo: 'check' },
    { k: 'disponible', label: '✅ Disponible hoy', tipo: 'check' },
  ];
  const camposCat = [
    { k: 'nombre', label: 'Nombre', req: true },
    { k: 'icono', label: 'Ícono (emoji)', ayuda: 'Ej: 🍔 🍟 🍗 🥤' },
    { k: 'orden', label: 'Orden', tipo: 'number' },
    { k: 'va_a_cocina', label: 'Se prepara en cocina (desmarca para bebidas que sirve el mesero)', tipo: 'check' },
    { k: 'activa', label: 'Visible en la carta', tipo: 'check' },
  ];

  return (
    <>
      <Cab titulo="Carta digital" sub="Lo que cambies aquí se actualiza al instante en todos los celulares, la cocina y la carta QR.">
        <Boton variante="secundario" onClick={() => setFormCat({ icono: '🍽️', orden: cats.datos.length + 1, va_a_cocina: true, activa: true })}>➕ Categoría</Boton>
        <Boton onClick={() => setForm({ categoria_id: cats.datos[0]?.id, disponible: true, nombre_precio1: 'Regular', nombre_precio2: 'Grande' })}>➕ Producto</Boton>
      </Cab>
      {cats.datos.map((c) => {
        const lista = prods.datos.filter((p) => p.categoria_id === c.id);
        return (
          <div key={c.id} className="mb">
            <div className="fila-entre" style={{ margin: '18px 0 8px' }}>
              <h2 style={{ margin: 0 }}>{c.icono} {c.nombre} {!c.activa && <Etiqueta>Oculta</Etiqueta>} {!c.va_a_cocina && <Etiqueta color="azul">No pasa por cocina</Etiqueta>}</h2>
              <div className="fila">
                <Boton variante="suave" className="btn-mini" onClick={() => setFormCat({ ...c, va_a_cocina: !!c.va_a_cocina, activa: !!c.activa })}>Editar</Boton>
                {!lista.length && <Boton variante="peligro" className="btn-mini" onClick={() => ejecutar(() => api.del(`/categorias/${c.id}`), 'Categoría eliminada').then(recargar)}>Eliminar</Boton>}
              </div>
            </div>
            <div className="tabla-cont">
              <table className="tabla">
                <thead><tr><th>Producto</th><th className="num">Precio</th><th className="num">Costo</th><th className="num">Margen</th><th>Estado</th><th></th></tr></thead>
                <tbody>
                  {lista.map((p) => {
                    const margen = p.costo ? ((p.precio - p.costo) / p.precio) * 100 : null;
                    return (
                      <tr key={p.id}>
                        <td><b>{p.nombre}</b> {p.destacado ? '⭐' : ''}<div className="txt-chico txt-gris">{p.descripcion}</div></td>
                        <td className="num">{soles(p.precio)}{p.precio2 != null && <div className="txt-chico">{p.nombre_precio2}: {soles(p.precio2)}</div>}</td>
                        <td className="num">{p.costo ? soles(p.costo) : <span className="txt-gris">sin receta</span>}</td>
                        <td className="num">{margen != null ? <Etiqueta color={margen >= 55 ? 'verde' : margen >= 40 ? 'amarillo' : 'rojo'}>{margen.toFixed(0)}%</Etiqueta> : '—'}</td>
                        <td>
                          <button className={`opcion btn-mini ${p.disponible ? '' : 'activa'}`} style={{ minHeight: 36 }}
                            onClick={() => ejecutar(() => api.patch(`/productos/${p.id}/disponible`, { disponible: !p.disponible })).then(recargar)}>
                            {p.disponible ? '✅ Disponible' : '⛔ Agotado'}
                          </button>
                        </td>
                        <td className="derecha" style={{ whiteSpace: 'nowrap' }}>
                          <Boton variante="suave" className="btn-mini" onClick={() => setReceta(p)}>🧾 Receta</Boton>{' '}
                          <Boton variante="suave" className="btn-mini" onClick={() => setForm({ ...p, precio2: p.precio2 ?? '', destacado: !!p.destacado, disponible: !!p.disponible })}>Editar</Boton>{' '}
                          <Boton variante="peligro" className="btn-mini" onClick={async () => {
                            if (await confirmar(`¿Eliminar "${p.nombre}" de la carta?`, { peligro: true, ok: 'Eliminar' })) ejecutar(() => api.del(`/productos/${p.id}`), 'Producto eliminado').then(recargar);
                          }}>✕</Boton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      {form && <FormModal titulo={form.id ? 'Editar producto' : 'Nuevo producto'} campos={camposProd} inicial={form} onCerrar={() => setForm(null)}
        onGuardar={async (d) => { const r = form.id ? await api.put(`/productos/${form.id}`, d) : await api.post('/productos', d); recargar(); return r; }} />}
      {formCat && <FormModal titulo={formCat.id ? 'Editar categoría' : 'Nueva categoría'} campos={camposCat} inicial={formCat} onCerrar={() => setFormCat(null)}
        onGuardar={async (d) => { const r = formCat.id ? await api.put(`/categorias/${formCat.id}`, d) : await api.post('/categorias', d); recargar(); return r; }} />}
      {receta && <Receta producto={receta} onCerrar={() => { setReceta(null); prods.recargar(); }} />}
    </>
  );
}
