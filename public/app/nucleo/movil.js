// Versión celular del CRM: una barra inferior con las pantallas que sí están pensadas para el teléfono (Personas, Activación y Reportes)
// y un botón «Más» que avisa que el resto se ve desde una computadora de Taquion. Módulo nativo: sin estado global; recibe todo por parámetro.
export const ANCHO_CELULAR = 768;   // el mismo corte que usa el CSS de pantalla chica
// Cada botón lleva a una pantalla que ya existe: «Reportes» abre Control_Comunidades, donde están el reporte visual en PDF y el semanal en Excel.
export const BOTONES_MOVIL = [
  { key: 'personas', label: 'Personas', tab: 'contactos', icono: '👥' },
  { key: 'activacion', label: 'Activación', tab: 'activacion', icono: '✉️' },
  { key: 'reportes', label: 'Reportes', tab: 'control', icono: '📊' },
];
export const TEXTO_AVISO = {
  titulo: 'Disponible en computadora',
  detalle: 'El resto del CRM se usa desde una computadora de Taquion. Conectate desde ahí para verlo.',
  boton: 'Entendido',
};
export function esCelular(win = typeof window !== 'undefined' ? window : null){
  try { return !!(win && win.matchMedia && win.matchMedia(`(max-width:${ANCHO_CELULAR}px)`).matches); } catch (_) { return false; }
}
// Botones que esta persona puede usar: solo los de pantallas que su rol y su menú permiten ver.
export function botonesMovil(tabsDisponibles){
  const hay = new Set((tabsDisponibles || []).map(t => t && t.key));
  return BOTONES_MOVIL.filter(b => hay.has(b.tab));
}
export const esPantallaMovil = (tab) => BOTONES_MOVIL.some(b => b.tab === tab);
// Con qué pantalla abre en el celular: la última si es una de las del teléfono; si no, la primera de la barra que pueda ver.
export function aperturaMovil(tab, tabsDisponibles){
  const bs = botonesMovil(tabsDisponibles);
  if (bs.some(b => b.tab === tab)) return tab;
  return bs.length ? bs[0].tab : tab;
}
export function renderBarraMovil(tabActual, tabsDisponibles, esc = (s) => String(s)){
  const item = (b) => `<button type="button" class="bm-item${b.tab === tabActual ? ' activa' : ''}" data-bm="${esc(b.tab)}"${b.tab === tabActual ? ' aria-current="page"' : ''}><span class="bm-ico" aria-hidden="true">${b.icono}</span><span class="bm-txt">${esc(b.label)}</span></button>`;
  return botonesMovil(tabsDisponibles).map(item).join('')
    + `<button type="button" class="bm-item" data-bm-mas aria-haspopup="dialog"><span class="bm-ico" aria-hidden="true">⋯</span><span class="bm-txt">Más</span></button>`;
}
// Aviso tipo iOS (tarjeta redonda sobre fondo difuminado, un solo botón azul).
export function renderAvisoMas(esc = (s) => String(s)){
  return `<div class="aviso-ios" role="alertdialog" aria-modal="true" aria-labelledby="avisoIosT" aria-describedby="avisoIosD">`
    + `<div class="aviso-ios-caja"><div class="aviso-ios-texto"><b id="avisoIosT">${esc(TEXTO_AVISO.titulo)}</b><p id="avisoIosD">${esc(TEXTO_AVISO.detalle)}</p></div>`
    + `<button type="button" class="aviso-ios-ok" data-aviso-ok>${esc(TEXTO_AVISO.boton)}</button></div></div>`;
}
// Conecta la barra: cada botón abre su pantalla; «Más» muestra el aviso. `abrir(tab)` cambia de pantalla.
export function conectarBarraMovil(barra, aviso, abrir){
  if (!barra || !aviso) return;
  const cerrar = () => { aviso.hidden = true; aviso.innerHTML = ''; };
  barra.querySelectorAll('[data-bm]').forEach(b => { b.onclick = () => abrir(b.dataset.bm); });
  const mas = barra.querySelector('[data-bm-mas]');
  if (mas) mas.onclick = () => {
    aviso.innerHTML = renderAvisoMas();
    aviso.hidden = false;
    const ok = aviso.querySelector('[data-aviso-ok]');
    if (ok) { ok.onclick = cerrar; ok.focus(); }
    aviso.onclick = (e) => { if (e.target === aviso || e.target.classList.contains('aviso-ios')) cerrar(); };
    aviso.onkeydown = (e) => { if (e.key === 'Escape') cerrar(); };
  };
}
