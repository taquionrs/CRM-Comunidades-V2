// Logo de cada cliente para el recuadro de la barra lateral. Se elige por el nombre del cliente (sin tildes ni mayúsculas).
// Si el cliente no tiene logo todavía, devuelve null y el recuadro muestra el nombre en texto, como siempre.
// `oscuro`: el logo es blanco y necesita fondo oscuro. Módulo nativo: sin DOM ni estado.
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const LOGOS = [
  { reconoce: /cortado/, archivo: 'cortado-en-jarrito.svg', oscuro: false },
  { reconoce: /enjambre/, archivo: 'el-enjambre.svg', oscuro: true },
  { reconoce: /escapada/, archivo: 'la-escapada.svg', oscuro: false },
  { reconoce: /^la comunidad\b/, archivo: 'la-comunidad.svg', oscuro: false },
];
export function logoDeCliente(nombre){
  const n = norm(nombre);
  const l = n && LOGOS.find(x => x.reconoce.test(n));
  return l ? { src: 'assets/logos/' + l.archivo, oscuro: l.oscuro } : null;
}
// Pone el logo (o el nombre en texto) en el recuadro de la marca. `esc` escapa HTML.
export function pintarMarca(el, nombre, esc){
  if (!el) return;
  const logo = logoDeCliente(nombre);
  el.classList.toggle('con-logo', !!logo);
  el.classList.toggle('logo-oscuro', !!(logo && logo.oscuro));
  if (logo) el.innerHTML = `<img src="${logo.src}" alt="${esc(nombre)}">`;
  else el.textContent = nombre || '';
}
