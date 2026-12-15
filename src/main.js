import { jsPDF } from 'jspdf';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import * as D from './datos.js';

const $ = (id) => document.getElementById(id);
const LOGO = document.querySelector('header img').src;
const contenedor = $('conceptos');
const tpl = $('tplConcepto');

// ---------- utilidades ----------
function num(v) {
  if (v == null) return 0;
  const s = String(v).replace(/[^\d.,-]/g, '').replace(/,/g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}
function personas() { return Math.max(0, Math.floor(num($('personas').value))); }
function moneda() {
  const v = $('moneda').value;
  if (v === 'otra') {
    const t = $('otraMoneda').value.trim();
    return { simbolo: t || '$', codigo: t || '' };
  }
  const [simbolo, codigo] = v.split('|');
  return { simbolo, codigo };
}
function fmt(n) {
  return moneda().simbolo + ' ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fechaLarga(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function hora12(h) {
  if (!h) return '';
  let [hh, mm] = h.split(':').map(Number);
  const ap = hh >= 12 ? 'p. m.' : 'a. m.';
  hh = hh % 12 || 12;
  return `${hh}:${String(mm).padStart(2, '0')} ${ap}`;
}
let avisoT;
function aviso(msg, err = false) {
  const a = $('aviso');
  a.textContent = msg;
  a.className = 'aviso ver' + (err ? ' err' : '');
  clearTimeout(avisoT);
  avisoT = setTimeout(() => (a.className = 'aviso'), 3200);
}

// ---------- conceptos ----------
function agregarConcepto(tipo = 'Transporte', modo = 'grupo') {
  const nodo = tpl.content.firstElementChild.cloneNode(true);
  nodo.querySelector('.tipo').value = tipo;
  nodo.dataset.modo = modo;
  nodo.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.modo === modo));
  nodo.querySelectorAll('.seg button').forEach((b) =>
    b.addEventListener('click', () => {
      nodo.dataset.modo = b.dataset.modo;
      nodo.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
      recalcular();
    })
  );
  nodo.querySelector('.tipo').addEventListener('change', (e) => {
    // sugerencia de modalidad según el tipo
    const sugerido = ['Entrada / actividad', 'Seguro', 'Comida'].includes(e.target.value) ? 'persona' : 'grupo';
    nodo.querySelector(`.seg button[data-modo="${sugerido}"]`).click();
  });
  nodo.querySelector('.quitar').addEventListener('click', () => {
    nodo.remove();
    recalcular();
  });
  nodo.querySelectorAll('input').forEach((i) => i.addEventListener('input', recalcular));
  contenedor.appendChild(nodo);
  recalcular();
  return nodo;
}

// Tipo de cotización: desglosada o paquete completo
let modoCostos = 'desglose';
let paqModo = 'persona';
function ponerModoCostos(m) {
  modoCostos = m;
  $('modoCostos').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.modo === m));
  $('bloquePaquete').hidden = m !== 'paquete';
  $('bloqueDesglose').hidden = m === 'paquete';
  recalcular();
}
function ponerPaqModo(m) {
  paqModo = m;
  $('paqModo').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.modo === m));
  recalcular();
}
function leerConceptos() {
  const p = personas();
  if (modoCostos === 'paquete') {
    const monto = num($('paqMonto').value);
    return [{ tipo: 'Paquete completo', desc: $('paqDesc').value.trim(), monto, modo: paqModo, total: paqModo === 'persona' ? monto * p : monto, nodo: null }];
  }
  return leerFilas();
}
function leerFilas() {
  const p = personas();
  return [...contenedor.querySelectorAll('.concepto')].map((n) => {
    const monto = num(n.querySelector('.monto').value);
    const modo = n.dataset.modo;
    return {
      tipo: n.querySelector('.tipo').value,
      desc: n.querySelector('.desc').value.trim(),
      monto,
      modo,
      total: modo === 'persona' ? monto * p : monto,
      nodo: n,
    };
  });
}

function recalcular() {
  const lista = leerConceptos();
  const p = personas();
  let total = 0;
  lista.forEach((c) => {
    total += c.total;
    const texto = c.modo === 'persona' ? `${fmt(c.monto)} × ${p} = ${fmt(c.total)}` : fmt(c.total);
    if (c.nodo) c.nodo.querySelector('.sub').textContent = texto;
    else $('paqSub').textContent = texto;
  });
  $('total').textContent = fmt(total);
  $('porPersona').textContent = p > 0 ? fmt(total / p) : '—';
  return { lista, total, p };
}

