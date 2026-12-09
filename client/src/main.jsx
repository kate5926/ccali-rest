import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { SesionProvider } from './sesion.jsx';
import { AvisosProvider, ConfirmarProvider } from './ui.jsx';
import '@fontsource/bebas-neue/latin-400.css';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import './styles.css';

class Atrapa extends React.Component {
  constructor(p) { super(p); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="vacio" style={{ minHeight: '100vh', justifyContent: 'center' }}>
          <img src="/img/mascota.png" alt="" />
          <h2>¡Ups! Algo salió mal</h2>
          <p>Recarga la página para continuar. Tus datos están guardados.</p>
          <button className="btn btn-primario btn-grande" onClick={() => location.reload()}>Recargar</button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <Atrapa>
    <BrowserRouter>
      <SesionProvider>
        <AvisosProvider>
          <ConfirmarProvider>
            <App />
          </ConfirmarProvider>
        </AvisosProvider>
      </SesionProvider>
    </BrowserRouter>
  </Atrapa>
);
