// App del mesero (pensada para usarse con una mano en el celular)
import { useEffect, useState } from 'react';
import { api, soles, hora, minutosDesde } from '@ccali/shared/api.js';
import { useSesion, useDatos, useTiempoReal, sonar } from '@ccali/shared/sesion.jsx';
import { Boton, Cargando, Vacio, ErrorCarga, useAviso, useAccion } from '@ccali/shared/ui.jsx';
import { LayoutPersonal, Asistencia } from '@ccali/shared/componentes/Personal.jsx';
import { CobrarModal, TarjetaPedido } from '@ccali/shared/componentes/Pedido.jsx';
import { TomaPedido, claveCarritoMesa, CLAVE_CARRITO_LLEVAR, unidadesSinEnviar } from './TomaPedido.jsx';
import { DetalleMesa, NuevoParaLlevar, Canjes } from './Paneles.jsx';

// La pantalla abierta (qué mesa se está atendiendo) también se guarda: al recargar, se vuelve a ella.
const CLAVE_VISTA = 'ccali_mesero_vista';
const leerVista = () => { try { return JSON.parse(localStorage.getItem(CLAVE_VISTA)); } catch { return null; } };
const guardarVista = (v) => { try { v ? localStorage.setItem(CLAVE_VISTA, JSON.stringify(v)) : localStorage.removeItem(CLAVE_VISTA); } catch { /* modo privado */ } };

function Mesa({ m, onClick }) {
  const p = m.pedido;
  const clase = p ? (p.estado === 'listo' ? 'lista' : 'ocupada') : m.reserva ? 'reservada' : 'libre';
  const sinEnviar = unidadesSinEnviar(claveCarritoMesa(m.id));
  return (
    <button className={`mesa ${clase}`} onClick={onClick} aria-label={`Mesa ${m.numero}`}>
      <span className="mesa-num">{m.numero}</span>
      <span className="mesa-info">
        {p ? <>{soles(p.total)}<br />{p.estado === 'listo' ? '🔔 LISTO' : p.estado === 'servido' ? 'Servido' : `${minutosDesde(p.creado)} min`}</>
          : m.reserva ? <>📅 Reserva {m.reserva.hora}</> : <>{m.capacidad} pers.</>}
        {sinEnviar > 0 && <><br /><span className="mesa-borrador">✏️ {sinEnviar} sin enviar</span></>}
      </span>
    </button>
  );
}

function MapaMesas({ mesas, usuario, onMesa }) {
  if (!mesas.datos && mesas.error) return <ErrorCarga error={mesas.error} onReintentar={mesas.recargar} />;
  if (!mesas.datos) return <Cargando texto="Cargando mesas…" />;
  const activas = mesas.datos.filter((m) => m.activa);
  const zonas = [...new Set(activas.map((m) => m.zona || 'Salón'))];
  return (
    <>
      <div className="fila-entre"><h2 style={{ margin: 0 }}>Mesas</h2><span className="txt-gris">Hola, {usuario.nombre.split(' ')[0]}</span></div>
      <div className="leyenda">
        <span><i style={{ background: '#b9e6c9' }} />Libre</span><span><i style={{ background: 'var(--rojo)' }} />Ocupada</span>
        <span><i style={{ background: 'var(--verde)' }} />Pedido listo</span><span><i style={{ background: 'var(--azul)' }} />Reservada</span>
      </div>
      {!activas.length && <Vacio texto="Aún no hay mesas. Pide al administrador que las cree." />}
      {zonas.map((z) => {
        const deZona = activas.filter((m) => (m.zona || 'Salón') === z);
        return (
          <section key={z} className="mb">
            {zonas.length > 1 && <h3 className="zona-titulo">{z} <small className="txt-gris">· {deZona.filter((m) => !m.pedido).length} libres</small></h3>}
            <div className="mesas">{deZona.map((m) => <Mesa key={m.id} m={m} onClick={() => onMesa(m)} />)}</div>
          </section>
        );
      })}
    </>
  );
}

