import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useSesion, useDatos } from '@ccali/shared/sesion.jsx';
import { Boton, Cuadros, Marca } from '@ccali/shared/ui.jsx';
import { urlDeRol } from '@ccali/shared/apps.js';
import { DIAS } from '@ccali/shared/api.js';
import { mascota } from '@ccali/shared/marca.js';

export function PromoTarjeta({ p }) {
  const dias = p.dias ? p.dias.split(',').filter(Boolean).map((d) => DIAS[d]).join(' y ') : '';
  return (
    <div className="promo-tarjeta">
      <h4>{p.nombre}</h4>
      <p>{p.descripcion}</p>
      <p className="txt-chico" style={{ marginTop: 6, opacity: 0.85 }}>
        {dias && `Válido: ${dias}. `}{p.monto_minimo > 0 && `Consumo mínimo S/ ${Number(p.monto_minimo).toFixed(2)}. `}{p.canal !== 'todos' && `Solo ${p.canal}.`}
      </p>
    </div>
  );
}

export function CabeceraPublica() {
  const { usuario } = useSesion();
  const nav = useNavigate();
  const miCuenta = () => (usuario.rol === 'cliente' ? nav('/cuenta') : location.assign(urlDeRol(usuario.rol)));
  return (
    <>
      <Cuadros />
      <header className="cabecera" style={{ position: 'static' }}>
        <Link to="/" style={{ textDecoration: 'none' }}><Marca chico /></Link>
        {usuario
          ? <button className="btn btn-secundario btn-mini" onClick={miCuenta}>{usuario.rol === 'cliente' ? 'Mi cuenta' : 'Ir a mi app'}</button>
          : <button className="btn btn-secundario btn-mini" onClick={() => nav('/login')}>Ingresar</button>}
      </header>
    </>
  );
}

export default function Inicio() {
  const { config, usuario } = useSesion();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { datos: promos } = useDatos('/publico/promociones');
  const tel = config.telefono || '';
  const esCliente = usuario?.rol === 'cliente';
  // El QR de la mesa puede apuntar a /?mesa=N: se abre la carta en modo mesa
  if (params.get('mesa')) return <Navigate to={`/carta?mesa=${encodeURIComponent(params.get('mesa'))}`} replace />;
  return (
    <div>
      <CabeceraPublica />
      <section className="portada">
        <h1>{config.nombre || 'CCALI REST'}</h1>
        <p className="negrita txt-rojo" style={{ fontSize: '1.2rem', textTransform: 'uppercase' }}>{config.eslogan}</p>
        <div className="fila" style={{ justifyContent: 'center', gap: 0 }}>
          <span className="estallido">¡Pide<br />ya!</span>
          <img className="mascota" src={mascota} alt="Mascota de CCALI REST" />
        </div>
        <div className="portada-botones">
          <Boton grande onClick={() => nav('/carta')}>📖 Ver la carta</Boton>
          {config.delivery_activo === '1' && <Boton grande variante="secundario" onClick={() => nav(esCliente ? '/cuenta' : '/login?volver=/cuenta')}>🛵 Pedir delivery</Boton>}
          {config.reservas_activas === '1' && <Boton grande variante="secundario" onClick={() => nav(esCliente ? '/cuenta/reservas' : '/login?volver=/cuenta/reservas')}>📅 Reservar</Boton>}
          <Boton grande variante="secundario" onClick={() => nav(esCliente ? '/cuenta/puntos' : '/registro')}>⭐ Mis puntos</Boton>
        </div>
        {tel && (
          <div className="portada-botones mt">
            <a className="btn btn-exito btn-grande" href={`tel:${tel}`}>📞 Llamar {tel}</a>
            <a className="btn btn-secundario btn-grande" href={`https://wa.me/51${tel}`} target="_blank" rel="noreferrer">💬 Escribir por WhatsApp</a>
          </div>
        )}
        {promos?.length > 0 && (
          <div className="mt" style={{ textAlign: 'left' }}>
            <h3 className="centro">Promociones de hoy</h3>
            <div className="grid2">{promos.map((p) => <PromoTarjeta key={p.id} p={p} />)}</div>
          </div>
        )}
        <div className="tarjeta mt">
          <p className="negrita" style={{ margin: 0 }}>🕒 {config.horario}</p>
          {config.direccion && <p style={{ margin: '6px 0 0' }}>📍 {config.direccion}</p>}
          <p className="txt-gris txt-chico" style={{ margin: '6px 0 0' }}>Por cada S/ 1.00 de consumo acumulas {config.puntos_por_sol || 1} punto(s) para canjear premios.</p>
        </div>
        <p className="txt-chico txt-gris mt"><Link to="/login">Acceso del personal</Link></p>
      </section>
      <Cuadros />
    </div>
  );
}