// ---------- validación ----------
function validar() {
  document.querySelectorAll('.invalido').forEach((e) => e.classList.remove('invalido'));
  const faltan = [];
  if (!$('cliente').value.trim()) faltan.push($('cliente'));
  if (!$('destino').value.trim()) faltan.push($('destino'));
  if (personas() < 1) faltan.push($('personas'));
  const lista = leerConceptos();
  const conMonto = lista.filter((c) => c.monto > 0);
  if (!conMonto.length) {
    const m = modoCostos === 'paquete' ? $('paqMonto') : contenedor.querySelector('.monto');
    if (m) faltan.push(m);
  }
  if (faltan.length) {
    faltan.forEach((e) => e.classList.add('invalido'));
    faltan[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    faltan[0].focus({ preventScroll: true });
    aviso(faltan.length === 1 && !conMonto.length
      ? 'Agrega al menos un costo con monto.'
      : 'Completa los campos marcados en rojo.', true);
    return false;
  }
  return true;
}

// ---------- PDF ----------
function numeroCotizacion(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `RD-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function crearPDF() {
  const { lista, total, p } = recalcular();
  const items = lista.filter((c) => c.monto > 0);
  const ahora = new Date();
  const numero = numeroCotizacion(ahora);
  const m = moneda();
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;
  const NAR = [247, 148, 29];
  const GRIS = [107, 102, 94];

  // Encabezado
  doc.setFillColor(13, 13, 13);
  doc.rect(0, 0, W, 44, 'F');
  const img = new Image();
  img.src = LOGO;
  await img.decode().catch(() => {});
  const lh = 36, lw = img.naturalWidth ? (img.naturalWidth / img.naturalHeight) * lh : 37;
  doc.addImage(LOGO, 'JPEG', M - 2, 4, lw, lh);
  doc.setTextColor(...NAR);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.text('COTIZACIÓN', W - M, 20, { align: 'right' });
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`No. ${numero}`, W - M, 28, { align: 'right' });
  doc.text(`Fecha: ${ahora.toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' })}`, W - M, 33.5, { align: 'right' });
  const dias = Math.floor(num($('validez').value));
  if (dias > 0) {
    const v = new Date(ahora); v.setDate(v.getDate() + dias);
    doc.text(`Válida hasta: ${v.toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' })}`, W - M, 39, { align: 'right' });
  }

  let y = 54;
  const titulo = (t) => {
    doc.setFillColor(...NAR);
    doc.rect(M, y - 3.6, 1.6, 4.8, 'F');
    doc.setTextColor(30, 30, 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(t.toUpperCase(), M + 4, y);
    y += 7;
  };
  const dato = (etq, val, x, ancho) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...GRIS);
    doc.text(etq, x, y);
    doc.setFontSize(10.5);
    doc.setTextColor(25, 25, 25);
    const lineas = doc.splitTextToSize(val || '—', ancho);
    doc.text(lineas, x, y + 5);
    return 5 + lineas.length * 4.6;
  };
  const col2 = W / 2 + 2, anchoCol = W / 2 - M - 4;

  titulo('Cliente');
  let h1 = dato('Cliente / grupo', $('cliente').value.trim(), M, anchoCol);
  const contacto = [$('contacto').value.trim(), $('telefono').value.trim()].filter(Boolean).join(' · ');
  let h2 = dato('Contacto', contacto, col2, anchoCol);
  y += Math.max(h1, h2) + 4;

  titulo('Detalles de la excursión');
  h1 = dato('Destino', $('destino').value.trim(), M, anchoCol);
  h2 = dato('Lugar de recogida', $('recogida').value.trim(), col2, anchoCol);
  y += Math.max(h1, h2) + 2;
  const horario = [hora12($('salida').value) && 'Salida ' + hora12($('salida').value), hora12($('regreso').value) && 'Regreso ' + hora12($('regreso').value)].filter(Boolean).join(' · ');
  h1 = dato('Fecha', fechaLarga($('fecha').value), M, anchoCol);
  h2 = dato('Horario', horario, col2, anchoCol);
  y += Math.max(h1, h2) + 2;
  h1 = dato('Cantidad de personas', String(p), M, anchoCol);
  h2 = dato('Moneda', m.codigo && m.codigo !== m.simbolo ? `${m.simbolo} (${m.codigo})` : m.simbolo, col2, anchoCol);
  y += Math.max(h1, h2) + 5;

  const saltoSiHace = (alto) => {
    if (y + alto > H - 22) { doc.addPage(); y = 20; }
  };

  // Desglose
  if ($('desglose').checked) {
    titulo(modoCostos === 'paquete' ? 'Paquete completo' : 'Desglose de costos');
    const cx = { concepto: M + 2, modo: M + 84, unit: W - M - 37, total: W - M - 2 };
    doc.setFillColor(13, 13, 13);
    doc.rect(M, y - 4.5, W - 2 * M, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Concepto', cx.concepto, y);
    doc.text('Modalidad', cx.modo, y);
    doc.text('Precio', cx.unit, y, { align: 'right' });
    doc.text('Total', cx.total, y, { align: 'right' });
    y += 7;
    items.forEach((c, i) => {
      const texto = c.desc ? `${c.tipo}: ${c.desc}` : c.tipo;
      const lineas = doc.splitTextToSize(texto, 79);
      const alto = lineas.length * 4.6 + 3;
      saltoSiHace(alto);
      if (i % 2 === 0) { doc.setFillColor(246, 244, 239); doc.rect(M, y - 4.4, W - 2 * M, alto, 'F'); }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(25, 25, 25);
      doc.text(lineas, cx.concepto, y);
      doc.setTextColor(...GRIS);
      doc.setFontSize(9);
      doc.text(c.modo === 'persona' ? `Por persona (× ${p})` : 'Por grupo', cx.modo, y);
      doc.setFontSize(10);
      doc.setTextColor(25, 25, 25);
      doc.text(fmt(c.monto), cx.unit, y, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(fmt(c.total), cx.total, y, { align: 'right' });
      y += alto;
    });
    y += 3;
  }

  // Totales
  saltoSiHace(30);
  const mostrarPP = $('mostrarPP').checked && p > 0;
  const bw = 86, bh = mostrarPP ? 22 : 13, bx = W - M - bw;
  doc.setFillColor(13, 13, 13);
  doc.roundedRect(bx, y, bw, bh, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('TOTAL', bx + 5, y + 8.5);
  doc.setTextColor(...NAR);
  doc.setFontSize(15);
  doc.text(fmt(total), bx + bw - 5, y + 8.8, { align: 'right' });
  if (mostrarPP) {
    doc.setFontSize(9.5);
    doc.setTextColor(220, 220, 220);
    doc.setFont('helvetica', 'normal');
    doc.text(`Precio por persona (${p})`, bx + 5, y + 17);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11.5);
    doc.text(fmt(total / p), bx + bw - 5, y + 17.2, { align: 'right' });
  }
  y += bh + 10;

  const bloque = (t, texto) => {
    if (!texto) return;
    const lineas = doc.splitTextToSize(texto, W - 2 * M - 4);
    saltoSiHace(12 + lineas.length * 4.8);
    titulo(t);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(40, 40, 40);
    doc.text(lineas, M + 4, y);
    y += lineas.length * 4.8 + 5;
  };
  bloque('La excursión incluye', $('incluye').value.trim());
  bloque('Notas y condiciones', $('notas').value.trim());

  // Pie en cada página
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setDrawColor(...NAR);
    doc.setLineWidth(0.6);
    doc.line(M, H - 15, W - M, H - 15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(25, 25, 25);
    doc.text('RD Excursiones', M, H - 9.5);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(...NAR);
    doc.text('vive al máximo', M + 28, H - 9.5);
    if (n > 1) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...GRIS);
      doc.text(`Página ${i} de ${n}`, W - M, H - 9.5, { align: 'right' });
    }
  }

  const limpio = $('cliente').value.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim().replace(/\s+/g, '-').slice(0, 30);
  const nombre = `Cotizacion-${limpio || 'cliente'}-${numero}.pdf`;
  return { doc, nombre };
}

async function compartir() {
  const btn = $('generar');
  btn.disabled = true;
  btn.textContent = 'Generando…';
  try {
    const { doc, nombre } = await crearPDF();
    const texto = `Cotización de excursión a ${$('destino').value.trim()} – RD Excursiones`;
    if (Capacitor.isNativePlatform()) {
      const base64 = doc.output('datauristring').split(',')[1];
      const r = await Filesystem.writeFile({ path: nombre, data: base64, directory: Directory.Cache });
      try {
        await Share.share({ title: 'Cotización RD Excursiones', text: texto, files: [r.uri], dialogTitle: 'Enviar cotización' });
      } catch (e) {
        if (!/cancel/i.test(String(e?.message || e))) throw e;
      }
      // el archivo temporal se borra: no se guarda ningún dato
      setTimeout(() => Filesystem.deleteFile({ path: nombre, directory: Directory.Cache }).catch(() => {}), 60000);
    } else {
      const blob = doc.output('blob');
      const file = new File([blob], nombre, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Cotización RD Excursiones', text: texto }); }
        catch (e) { if (e.name !== 'AbortError') throw e; }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = nombre; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        aviso('PDF descargado. Adjúntalo en WhatsApp.');
      }
    }
  } catch (e) {
    console.error(e);
    aviso('No se pudo generar o compartir el PDF. Inténtalo de nuevo.', true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Guardar y enviar PDF';
  }
}

function nueva(confirmar = true) {
  if (confirmar && !confirm('¿Borrar todo y empezar una cotización nueva?')) return;
  document.querySelectorAll('main input:not([type=checkbox]), main textarea').forEach((e) => (e.value = ''));
  $('validez').value = 7;
  $('desglose').checked = true;
  $('mostrarPP').checked = true;
  $('moneda').value = 'RD$|DOP';
  $('otraMonedaCampo').hidden = true;
  contenedor.innerHTML = '';
  agregarConcepto('Transporte', 'grupo');
  agregarConcepto('Entrada / actividad', 'persona');
  agregarConcepto('Guía', 'grupo');
  ponerPaqModo('persona');
  ponerModoCostos('desglose');
  document.querySelectorAll('.invalido').forEach((e) => e.classList.remove('invalido'));
  idActual = null;
  ponerEstado();
  window.scrollTo(0, 0);
}

// ---------- eventos ----------
$('modoCostos').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => ponerModoCostos(b.dataset.modo)));
$('paqModo').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => ponerPaqModo(b.dataset.modo)));
$('paqMonto').addEventListener('input', recalcular);
$('agregar').addEventListener('click', () => {
  const n = agregarConcepto('Extra', 'grupo');
  n.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('personas').addEventListener('input', recalcular);
$('moneda').addEventListener('change', () => {
  $('otraMonedaCampo').hidden = $('moneda').value !== 'otra';
  recalcular();
});
$('otraMoneda').addEventListener('input', recalcular);
$('generar').addEventListener('click', pedirGuardar);
$('nueva').addEventListener('click', () => nueva(true));
document.addEventListener('input', (e) => e.target.classList?.remove('invalido'));


// ---------- historial (en la nube, compartido por el equipo) ----------
let idActual = null;
let historial = [];
let usuario = null;
let rol = null;

function quien() { return usuario?.email || ''; }
const CAMPOS = ['cliente', 'contacto', 'telefono', 'destino', 'recogida', 'fecha', 'personas', 'salida', 'regreso', 'moneda', 'otraMoneda', 'incluye', 'notas', 'validez'];
function leerFormulario() {
  const d = {};
  CAMPOS.forEach((c) => (d[c] = $(c).value));
  d.desglose = $('desglose').checked;
  d.mostrarPP = $('mostrarPP').checked;
  d.conceptos = leerFilas().map(({ tipo, desc, modo, nodo }) => ({ tipo, desc, monto: nodo.querySelector('.monto').value, modo }));
  d.modoCostos = modoCostos;
  d.paquete = { desc: $('paqDesc').value, monto: $('paqMonto').value, modo: paqModo };
  return d;
}
function cargarFormulario(d) {
  CAMPOS.forEach((c) => { if (d[c] != null) $(c).value = d[c]; });
  $('desglose').checked = d.desglose !== false;
  $('mostrarPP').checked = d.mostrarPP !== false;
  $('otraMonedaCampo').hidden = $('moneda').value !== 'otra';
  contenedor.innerHTML = '';
  (d.conceptos || []).forEach((c) => {
    const n = agregarConcepto(c.tipo, c.modo);
    n.querySelector('.desc').value = c.desc || '';
    n.querySelector('.monto').value = c.monto ?? '';
  });
  if (!contenedor.children.length) agregarConcepto('Transporte', 'grupo');
  $('paqDesc').value = d.paquete?.desc || '';
  $('paqMonto').value = d.paquete?.monto || '';
  ponerPaqModo(d.paquete?.modo || 'persona');
  ponerModoCostos(d.modoCostos === 'paquete' ? 'paquete' : 'desglose');
  document.querySelectorAll('.invalido').forEach((e) => e.classList.remove('invalido'));
  recalcular();
  window.scrollTo(0, 0);
}
function ponerEstado(texto) {
  if (texto) { $('estado').textContent = texto; return; }
  const it = idActual && historial.find((h) => h.id === idActual);
  $('estado').textContent = it ? `Editando: ${it.nombre}` : 'Cotización nueva';
}
function fechaCorta(ms) {
  return new Date(ms).toLocaleString('es-DO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
const sinTildes = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const errorGuardar = (e) => { console.error(e); aviso('No se pudo guardar en el historial. Revisa tu acceso.', true); };

function abrirCapa(id) { $(id).hidden = false; }
function cerrarCapas() { document.querySelectorAll('.capa').forEach((c) => (c.hidden = true)); }
document.querySelectorAll('.capa').forEach((c) => {
  c.addEventListener('click', (e) => { if (e.target === c || e.target.closest('[data-cerrar]')) cerrarCapas(); });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarCapas(); });

function pedirGuardar() {
  if (!validar()) return;
  const it = idActual && historial.find((h) => h.id === idActual);
  $('nombreCot').value = it ? it.nombre : `${$('cliente').value.trim()} – ${$('destino').value.trim()}`;
  $('opcionesGuardar').hidden = !it;
  document.querySelector('input[name=modoGuardar][value=actualizar]').checked = true;
  abrirCapa('capaGuardar');
  setTimeout(() => $('nombreCot').select(), 50);
}

function guardarActual() {
  const nombre = $('nombreCot').value.trim() || `${$('cliente').value.trim()} – ${$('destino').value.trim()}`;
  const actualizar = idActual && !$('opcionesGuardar').hidden && document.querySelector('input[name=modoGuardar]:checked').value === 'actualizar';
  const ahora = Date.now();
  const { total } = recalcular();
  const datos = leerFormulario();
  const resumen = { simbolo: moneda().simbolo, total, cliente: datos.cliente, destino: datos.destino, fecha: datos.fecha, personas: personas() };
  if (actualizar) {
    D.guardarCotizacion(idActual, { nombre, modificada: ahora, modificadoPor: quien(), datos, resumen }, true).catch(errorGuardar);
  } else {
    idActual = D.nuevoId();
    D.guardarCotizacion(idActual, { nombre, creada: ahora, modificada: ahora, creadoPor: quien(), modificadoPor: quien(), datos, resumen }).catch(errorGuardar);
  }
  historial = [{ id: idActual, nombre, modificada: ahora, modificadoPor: quien(), datos, resumen }, ...historial.filter((h) => h.id !== idActual)];
  ponerEstado();
}

$('confirmarGuardar').addEventListener('click', async () => {
  guardarActual();
  cerrarCapas();
  await compartir();
});
$('nombreCot').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('confirmarGuardar').click(); });

function pintarHistorial() {
  const q = sinTildes($('buscar').value.trim());
  const lista = historial.filter((h) => !q || sinTildes([h.nombre, h.resumen?.cliente, h.resumen?.destino].join(' ')).includes(q));
  const cont = $('listaHistorial');
  cont.innerHTML = '';
  if (!lista.length) {
    cont.innerHTML = `<div class="vacio">${q ? 'No hay cotizaciones con esa búsqueda.' : 'Todavía no hay cotizaciones guardadas.<br>Se guardan aquí cada vez que generas un PDF.'}</div>`;
    return;
  }
  lista.forEach((h) => {
    const r = h.resumen || {};
    const el = document.createElement('div');
    el.className = 'item';
    const total = (r.simbolo || '') + ' ' + Number(r.total || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    el.innerHTML = `<div class="n"></div><div class="m"><span class="d"></span><br><b>${total}</b> · ${r.personas || 0} personas<br><span class="por"></span></div>
      <div class="acc"><button class="ab">Abrir y editar</button><button class="ba">Usar como base</button><button class="rn">Renombrar</button><button class="el">Eliminar</button></div>`;
    el.querySelector('.n').textContent = h.nombre;
    el.querySelector('.d').textContent = [r.destino, r.fecha && fechaLarga(r.fecha)].filter(Boolean).join(' · ');
    el.querySelector('.por').textContent = `Modificada ${fechaCorta(h.modificada)}${h.modificadoPor ? ' por ' + h.modificadoPor : ''}`;
    el.querySelector('.ab').onclick = () => { cargarFormulario(h.datos); idActual = h.id; ponerEstado(); cerrarCapas(); aviso(`Abierta: ${h.nombre}`); };
    el.querySelector('.ba').onclick = () => { cargarFormulario(h.datos); idActual = null; ponerEstado(`Nueva, basada en: ${h.nombre}`); cerrarCapas(); aviso('Copia lista para modificar. La original no cambia.'); };
    el.querySelector('.rn').onclick = () => {
      const nuevo = prompt('Nuevo nombre:', h.nombre);
      if (!nuevo || !nuevo.trim()) return;
      h.nombre = nuevo.trim();
      D.renombrarCotizacion(h.id, h.nombre, quien()).catch(errorGuardar);
      if (idActual === h.id) ponerEstado();
      pintarHistorial();
    };
    el.querySelector('.el').onclick = () => {
      if (!confirm(`¿Eliminar «${h.nombre}» del historial? Se borra para todo el equipo y no se puede deshacer.`)) return;
      D.eliminarCotizacion(h.id).catch(errorGuardar);
      historial = historial.filter((y) => y.id !== h.id);
      if (idActual === h.id) { idActual = null; ponerEstado(); }
      pintarHistorial();
    };
    cont.appendChild(el);
  });
}
$('abrirHistorial').addEventListener('click', () => { $('buscar').value = ''; pintarHistorial(); abrirCapa('capaHistorial'); });
$('buscar').addEventListener('input', pintarHistorial);

// ---------- cuenta, equipo y permisos ----------
let miembros = [];
const NOMBRE_ROL = { admin: 'Administrador', usuario: 'Usuario' };
$('cuenta').addEventListener('click', () => {
  $('cuentaNombre').textContent = usuario?.displayName || '';
  $('cuentaCorreo').textContent = usuario?.email || '';
  $('cuentaRol').textContent = quien().toLowerCase() === D.correoDueno ? 'Administrador principal (dueño)' : NOMBRE_ROL[rol] || '';
  $('irEquipo').hidden = rol !== 'admin';
  abrirCapa('capaCuenta');
});
$('salir').addEventListener('click', async () => { cerrarCapas(); await D.salir(); });
$('irEquipo').addEventListener('click', () => { cerrarCapas(); pintarEquipo(); abrirCapa('capaEquipo'); });

function pintarEquipo() {
  const cont = $('listaEquipo');
  cont.innerHTML = '';
  const filas = [];
  if (D.correoDueno) filas.push({ id: D.correoDueno, rol: 'admin', dueno: true });
  miembros.filter((m) => m.id !== D.correoDueno).sort((a, b) => a.id.localeCompare(b.id)).forEach((m) => filas.push(m));
  if (!filas.length) { cont.innerHTML = '<div class="vacio">Aún no has agregado a nadie.</div>'; return; }
  filas.forEach((m) => {
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `<div class="n"></div><div class="m"></div>`;
    el.querySelector('.n').textContent = m.id;
    if (m.dueno) {
      el.querySelector('.m').textContent = 'Administrador principal (dueño) · no se puede quitar';
    } else {
      el.querySelector('.m').textContent = m.agregadoPor ? `Agregado por ${m.agregadoPor}` : '';
      const acc = document.createElement('div');
      acc.className = 'acc';
      acc.innerHTML = `<select aria-label="Permiso"><option value="usuario">Usuario</option><option value="admin">Administrador</option></select><button class="el">Quitar</button>`;
      const sel = acc.querySelector('select');
      sel.value = m.rol;
      sel.style.flex = '2';
      const esYo = m.id === quien().toLowerCase();
      sel.disabled = esYo;
      acc.querySelector('.el').disabled = esYo;
      sel.onchange = () => D.ponerMiembro(m.id, sel.value, quien()).then(() => aviso(`${m.id}: ${NOMBRE_ROL[sel.value]}`)).catch(errorGuardar);
      acc.querySelector('.el').onclick = () => {
        if (!confirm(`¿Quitar a ${m.id}? Ya no podrá entrar a la app.`)) return;
        D.quitarMiembro(m.id).then(() => aviso(`${m.id} fue quitado.`)).catch(errorGuardar);
      };
      el.appendChild(acc);
    }
    cont.appendChild(el);
  });
}
$('agregarMiembro').addEventListener('click', () => {
  const correo = $('correoNuevo').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    $('correoNuevo').classList.add('invalido');
    aviso('Escribe un correo válido (la cuenta de Google de la persona).', true);
    return;
  }
  D.ponerMiembro(correo, $('rolNuevo').value, quien())
    .then(() => { aviso(`${correo} ya puede entrar con Google.`); $('correoNuevo').value = ''; })
    .catch(errorGuardar);
});

// ---------- entrada con Google ----------
function pantalla(estado, extra = '') {
  const p = $('pantallaEntrada');
  p.hidden = estado === 'dentro';
  p.dataset.estado = estado;
  $('entradaMsg').innerHTML = extra;
  $('entrarGoogle').hidden = !['fuera', 'sinAcceso'].includes(estado);
  $('entrarGoogle').querySelector('span').textContent = estado === 'sinAcceso' ? 'Usar otra cuenta de Google' : 'Continuar con Google';
}
$('entrarGoogle').addEventListener('click', async () => {
  const b = $('entrarGoogle');
  b.disabled = true;
  try {
    if (usuario) await D.salir();
    await D.entrarConGoogle();
  } catch (e) {
    console.error(e);
    if (!/cancel|closed-by-user|popup-closed/i.test(String(e?.code || e?.message || e))) {
      $('entradaMsg').textContent = 'No se pudo iniciar sesión. Inténtalo de nuevo.';
    }
  } finally {
    b.disabled = false;
  }
});

let dejarHistorial = null, dejarEquipo = null;
function iniciarSesion() {
  if (!D.configurado && !D.modoPrueba) {
    pantalla('sinConfig', 'Falta configurar Firebase en <b>src/firebase-config.js</b>.');
    return;
  }
  pantalla('cargando', 'Cargando…');
  D.alCambiarSesion(async (u) => {
    dejarHistorial?.(); dejarEquipo?.(); dejarHistorial = dejarEquipo = null;
    usuario = u;
    if (!u) { rol = null; pantalla('fuera'); return; }
    pantalla('cargando', 'Verificando acceso…');
    rol = await D.rolDe(u);
    if (!rol) {
      const div = document.createElement('div');
      div.innerHTML = 'La cuenta <b></b> no tiene acceso.<br>Pide al administrador que te agregue con este correo.';
      div.querySelector('b').textContent = u.email;
      pantalla('sinAcceso');
      $('entradaMsg').appendChild(div);
      return;
    }
    $('cuenta').textContent = (u.displayName || u.email || '?').trim()[0].toUpperCase();
    pantalla('dentro');
    dejarHistorial = D.escucharCotizaciones((l) => {
      historial = l;
      if (!$('capaHistorial').hidden) pintarHistorial();
      ponerEstado(idActual ? undefined : $('estado').textContent);
    }, (e) => console.error(e));
    if (rol === 'admin') {
      dejarEquipo = D.escucharEquipo((l) => { miembros = l; if (!$('capaEquipo').hidden) pintarEquipo(); }, (e) => console.error(e));
    }
  });
}

// ---------- instalación (computadora, Android sin APK, iPhone) ----------
const esNativo = Capacitor.isNativePlatform();
const instalada = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const esIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let eventoInstalar = null;
if (!esNativo && !instalada) {
  if (esIOS) $('instalar').hidden = false;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); eventoInstalar = e; $('instalar').hidden = false; });
  window.addEventListener('appinstalled', () => { $('instalar').hidden = true; aviso('¡App instalada!'); });
  $('instalar').addEventListener('click', async () => {
    if (eventoInstalar) { eventoInstalar.prompt(); await eventoInstalar.userChoice; eventoInstalar = null; $('instalar').hidden = true; }
    else if (esIOS) abrirCapa('capaIos');
  });
}
if (!esNativo && 'serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

nueva(false);
iniciarSesion();
window.__crearPDF = crearPDF; // para pruebas
