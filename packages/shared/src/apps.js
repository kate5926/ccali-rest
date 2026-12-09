// Tabla de las apps del sistema. La usan el servidor (para servir cada app
// compilada en su ruta), Vite (puertos y proxies) y el frontend (botón "Ir a mi app").

export const APPS = {
  cliente: { nombre: 'Clientes', base: '/', puerto: 5173, roles: ['cliente'] },
  mesero: { nombre: 'Meseros', base: '/mesero/', puerto: 5174, roles: ['mesero'] },
  cocina: { nombre: 'Cocina', base: '/cocina/', puerto: 5175, roles: ['cocinero'] },
  delivery: { nombre: 'Delivery', base: '/delivery/', puerto: 5176, roles: ['delivery'] },
  admin: { nombre: 'Administración', base: '/admin/', puerto: 5177, roles: ['admin'] },
};

/** App que le toca a cada rol */
export const APP_DE_ROL = { cliente: 'cliente', mesero: 'mesero', cocinero: 'cocina', delivery: 'delivery', admin: 'admin' };

/** Dirección (relativa al mismo servidor) de la app de un rol */
export const urlDeRol = (rol) => APPS[APP_DE_ROL[rol]]?.base || '/';
