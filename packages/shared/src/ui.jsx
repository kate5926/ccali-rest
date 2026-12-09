import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { ESTADO, soles } from './api.js';
import { useConectado } from './sesion.jsx';
import { mascota, mascotaSaludo } from './marca.js';

/* ------------------------------ Avisos ------------------------------ */

const AvisoCtx = createContext(() => {});
export const useAviso = () => useContext(AvisoCtx);

export function AvisosProvider({ children }) {
  const [lista, setLista] = useState([]);
  const avisar = useCallback((texto, tipo = 'ok', ms = 3500) => {
    const id = Math.random();
    setLista((l) => [...l.slice(-3), { id, texto, tipo }]);
    setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), ms);
  }, []);
  return (
    <AvisoCtx.Provider value={avisar}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {lista.map((a) => (
          <div key={a.id} className={`aviso aviso-${a.tipo}`} onClick={() => setLista((l) => l.filter((x) => x.id !== a.id))}>
            {a.tipo === 'error' ? '⚠️ ' : a.tipo === 'info' ? '🔔 ' : '✅ '}{a.texto}
          </div>
        ))}
      </div>
    </AvisoCtx.Provider>
  );
}

/** Ejecuta una acción mostrando error si falla; evita doble clic */
export function useAccion() {
  const avisar = useAviso();
  const [ocupado, setOcupado] = useState(false);
  const ejecutar = async (fn, msgOk) => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const r = await fn();
      if (msgOk) avisar(msgOk);
      return r;
    } catch (e) {
      avisar(e.message, 'error', 5000);
      return undefined;
    } finally {
      setOcupado(false);
    }
  };
  return [ejecutar, ocupado];
}

/* ------------------------------ Básicos ------------------------------ */

export function Boton({ variante = 'primario', grande, bloque, cargando, children, className = '', ...p }) {
  return (
    <button
      className={`btn btn-${variante} ${grande ? 'btn-grande' : ''} ${bloque ? 'btn-bloque' : ''} ${className}`}
      disabled={cargando || p.disabled}
      {...p}
    >
      {cargando ? <span className="spinner" /> : children}
    </button>
  );
}

export function Campo({ label, ayuda, children, ...p }) {
  return (
    <label className="campo">
      <span className="campo-label">{label}</span>
      {children || <input {...p} />}
      {ayuda && <small className="campo-ayuda">{ayuda}</small>}
    </label>
  );
}

export function Modal({ titulo, onCerrar, children, pie, ancho }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar?.();
    document.addEventListener('keydown', esc);
    document.body.classList.add('sin-scroll');
    return () => { document.removeEventListener('keydown', esc); document.body.classList.remove('sin-scroll'); };
  }, [onCerrar]);
  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && onCerrar?.()}>
      <div className="modal" style={ancho ? { maxWidth: ancho } : undefined} role="dialog" aria-modal="true">
        <div className="modal-cab">
          <h3>{titulo}</h3>
          {onCerrar && <button className="modal-x" onClick={onCerrar} aria-label="Cerrar">✕</button>}
        </div>
        <div className="modal-cuerpo">{children}</div>
        {pie && <div className="modal-pie">{pie}</div>}
      </div>
    </div>
  );
}

const ConfirmCtx = createContext(null);
export const useConfirmar = () => useContext(ConfirmCtx);
export function ConfirmarProvider({ children }) {
  const [p, setP] = useState(null);
  const confirmar = useCallback((mensaje, { ok = 'Sí, continuar', peligro = false } = {}) =>
    new Promise((resolve) => setP({ mensaje, ok, peligro, resolve })), []);
  const cerrar = (v) => { p?.resolve(v); setP(null); };
  return (
    <ConfirmCtx.Provider value={confirmar}>
      {children}
      {p && (
        <Modal titulo="¿Estás seguro?" onCerrar={() => cerrar(false)}
          pie={<>
            <Boton variante="suave" onClick={() => cerrar(false)}>Cancelar</Boton>
            <Boton variante={p.peligro ? 'peligro' : 'primario'} onClick={() => cerrar(true)}>{p.ok}</Boton>
          </>}>
          <p style={{ fontSize: '1.1rem' }}>{p.mensaje}</p>
        </Modal>
      )}
    </ConfirmCtx.Provider>
  );
}

export function Tabs({ opciones, valor, onCambio, className = '' }) {
  return (
    <div className={`tabs ${className}`} role="tablist">
      {opciones.map(([v, txt, extra]) => (
        <button key={v} role="tab" aria-selected={valor === v} className={`tab ${valor === v ? 'activa' : ''}`} onClick={() => onCambio(v)}>
          {txt}{extra ? <span className="tab-num">{extra}</span> : null}
        </button>
      ))}
    </div>
  );
}

export const Etiqueta = ({ color = 'gris', children }) => <span className={`etq etq-${color}`}>{children}</span>;
export const EtiquetaEstado = ({ estado }) => <Etiqueta color={ESTADO[estado]?.color}>{ESTADO[estado]?.txt || estado}</Etiqueta>;

