import { esc } from '../util/formato.js';
// Menú a gusto de cada persona: qué pestañas ver y en qué orden. Es una preferencia de ESTE navegador (localStorage), no del equipo.
// Lo que se oculta no se borra: la pestaña sigue existiendo (las novedades y los botones de otras pantallas pueden llevar a ella).
// "Configuración" no entra en la lista: siempre se ve, para no poder quedarte sin cómo volver a mostrar lo oculto.
export const CLAVE_MENU_ORDEN = 'crm_v2_menu_orden';
export const CLAVE_MENU_OCULTAS = 'crm_v2_menu_ocultas';
let menuMemoria = null;   // si el navegador no deja guardar, la preferencia vale hasta cerrar la pestaña
export function leerListaGuardada(clave){
  try { const v = JSON.parse(localStorage.getItem(clave) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch (_) { return null; }
}
export function leerMenuGuardado(){
  const orden = leerListaGuardada(CLAVE_MENU_ORDEN), ocultas = leerListaGuardada(CLAVE_MENU_OCULTAS);
  if (orden === null || ocultas === null) return menuMemoria ? { orden: [...menuMemoria.orden], ocultas: [...menuMemoria.ocultas] } : { orden: [], ocultas: [] };
  return { orden, ocultas };
}
export function guardarMenuGuardado(m){
  menuMemoria = { orden: [...m.orden], ocultas: [...m.ocultas] };
  try { localStorage.setItem(CLAVE_MENU_ORDEN, JSON.stringify(m.orden)); localStorage.setItem(CLAVE_MENU_OCULTAS, JSON.stringify(m.ocultas)); return true; } catch (_) { return false; }
}
// Orden completo: primero lo que la persona ordenó y después, en su lugar de siempre, lo que no figura (una pestaña nueva, por ejemplo).
export function ordenarClaves(claves, guardado){
  const vistos = new Set(), res = [];
  for (const k of guardado || []) if (claves.includes(k) && !vistos.has(k)) { vistos.add(k); res.push(k); }
  for (const k of claves) if (!vistos.has(k)) res.push(k);
  return res;
}
export function moverClave(orden, clave, dir){
  const i = orden.indexOf(clave), j = dir === 'arriba' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= orden.length || (dir !== 'arriba' && dir !== 'abajo')) return orden;
  const r = [...orden]; [r[i], r[j]] = [r[j], r[i]]; return r;
}
// Estado completo del menú para las pestañas que la persona puede ver (según su rol): { orden, ocultas } sin claves que ya no existen.
export function menuNormalizado(tabs, m){
  const claves = tabs.map(t => t.key);
  return { orden: ordenarClaves(claves, m && m.orden), ocultas: ((m && m.ocultas) || []).filter(k => claves.includes(k)) };
}
export function tabsDelMenu(tabs, m){
  const n = menuNormalizado(tabs, m);
  return n.orden.filter(k => !n.ocultas.includes(k)).map(k => tabs.find(t => t.key === k));
}
export function menuIgual(a, b){
  return JSON.stringify(a.orden) === JSON.stringify(b.orden) && JSON.stringify([...a.ocultas].sort()) === JSON.stringify([...b.ocultas].sort());
}
export function renderMenuConfig(tabs, borrador, guardado, sub, opciones = {}){
  const b = menuNormalizado(tabs, borrador), g = menuNormalizado(tabs, guardado);
  const sucio = !menuIgual(b, g);
  const filas = b.orden.map((k, n) => {
    const t = tabs.find(x => x.key === k), visible = !b.ocultas.includes(k);
    return `<li class="${visible ? '' : 'oculta'}">
      <label class="sw"><input type="checkbox" role="switch" data-mc-vis="${esc(k)}" data-mc-foco="vis-${esc(k)}" aria-label="Mostrar ${esc(t.label)} en el menú" ${visible ? 'checked' : ''}><span class="sw-pista"></span></label>
      <div class="menu-cfg-txt"><b>${esc(t.label)}</b><div class="sub">${esc(sub[k] || '')}</div></div>
      <span class="menu-cfg-mover">
        <button class="btn btn-mini" type="button" data-mc-mover="${esc(k)}" data-dir="arriba" data-mc-foco="arriba-${esc(k)}" aria-label="Subir ${esc(t.label)}" title="Subir" ${n === 0 ? 'disabled' : ''}>↑</button>
        <button class="btn btn-mini" type="button" data-mc-mover="${esc(k)}" data-dir="abajo" data-mc-foco="abajo-${esc(k)}" aria-label="Bajar ${esc(t.label)}" title="Bajar" ${n === b.orden.length - 1 ? 'disabled' : ''}>↓</button>
      </span>
    </li>`;
  }).join('');
  const estado = opciones.mensaje ? `<span class="sub" style="margin:0; color:var(--ok, #5fd39a)" role="status">${esc(opciones.mensaje)}</span>`
    : sucio ? '<span class="sub" style="margin:0; color:var(--warn)" role="status">Tenés cambios sin guardar. Si salís de esta pantalla, se descartan.</span>'
    : '<span class="sub" style="margin:0" role="status">Todo guardado.</span>';
  return `<div class="card" style="max-width:760px">
    <h3>Menú</h3>
    <div class="sub">Prendé o apagá cada pestaña con el interruptor y usá ↑ ↓ para cambiar el orden. Nada se aplica hasta que toques <b>Guardar</b>; <b>Descartar</b> deshace lo que cambiaste. “Configuración” siempre queda visible. Lo que apagues no se borra: podés volver a prenderlo cuando quieras. Es una preferencia de este navegador: no cambia el menú de tus compañeros.</div>
    <ul class="menu-cfg">${filas}</ul>
    <div class="menu-cfg-barra">
      <button class="btn btn-on" type="button" id="mcGuardar" ${sucio ? '' : 'disabled'}>Guardar</button>
      <button class="btn" type="button" id="mcDescartar" ${sucio ? '' : 'disabled'}>Descartar</button>
      <button class="btn" type="button" id="mcTodo" data-mc-foco="mcTodo">Mostrar todo</button>
      <button class="btn" type="button" id="mcOrden" data-mc-foco="mcOrden">Volver al orden de siempre</button>
      ${estado}
    </div>
  </div>`;
}
// Solo para pruebas: olvida lo guardado en memoria (el almacenamiento del navegador no se toca).
export function olvidarMenuEnMemoria(){ menuMemoria = null; }
