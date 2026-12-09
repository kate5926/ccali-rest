// Selector de productos + carrito reutilizable (mesero, cliente, reservas)
import { useMemo, useState, useEffect } from 'react';
import { api, soles } from '../api.js';
import { useTiempoReal } from '../sesion.jsx';
import { Boton, Modal, Cantidad, Campo, Cargando, Tabs, Etiqueta, ErrorCarga } from '../ui.jsx';

export function useCarta() {
  const [carta, setCarta] = useState(null);
  const [error, setError] = useState(null);
  const cargar = () => api.get('/publico/carta').then((c) => { setCarta(c); setError(null); }).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, []);
  useTiempoReal({ carta: cargar }, cargar, 120);
  return { carta, error, recargar: cargar };
}

/** Carrito persistente en el navegador (no se pierde si se recarga la página) */
export function useCarrito(clave) {
  const [items, setItems] = useState(() => {
    try { return JSON.parse(localStorage.getItem(clave)) || []; } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem(clave, JSON.stringify(items)); } catch { /* */ }
  }, [clave, items]);
  const agregar = (it) => setItems((l) => {
    const i = l.findIndex((x) => x.producto_id === it.producto_id && x.variante === it.variante && (x.notas || '') === (it.notas || ''));
    if (i >= 0) { const n = [...l]; n[i] = { ...n[i], cantidad: n[i].cantidad + it.cantidad }; return n; }
    return [...l, { ...it, uid: Math.random().toString(36).slice(2) }];
  });
  const cambiar = (uid, cambios) => setItems((l) => l.map((x) => (x.uid === uid ? { ...x, ...cambios } : x)));
  const quitar = (uid) => setItems((l) => l.filter((x) => x.uid !== uid));
  const vaciar = () => setItems([]);
  const total = items.reduce((s, x) => s + x.precio * x.cantidad, 0);
  const unidades = items.reduce((s, x) => s + x.cantidad, 0);
  const paraApi = () => items.map(({ producto_id, variante, cantidad, notas }) => ({ producto_id, variante, cantidad, notas }));
  return { items, agregar, cambiar, quitar, vaciar, total, unidades, paraApi };
}

const NOTAS_RAPIDAS = ['Sin cebolla', 'Sin tomate', 'Sin ensalada', 'Bien cocido', 'Picante aparte', 'Para llevar', 'Sin mayonesa', 'Extra papas'];

function AgregarModal({ producto, onCerrar, onAgregar }) {
  const [variante, setVariante] = useState('1');
  const [cantidad, setCantidad] = useState(1);
  const [notas, setNotas] = useState('');
  const precio = variante === '2' ? producto.precio2 : producto.precio;
  const toggleNota = (n) => setNotas((t) => (t.includes(n) ? t.replace(n, '').replace(/^,\s*|,\s*$/g, '').replace(/,\s*,/g, ',') : t ? `${t}, ${n}` : n));
  return (
    <Modal titulo={producto.nombre} onCerrar={onCerrar}
      pie={<Boton grande bloque onClick={() => onAgregar({
        producto_id: producto.id, nombre: producto.nombre, cantidad, notas: notas.trim(),
        variante: producto.precio2 != null ? variante : null,
        variante_txt: producto.precio2 != null ? (variante === '2' ? producto.nombre_precio2 : producto.nombre_precio1) : null,
        precio,
      })}>Agregar {cantidad} · {soles(precio * cantidad)}</Boton>}>
      {producto.descripcion && <p className="txt-gris">{producto.descripcion}</p>}
      {producto.precio2 != null && (
        <div className="mb">
          <div className="campo-label mb" style={{ marginBottom: 6 }}>Tamaño</div>
          <div className="opciones">
            <button className={`opcion ${variante === '1' ? 'activa' : ''}`} onClick={() => setVariante('1')}>{producto.nombre_precio1} · {soles(producto.precio)}</button>
            <button className={`opcion ${variante === '2' ? 'activa' : ''}`} onClick={() => setVariante('2')}>{producto.nombre_precio2} · {soles(producto.precio2)}</button>
          </div>
        </div>
      )}
      <div className="fila-entre mb">
        <span className="campo-label">Cantidad</span>
        <Cantidad valor={cantidad} onCambio={setCantidad} />
      </div>
      <div className="campo-label" style={{ marginBottom: 6 }}>Indicaciones para cocina</div>
      <div className="opciones mb">
        {NOTAS_RAPIDAS.map((n) => (
          <button key={n} type="button" className={`opcion btn-mini ${notas.includes(n) ? 'activa' : ''}`} style={{ minHeight: 40 }} onClick={() => toggleNota(n)}>{n}</button>
        ))}
      </div>
      <Campo label="Otra indicación (opcional)" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej: papas bien doradas" maxLength={200} />
    </Modal>
  );
}

