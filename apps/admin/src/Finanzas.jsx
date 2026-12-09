// Costos y gastos: estado de resultados, gastos y rentabilidad por plato
import { useState } from 'react';
import { api, soles, fechaCorta, hoyISO, TIPO, METODOS } from '@ccali/shared/api.js';
import { useDatos } from '@ccali/shared/sesion.jsx';
import { Boton, Cargando, Tabs, Stat, Barras, Progreso, Etiqueta, Vacio, useAccion, useConfirmar } from '@ccali/shared/ui.jsx';
import { Cab, FormModal, RangoFechas, useRango, exportarCSV } from './comun.jsx';

function Resumen({ rango }) {
  const ruta = `/reportes/finanzas?desde=${rango.desde}&hasta=${rango.hasta}`;
  const { datos: d } = useDatos(ruta, [ruta]);
  if (!d) return <Cargando />;
  const maxG = Math.max(1, ...d.gastos.map((g) => g.total));
  return (
    <>
      <div className="stats">
        <Stat icono="💵" titulo="Ventas" valor={soles(d.ventas.total)} sub={`${d.ventas.pedidos} pedidos · ticket ${soles(d.ventas.ticket)}`} color="verde" />
        <Stat icono="📉" titulo="Gastos" valor={soles(d.totalGastos)} color="oscuro" />
        <Stat icono={d.utilidad >= 0 ? '📈' : '⚠️'} titulo="Utilidad" valor={soles(d.utilidad)} sub={`Margen ${d.margen}%`} color={d.utilidad >= 0 ? 'verde' : ''} />
        <Stat icono="🍳" titulo="Costo de insumos vendidos" valor={soles(d.costoInsumos)} sub={`Food cost ${d.foodCost}% de las ventas`} color={d.foodCost <= 35 ? 'verde' : 'amarillo'} />
        <Stat icono="🏷️" titulo="Descuentos dados" valor={soles(d.ventas.descuentos)} color="amarillo" />
        <Stat icono="🗑️" titulo="Mermas y salidas" valor={soles(d.mermas)} />
      </div>
      <div className="tarjeta mb">
        <h3>Ventas vs. gastos por día</h3>
        <Barras datos={d.serie} series={[{ clave: 'ventas', nombre: 'Ventas', color: 'var(--rojo)' }, { clave: 'gastos', nombre: 'Gastos', color: '#1d1d1b' }]} />
      </div>
      <div className="grid2">
        <div className="tarjeta">
          <h3>Gastos por categoría</h3>
          {d.gastos.map((g) => (
            <div key={g.categoria} className="mb">
              <div className="fila-entre"><b>{g.categoria}</b><span>{soles(g.total)} · {d.totalGastos ? Math.round((g.total / d.totalGastos) * 100) : 0}%</span></div>
              <Progreso valor={g.total} max={maxG} color="var(--tinta)" />
            </div>
          ))}
          {!d.gastos.length && <p className="txt-gris">Sin gastos registrados.</p>}
        </div>
        <div className="tarjeta">
          <h3>Ventas por método de pago</h3>
          {d.porMetodo.map((m) => <div key={m.metodo_pago} className="fila-entre ticket-linea"><b>{METODOS.find((x) => x[0] === m.metodo_pago)?.[1] || m.metodo_pago}</b><span>{m.n} · {soles(m.total)}</span></div>)}
          <h3 className="mt">Ventas por canal</h3>
          {d.porTipo.map((m) => <div key={m.tipo} className="fila-entre ticket-linea"><b>{TIPO[m.tipo]}</b><span>{m.n} · {soles(m.total)}</span></div>)}
        </div>
      </div>
      <p className="txt-chico txt-gris mt">
        Utilidad = ventas − gastos registrados. El “costo de insumos vendidos” se calcula con las recetas de cada plato y sirve para controlar el food cost (lo recomendable es 28–35%).
      </p>
    </>
  );
}

