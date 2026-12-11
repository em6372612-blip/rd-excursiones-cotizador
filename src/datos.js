// Capa de datos: Firebase (Google + Firestore) o modo de prueba local.
import { Capacitor } from '@capacitor/core';
import { firebaseConfig, ADMIN_PRINCIPAL } from './firebase-config.js';
import { initializeApp } from 'firebase/app';
import {
  getAuth, initializeAuth, indexedDBLocalPersistence, GoogleAuthProvider,
  signInWithPopup, signInWithRedirect, getRedirectResult, signInWithCredential,
  onAuthStateChanged, signOut,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, setDoc, updateDoc, deleteDoc, getDoc, onSnapshot, query, orderBy,
} from 'firebase/firestore';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

export const configurado = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
export const modoPrueba = !configurado && /#prueba/.test(location.hash);
const nativo = Capacitor.isNativePlatform();
const dueno = (ADMIN_PRINCIPAL || '').trim().toLowerCase();
export const correoDueno = dueno;

let auth, db;
if (configurado) {
  const app = initializeApp(firebaseConfig);
  auth = nativo ? initializeAuth(app, { persistence: indexedDBLocalPersistence }) : getAuth(app);
  auth.languageCode = 'es';
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
}

// ---------------- sesión ----------------
export function alCambiarSesion(cb) {
  if (modoPrueba) {
    const u = sessionStorage.getItem('rdx_prueba_salio') ? null : { email: 'dueno@prueba.com', displayName: 'Modo de prueba' };
    setTimeout(() => cb(u), 0);
    return;
  }
  if (!configurado) { setTimeout(() => cb(null), 0); return; }
  if (!nativo) getRedirectResult(auth).catch((e) => console.warn(e));
  onAuthStateChanged(auth, cb);
}

export async function entrarConGoogle() {
  if (modoPrueba) { sessionStorage.removeItem('rdx_prueba_salio'); location.reload(); return; }
  if (nativo) {
    // Muestra el selector nativo de cuentas de Google del teléfono
    const r = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
    const cred = GoogleAuthProvider.credential(r.credential?.idToken);
    await signInWithCredential(auth, cred);
    return;
  }
  const proveedor = new GoogleAuthProvider();
  proveedor.setCustomParameters({ prompt: 'select_account' }); // siempre muestra todas las cuentas
  try {
    await signInWithPopup(auth, proveedor);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
      await signInWithRedirect(auth, proveedor);
    } else throw e;
  }
}

export async function salir() {
  if (modoPrueba) { sessionStorage.setItem('rdx_prueba_salio', '1'); location.reload(); return; }
  if (nativo) await FirebaseAuthentication.signOut().catch(() => {});
  await signOut(auth);
}

export async function rolDe(usuario) {
  const correo = (usuario.email || '').toLowerCase();
  if (modoPrueba) return 'admin';
  if (correo && correo === dueno) return 'admin';
  try {
    const s = await getDoc(doc(db, 'equipo', correo));
    return s.exists() ? s.data().rol : null;
  } catch {
    return null; // sin permiso = no está en el equipo
  }
}

// ---------------- almacén local para el modo de prueba ----------------
const local = {
  oyentes: { cotizaciones: [], equipo: [] },
  leer(col) { try { return JSON.parse(localStorage.getItem('rdx_prueba_' + col)) || {}; } catch { return {}; } },
  escribir(col, obj) { localStorage.setItem('rdx_prueba_' + col, JSON.stringify(obj)); this.emitir(col); },
  lista(col) {
    const o = this.leer(col);
    return Object.entries(o).map(([id, v]) => ({ id, ...v }));
  },
  emitir(col) {
    let l = this.lista(col);
    if (col === 'cotizaciones') l.sort((a, b) => b.modificada - a.modificada);
    this.oyentes[col].forEach((cb) => cb(l));
  },
  escuchar(col, cb) { this.oyentes[col].push(cb); setTimeout(() => this.emitir(col), 0); return () => {}; },
  poner(col, id, v, mezclar) { const o = this.leer(col); o[id] = mezclar ? { ...(o[id] || {}), ...v } : v; this.escribir(col, o); },
  quitar(col, id) { const o = this.leer(col); delete o[id]; this.escribir(col, o); },
};

// ---------------- cotizaciones (compartidas por todo el equipo) ----------------
export function nuevoId() {
  return modoPrueba ? 'c' + Date.now().toString(36) : doc(collection(db, 'cotizaciones')).id;
}
export function escucharCotizaciones(cb, alError) {
  if (modoPrueba) return local.escuchar('cotizaciones', cb);
  return onSnapshot(query(collection(db, 'cotizaciones'), orderBy('modificada', 'desc')),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), alError);
}
// Las escrituras no se esperan: funcionan sin internet y se sincronizan después.
export function guardarCotizacion(id, datos, mezclar = false) {
  if (modoPrueba) return Promise.resolve(local.poner('cotizaciones', id, datos, mezclar));
  return setDoc(doc(db, 'cotizaciones', id), datos, { merge: mezclar });
}
export function renombrarCotizacion(id, nombre, por) {
  if (modoPrueba) return Promise.resolve(local.poner('cotizaciones', id, { nombre }, true));
  return updateDoc(doc(db, 'cotizaciones', id), { nombre, modificadoPor: por });
}
export function eliminarCotizacion(id) {
  if (modoPrueba) return Promise.resolve(local.quitar('cotizaciones', id));
  return deleteDoc(doc(db, 'cotizaciones', id));
}

// ---------------- equipo y permisos ----------------
export function escucharEquipo(cb, alError) {
  if (modoPrueba) return local.escuchar('equipo', cb);
  return onSnapshot(collection(db, 'equipo'), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), alError);
}
export function ponerMiembro(correo, rol, por) {
  const id = correo.trim().toLowerCase();
  const v = { rol, agregadoPor: por, fecha: Date.now() };
  if (modoPrueba) return Promise.resolve(local.poner('equipo', id, v, true));
  return setDoc(doc(db, 'equipo', id), v, { merge: true });
}
export function quitarMiembro(correo) {
  if (modoPrueba) return Promise.resolve(local.quitar('equipo', correo));
  return deleteDoc(doc(db, 'equipo', correo));
}