/** Grilla de productos con pestañas por categoría y buscador */
export function SelectorCarta({ carrito, onAgregar, compacto, rapido }) {
  const { carta, error, recargar } = useCarta();
  const [cat, setCat] = useState('todo');
  const [q, setQ] = useState('');
  const [elegido, setElegido] = useState(null);

  const productos = useMemo(() => {
    if (!carta) return [];
    const todos = carta.flatMap((c) => c.productos.map((p) => ({ ...p, categoria: c.nombre, icono: c.icono })));
    const t = q.trim().toLowerCase();
    return todos.filter((p) => (cat === 'todo' || p.categoria_id === cat) && (!t || p.nombre.toLowerCase().includes(t) || p.descripcion?.toLowerCase().includes(t)));
  }, [carta, cat, q]);

  if (error) return <ErrorCarga error={error} onReintentar={recargar} />;
  if (!carta) return <Cargando texto="Cargando carta…" />;
  const enCarrito = (id) => carrito?.items.filter((x) => x.producto_id === id).reduce((s, x) => s + x.cantidad, 0);

  const click = (p) => {
    if (!p.disponible) return;
    // Toque rápido: productos sin tamaños se agregan directo (las notas se editan en el carrito)
    if (rapido && p.precio2 == null) onAgregar({ producto_id: p.id, nombre: p.nombre, cantidad: 1, notas: '', variante: null, variante_txt: null, precio: p.precio });
    else setElegido(p);
  };

  return (
    <div className={compacto ? 'compacto' : ''}>
      <div className="buscador"><input className="input" placeholder="Buscar plato o bebida…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Tabs valor={cat} onCambio={setCat} opciones={[['todo', '⭐ Todo'], ...carta.map((c) => [c.id, `${c.icono} ${c.nombre}`])]} />
      <div className="productos">
        {productos.map((p) => (
          <button key={p.id} className={`producto ${p.disponible ? '' : 'agotado'}`} onClick={() => click(p)}>
            {!p.disponible && <Etiqueta color="rojo">Agotado</Etiqueta>}
            {p.disponible && p.destacado ? <Etiqueta color="amarillo">★</Etiqueta> : null}
            {enCarrito(p.id) ? <span className="producto-en-carrito">{enCarrito(p.id)}</span> : null}
            <span className="producto-nombre">{p.nombre}</span>
            <span className="producto-desc">{p.descripcion}</span>
            <span className="producto-precio">{soles(p.precio)}{p.precio2 != null && <small className="txt-gris"> / {soles(p.precio2)}</small>}</span>
          </button>
        ))}
      </div>
      {!productos.length && <p className="centro txt-gris mt">No hay productos que coincidan.</p>}
      {elegido && <AgregarModal producto={elegido} onCerrar={() => setElegido(null)} onAgregar={(it) => { onAgregar(it); setElegido(null); }} />}
    </div>
  );
}

/** Lista editable del carrito */
export function ListaCarrito({ carrito, editableNotas = true }) {
  if (!carrito.items.length) return <p className="txt-gris centro">Aún no agregaste productos.</p>;
  return (
    <div>
      {carrito.items.map((x) => (
        <div key={x.uid} className="ticket-linea">
          <div className="crece">
            <div className="negrita">{x.nombre}{x.variante_txt ? <span className="txt-gris"> · {x.variante_txt}</span> : null}</div>
            <div className="txt-gris txt-chico">{soles(x.precio)} c/u</div>
            {editableNotas ? (
              <input className="input mt" style={{ minHeight: 40, marginTop: 6 }} placeholder="Nota para cocina…" value={x.notas || ''}
                onChange={(e) => carrito.cambiar(x.uid, { notas: e.target.value.slice(0, 200) })} />
            ) : x.notas ? <div className="ticket-nota">📝 {x.notas}</div> : null}
          </div>
          <div className="col" style={{ alignItems: 'flex-end' }}>
            <Cantidad valor={x.cantidad} onCambio={(n) => carrito.cambiar(x.uid, { cantidad: n })} />
            <button className="btn btn-peligro btn-mini" onClick={() => carrito.quitar(x.uid)}>Quitar</button>
          </div>
        </div>
      ))}
      <div className="ticket-total"><span>Total</span><span>{soles(carrito.total)}</span></div>
    </div>
  );
}
