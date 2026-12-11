// ======================================================================
//  CONFIGURACIÓN DE FIREBASE — rellenar antes de compilar
//  Firebase console → Configuración del proyecto → Tus apps → App web
// ======================================================================
export const firebaseConfig = {
  apiKey: 'AIzaSyDXY9HZAZlXGFG_8GEfJEU09zpwLBe4eAw',
  // Usa el dominio de Firebase Hosting (p. ej. 'rd-excursiones.web.app')
  // para que el inicio de sesión funcione bien en iPhone.
  authDomain: 'rd-excursiones.web.app',
  projectId: 'rd-excursiones',
  storageBucket: 'rd-excursiones.firebasestorage.app',
  messagingSenderId: '801744996913',
  appId: '1:801744996913:web:8b5e91d68700e2323da310',
};

// Gmail del dueño de la empresa: administrador principal (no se puede quitar).
// Debe ser el mismo correo que pongas en firestore.rules.
export const ADMIN_PRINCIPAL = 'em6372612@gmail.com';
