// Pestaña Destacadas (db/073 + función «destacadas»): las historias de la semana que se muestran en la home de la comunidad.
// Se juntan las publicaciones de Instagram y YouTube de la semana, se eligen hasta 3, se revisa el texto (con IA o sin IA) y se aprueba:
// la aprobación publica en la página del cliente. Antes vivía en Norte-KPI (ahí queda un acceso que abre esta pantalla).
// Funciones puras arriba (se prueban en tests/panel-destacadas.test.mjs); pantalla y eventos abajo.
import { esc, fmtInt } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

export const MAX_DESTACADAS = 3;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const sumarDias = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const lunesDe = (iso) => sumarDias(iso, -((new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7));
export const hoyAR = (ahora = new Date()) => new Date(ahora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
export const semanaActual = (ahora) => lunesDe(hoyAR(ahora));
export const semanaMas = (lunes, n) => sumarDias(lunes, 7 * n);
export function etiquetaSemana(lunes){
  const f = (iso) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]}`;
  return `${f(lunes)} al ${f(sumarDias(lunes, 6))}`;
}
export const RED = { instagram: 'Instagram', youtube: 'YouTube' };

// Estado de edición de cada candidata: lo propuesto por las reglas, o lo que la persona cambió.
export function edicionInicial(c){
  return { titulo: c.titulo || '', resumen: c.resumen || '', barrio: c.barrio || '', redaccion: 'reglas', editada: false, incluir: false };
}
export const seleccionadasDest = (candidatas, ed) => (candidatas || []).filter(c => ed[c.id] && ed[c.id].incluir);
// Lo que se manda a aprobar: la publicación + el texto editado. La base valida todo de nuevo.
export function itemsParaAprobar(candidatas, ed){
  return seleccionadasDest(candidatas, ed).map(c => ({
    id: c.id, red: c.red || 'instagram', url: c.permalink, imagen: c.imagen || '', titulo: ed[c.id].titulo.trim(), resumen: ed[c.id].resumen.trim(),
    barrio: ed[c.id].barrio, tipo: c.tipo, vistas: c.vistas, redaccion: ed[c.id].redaccion, editada: ed[c.id].editada,
  }));
}
// Qué falta antes de aprobar (vacío = se puede aprobar).
export function faltantes(candidatas, ed, barrios){
  const el = seleccionadasDest(candidatas, ed);
  if (!el.length) return ['Elegí al menos una publicación.'];
  const res = [];
  for (const c of el) {
    const e = ed[c.id];
    if (!e.titulo.trim()) res.push(`Falta el título de «${(c.texto || '').slice(0, 30)}…».`);
    else if ((barrios || []).length && !e.barrio) res.push(`Falta el barrio de «${e.titulo}».`);
  }
  return res;
}
// Los 4 pasos de «Así se juntó la semana», según lo que devolvió la función.
export function pasosDeLectura(lec){
  if (!lec) return [];
  const n = (red) => (lec.candidatas || []).filter(c => (c.red || 'instagram') === red).length;
  const redes = lec.redes || {};
  const paso = (titulo, ok, detalle) => ({ titulo, estado: ok === null ? 'na' : ok ? 'ok' : 'falla', detalle });
  return [
    paso('Publicaciones y vistas', redes.instagram || redes.youtube ? true : false, `${n('instagram')} de Instagram${redes.youtube === null || redes.youtube === undefined ? '' : ` + ${n('youtube')} de YouTube`}`),
    paso('Texto con IA', null, 'Se pide en cada publicación'),
    paso('Barrio de cada una', (lec.candidatas || []).length ? (lec.candidatas || []).every(c => c.barrio) : null,
      `${(lec.candidatas || []).filter(c => c.barrio).length} de ${(lec.candidatas || []).length} con barrio`),
  ];
}
export async function errorDeFuncion(error){
  try { const j = await error.context.json(); if (j && j.error) return String(j.error); } catch { /* sin detalle */ }
  return error.message || 'No se pudo completar la acción.';
}

export async function loadDestacadas(){
  const { data, error } = await supabase.rpc('destacadas_de_cliente', { p_cliente: state.clienteId });
  if (error && (error.code === 'PGRST202' || /Could not find the function/i.test(error.message || ''))) return { falta: true };
  if (error) throw error;
  return { config: data };
}

// Lo que se está armando (semana, publicaciones juntadas y textos editados). Si se cambia de cliente, se empieza de cero.
export function estadoDestacadas(){
  if (!state.dest || state.dest.cliente !== state.clienteId) state.dest = { cliente: state.clienteId, semana: semanaActual(), ed: {}, lec: null, msg: '', err: '', ocupado: false };
  return state.dest;
}
const ui = estadoDestacadas;

function tarjeta(c, e, barrios, n){
  const vistas = c.vistas == null ? 'sin dato de vistas' : `${fmtInt(c.vistas)} vistas`;
  const lleno = !e.incluir && n >= MAX_DESTACADAS;
  const barrioSel = barrios.length ? `<select data-dest-barrio="${esc(c.id)}"><option value="">Barrio…</option>${barrios.map(b => `<option ${b === e.barrio ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>` : '';
  return `<div class="card" style="${e.incluir ? 'border-color:var(--accent)' : ''}">
    <div style="display:flex; gap:12px; align-items:flex-start">
      ${c.imagen ? `<img src="${esc(c.imagen)}" alt="" style="width:72px; height:72px; object-fit:cover; border-radius:8px" referrerpolicy="no-referrer">` : ''}
      <div style="flex:1; min-width:0">
        <div class="sub" style="margin-bottom:6px"><span class="pill">${esc(RED[c.red || 'instagram'])}</span> <span class="pill">${esc(c.tipo)}</span> <b>${vistas}</b>
          · <a href="${esc(c.permalink)}" target="_blank" rel="noopener">Ver publicación ↗</a></div>
        <input data-dest-titulo="${esc(c.id)}" value="${esc(e.titulo)}" maxlength="120" placeholder="Título" style="width:100%; margin-bottom:6px">
        <textarea data-dest-resumen="${esc(c.id)}" rows="2" maxlength="300" placeholder="Resumen" style="width:100%">${esc(e.resumen)}</textarea>
        <div class="chips" style="margin-top:8px; align-items:center">
          ${barrioSel}
          <button type="button" class="btn btn-mini" data-dest-ia="${esc(c.id)}">Con IA</button>
          <button type="button" class="btn btn-mini" data-dest-reglas="${esc(c.id)}">Sin IA</button>
          <button type="button" class="btn btn-mini ${e.incluir ? 'on' : ''}" data-dest-elegir="${esc(c.id)}" ${lleno ? 'disabled title="Ya elegiste 3"' : ''}>${e.incluir ? '✓ Destacada' : 'Destacar'}</button>
        </div>
      </div>
    </div></div>`;
}

export function renderDestacadas(d, u){
  if (d.falta) return '<div class="card"><h3>Falta aplicar la migración db/073</h3><div class="sub">La base todavía no tiene las funciones de Destacadas. Ver db/073_destacadas.sql.</div></div>';
  if (!d.config) return '<div class="card"><h3>Este cliente no usa Destacadas</h3><div class="sub">Destacadas se configura por cliente (tabla destacadas_config). Elegí otro cliente arriba.</div></div>';
  const { barrios = [], vigentes, landing } = d.config;
  const lec = u.lec, cands = lec ? lec.candidatas : [];
  const n = seleccionadasDest(cands, u.ed).length;
  const vig = vigentes && (vigentes.items || []).length
    ? `<div class="sub">Publicadas ahora (semana del ${esc(etiquetaSemana(vigentes.semana))}, aprobadas por ${esc(vigentes.aprobada_por)}): ${vigentes.items.map(i => `<b>${esc(i.titulo)}</b> (${esc(i.barrio || 'sin barrio')})`).join(' · ')}</div>`
    : '<div class="sub">Todavía no hay destacadas publicadas en la home.</div>';
  const pasos = pasosDeLectura(lec).map((p, i) => `<span class="pill ${p.estado === 'ok' ? 'pill-ok' : p.estado === 'falla' ? 'pill-warn' : ''}">${i + 1} · ${esc(p.titulo)}: ${esc(p.detalle)}</span>`).join(' ');
  const falta = lec ? faltantes(cands, u.ed, barrios) : [];
  const filtro = u.filtro || '';
  const visibles = cands.filter(c => !filtro || (u.ed[c.id] && u.ed[c.id].barrio === filtro));
  const preview = n ? `<div class="card"><h3>Así queda la portada</h3><div class="kpi-grid">${seleccionadasDest(cands, u.ed).map(c => `<div class="kpi"><div class="l">${esc(u.ed[c.id].barrio || 'sin barrio')} · ${esc(RED[c.red || 'instagram'])}</div><div class="v" style="font-size:15px">${esc(u.ed[c.id].titulo)}</div><div class="l">${esc(u.ed[c.id].resumen)}</div></div>`).join('')}</div></div>` : '';
  return `<div class="card"><h3>Destacadas de la semana · ${esc(landing)}</h3>${vig}
    <div class="chips" style="margin-top:10px; align-items:center">
      <button type="button" class="btn btn-mini" id="destPrev">‹</button><b>Semana del ${esc(etiquetaSemana(u.semana))}</b><button type="button" class="btn btn-mini" id="destNext">›</button>
      <button type="button" class="btn btn-azul" id="destJuntar" ${u.ocupado ? 'disabled' : ''}>${u.ocupado ? 'Juntando…' : lec ? 'Juntar de nuevo' : 'Juntar la semana'}</button>
    </div>
    ${u.err ? `<div class="sub" style="color:var(--danger); margin-top:8px">${esc(u.err)}</div>` : ''}${u.msg ? `<div class="sub" style="color:var(--ok); margin-top:8px">${esc(u.msg)}</div>` : ''}
  </div>
  ${lec ? `<div class="card"><h3>Así se juntó la semana</h3><div class="sub">${esc(String(cands.length))} publicaciones, ordenadas por ${lec.metrica === 'vistas' ? 'vistas' : 'me gusta + comentarios'}. Elegí hasta ${MAX_DESTACADAS}, revisá el texto y aprobá.</div>${pasos}
    ${(lec.avisos || []).map(a => `<div class="sub" style="color:var(--warn); margin-top:6px">⚠ ${esc(a)}</div>`).join('')}
    ${barrios.length ? `<div class="chips" style="margin-top:10px"><button type="button" class="chip ${filtro ? '' : 'on'}" data-dest-filtro="">Todos</button>${barrios.map(b => `<button type="button" class="chip ${filtro === b ? 'on' : ''}" data-dest-filtro="${esc(b)}">${esc(b)}</button>`).join('')}</div>` : ''}</div>
    ${visibles.map(c => tarjeta(c, u.ed[c.id], barrios, n)).join('') || '<div class="card"><div class="sub">No hay publicaciones esta semana.</div></div>'}
    ${preview}
    <div class="card"><h3>Aprobar y publicar</h3>${falta.map(f => `<div class="sub" style="color:var(--warn)">• ${esc(f)}</div>`).join('') || '<div class="sub">Al aprobar, la home de la comunidad toma estas destacadas en menos de un minuto y reemplazan a las anteriores.</div>'}
      <button type="button" class="btn btn-azul" id="destAprobar" ${falta.length || u.ocupado ? 'disabled' : ''}>Aprobar y publicar (${n})</button></div>` : ''}`;
}

export function wireDestacadas(d, recargar){
  const u = ui();
  const por = (sel, fn) => document.querySelectorAll(sel).forEach(fn);
  const cand = (id) => (u.lec ? u.lec.candidatas : []).find(c => c.id === id);
  document.getElementById('destPrev').onclick = () => { u.semana = semanaMas(u.semana, -1); u.lec = null; u.ed = {}; u.msg = u.err = ''; recargar(); };
  document.getElementById('destNext').onclick = () => { u.semana = semanaMas(u.semana, 1); u.lec = null; u.ed = {}; u.msg = u.err = ''; recargar(); };
  document.getElementById('destJuntar').onclick = async () => {
    u.ocupado = true; u.err = u.msg = ''; recargar();
    try {
      const { data, error } = await supabase.functions.invoke('destacadas', { body: { accion: 'leer', cliente: state.clienteId, semana: u.semana } });
      if (error) throw new Error(await errorDeFuncion(error));
      u.lec = data; u.ed = {};
      for (const c of data.candidatas) u.ed[c.id] = edicionInicial(c);
    } catch (e) { u.err = e.message; }
    u.ocupado = false; recargar();
  };
  const campo = (attr, k) => por(`[${attr}]`, el => { el.oninput = () => { const e = u.ed[el.getAttribute(attr)]; if (e) { e[k] = el.value; e.editada = true; } }; });
  campo('data-dest-titulo', 'titulo'); campo('data-dest-resumen', 'resumen');
  por('[data-dest-barrio]', el => { el.onchange = () => { const e = u.ed[el.dataset.destBarrio]; if (e) { e.barrio = el.value; recargar(); } }; });
  por('[data-dest-filtro]', b => { b.onclick = () => { u.filtro = b.dataset.destFiltro; recargar(); }; });
  por('[data-dest-elegir]', b => { b.onclick = () => { const e = u.ed[b.dataset.destElegir]; if (e) { e.incluir = !e.incluir; recargar(); } }; });
  por('[data-dest-reglas]', b => { b.onclick = () => { const c = cand(b.dataset.destReglas); if (c) { Object.assign(u.ed[c.id], { titulo: c.titulo, resumen: c.resumen, redaccion: 'reglas', editada: false }); if (!u.ed[c.id].barrio) u.ed[c.id].barrio = c.barrio; recargar(); } }; });
  por('[data-dest-ia]', b => { b.onclick = async () => {
    const c = cand(b.dataset.destIa); if (!c) return;
    b.disabled = true; u.err = u.msg = '';
    try {
      const { data, error } = await supabase.functions.invoke('destacadas', { body: { accion: 'redactar', cliente: state.clienteId, texto: c.texto, tipo: c.tipo } });
      if (error) throw new Error(await errorDeFuncion(error));
      Object.assign(u.ed[c.id], { titulo: data.titulo, resumen: data.resumen, redaccion: 'ia', editada: false });
      if (data.barrio) u.ed[c.id].barrio = data.barrio;
    } catch (e) { u.err = e.message; }
    recargar();
  }; });
  const ap = document.getElementById('destAprobar');
  if (ap) ap.onclick = async () => {
    if (!window.confirm('¿Aprobar y publicar estas destacadas en la home? Reemplazan a las que están ahora.')) return;
    u.ocupado = true; u.err = u.msg = '';
    try {
      const { error } = await supabase.rpc('aprobar_destacadas', { p_cliente: state.clienteId, p_semana: u.semana, p_items: itemsParaAprobar(u.lec.candidatas, u.ed) });
      if (error) throw new Error(error.message);
      u.msg = 'Aprobado y publicado. La home lo toma en menos de un minuto.';
    } catch (e) { u.err = e.message; }
    u.ocupado = false; recargar();
  };
}
