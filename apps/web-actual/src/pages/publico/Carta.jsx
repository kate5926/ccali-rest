// Carta digital pública (se abre con el QR de cada mesa: /carta?mesa=5)
import { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { api } from '@ccali/shared/api.js';
import { useSesion } from '@ccali/shared/sesion.jsx';
import { useCarta } from '@ccali/shared/componentes/Carta.jsx';
import { Boton, Modal, Cargando, Cuadros, useAviso, useAccion, ErrorCarga } from '@ccali/shared/ui.jsx';
import { CabeceraPublica } from './Inicio.jsx';
import { mascotaSaludo } from '@ccali/shared/marca.js';

const MOTIVOS = ['🙋 Quiero hacer mi pedido', '🧾 Pedir la cuenta', '🧻 Servilletas / cubiertos', '💬 Otra consulta'];

export default function Carta() {
  const [params] = useSearchParams();
  const mesa = params.get('mesa');
  const { carta, error, recargar } = useCarta();
  const { usuario, config } = useSesion();
  const nav = useNavigate();
  const avisar = useAviso();
  const [llamar, setLlamar] = useState(false);
  const [ejecutar, ocupado] = useAccion();

  const enviarLlamado = async (motivo) => {
    const r = await ejecutar(() => api.post(`/publico/mesas/${mesa}/llamar`, { motivo: motivo.replace(/^\S+\s/, '') }));
    if (r) { avisar('¡Listo! Un mesero viene a tu mesa'); setLlamar(false); }
  };

  return (
    <div>
      <CabeceraPublica />
      <main className="contenido" style={{ paddingBottom: 100, maxWidth: 820 }}>
        <div className="centro">
          <img src={mascotaSaludo} alt="" style={{ height: 120 }} />
          <h1 style={{ fontSize: '3rem', margin: 0 }}>Nuestra carta</h1>
          {mesa && <p className="negrita" style={{ fontSize: '1.3rem' }}>Estás en la <span className="txt-rojo">Mesa {mesa}</span></p>}
        </div>
        {error && <ErrorCarga error={error} onReintentar={recargar} />}
        {!carta ? <Cargando texto="Cargando carta…" /> : carta.map((c) => (
          <section key={c.id}>
            <div className="carta-cat"><span style={{ fontSize: '2rem' }}>{c.icono}</span><h2>{c.nombre}</h2></div>
            <div className="carta-tabla">
              {c.productos.map((p) => (
                <div key={p.id} className={`carta-fila ${p.disponible ? '' : 'agotado'}`}>
                  <div>
                    <div className="producto-nombre">{p.nombre} {!p.disponible && <span className="etq etq-rojo">Agotado</span>}</div>
                    {p.descripcion && <div className="producto-desc">{p.descripcion}</div>}
                  </div>
                  <div className="precios">
                    {p.precio2 != null ? (
                      <><div className="centro"><small>{p.nombre_precio1}</small>{p.precio}</div><div className="centro"><small>{p.nombre_precio2}</small>{p.precio2}</div></>
                    ) : <div>{p.precio}</div>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
        <p className="centro txt-gris mt">Precios en soles (S/). {config.horario}</p>
        {!mesa && config.delivery_activo === '1' && (
          <Boton grande bloque className="mt" onClick={() => nav(usuario?.rol === 'cliente' ? '/cliente' : '/login?volver=/cliente')}>🛵 Pedir delivery</Boton>
        )}
      </main>
      <Cuadros />
      {mesa && <Boton grande className="boton-flotante" onClick={() => setLlamar(true)}>🙋 Llamar al mesero</Boton>}
      {llamar && (
        <Modal titulo={`Mesa ${mesa}`} onCerrar={() => setLlamar(false)}>
          <p>¿Qué necesitas?</p>
          <div className="col">
            {MOTIVOS.map((m) => <Boton key={m} variante="secundario" grande cargando={ocupado} onClick={() => enviarLlamado(m)}>{m}</Boton>)}
          </div>
        </Modal>
      )}
    </div>
  );
}

