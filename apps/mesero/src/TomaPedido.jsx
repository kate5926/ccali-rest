// Armar un pedido y enviarlo a cocina. Lo que se va armando queda guardado
// en el navegador: si se recarga la página o se cierra el celular, no se pierde.
import { useState } from 'react';
import { soles } from '@ccali/shared/api.js';
import { Boton, Modal, useAccion } from '@ccali/shared/ui.jsx';
import { SelectorCarta, ListaCarrito, useCarrito } from '@ccali/shared/componentes/Carta.jsx';

export const claveCarritoMesa = (mesaId) => `ccali_carrito_mesa_${mesaId}`;
export const CLAVE_CARRITO_LLEVAR = 'ccali_carrito_llevar';

/** Unidades guardadas en un carrito sin enviar (para avisarlo en el mapa de mesas) */
export function unidadesSinEnviar(clave) {
  try { return (JSON.parse(localStorage.getItem(clave)) || []).reduce((s, x) => s + x.cantidad, 0); } catch { return 0; }
}

export function TomaPedido({ titulo, clave, onEnviar, onVolver, textoEnviar = 'Enviar a cocina' }) {
  const carrito = useCarrito(clave);
  const [revisar, setRevisar] = useState(false);
  const [ejecutar, ocupado] = useAccion();
  const enviar = async () => {
    const r = await ejecutar(() => onEnviar(carrito.paraApi()), '¡Pedido enviado a cocina! 👨‍🍳');
    if (r) { carrito.vaciar(); setRevisar(false); }
  };
  return (
    <div>
      <div className="fila-entre mb">
        <Boton variante="suave" onClick={onVolver}>← Mesas</Boton>
        <h2 style={{ margin: 0 }}>{titulo}</h2>
      </div>
      {carrito.unidades > 0 && <p className="txt-chico txt-gris" style={{ marginTop: -6 }}>Lo que agregas queda guardado aunque salgas. Se envía a cocina al tocar “Revisar y enviar”.</p>}
      <SelectorCarta carrito={carrito} onAgregar={carrito.agregar} compacto rapido />
      <div style={{ height: 90 }} />
      {carrito.unidades > 0 && (
        <div className="barra-carrito">
          <div><div className="txt-chico">{carrito.unidades} producto(s)</div><b>{soles(carrito.total)}</b></div>
          <Boton grande onClick={() => setRevisar(true)}>Revisar y enviar →</Boton>
        </div>
      )}
      {revisar && (
        <Modal titulo={`Revisar · ${titulo}`} onCerrar={() => setRevisar(false)}
          pie={<>
            <Boton variante="suave" onClick={() => setRevisar(false)}>Seguir agregando</Boton>
            <Boton variante="exito" grande cargando={ocupado} disabled={!carrito.items.length} onClick={enviar}>✔ {textoEnviar}</Boton>
          </>}>
          <p className="txt-chico txt-gris">Cambia cantidades, quita productos o escribe notas para cocina. El precio final lo calcula el sistema.</p>
          <ListaCarrito carrito={carrito} />
        </Modal>
      )}
    </div>
  );
}