function Gastos({ rango }) {
  const ruta = `/gastos?desde=${rango.desde}&hasta=${rango.hasta}`;
  const { datos, recargar } = useDatos(ruta, [ruta]);
  const { datos: cats } = useDatos('/gastos/categorias');
  const [form, setForm] = useState(null);
  const [ejecutar] = useAccion();
  const confirmar = useConfirmar();
  return (
    <>
      <div className="filtros">
        <Boton onClick={() => setForm({ fecha: hoyISO(), categoria: 'Insumos' })}>➕ Registrar gasto</Boton>
        {datos && <Boton variante="suave" onClick={() => exportarCSV('gastos', datos, [['fecha', 'Fecha'], ['categoria', 'Categoría'], ['descripcion', 'Descripción'], ['monto', 'Monto'], ['usuario', 'Registró']])}>⬇️ Excel</Boton>}
        {datos && <b style={{ fontSize: '1.2rem' }}>Total: {soles(datos.reduce((s, g) => s + g.monto, 0))}</b>}
      </div>
      {!datos ? <Cargando /> : !datos.length ? <Vacio texto="No hay gastos en estas fechas." /> : (
        <div className="tabla-cont">
          <table className="tabla">
            <thead><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th className="num">Monto</th><th></th></tr></thead>
            <tbody>{datos.map((g) => (
              <tr key={g.id}>
                <td>{fechaCorta(g.fecha)}</td><td><Etiqueta>{g.categoria}</Etiqueta></td><td>{g.descripcion}</td><td className="num"><b>{soles(g.monto)}</b></td>
                <td className="derecha" style={{ whiteSpace: 'nowrap' }}>
                  <Boton className="btn-mini" variante="suave" onClick={() => setForm(g)}>Editar</Boton>{' '}
                  <Boton className="btn-mini" variante="peligro" onClick={async () => { if (await confirmar('¿Eliminar este gasto?', { peligro: true, ok: 'Eliminar' })) ejecutar(() => api.del(`/gastos/${g.id}`), 'Gasto eliminado').then(recargar); }}>✕</Boton>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {form && <FormModal titulo={form.id ? 'Editar gasto' : 'Nuevo gasto'} inicial={form} onCerrar={() => setForm(null)}
        campos={[
          { k: 'fecha', label: 'Fecha', tipo: 'date' },
          { k: 'categoria', label: 'Categoría', tipo: 'select', vacio: false, opciones: (cats || []).map((c) => [c, c]) },
          { k: 'descripcion', label: 'Descripción', ayuda: 'Ej: Recibo de luz de noviembre' },
          { k: 'monto', label: 'Monto (S/)', tipo: 'number', req: true },
        ]}
        onGuardar={async (d) => { const r = form.id ? await api.put(`/gastos/${form.id}`, d) : await api.post('/gastos', d); recargar(); return r; }} />}
    </>
  );
}

function Platos({ rango }) {
  const ruta = `/reportes/platos?desde=${rango.desde}&hasta=${rango.hasta}`;
  const { datos } = useDatos(ruta, [ruta]);
  if (!datos) return <Cargando />;
  if (!datos.length) return <Vacio texto="No hay ventas en estas fechas." />;
  return (
    <>
      <div className="filtros"><Boton variante="suave" onClick={() => exportarCSV('rentabilidad_platos', datos, [['nombre', 'Plato'], ['cantidad', 'Vendidos'], ['ingresos', 'Ingresos'], ['costo_unit', 'Costo unit.'], ['costo_total', 'Costo total'], ['margen', 'Margen %']])}>⬇️ Excel</Boton></div>
      <div className="tabla-cont">
        <table className="tabla">
          <thead><tr><th>Plato</th><th className="num">Vendidos</th><th className="num">Ingresos</th><th className="num">Costo unit.</th><th className="num">Ganancia aprox.</th><th className="num">Margen</th></tr></thead>
          <tbody>{datos.map((p) => (
            <tr key={p.producto_id}>
              <td><b>{p.nombre}</b></td><td className="num">{p.cantidad}</td><td className="num">{soles(p.ingresos)}</td>
              <td className="num">{p.costo_unit ? soles(p.costo_unit) : '—'}</td>
              <td className="num">{p.costo_unit ? soles(p.ingresos - p.costo_total) : '—'}</td>
              <td className="num">{p.margen != null ? <Etiqueta color={p.margen >= 55 ? 'verde' : p.margen >= 40 ? 'amarillo' : 'rojo'}>{p.margen}%</Etiqueta> : '—'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="txt-chico txt-gris mt">El costo sale de la receta de cada plato (Carta digital → Receta). Si un plato no tiene receta, no se puede calcular su margen.</p>
    </>
  );
}

export default function Finanzas() {
  const [tab, setTab] = useState('resumen');
  const [rango, setRango] = useRango(29);
  return (
    <>
      <Cab titulo="Costos y gastos" />
      <Tabs valor={tab} onCambio={setTab} opciones={[['resumen', '📊 Resumen'], ['gastos', '🧾 Gastos'], ['platos', '🍔 Rentabilidad por plato']]} />
      <RangoFechas desde={rango.desde} hasta={rango.hasta} onCambio={setRango} />
      {tab === 'resumen' && <Resumen rango={rango} />}
      {tab === 'gastos' && <Gastos rango={rango} />}
      {tab === 'platos' && <Platos rango={rango} />}
    </>
  );
}
