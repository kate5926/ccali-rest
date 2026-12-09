// Arranque común de todas las apps: proveedores (sesión, avisos, confirmación),
// router con la ruta base de la app y una pantalla amable si algo falla.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { SesionProvider } from './sesion.jsx';
import { AvisosProvider, ConfirmarProvider } from './ui.jsx';
import { mascota } from './marca.js';
import './estilos.js';

class Atrapa extends React.Component {
  constructor(p) { super(p); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error(error); }
  render() {
    if (this.state.error) {
      return (
        <div className="vacio" style={{ minHeight: '100vh', justifyContent: 'center' }}>
          <img src={mascota} alt="" />
          <h2>¡Ups! Algo salió mal</h2>
          <p>Recarga la página para continuar. Tus datos están guardados.</p>
          <button className="btn btn-primario btn-grande" onClick={() => location.reload()}>Recargar</button>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Monta la app en #root. La ruta base sale de `base` en vite.config.js. */
export function montarApp(app) {
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';
  createRoot(document.getElementById('root')).render(
    <Atrapa>
      <BrowserRouter basename={basename}>
        <SesionProvider>
          <AvisosProvider>
            <ConfirmarProvider>{app}</ConfirmarProvider>
          </AvisosProvider>
        </SesionProvider>
      </BrowserRouter>
    </Atrapa>
  );
}
