import { esc } from '../util/formato.js';
import { AREAS, areaDe, areasEnOrden } from './areas.js';
// Menú a gusto de cada persona: qué áreas y pestañas ver y en qué orden. Es una preferencia de ESTE navegador (localStorage), no del equipo.
// Si la persona no armó el suyo, vale el predeterminado del equipo (lo guarda un administrador en la base: db/072); si tampoco hay, el de siempre.
// Lo que se oculta no se borra: la pestaña sigue existiendo (las novedades y los botones de otras pantallas pueden llevar a ella).
// "Configuración" no entra en la lista: siempre se ve, para no poder quedarte sin cómo volver a mostrar lo oculto.
export const CLAVE_MENU_ORDEN = 'crm_v2_menu_orden';
export const CLAVE_MENU_OCULTAS = 'crm_v2_menu_ocultas';
export const CLAVE_MENU_AREAS = 'crm_v2_menu_areas';
let menuMemoria = null;   // si el navegador no deja guardar, la preferencia vale hasta cerrar la pestaña
export function leerListaGuardada(clave){
  try { const v = JSON.parse(localStorage.getItem(clave) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch (_) { return null; }
}
export function leerMenuGuardado(){
  const orden = leerListaGuardada(CLAVE_MENU_ORDEN), ocultas = leerListaGuardada(CLAVE_MENU_OCULTAS), areas = leerListaGuardada(CLAVE_MENU_AREAS);
  if (orden === null || ocultas === null || areas === null) return menuMemoria ? { areas: [...menuMemoria.areas], orden: [...menuMemoria.orden], ocultas: [...menuMemoria.ocultas] } : { areas: [], orden: [], ocultas: [] };
  return { areas, orden, ocultas };
}
export function guardarMenuGuardado(m){
  menuMemoria = { areas: [...(m.areas || [])], orden: [...m.orden], ocultas: [...m.ocultas] };
  try {
    localStorage.setItem(CLAVE_MENU_ORDEN, JSON.stringify(m.orden)); localStorage.setItem(CLAVE_MENU_OCULTAS, JSON.stringify(m.ocultas));
    localStorage.setItem(CLAVE_MENU_AREAS, JSON.stringify(m.areas || [])); return true;
  } catch (_) { return false; }
}
// ¿La persona armó su propio menú? (si no, vale el del equipo)
export function hayMenuPersonal(){
  if (menuMemoria) return true;
  try { return localStorage.getItem(CLAVE_MENU_ORDEN) !== null || localStorage.getItem(CLAVE_MENU_OCULTAS) !== null || localStorage.getItem(CLAVE_MENU_AREAS) !== null; } catch (_) { return false; }
}
// Borra el menú propio: vuelve a valer el predeterminado del equipo (o el de siempre).
export function borrarMenuPersonal(){
  menuMemoria = null;
  try { localStorage.removeItem(CLAVE_MENU_ORDEN); localStorage.removeItem(CLAVE_MENU_OCULTAS); localStorage.removeItem(CLAVE_MENU_AREAS); return true; } catch (_) { return false; }
}
// El menú que vale ahora: el propio, si lo armó; si no, el predeterminado del equipo; si tampoco, el de siempre.
export function menuVigente(predeterminado){
  if (hayMenuPersonal()) return leerMenuGuardado();
  const p = predeterminado || {};
  return { areas: [...(p.areas || [])], orden: [...(p.orden || [])], ocultas: [...(p.ocultas || [])] };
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
// Sube o baja una pantalla SOLO dentro de su área: intercambia lugar con la vecina del mismo área.
export function moverClaveEnArea(orden, clave, dir){
  if (dir !== 'arriba' && dir !== 'abajo') return orden;
  if (!orden.includes(clave)) return orden;
  const area = areaDe(clave).key, miembros = orden.filter(k => areaDe(k).key === area);
  const i = miembros.indexOf(clave), j = dir === 'arriba' ? i - 1 : i + 1;
  if (j < 0 || j >= miembros.length) return orden;
  const r = [...orden], a = r.indexOf(clave), b = r.indexOf(miembros[j]);
  [r[a], r[b]] = [r[b], r[a]];
  return r;
}
export function moverArea(areas, clave, dir){
  const todas = areasEnOrden(areas).map(a => a.key);
  return moverClave(todas, clave, dir);
}
// Estado completo del menú para las pestañas que la persona puede ver (según su rol): { areas, orden, ocultas } sin claves que ya no existen.
export function menuNormalizado(tabs, m){
  const claves = tabs.map(t => t.key);
  return { areas: areasEnOrden(m && m.areas).map(a => a.key), orden: ordenarClaves(claves, m && m.orden), ocultas: ((m && m.ocultas) || []).filter(k => claves.includes(k)) };
}
export function tabsDelMenu(tabs, m){
  const n = menuNormalizado(tabs, m);
  return n.orden.filter(k => !n.ocultas.includes(k)).map(k => tabs.find(t => t.key === k));
}
export function menuIgual(a, b){
  return JSON.stringify(a.areas || []) === JSON.stringify(b.areas || []) && JSON.stringify(a.orden) === JSON.stringify(b.orden) && JSON.stringify([...a.ocultas].sort()) === JSON.stringify([...b.ocultas].sort());
}
const fechaCorta = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }); };
// opciones: { mensaje, admin (puede guardar el del equipo), equipo ({ actualizado_por, actualizado_en } si hay predeterminado), hayPersonal }
export function renderMenuConfig(tabs, borrador, guardado, sub, opciones = {}){
  const b = menuNormalizado(tabs, borrador), g = menuNormalizado(tabs, guardado);
  const sucio = !menuIgual(b, g);
  const grupos = areasEnOrden(b.areas).map(a => ({ a, claves: b.orden.filter(k => areaDe(k).key === a.key) })).filter(x => x.claves.length);
  const secciones = grupos.map(({ a, claves }, gi) => {
    const filas = claves.map((k, n) => {
      const t = tabs.find(x => x.key === k), visible = !b.ocultas.includes(k);
      return `<li class="${visible ? '' : 'oculta'}">
      <label class="sw"><input type="checkbox" role="switch" data-mc-vis="${esc(k)}" data-mc-foco="vis-${esc(k)}" aria-label="Mostrar ${esc(t.label)} en el menú" ${visible ? 'checked' : ''}><span class="sw-pista"></span></label>
      <div class="menu-cfg-txt"><b>${esc(t.label)}</b><div class="sub">${esc(sub[k] || '')}</div></div>
      <span class="menu-cfg-mover">
        <button class="btn btn-mini" type="button" data-mc-mover="${esc(k)}" data-dir="arriba" data-mc-foco="arriba-${esc(k)}" aria-label="Subir ${esc(t.label)}" title="Subir" ${n === 0 ? 'disabled' : ''}>↑</button>
        <button class="btn btn-mini" type="button" data-mc-mover="${esc(k)}" data-dir="abajo" data-mc-foco="abajo-${esc(k)}" aria-label="Bajar ${esc(t.label)}" title="Bajar" ${n === claves.length - 1 ? 'disabled' : ''}>↓</button>
      </span>
    </li>`;
    }).join('');
    return `<section class="menu-cfg-area" aria-label="${esc(a.label)}">
      <div class="menu-cfg-area-cab"><div><b>${esc(a.label)}</b><div class="sub">${esc(a.sub)}</div></div>
        <span class="menu-cfg-mover">
          <button class="btn btn-mini" type="button" data-mc-area="${esc(a.key)}" data-dir="arriba" data-mc-foco="area-arriba-${esc(a.key)}" aria-label="Mover el área ${esc(a.label)} a la izquierda" title="Mover el área a la izquierda" ${gi === 0 ? 'disabled' : ''}>←</button>
          <button class="btn btn-mini" type="button" data-mc-area="${esc(a.key)}" data-dir="abajo" data-mc-foco="area-abajo-${esc(a.key)}" aria-label="Mover el área ${esc(a.label)} a la derecha" title="Mover el área a la derecha" ${gi === grupos.length - 1 ? 'disabled' : ''}>→</button>
        </span></div>
      <ul class="menu-cfg">${filas}</ul>
    </section>`;
  }).join('');
  const estado = opciones.mensaje ? `<span class="sub" style="margin:0; color:${opciones.error ? 'var(--danger)' : 'var(--ok, #5fd39a)'}" role="status">${esc(opciones.mensaje)}</span>`
    : sucio ? '<span class="sub" style="margin:0; color:var(--warn)" role="status">Tenés cambios sin guardar. Si salís de esta pantalla, se descartan.</span>'
    : '<span class="sub" style="margin:0" role="status">Todo guardado.</span>';
  const eq = opciones.equipo;
  const lineaEquipo = eq
    ? `El equipo tiene un menú predeterminado${eq.actualizado_por ? ` (lo guardó ${esc(eq.actualizado_por)}${eq.actualizado_en ? ` el ${esc(fechaCorta(eq.actualizado_en))}` : ''})` : ''}. ${opciones.hayPersonal ? 'Vos armaste el tuyo, que tiene prioridad.' : 'Estás viendo ese: si cambiás algo y guardás, queda el tuyo.'}`
    : 'Todavía no hay un menú predeterminado del equipo: se ve el de siempre hasta que un administrador guarde uno.';
  const bloqueEquipo = opciones.admin ? `<div class="menu-cfg-equipo">
      <b>Menú del equipo (solo administradores)</b>
      <div class="sub">Dejá el orden como querés que lo vea todo el equipo y tocá <b>Guardar como predeterminado</b>. Lo ven quienes todavía no armaron su menú; quien ya armó el suyo lo conserva. Se usa lo que ves en pantalla ahora, aunque no lo hayas guardado en tu menú.</div>
      <div class="menu-cfg-barra" style="position:static; border:0; padding:6px 0 0">
        <button class="btn btn-on" type="button" id="mcEquipoGuardar" data-mc-foco="mcEquipoGuardar">Guardar como predeterminado del equipo</button>
        <button class="btn" type="button" id="mcEquipoQuitar" data-mc-foco="mcEquipoQuitar" ${eq ? '' : 'disabled'}>Quitar el predeterminado</button>
      </div></div>` : '';
  return `<div class="card" style="max-width:760px">
    <h3>Menú</h3>
    <div class="sub">Ordená las pantallas dentro de cada área con ↑ ↓, las áreas entre sí con ← →, y prendé o apagá cada pantalla con el interruptor. Nada se aplica hasta que toques <b>Guardar</b>; <b>Descartar</b> deshace lo que cambiaste. "Configuración" siempre queda visible. Es una preferencia de este navegador: no cambia el menú de tus compañeros.</div>
    <div class="sub" style="margin-top:-6px" id="mcEquipoLinea">${lineaEquipo}</div>
    ${secciones}
    <div class="menu-cfg-barra">
      <button class="btn btn-azul" type="button" id="mcGuardar" ${sucio ? '' : 'disabled'}>Guardar</button>
      <button class="btn" type="button" id="mcDescartar" ${sucio ? '' : 'disabled'}>Descartar</button>
      <button class="btn" type="button" id="mcTodo" data-mc-foco="mcTodo">Mostrar todo</button>
      <button class="btn" type="button" id="mcOrden" data-mc-foco="mcOrden">Volver al orden de siempre</button>
      ${opciones.hayPersonal && eq ? '<button class="btn" type="button" id="mcUsarEquipo" data-mc-foco="mcUsarEquipo">Usar el del equipo</button>' : ''}
      ${estado}
    </div>
    ${bloqueEquipo}
  </div>`;
}
// Solo para pruebas: olvida lo guardado en memoria (el almacenamiento del navegador no se toca).
export function olvidarMenuEnMemoria(){ menuMemoria = null; }
