import { Link, useNavigate } from 'react-router-dom';
import { useSesion, useDatos } from '@ccali/shared/sesion.jsx';
import { Boton, Cuadros, Marca } from '@ccali/shared/ui.jsx';
import { INICIO_ROL, irA } from '../../App.jsx';
import { DIAS } from '@ccali/shared/api.js';
import { mascota } from '@ccali/shared/marca.js';

export function PromoTarjeta({ p }) {
  const dias = p.dias ? p.dias.split(',').filter(Boolean).map((d) => DIAS[d]).join(' y ') : '';
  return (
    <div className="promo-tarjeta">
      <h4>{p.nombre}</h4>
      <p>{p.descripcion}</p>
      <p className="txt-chico" style={{ marginTop: 6, opacity: 0.85 }}>
        {dias && `Válido: ${dias}. `}{p.monto_minimo > 0 && `Consumo mínimo S/ ${p.monto_minimo}. `}{p.canal !== 'todos' && `Solo ${p.canal}.`}
      </p>
    </div>
  );
}

export function CabeceraPublica() {
  const { usuario } = useSesion();
  const nav = useNavigate();
  return (
    <>
      <Cuadros />
      <header className="cabecera" style={{ position: 'static' }}>
        <Link to="/" style={{ textDecoration: 'none' }}><Marca chico /></Link>
        {usuario
          ? <button className="btn btn-secundario btn-mini" onClick={() => irA(nav, INICIO_ROL[usuario.rol])}>Mi cuenta</button>
          : <button className="btn btn-secundario btn-mini" onClick={() => nav('/login')}>Ingresar</button>}
      </header>
    </>
  );
}

export default function Inicio() {
  const { config, usuario } = useSesion();
  const nav = useNavigate();
  const { datos: promos } = useDatos('/publico/promociones');
  const tel = config.telefono || '';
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
        <h2 style={{ fontSize: '3rem', marginTop: 10 }}>Conoce el menú</h2>
        <div className="portada-botones">
          <Boton grande onClick={() => nav('/carta')}>📖 Ver la carta</Boton>
          {config.delivery_activo === '1' && <Boton grande variante="secundario" onClick={() => nav(usuario?.rol === 'cliente' ? '/cliente' : '/login?volver=/cliente')}>🛵 Pedir delivery</Boton>}
          {config.reservas_activas === '1' && <Boton grande variante="secundario" onClick={() => nav(usuario?.rol === 'cliente' ? '/cliente/reservas' : '/login?volver=/cliente/reservas')}>📅 Reservar</Boton>}
          <Boton grande variante="secundario" onClick={() => nav(usuario?.rol === 'cliente' ? '/cliente/puntos' : '/registro')}>⭐ Mis puntos</Boton>
        </div>
        {promos?.length > 0 && (
          <div className="mt" style={{ textAlign: 'left' }}>
            <h3 className="centro">Promociones de hoy</h3>
            <div className="grid2">{promos.map((p) => <PromoTarjeta key={p.id} p={p} />)}</div>
          </div>
        )}
        <div className="tarjeta mt">
          <p className="negrita" style={{ margin: 0 }}>🕒 {config.horario}</p>
          {tel && <p style={{ margin: '6px 0 0' }}>📞 Pide a domicilio al <a href={`tel:${tel}`} className="negrita">{tel}</a> · <a href={`https://wa.me/51${tel}`} target="_blank" rel="noreferrer">WhatsApp</a></p>}
          <p className="txt-gris txt-chico" style={{ margin: '6px 0 0' }}>Por cada S/ 1 de consumo acumulas {config.puntos_por_sol || 1} punto(s) para canjear premios.</p>
        </div>
        <p className="txt-chico txt-gris mt"><Link to="/login">Acceso del personal</Link></p>
      </section>
      <Cuadros />
    </div>
  );
}
