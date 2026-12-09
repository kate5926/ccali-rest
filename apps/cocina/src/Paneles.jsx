// Paneles de la cocina: agotados, platos reservados y resumen para cocinar en lote
import { useState } from 'react';
import { api, fechaCorta, hoyISO, sumarDias } from '@ccali/shared/api.js';
import { useDatos, useTiempoReal } from '@ccali/shared/sesion.jsx';
import { Modal, Cargando, ErrorCarga, Tabs, Vacio, useAccion, useAviso } from '@ccali/shared/ui.jsx';

/** Platos de un pedido que pasan por cocina (sin bebidas, regalos ni anulados) */
export const platosEnCocina = (p) => p.items.filter((i) => i.estado !== 'anulado' && !i.es_regalo && i.va_a_cocina);

/** Marcar o desmarcar productos agotados. Se actualiza al instante en todas las apps. */
export function Agotados({ onCerrar }) {
  const { datos, error, recargar } = useDatos('/productos');
  const [ejecutar, ocupado] = useAccion();
  const avisar = useAviso();
  useTiempoReal({ carta: recargar }, recargar, 0);
  const cambiar = async (p) => {
    const r = await ejecutar(() => api.patch(`/productos/${p.id}/disponible`, { disponible: !p.disponible }));
    if (r) { avisar(p.disponible ? `"${p.nombre}" marcado como agotado` : `"${p.nombre}" disponible otra vez`); recargar(); }
  };
  const agotados = (datos || []).filter((p) => !p.disponible).length;
  return (
    <Modal titulo={`Productos agotados${agotados ? ` (${agotados})` : ''}`} onCerrar={onCerrar} ancho="760px">
      <p className="txt-gris">Toca un producto para marcarlo como <b>agotado</b>: sale de la carta y nadie podrá pedirlo. Tócalo otra vez cuando vuelva a haber.</p>
      {!datos && error ? <ErrorCarga error={error} onReintentar={recargar} /> : !datos ? <Cargando /> : (
        <div className="grid3">
          {datos.map((p) => (
            <button key={p.id} disabled={ocupado} className={`opcion ${p.disponible ? '' : 'activa'}`} style={{ textAlign: 'left', minHeight: 56 }} onClick={() => cambiar(p)}>
              {p.disponible ? '✅' : '⛔'} {p.nombre}{!p.disponible && <small className="negrita"> · AGOTADO</small>}
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

/** Platos reservados para hoy, mañana y pasado mañana, con el total a preparar */
export function ReservasCocina({ onCerrar }) {
  const hoy = hoyISO();
  const [fecha, setFecha] = useState(hoy);
  const { datos, error, recargar } = useDatos(`/reservas/cocina?fecha=${fecha}`, [fecha]);
  useTiempoReal({ reserva: recargar }, recargar, 0);
  return (
    <Modal titulo="Platos reservados" onCerrar={onCerrar} ancho="760px">
      <Tabs valor={fecha} onCambio={setFecha} opciones={[[hoy, 'Hoy'], [sumarDias(hoy, 1), 'Mañana'], [sumarDias(hoy, 2), 'Pasado mañana']]} />
      {!datos && error ? <ErrorCarga error={error} onReintentar={recargar} /> : !datos ? <Cargando /> : !datos.reservas.length ? (
        <Vacio texto={`No hay platos reservados para el ${fechaCorta(fecha)}.`} />
      ) : (
        <>
          <div className="tarjeta mb mt">
            <h3>Total a preparar</h3>
            {datos.totales.map((t) => <div key={t.nombre} className="ticket-linea"><span className="ticket-cant">{t.cantidad}</span><b>{t.nombre}</b></div>)}
          </div>
          {datos.reservas.map((r) => (
            <div key={r.id} className="tarjeta mb">
              <div className="fila-entre"><b>🕒 {r.hora} · {r.nombre}</b><span>{r.personas} pers.{r.mesa_numero ? ` · Mesa ${r.mesa_numero}` : ''}</span></div>
              {r.items.map((i) => <div key={i.id}>{i.cantidad}× {i.nombre}{i.variante ? ` (${i.variante})` : ''}{i.notas ? ` — ⚠️ ${i.notas}` : ''}</div>)}
              {r.notas && <div className="ticket-nota">📌 {r.notas}</div>}
            </div>
          ))}
        </>
      )}
    </Modal>
  );
}

/** Cuántas unidades de cada plato faltan preparar, sumando todos los pedidos */
export function Resumen({ pedidos }) {
  const grupos = new Map();
  for (const p of pedidos) {
    for (const i of platosEnCocina(p)) {
      if (i.estado === 'listo') continue;
      const clave = `${i.nombre}${i.variante ? ` (${i.variante})` : ''}`;
      const g = grupos.get(clave) || { nombre: clave, total: 0, enCola: 0, preparando: 0, notas: [] };
      g.total += i.cantidad;
      if (i.estado === 'preparando') g.preparando += i.cantidad; else g.enCola += i.cantidad;
      if (i.notas) g.notas.push(`${i.cantidad}× ${i.notas}`);
      grupos.set(clave, g);
    }
  }
  const lista = [...grupos.values()].sort((a, b) => b.total - a.total);
  if (!lista.length) return <Vacio texto="No hay platos pendientes. ¡Todo al día!" />;
  return (
    <div className="kds-resumen">
      <p className="txt-gris centro">Unidades pendientes de todos los pedidos, para cocinar en lote.</p>
      {lista.map((g) => (
        <div key={g.nombre} className="kds-resumen-fila">
          <span className="kds-resumen-cant">{g.total}</span>
          <div className="crece">
            <b>{g.nombre}</b>
            <div className="txt-chico txt-gris">{g.enCola ? `${g.enCola} en cola` : ''}{g.enCola && g.preparando ? ' · ' : ''}{g.preparando ? `${g.preparando} preparando` : ''}</div>
            {g.notas.map((n, k) => <div key={k} className="ticket-nota">⚠️ {n}</div>)}
          </div>
        </div>
      ))}
    </div>
  );
}
