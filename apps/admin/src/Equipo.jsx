// Asistencia del personal, usuarios y configuración
import { useState, useEffect } from 'react';
import { api, fechaCorta, hora, ROL } from '@ccali/shared/api.js';
import { useDatos, useTiempoReal, useSesion } from '@ccali/shared/sesion.jsx';
import { Boton, Cargando, Tabs, Etiqueta, Vacio, Campo, useAccion } from '@ccali/shared/ui.jsx';
import { Cab, FormModal, RangoFechas, useRango, exportarCSV } from './comun.jsx';

export function AsistenciaAdmin() {
  const [rango, setRango] = useRango(6);
  const ruta = `/asistencia?desde=${rango.desde}&hasta=${rango.hasta}`;
  const { datos: d, recargar } = useDatos(ruta, [ruta]);
  const [tab, setTab] = useState('resumen');
  const [edit, setEdit] = useState(null);
  useTiempoReal({ asistencia: recargar }, recargar, 60);
  return (
    <>
      <Cab titulo="Asistencia del personal" sub="Meseros, cocina y delivery marcan entrada y salida desde su celular o la pantalla de cocina." />
      <RangoFechas desde={rango.desde} hasta={rango.hasta} onCambio={setRango}>
        {d && <Boton variante="suave" onClick={() => exportarCSV('asistencia', d.lista, [['fecha', 'Fecha'], ['nombre', 'Nombre'], ['rol', 'Rol'], [(a) => hora(a.entrada), 'Entrada'], [(a) => hora(a.salida), 'Salida'], ['horas', 'Horas'], ['tardanza_min', 'Min. tarde']])}>⬇️ Excel</Boton>}
      </RangoFechas>
      <Tabs valor={tab} onCambio={setTab} opciones={[['resumen', 'Resumen por persona'], ['detalle', 'Detalle por día']]} />
      {!d ? <Cargando /> : !d.lista.length ? <Vacio texto="Sin registros en estas fechas." /> : tab === 'resumen' ? (
        <div className="tabla-cont">
          <table className="tabla">
            <thead><tr><th>Persona</th><th>Rol</th><th className="num">Días</th><th className="num">Horas</th><th className="num">Tardanzas</th><th className="num">Min. tarde</th><th className="num">Sin salida</th></tr></thead>
            <tbody>{d.resumen.map((s) => (
              <tr key={s.usuario_id}>
                <td><b>{s.nombre}</b></td><td>{ROL[s.rol]}</td><td className="num">{s.dias}</td><td className="num">{s.horas}</td>
                <td className="num">{s.tardanzas ? <Etiqueta color="rojo">{s.tardanzas}</Etiqueta> : <Etiqueta color="verde">0</Etiqueta>}</td>
                <td className="num">{s.min_tarde}</td><td className="num">{s.sin_salida || ''}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : (
        <div className="tabla-cont">
          <table className="tabla">
            <thead><tr><th>Fecha</th><th>Persona</th><th>Entrada</th><th>Salida</th><th className="num">Horas</th><th>Estado</th><th></th></tr></thead>
            <tbody>{d.lista.map((a) => (
              <tr key={a.id}>
                <td>{fechaCorta(a.fecha)}</td><td><b>{a.nombre}</b> <span className="txt-chico txt-gris">{ROL[a.rol]}</span></td>
                <td>{hora(a.entrada)}</td><td>{a.salida ? hora(a.salida) : <Etiqueta color="amarillo">Sin salida</Etiqueta>}</td>
                <td className="num">{a.horas ?? '—'}</td>
                <td>{a.tardanza_min > 0 ? <Etiqueta color="rojo">{a.tardanza_min} min tarde</Etiqueta> : <Etiqueta color="verde">Puntual</Etiqueta>}{a.nota && <div className="txt-chico">{a.nota}</div>}</td>
                <td><Boton className="btn-mini" variante="suave" onClick={() => setEdit({ ...a, entrada: a.entrada?.slice(11, 16) || '', salida: a.salida?.slice(11, 16) || '' })}>Corregir</Boton></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {edit && <FormModal titulo={`Corregir · ${edit.nombre} · ${fechaCorta(edit.fecha)}`} inicial={edit} onCerrar={() => setEdit(null)}
        campos={[{ k: 'entrada', label: 'Entrada', tipo: 'time' }, { k: 'salida', label: 'Salida', tipo: 'time' }, { k: 'tardanza_min', label: 'Minutos de tardanza', tipo: 'number' }, { k: 'nota', label: 'Nota / justificación' }]}
        onGuardar={async (x) => {
          const r = await api.put(`/asistencia/${edit.id}`, { ...x, entrada: x.entrada ? `${edit.fecha} ${x.entrada}:00` : null, salida: x.salida ? `${edit.fecha} ${x.salida}:00` : null });
          recargar(); return r;
        }} />}
    </>
  );
}

export function Usuarios() {
  const { usuario: yo } = useSesion();
  const { datos, recargar } = useDatos('/usuarios');
  const [form, setForm] = useState(null);
  const campos = [
    { k: 'nombre', label: 'Nombre completo', req: true },
    { k: 'usuario', label: 'Usuario para ingresar', req: true, si: () => !form?.id, ayuda: 'Ej: mesero3 (sin espacios)' },
    { k: 'rol', label: 'Rol', tipo: 'select', vacio: false, opciones: [['mesero', 'Mesero'], ['cocinero', 'Cocina'], ['delivery', 'Delivery'], ['admin', 'Administrador']] },
    { k: 'telefono', label: 'Celular' },
    { k: 'password', label: form?.id ? 'Nueva contraseña (vacío = no cambiar)' : 'Contraseña (mínimo 6)', tipo: 'password', req: !form?.id },
    { k: 'activo', label: 'Activo (puede ingresar)', tipo: 'check', si: () => form?.id },
  ];
  return (
    <>
      <Cab titulo="Usuarios del personal" sub="Los clientes se registran solos desde la web. Aquí creas cuentas de meseros, cocina, delivery y administradores.">
        <Boton onClick={() => setForm({ rol: 'mesero' })}>➕ Usuario</Boton>
      </Cab>
      {!datos ? <Cargando /> : (
        <div className="tabla-cont">
          <table className="tabla">
            <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Celular</th><th>Estado</th><th></th></tr></thead>
            <tbody>{datos.map((u) => (
              <tr key={u.id} style={{ opacity: u.activo ? 1 : 0.5 }}>
                <td><b>{u.nombre}</b>{u.id === yo.id && <span className="txt-chico txt-gris"> (tú)</span>}</td><td>{u.usuario}</td>
                <td><Etiqueta color={u.rol === 'admin' ? 'rojo' : u.rol === 'cocinero' ? 'naranja' : u.rol === 'delivery' ? 'azul' : 'verde'}>{ROL[u.rol]}</Etiqueta></td>
                <td>{u.telefono}</td><td>{u.activo ? 'Activo' : 'Desactivado'}</td>
                <td><Boton className="btn-mini" variante="suave" onClick={() => setForm({ ...u, activo: !!u.activo, password: '' })}>Editar</Boton></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {form && <FormModal titulo={form.id ? `Editar · ${form.nombre}` : 'Nuevo usuario'} campos={campos} inicial={form} onCerrar={() => setForm(null)}
        onGuardar={async (d) => { const r = form.id ? await api.put(`/usuarios/${form.id}`, d) : await api.post('/usuarios', d); recargar(); return r; }} />}
    </>
  );
}

export function Configuracion() {
  const { datos } = useDatos('/config');
  const [d, setD] = useState(null);
  const [ejecutar, ocupado] = useAccion();
  const [tab, setTab] = useState('negocio');
  useEffect(() => { if (datos) setD(datos); }, [datos]);
  if (!d) return <Cargando />;
  const c = (k, label, extra = {}) => <Campo key={k} label={label} value={d[k] ?? ''} onChange={(e) => setD({ ...d, [k]: e.target.value })} {...extra} />;
  const chk = (k, label) => <label key={k} className="check"><input type="checkbox" checked={d[k] === '1'} onChange={(e) => setD({ ...d, [k]: e.target.checked ? '1' : '0' })} />{label}</label>;
  return (
    <>
      <Cab titulo="Configuración">
        <Boton cargando={ocupado} onClick={() => ejecutar(() => api.put('/config', d), 'Configuración guardada')}>💾 Guardar</Boton>
      </Cab>
      <Tabs valor={tab} onCambio={setTab} opciones={[['negocio', 'Negocio'], ['ventas', 'Delivery y puntos'], ['personal', 'Personal']]} />
      <div className="tarjeta" style={{ maxWidth: 640 }}>
        {tab === 'negocio' && <>{c('nombre', 'Nombre del restaurante')}{c('eslogan', 'Eslogan')}{c('telefono', 'Teléfono / WhatsApp')}{c('direccion', 'Dirección')}{c('horario', 'Horario de atención')}</>}
        {tab === 'ventas' && <>
          {chk('delivery_activo', 'Delivery activo (los clientes pueden pedir desde la web)')}
          {chk('reservas_activas', 'Reservas activas')}
          {c('costo_envio', 'Costo de envío (S/)', { type: 'number', step: '0.5' })}
          {c('puntos_por_sol', 'Puntos por cada S/ 1 de consumo', { type: 'number', step: '0.1', ayuda: '1 = un punto por sol. 0 = desactiva la acumulación.' })}
        </>}
        {tab === 'personal' && <>
          {c('hora_entrada', 'Hora de entrada del personal', { type: 'time' })}
          {c('tolerancia_min', 'Minutos de tolerancia antes de contar tardanza', { type: 'number' })}
        </>}
      </div>
      <div className="tarjeta mt" style={{ maxWidth: 640 }}>
        <h3>💾 Copia de seguridad</h3>
        <p className="txt-chico">Todos los datos están en el archivo <b>data/ccali.db</b> del servidor. Cópialo una vez al día a otra carpeta o a la nube (ver DESPLIEGUE.md).</p>
      </div>
    </>
  );
}