export default function Mesero() {
  const { usuario } = useSesion();
  const avisar = useAviso();
  const [tab, setTab] = useState('mesas');
  const [vista, setVistaEstado] = useState(leerVista); // {tipo:'mesa', mesa} | {tipo:'llevar', datos}
  const [detalle, setDetalle] = useState(null);
  const [llevar, setLlevar] = useState(false);
  const mesas = useDatos('/mesas');
  const activos = useDatos('/pedidos/activos');
  const llamados = useDatos('/llamados');
  const [ejecutar] = useAccion();

  const setVista = (v) => { guardarVista(v); setVistaEstado(v); };
  const recargar = () => { mesas.recargar(); activos.recargar(); };
  const recargarTodo = () => { recargar(); llamados.recargar(); };
  useTiempoReal({
    pedido: recargar,
    pedido_nuevo: recargar,
    mesas: mesas.recargar,
    pedido_listo: (p) => {
      sonar('listo');
      avisar(`${p.tipo === 'mesa' ? `Mesa ${p.mesa_numero}` : `Pedido #${p.codigo}`} está LISTO para servir`, 'info', 8000);
      recargar();
    },
    llamado_mesa: (l) => {
      sonar('aviso');
      avisar(`🙋 Mesa ${l.mesa} llama: ${l.motivo}`, 'info', 10000);
      llamados.recargar();
    },
    llamado_atendido: llamados.recargar,
  }, recargarTodo);

  // Si la mesa guardada ya no existe (la desactivaron), no quedarse en una pantalla rota
  useEffect(() => {
    if (vista?.tipo === 'mesa' && mesas.datos && !mesas.datos.some((m) => m.id === vista.mesa.id && m.activa)) setVista(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesas.datos]);

  const listos = (activos.datos || []).filter((p) => p.estado === 'listo' && p.tipo !== 'delivery');
  const llevarActivos = (activos.datos || []).filter((p) => p.tipo !== 'mesa');
  const pendientes = llamados.datos || [];
  const atender = (l) => ejecutar(() => api.patch(`/llamados/${l.id}/atender`), `Mesa ${l.mesa} atendida`).then(llamados.recargar);

  const abrirMesa = (m) => {
    if (!m.pedido) return setVista({ tipo: 'mesa', mesa: { id: m.id, numero: m.numero } });
    const ped = activos.datos?.find((x) => x.id === m.pedido.id);
    if (ped) setDetalle({ mesa: m, pedidoId: ped.id, copia: ped });
    else recargar();
  };

  if (vista) {
    const esMesa = vista.tipo === 'mesa';
    return (
      <LayoutPersonal sinNav>
        <TomaPedido
          titulo={esMesa ? `Mesa ${vista.mesa.numero}` : vista.datos.tipo === 'delivery' ? `Delivery · ${vista.datos.cliente_nombre}` : `Recojo · ${vista.datos.cliente_nombre}`}
          clave={esMesa ? claveCarritoMesa(vista.mesa.id) : CLAVE_CARRITO_LLEVAR}
          onVolver={() => setVista(null)}
          onEnviar={async (items) => {
            const r = await api.post('/pedidos', esMesa ? { tipo: 'mesa', mesa_id: vista.mesa.id, items } : { ...vista.datos, items });
            setVista(null);
            recargar();
            return r;
          }}
        />
      </LayoutPersonal>
    );
  }

  const tabs = [
    ['mesas', '🍽️', 'Mesas'],
    ['listos', '🔔', 'Listos', listos.length + pendientes.length || null],
    ['llevar', '🛍️', 'Llevar'],
    ['canjes', '🎁', 'Canjes'],
    ['asistencia', '🕒', 'Asistencia'],
  ];
  // Al cobrar, el pedido sale de "activos": se usa la copia para no cerrar la ventana con el QR de la encuesta
  const pedidoDetalle = detalle && (activos.datos?.find((x) => x.id === detalle.pedidoId) || detalle.copia);

  return (
    <LayoutPersonal tabs={tabs} tab={tab} onTab={setTab}>
      {tab === 'mesas' && <MapaMesas mesas={mesas} usuario={usuario} onMesa={abrirMesa} />}

      {tab === 'listos' && (
        <div className="lista">
          <h2>Para atender</h2>
          {pendientes.map((l) => (
            <div key={l.id} className="tarjeta tarjeta-borde fila-entre">
              <div><b>🙋 Mesa {l.mesa}</b> — {l.motivo}<div className="txt-gris txt-chico">{hora(l.hora)} · hace {minutosDesde(l.hora)} min</div></div>
              <Boton variante="suave" onClick={() => atender(l)}>✔ Atendido</Boton>
            </div>
          ))}
          {listos.map((p) => (
            <TarjetaPedido key={p.id} p={p}>
              {p.tipo === 'mesa'
                ? <Boton variante="azul" onClick={() => ejecutar(() => api.patch(`/pedidos/${p.id}/servido`), 'Servido').then(recargar)}>🍽️ Servido</Boton>
                : <Boton variante="exito" onClick={() => setDetalle({ pedidoId: p.id, copia: p, cobrar: true })}>💰 Entregar y cobrar</Boton>}
            </TarjetaPedido>
          ))}
          {!listos.length && !pendientes.length && <Vacio texto="Nada pendiente por servir. ¡Todo al día!" />}
        </div>
      )}

      {tab === 'llevar' && (
        <div className="lista">
          <div className="fila-entre"><h2 style={{ margin: 0 }}>Para llevar</h2><Boton onClick={() => setLlevar(true)}>➕ Nuevo</Boton></div>
          {unidadesSinEnviar(CLAVE_CARRITO_LLEVAR) > 0 && (
            <div className="tarjeta tarjeta-borde">✏️ Tienes un pedido para llevar sin enviar. Toca <b>➕ Nuevo</b> para terminarlo.</div>
          )}
          {llevarActivos.map((p) => (
            <TarjetaPedido key={p.id} p={p}>
              {p.tipo === 'recojo' && ['listo', 'servido'].includes(p.estado) && <Boton variante="exito" onClick={() => setDetalle({ pedidoId: p.id, copia: p, cobrar: true })}>💰 Cobrar</Boton>}
            </TarjetaPedido>
          ))}
          {!llevarActivos.length && <Vacio texto="No hay pedidos para llevar en curso." />}
        </div>
      )}

      {tab === 'canjes' && <Canjes />}
      {tab === 'asistencia' && <Asistencia />}

      {llevar && <NuevoParaLlevar onCerrar={() => setLlevar(false)} onCrear={(d) => { setLlevar(false); setVista({ tipo: 'llevar', datos: d }); }} />}

      {pedidoDetalle && (detalle.cobrar
        ? <CobrarModal pedido={pedidoDetalle} onCerrar={() => { setDetalle(null); recargar(); }} onCobrado={recargar} />
        : <DetalleMesa mesa={detalle.mesa} pedido={pedidoDetalle} recargar={recargar} onCerrar={() => setDetalle(null)}
            onAgregar={() => { setVista({ tipo: 'mesa', mesa: { id: detalle.mesa.id, numero: detalle.mesa.numero } }); setDetalle(null); }} />)}
    </LayoutPersonal>
  );
}
