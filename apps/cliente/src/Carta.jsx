// Carta digital pública. Con el QR de cada mesa (/carta?mesa=5 o /?mesa=5) entra en
// "modo mesa": se muestra el número de mesa y un botón grande para llamar al mesero.
import { useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { api, soles } from '@ccali/shared/api.js';
import { useSesion } from '@ccali/shared/sesion.jsx';
import { useCarta } from '@ccali/shared/componentes/Carta.jsx';
import { Boton, Modal, Cargando, Cuadros, Vacio, Tabs, useAviso, useAccion, ErrorCarga } from '@ccali/shared/ui.jsx';
import { CabeceraPublica } from './Inicio.jsx';
import { mascotaSaludo } from '@ccali/shared/marca.js';

export const MOTIVOS = [
  ['🙋', 'Quiero hacer mi pedido'],
  ['🧾', 'Pedir la cuenta'],
  ['🧻', 'Servilletas / cubiertos'],
  ['💬', 'Otra consulta'],
];

const normal = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Botón flotante "Llamar al mesero" con sus motivos */
export function LlamarMesero({ mesa }) {
  const avisar = useAviso();
  const [abierto, setAbierto] = useState(false);
  const [ejecutar, ocupado] = useAccion();
  const enviar = async (motivo) => {
    const r = await ejecutar(() => api.post(`/publico/mesas/${mesa}/llamar`, { motivo }));
    if (!r) return;
    avisar(r.repetido ? 'Ya avisamos al mesero, en un momento llega 🙌' : '¡Listo! Un mesero viene a tu mesa');
    setAbierto(false);
  };
  return (
    <>
      <Boton grande className="boton-flotante" onClick={() => setAbierto(true)}>🙋 Llamar al mesero</Boton>
      {abierto && (
        <Modal titulo={`Mesa ${mesa}`} onCerrar={() => setAbierto(false)}>
          <p className="negrita">¿Qué necesitas?</p>
          <div className="col">
            {MOTIVOS.map(([ico, m]) => <Boton key={m} variante="secundario" grande cargando={ocupado} onClick={() => enviar(m)}>{ico} {m}</Boton>)}
          </div>
        </Modal>
      )}
    </>
  );
}

export default function Carta() {
  const [params] = useSearchParams();
  const mesa = params.get('mesa');
  const { carta, error, recargar } = useCarta();
  const { usuario, config } = useSesion();
  const nav = useNavigate();
  const [buscar, setBuscar] = useState('');
  const [cat, setCat] = useState('todas');

  const secciones = useMemo(() => {
    if (!carta) return [];
    const q = normal(buscar.trim());
    return carta
      .filter((c) => q || cat === 'todas' || String(c.id) === cat)
      .map((c) => ({ ...c, productos: c.productos.filter((p) => !q || normal(`${p.nombre} ${p.descripcion}`).includes(q)) }))
      .filter((c) => c.productos.length);
  }, [carta, buscar, cat]);

  return (
    <div>
      <CabeceraPublica />
      <main className="contenido" style={{ paddingBottom: 110, maxWidth: 820 }}>
        <div className="centro">
          <img src={mascotaSaludo} alt="" style={{ height: 110 }} />
          <h1 style={{ fontSize: '3rem', margin: 0 }}>Nuestra carta</h1>
          {mesa && <p className="negrita" style={{ fontSize: '1.4rem', margin: '4px 0' }}>Estás en la <span className="txt-rojo">Mesa {mesa}</span></p>}
        </div>
        {error && <ErrorCarga error={error} onReintentar={recargar} />}
        {!carta && !error ? <Cargando texto="Cargando carta…" /> : carta && (
          <>
            <input className="input mb" type="search" placeholder="🔎 Buscar un plato o bebida" value={buscar} onChange={(e) => setBuscar(e.target.value)} aria-label="Buscar en la carta" />
            {!buscar && <Tabs className="mb" valor={cat} onCambio={setCat} opciones={[['todas', 'Todo'], ...carta.map((c) => [String(c.id), `${c.icono || ''} ${c.nombre}`])]} />}
            {!secciones.length && <Vacio texto={`No encontramos “${buscar}”. Prueba con otra palabra.`} />}
            {secciones.map((c) => (
              <section key={c.id}>
                <div className="carta-cat"><span style={{ fontSize: '2rem' }}>{c.icono}</span><h2>{c.nombre}</h2></div>
                <div className="carta-tabla">
                  {c.productos.map((p) => (
                    <div key={p.id} className={`carta-fila ${p.disponible ? '' : 'agotado'}`}>
                      <div>
                        <div className="producto-nombre">{p.nombre} {!p.disponible && <span className="etq etq-gris">Agotado por hoy</span>}</div>
                        {p.descripcion && <div className="producto-desc">{p.descripcion}</div>}
                      </div>
                      <div className="precios">
                        {p.precio2 != null ? (
                          <><div className="centro"><small>{p.nombre_precio1}</small>{soles(p.precio)}</div><div className="centro"><small>{p.nombre_precio2}</small>{soles(p.precio2)}</div></>
                        ) : <div>{soles(p.precio)}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
        <p className="centro txt-gris mt">Precios en soles. {config.horario}</p>
        {!mesa && config.delivery_activo === '1' && (
          <Boton grande bloque className="mt" onClick={() => nav(usuario?.rol === 'cliente' ? '/cuenta' : '/login?volver=/cuenta')}>🛵 Pedir delivery</Boton>
        )}
      </main>
      <Cuadros />
      {mesa && <LlamarMesero mesa={mesa} />}
    </div>
  );
}
