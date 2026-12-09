// Piezas reutilizables del panel de administración
import { useState } from 'react';
import { hoyISO, sumarDias } from '@ccali/shared/api.js';
import { Boton, Campo, Modal, useAccion } from '@ccali/shared/ui.jsx';

/**
 * Formulario genérico en modal.
 * campos: [{ k, label, tipo: 'text'|'number'|'select'|'check'|'textarea'|'date'|'time'|'password', opciones: [[v, txt]], ayuda, req }]
 */
export function FormModal({ titulo, campos, inicial = {}, onGuardar, onCerrar, textoOk = 'Guardar', extra }) {
  const [d, setD] = useState(inicial);
  const [ejecutar, ocupado] = useAccion();
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const guardar = async (e) => {
    e?.preventDefault();
    const r = await ejecutar(() => onGuardar(d), 'Guardado ✔');
    if (r !== undefined) onCerrar();
  };
  return (
    <Modal titulo={titulo} onCerrar={onCerrar}
      pie={<><Boton variante="suave" onClick={onCerrar}>Cancelar</Boton><Boton cargando={ocupado} onClick={guardar}>{textoOk}</Boton></>}>
      <form onSubmit={guardar}>
        {campos.filter((c) => !c.si || c.si(d)).map((c) => {
          const v = d[c.k] ?? '';
          if (c.tipo === 'check') return (
            <label key={c.k} className="check"><input type="checkbox" checked={!!d[c.k]} onChange={(e) => set(c.k, e.target.checked)} />{c.label}</label>
          );
          if (c.tipo === 'select') return (
            <Campo key={c.k} label={c.label} ayuda={c.ayuda}>
              <select value={v} onChange={(e) => set(c.k, e.target.value)}>
                {c.vacio !== false && <option value="">— Elegir —</option>}
                {c.opciones.map(([ov, ot]) => <option key={ov} value={ov}>{ot}</option>)}
              </select>
            </Campo>
          );
          if (c.tipo === 'textarea') return <Campo key={c.k} label={c.label} ayuda={c.ayuda}><textarea value={v} onChange={(e) => set(c.k, e.target.value)} /></Campo>;
          if (c.tipo === 'dias') return (
            <Campo key={c.k} label={c.label} ayuda={c.ayuda}>
              <div className="opciones">
                {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((n, i) => {
                  const sel = String(v).split(',').filter(Boolean);
                  const on = sel.includes(String(i));
                  return <button type="button" key={i} className={`opcion btn-mini ${on ? 'activa' : ''}`}
                    onClick={() => set(c.k, (on ? sel.filter((x) => x !== String(i)) : [...sel, String(i)]).sort().join(','))}>{n}</button>;
                })}
              </div>
            </Campo>
          );
          return (
            <Campo key={c.k} label={c.label} ayuda={c.ayuda} type={c.tipo || 'text'} value={v} step={c.tipo === 'number' ? c.step || 'any' : undefined}
              inputMode={c.tipo === 'number' ? 'decimal' : undefined} required={c.req} onChange={(e) => set(c.k, e.target.value)} />
          );
        })}
        {extra?.(d, set)}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/** Filtro de rango de fechas con atajos */
export function RangoFechas({ desde, hasta, onCambio, children }) {
  const h = hoyISO();
  return (
    <div className="filtros">
      <Campo label="Desde" type="date" value={desde} max={hasta} onChange={(e) => onCambio(e.target.value, hasta)} />
      <Campo label="Hasta" type="date" value={hasta} min={desde} onChange={(e) => onCambio(desde, e.target.value)} />
      <div className="opciones">
        <button className="opcion btn-mini" onClick={() => onCambio(h, h)}>Hoy</button>
        <button className="opcion btn-mini" onClick={() => onCambio(sumarDias(h, -6), h)}>7 días</button>
        <button className="opcion btn-mini" onClick={() => onCambio(sumarDias(h, -29), h)}>30 días</button>
        <button className="opcion btn-mini" onClick={() => onCambio(`${h.slice(0, 8)}01`, h)}>Este mes</button>
      </div>
      {children}
    </div>
  );
}

export function useRango(dias = 29) {
  const h = hoyISO();
  const [r, setR] = useState({ desde: sumarDias(h, -dias), hasta: h });
  return [r, (desde, hasta) => setR({ desde, hasta })];
}

export function Cab({ titulo, children, sub }) {
  return (
    <div className="pagina-cab">
      <div><h1>{titulo}</h1>{sub && <p className="txt-gris" style={{ margin: 0 }}>{sub}</p>}</div>
      <div className="fila no-imprimir">{children}</div>
    </div>
  );
}

/** Descarga una tabla como CSV (abre en Excel) */
export function exportarCSV(nombre, filas, columnas) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [columnas.map((c) => esc(c[1])).join(';'), ...filas.map((f) => columnas.map((c) => esc(typeof c[0] === 'function' ? c[0](f) : f[c[0]])).join(';'))].join('\n');
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${nombre}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