export function Cargando({ texto = 'Cargando…' }) {
  return <div className="cargando"><img src={mascotaSaludo} alt="" className="rebote" /><span>{texto}</span></div>;
}
export function Vacio({ texto, children }) {
  return <div className="vacio"><img src={mascota} alt="" /><p>{texto}</p>{children}</div>;
}
export function ErrorCarga({ error, onReintentar }) {
  return <div className="vacio"><p className="txt-rojo">⚠️ {error}</p><Boton variante="suave" onClick={onReintentar}>Reintentar</Boton></div>;
}

export function Stat({ titulo, valor, sub, icono, color }) {
  return (
    <div className={`stat ${color ? `stat-${color}` : ''}`}>
      <div className="stat-tit">{icono} {titulo}</div>
      <div className="stat-val">{valor}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Cuadros() { return <div className="cuadros" aria-hidden="true" />; }

export function Marca({ chico }) {
  return (
    <div className={`marca ${chico ? 'marca-chica' : ''}`}>
      <img src={mascota} alt="Mascota CCALI" />
      <span>CCALI<b> REST</b></span>
    </div>
  );
}

export function IndicadorConexion() {
  const ok = useConectado();
  return <span className={`conexion ${ok ? 'on' : 'off'}`} title={ok ? 'Conectado en tiempo real' : 'Reconectando…'}>{ok ? 'En línea' : 'Reconectando…'}</span>;
}

export function Estrellas({ valor = 0, onCambio, tam = '2rem' }) {
  return (
    <div className="estrellas" style={{ fontSize: tam }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={!onCambio} className={n <= valor ? 'on' : ''} onClick={() => onCambio?.(n)} aria-label={`${n} estrellas`}>★</button>
      ))}
    </div>
  );
}

export function Cantidad({ valor, onCambio, min = 1, max = 50 }) {
  return (
    <div className="cantidad">
      <button type="button" onClick={() => onCambio(Math.max(min, valor - 1))} aria-label="Menos">−</button>
      <span>{valor}</span>
      <button type="button" onClick={() => onCambio(Math.min(max, valor + 1))} aria-label="Más">+</button>
    </div>
  );
}

/** Gráfico de barras simple en SVG. series: [{clave, nombre, color}] */
export function Barras({ datos, series, etiqueta = (d) => d.fecha?.slice(5), alto = 220, formato = soles }) {
  const [hover, setHover] = useState(null);
  if (!datos?.length) return null;
  const max = Math.max(1, ...datos.flatMap((d) => series.map((s) => d[s.clave] || 0)));
  const W = Math.max(320, datos.length * (series.length * 14 + 12));
  const H = alto;
  const ancho = (W - 40) / datos.length;
  const barra = Math.min(22, (ancho - 6) / series.length);
  const paso = Math.max(1, Math.ceil(datos.length / 12));
  return (
    <div className="grafico">
      <div className="grafico-leyenda">
        {series.map((s) => <span key={s.clave}><i style={{ background: s.color }} />{s.nombre}</span>)}
        {hover !== null && <b>{etiqueta(datos[hover])}: {series.map((s) => `${s.nombre} ${formato(datos[hover][s.clave])}`).join(' · ')}</b>}
      </div>
      <div className="grafico-scroll">
        <svg viewBox={`0 0 ${W} ${H + 24}`} style={{ minWidth: Math.min(W, 900), width: '100%' }} role="img">
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line key={f} x1="36" x2={W} y1={H - H * f * 0.92} y2={H - H * f * 0.92} className="grafico-linea" />
          ))}
          <text x="0" y={H - H * 0.92 + 4} className="grafico-eje">{Math.round(max)}</text>
          {datos.map((d, i) => (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)}>
              <rect x={36 + i * ancho} y="0" width={ancho} height={H} fill="transparent" />
              {series.map((s, j) => {
                const h = ((d[s.clave] || 0) / max) * H * 0.92;
                return <rect key={s.clave} x={36 + i * ancho + (ancho - barra * series.length) / 2 + j * barra} y={H - h} width={barra - 2} height={h} rx="3" fill={s.color} opacity={hover === null || hover === i ? 1 : 0.45} />;
              })}
              {i % paso === 0 && <text x={36 + i * ancho + ancho / 2} y={H + 16} textAnchor="middle" className="grafico-eje">{etiqueta(d)}</text>}
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

/** Barra horizontal de progreso con etiqueta */
export function Progreso({ valor, max, color = 'var(--rojo)' }) {
  const pct = max ? Math.min(100, (valor / max) * 100) : 0;
  return <div className="progreso"><div style={{ width: `${pct}%`, background: color }} /></div>;
}

/** Código QR dibujado en un canvas */
export function QR({ texto, tam = 180 }) {
  const ref = useRef(null);
  useEffect(() => {
    let vivo = true;
    import('qrcode').then((QRCode) => {
      if (vivo && ref.current) QRCode.toCanvas(ref.current, texto, { width: tam, margin: 1, color: { dark: '#1d1d1b', light: '#ffffff' } });
    });
    return () => { vivo = false; };
  }, [texto, tam]);
  return <canvas ref={ref} width={tam} height={tam} className="qr" />;
}
