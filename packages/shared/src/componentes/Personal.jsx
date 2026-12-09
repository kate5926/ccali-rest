// Layout para celulares del personal + asistencia
import { useNavigate } from 'react-router-dom';
import { api, hora, fechaCorta, ROL } from '../api.js';
import { useSesion, useDatos } from '../sesion.jsx';
import { Boton, Marca, IndicadorConexion, useAccion, useConfirmar, Cargando, Etiqueta } from '../ui.jsx';
import { mascotaSaludo } from '../marca.js';

export function LayoutPersonal({ tabs, tab, onTab, children, sinNav, ancho }) {
  const { usuario, salir } = useSesion();
  const confirmar = useConfirmar();
  const nav = useNavigate();
  const cerrar = async () => { if (await confirmar('¿Cerrar sesión en este equipo?', { ok: 'Cerrar sesión' })) { salir(); nav('/login'); } };
  return (
    <div className={sinNav ? 'sin-nav' : ''}>
      <header className="cabecera">
        <Marca chico />
        <div className="cabecera-der">
          <IndicadorConexion />
          <div className="cabecera-usuario oculto-movil">{usuario?.nombre}<small>{ROL[usuario?.rol]}</small></div>
          {usuario?.rol === 'admin' && <button className="btn-icono" title="Volver al panel" onClick={() => nav('/admin')}>🏠</button>}
          <button className="btn-icono" style={{ width: 'auto', padding: '0 12px', fontSize: '.9rem', fontWeight: 800 }} title="Cerrar sesión" onClick={cerrar}>Salir</button>
        </div>
      </header>
      <main className={`contenido ${ancho ? 'contenido-ancho' : ''}`}>{children}</main>
      {!sinNav && tabs && (
        <nav className="nav-inferior">
          {tabs.map(([v, ico, txt, burbuja]) => (
            <button key={v} className={tab === v ? 'activa' : ''} onClick={() => onTab(v)}>
              <span className="ico">{ico}</span>{txt}
              {burbuja ? <span className="burbuja">{burbuja}</span> : null}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

export function Asistencia() {
  const { usuario } = useSesion();
  const { datos, recargar } = useDatos('/asistencia/yo');
  const [ejecutar, ocupado] = useAccion();
  const confirmar = useConfirmar();
  if (!datos) return <Cargando />;
  const h = datos.hoy;
  const accion = !h ? 'entrada' : !h.salida ? 'salida' : null;
  const marcar = async () => {
    if (accion === 'salida' && !(await confirmar('¿Marcar tu SALIDA? Ya no podrás volver a marcar hoy.', { ok: 'Marcar salida' }))) return;
    const r = await ejecutar(() => api.post('/asistencia/marcar'), accion === 'entrada' ? '¡Buen turno! Entrada registrada' : 'Salida registrada. ¡Hasta mañana!');
    if (r) recargar();
  };
  return (
    <div className="col">
      <div className="tarjeta centro">
        <img src={mascotaSaludo} alt="" style={{ height: 110 }} />
        <h2>Hola, {usuario.nombre.split(' ')[0]}</h2>
        <p className="txt-gris">Hora de entrada: <b>{datos.hora_entrada}</b></p>
        {h?.entrada && <p>Entrada: <b>{hora(h.entrada)}</b> {h.tardanza_min > 0 && <Etiqueta color="rojo">{h.tardanza_min} min tarde</Etiqueta>}</p>}
        {h?.salida && <p>Salida: <b>{hora(h.salida)}</b></p>}
        {accion ? (
          <Boton grande bloque variante={accion === 'entrada' ? 'exito' : 'primario'} cargando={ocupado} onClick={marcar}>
            {accion === 'entrada' ? '✅ Marcar ENTRADA' : '🏁 Marcar SALIDA'}
          </Boton>
        ) : <p className="negrita txt-verde">Turno de hoy completo ✔</p>}
      </div>
      <div className="tarjeta">
        <h3>Mis últimos días</h3>
        {datos.ultimos.map((a) => (
          <div key={a.id} className="fila-entre ticket-linea">
            <b>{fechaCorta(a.fecha)}</b>
            <span>{hora(a.entrada)} – {a.salida ? hora(a.salida) : '—'}</span>
            {a.tardanza_min > 0 ? <Etiqueta color="rojo">{a.tardanza_min} min</Etiqueta> : <Etiqueta color="verde">Puntual</Etiqueta>}
          </div>
        ))}
        {!datos.ultimos.length && <p className="txt-gris">Aún no hay registros.</p>}
      </div>
    </div>
  );
}
