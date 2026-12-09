import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '@ccali/shared/api.js';
import { useDatos } from '@ccali/shared/sesion.jsx';
import { Boton, Campo, Cargando, Estrellas, useAccion } from '@ccali/shared/ui.jsx';
import { CabeceraPublica } from './Inicio.jsx';
import { mascotaSaludo } from '@ccali/shared/marca.js';

export function FormEncuesta({ codigo, onListo }) {
  const [d, setD] = useState({ comida: 0, servicio: 0, rapidez: 0, recomendaria: null, comentario: '' });
  const [ejecutar, ocupado] = useAccion();
  const listo = d.comida && d.servicio && d.rapidez && d.recomendaria !== null;
  const enviar = async () => {
    const r = await ejecutar(() => api.post(`/publico/encuesta/${codigo}`, d), '¡Gracias por tu opinión!');
    if (r) onListo?.();
  };
  return (
    <div className="col">
      {[['comida', '🍔 ¿Qué tal la comida?'], ['servicio', '😊 ¿Cómo te atendimos?'], ['rapidez', '⏱️ ¿Qué tan rápido fue?']].map(([k, t]) => (
        <div key={k} className="tarjeta centro">
          <div className="negrita mb" style={{ marginBottom: 6 }}>{t}</div>
          <div className="fila" style={{ justifyContent: 'center' }}><Estrellas valor={d[k]} onCambio={(v) => setD({ ...d, [k]: v })} tam="2.6rem" /></div>
        </div>
      ))}
      <div className="tarjeta centro">
        <div className="negrita mb" style={{ marginBottom: 6 }}>¿Nos recomendarías?</div>
        <div className="opciones" style={{ justifyContent: 'center' }}>
          <button className={`opcion ${d.recomendaria === true ? 'activa' : ''}`} onClick={() => setD({ ...d, recomendaria: true })}>👍 Sí</button>
          <button className={`opcion ${d.recomendaria === false ? 'activa' : ''}`} onClick={() => setD({ ...d, recomendaria: false })}>👎 No</button>
        </div>
      </div>
      <Campo label="¿Algo que quieras contarnos? (opcional)"><textarea value={d.comentario} maxLength={500} onChange={(e) => setD({ ...d, comentario: e.target.value })} /></Campo>
      <Boton grande bloque disabled={!listo} cargando={ocupado} onClick={enviar}>Enviar calificación</Boton>
    </div>
  );
}

export default function Encuesta() {
  const { codigo } = useParams();
  const { datos, error } = useDatos(`/publico/encuesta/${codigo}`);
  const [enviada, setEnviada] = useState(false);
  return (
    <div>
      <CabeceraPublica />
      <main className="login-caja">
        <img className="mascota" src={mascotaSaludo} alt="" />
        <h1 className="centro">Califícanos</h1>
        {error && <p className="centro txt-rojo negrita">{error}</p>}
        {!datos && !error && <Cargando />}
        {datos && (enviada || datos.respondida ? (
          <div className="centro">
            <p className="negrita" style={{ fontSize: '1.3rem' }}>¡Gracias! Tu opinión nos ayuda a mejorar. 💛</p>
            <Link className="btn btn-primario btn-grande" to="/">Volver al inicio</Link>
          </div>
        ) : datos.estado !== 'cerrado' ? (
          <p className="centro">Podrás calificar cuando tu pedido <b>#{datos.codigo}</b> esté entregado.</p>
        ) : (
          <>
            <p className="centro txt-gris">Pedido #{datos.codigo}</p>
            <FormEncuesta codigo={codigo} onListo={() => setEnviada(true)} />
          </>
        ))}
      </main>
    </div>
  );
}
