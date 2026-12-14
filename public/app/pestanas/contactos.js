// Pestaña Contactos: una fila por PERSONA, con todos los orígenes por los que pasó (bot, Instagram, listas de miembros, formularios).
// Lee contactos_unificados (db/059). Solo lee: no cambia la atribución ni ninguna métrica. Dato personal: solo rol Marketing.
// Módulo nativo: no importa main.js; wireContactos recibe `recargar`. Buscar y paginar se hacen en pantalla, sin volver a pedir datos.
import { esc, fmtInt, fmtFecha, fechaAr } from '../util/formato.js';
import { kpiGrid, avisoLimite } from '../util/ui.js';
import { celdaCsv, celdaContacto } from '../util/csv.js';
import { canalPill } from '../util/canal.js';
import { renderFiltrosDatos, wireFiltrosDatos } from '../nucleo/filtros-datos.js';
import { pillOrigen, ORIGENES } from './registro-unificado.js';
import { abrirFicha } from '../pantallas/ficha-persona.js';
import { loadIntereses, unirIntereses, textoIntereses } from './intereses.js';
import { renderSegmentos, loadSegmentos, guardarSegmento, borrarSegmento, aplicarSegmento, filtrosDe, hayFiltros } from './segmentos.js';
import { ETAPAS, etiquetaEtapa, pillEtapa, loadEtapas, unirEtapas, contarEtapas, textoReglas } from './etapas.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

export const LIMITE_CONTACTOS = 5000;
export const POR_PAGINA = 25;

// null = no se pudo leer (por ejemplo, db/059 sin aplicar): la pantalla lo explica.
export async function loadContactos(f){
  const { data, error } = await supabase.rpc('contactos_unificados', {
    p_cliente: state.clienteId, p_desde: f.desde || null, p_hasta: f.hasta || null, p_limite: LIMITE_CONTACTOS,
  });
  if (error) { console.warn('contactos_unificados:', error.message); return null; }
  // Etapa y puntaje (db/064): si todavía no está aplicada, la lista sigue igual, sin esas columnas.
  const lista = Array.isArray(data) ? data : [];
  const etapas = await loadEtapas();
  state.segmentos = await loadSegmentos();   // null si falta db/067: la lista sigue igual, sin segmentos
  const conEtapas = etapas ? unirEtapas(lista, etapas) : lista;
  return unirIntereses(conEtapas, await loadIntereses());   // sin db/070 queda igual, sin la columna Intereses
}

const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Filtro en pantalla: texto (nombre, email, teléfono, barrio), origen por el que pasó y, opcional, solo quienes siguen en algún grupo.
export function filtrarContactos(filas, { busqueda = '', origen = 'todos', soloGrupo = false, etapa = 'todas' } = {}){
  const q = norm(busqueda).trim();
  return (Array.isArray(filas) ? filas : []).filter(c =>
    (origen === 'todos' || (c.origenes || []).includes(origen)) &&
    (!soloGrupo || (c.en_grupo || []).length > 0) &&
    (etapa === 'todas' || c.etapa === etapa) &&
    (!q || norm([c.nombre, c.email, c.telefono, c.barrio_vive, textoIntereses(c), c.comunidad_atribuida].join(' ')).includes(q)));
}
export function resumenContactos(filas){
  const l = Array.isArray(filas) ? filas : [];
  return {
    personas: l.length,
    enVarios: l.filter(c => (c.origenes || []).length > 1).length,
    enGrupo: l.filter(c => (c.en_grupo || []).length > 0).length,
    conBarrio: l.filter(c => c.barrio_vive).length,
    porOrigen: Object.fromEntries(ORIGENES.map(([k]) => [k, l.filter(c => (c.origenes || []).includes(k)).length])),
  };
}

const vacio = '<span style="opacity:.6">—</span>';
// Agenda (celular): la misma lista en tarjetas chicas, como la agenda del teléfono: círculo con la inicial, nombre, teléfono y dónde vive / de qué comunidad es.
const COLORES_AVATAR = ['#2F5BD8', '#0E8F6B', '#C2410C', '#7C3AED', '#B4237B', '#0F766E', '#A16207', '#475569'];
export const inicialDe = (nombre) => { const l = String(nombre || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').charAt(0).toUpperCase(); return /[A-Z0-9]/.test(l) ? l : '#'; };
export const colorDeAvatar = (nombre) => { let h = 0; for (const ch of String(nombre || '').toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COLORES_AVATAR[h % COLORES_AVATAR.length]; };
export function renderAgendaContactos(filas){
  return (filas || []).map(c => {
    const nombre = c.nombre || '', donde = [c.barrio_vive, c.comunidad_atribuida].filter(Boolean).join(' · ');
    return `<button type="button" class="ag-fila" data-cont-ficha="${esc(c.persona_clave)}" title="Abrir la ficha"><span class="ag-avatar" style="background:${colorDeAvatar(nombre)}" aria-hidden="true">${esc(inicialDe(nombre))}</span>`
      + `<span class="ag-datos"><b>${nombre ? esc(nombre) : '<i>Sin nombre</i>'}</b><span class="ag-tel">${esc(c.telefono || c.email || 'Sin teléfono ni email')}</span>${donde ? `<span class="ag-donde">${esc(donde)}</span>` : ''}</span><span class="ag-flecha" aria-hidden="true">›</span></button>`;
  }).join('') || '<div class="ag-vacio">Sin personas en este período.</div>';
}
// La tabla con su paginación (lo único que cambia al buscar): se redibuja sola, sin volver a pedir datos.
export function renderListaContactos(filas, est){
  const vis = filtrarContactos(filas, est);
  const conEtapas = (Array.isArray(filas) ? filas : []).some(c => c.etapa);
  const conIntereses = (Array.isArray(filas) ? filas : []).some(c => (c.intereses || []).length);
  const paginas = Math.max(1, Math.ceil(vis.length / POR_PAGINA));
  const pagina = Math.min(Math.max(1, est.pagina || 1), paginas);
  const cuerpo = vis.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map(c => `<tr data-cont-ficha="${esc(c.persona_clave)}" style="cursor:pointer" title="Abrir la ficha">
      <td>${esc(c.nombre || '') || '<span style="opacity:.6">Sin nombre</span>'}<div class="sub mono" style="margin:0">${canalPill(c.telefono)} ${esc(c.telefono || '')}</div></td>
      <td>${c.email ? esc(c.email) : vacio}</td>
      <td>${c.barrio_vive ? esc(c.barrio_vive) : vacio}</td>
      ${conIntereses ? `<td>${(c.intereses || []).length ? esc(textoIntereses(c)) : vacio}</td>` : ''}
      <td>${(c.origenes || []).map(pillOrigen).join(' ')}<div class="sub" style="margin:0">Primero: ${esc(c.primer_origen || '')}</div></td>
      ${conEtapas ? `<td>${c.etapa ? pillEtapa(c.etapa) : vacio}</td><td class="num">${c.puntaje ?? '—'}</td>` : ''}
      <td>${c.comunidad_atribuida ? esc(c.comunidad_atribuida) : vacio}</td>
      <td>${(c.en_grupo || []).length ? (c.en_grupo || []).map(esc).join(', ') : vacio}</td>
      <td class="mono" style="white-space:nowrap">${fmtFecha(c.primera_fecha)}</td>
      <td class="mono" style="white-space:nowrap">${fmtFecha(c.ultima_fecha)}</td>
      <td class="num">${fmtInt(c.registros)}</td>
    </tr>`).join('') || `<tr class="empty-row"><td colspan="12">${filas.length ? 'Nadie coincide con la búsqueda.' : 'Sin personas en el período elegido.'}</td></tr>`;
  return `<div class="cont-agenda">${renderAgendaContactos(vis.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA))}</div><div class="tbl-wrap cont-tabla"><table><thead><tr><th>Persona</th><th>Email</th><th>Barrio donde vive</th>${conIntereses ? '<th>Intereses</th>' : ''}<th>Orígenes</th>${conEtapas ? '<th>Etapa</th><th class="num">Puntaje</th>' : ''}<th>Comunidad atribuida</th><th>Sigue en el grupo</th><th>Primera actividad</th><th>Última actividad</th><th class="num">Registros</th></tr></thead><tbody>${cuerpo}</tbody></table></div>
    <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; font-size:12px; color:var(--text-muted)">
      <span>${fmtInt(vis.length)} persona(s) — página ${pagina} de ${paginas}</span>
      <div style="display:flex; gap:6px">
        <button class="btn" id="contPagPrev" type="button" ${pagina <= 1 ? 'disabled' : ''} style="padding:5px 10px">←</button>
        <button class="btn" id="contPagNext" type="button" ${pagina >= paginas ? 'disabled' : ''} style="padding:5px 10px">→</button>
      </div>
    </div>`;
}

export function renderContactos(filas, comunidades, f, est){
  const filtros = renderFiltrosDatos(f, comunidades, 'Se filtra por actividad: aparece quien tuvo algún registro en el período (la fila muestra toda su historia). La comunidad no filtra esta lista.');
  if (!filas) return filtros + `<div class="card"><h3>Contactos</h3><div class="sub">No se pudo cargar (¿falta aplicar la migración db/059?). El resto del CRM no cambia.</div></div>`;
  const r = resumenContactos(filas);
  const chips = [['todos', 'Todos', r.personas], ...ORIGENES.map(([k]) => [k, k, r.porOrigen[k]])]
    .map(([k, label, n]) => `<button class="btn${est.origen === k ? ' btn-on' : ''}" type="button" data-cont-origen="${esc(k)}">${esc(label)} (${fmtInt(n)})</button>`).join('');
  const conEtapas = filas.some(c => c.etapa);
  const porEtapa = contarEtapas(filas.map(c => ({ etapa: c.etapa })));
  const chipsEtapa = conEtapas ? `<div style="display:flex; gap:8px; margin:8px 0 0; flex-wrap:wrap; align-items:center"><span class="sub" style="margin:0">Etapa:</span>${
    [['todas', 'Todas', filas.length], ...ETAPAS.map(([k, l]) => [k, l, porEtapa[k]])]
      .map(([k, label, n]) => `<button class="btn${(est.etapa || 'todas') === k ? ' btn-on' : ''}" type="button" data-cont-etapa="${esc(k)}">${esc(label)} (${fmtInt(n)})</button>`).join('')}</div>${textoReglas()}` : '';
  return filtros + `<div class="card"><h3>Contactos</h3>
    <div class="sub">Una fila por persona, con todos los orígenes por los que pasó y cuál fue el primero. <b>Tocá una fila para abrir su ficha.</b> Las personas se unen por los últimos 10 dígitos del teléfono (las de Instagram quedan aparte hasta que dejen uno). Es solo una vista: no cambia la atribución ni ninguna métrica. El barrio es <b>donde vive</b> la persona (lo que declaró en un formulario); no es la comunidad de la campaña.</div>
    ${kpiGrid([
      [fmtInt(r.personas), 'Personas'],
      [fmtInt(r.enVarios), 'Pasaron por más de un origen'],
      [fmtInt(r.enGrupo), 'Siguen en algún grupo'],
      [fmtInt(r.conBarrio), 'Con barrio donde viven'],
    ])}
    ${avisoLimite(filas.length, LIMITE_CONTACTOS, 'Contactos')}
    <div style="display:flex; gap:8px; margin:12px 0 0; flex-wrap:wrap">${chips}</div>
    ${chipsEtapa}
    ${renderSegmentos(state.segmentos, est, f => filtrarContactos(filas, f).length)}
    <div class="filters">
      <label>Buscar<input type="text" id="inpBuscarContactos" placeholder="Nombre, email, teléfono o barrio" value="${esc(est.busqueda || '')}"></label>
      <label style="display:flex; gap:6px; align-items:center"><input type="checkbox" id="chkContSoloGrupo" ${est.soloGrupo ? 'checked' : ''}> Solo quienes siguen en un grupo</label>
      <button class="btn btn-azul" id="btnContExport" type="button">Exportar CSV (lo que se ve)</button>
    </div>
    <div id="contactosLista">${renderListaContactos(filas, est)}</div>
  </div>`;
}

export function csvContactos(filas, sep = ';'){
  const cab = ['nombre', 'telefono', 'email', 'barrio_donde_vive', 'intereses', 'origenes', 'primer_origen', 'etapa', 'puntaje', 'comunidad_atribuida', 'sigue_en_grupo', 'primera_actividad_ar', 'ultima_actividad_ar', 'registros'];
  const lineas = filas.map(c => [
    celdaCsv(c.nombre), celdaContacto(c.telefono), celdaCsv(c.email), celdaCsv(c.barrio_vive), celdaCsv((c.intereses || []).join(' | ')), celdaCsv((c.origenes || []).join(' | ')), celdaCsv(c.primer_origen), celdaCsv(c.etapa ? etiquetaEtapa(c.etapa) : ''), celdaCsv(c.puntaje),
    celdaCsv(c.comunidad_atribuida), celdaCsv((c.en_grupo || []).join(' | ')), celdaCsv(fechaAr(c.primera_fecha)), celdaCsv(fechaAr(c.ultima_fecha)), celdaCsv(c.registros),
  ].join(sep));
  return [cab.map(celdaCsv).join(sep), ...lineas].join('\r\n') + '\r\n';
}

export function wireContactos(filas, recargar){
  const est = state.contactos || (state.contactos = { busqueda: '', origen: 'todos', soloGrupo: false, etapa: 'todas', pagina: 1 });
  wireFiltrosDatos(recargar, () => { est.pagina = 1; });
  const pintar = () => {
    const el = document.getElementById('contactosLista');
    if (!el) return;
    el.innerHTML = renderListaContactos(filas || [], est);
    ligarPaginas();
  };
  const ligarPaginas = () => {
    const prev = document.getElementById('contPagPrev'), next = document.getElementById('contPagNext');
    if (prev) prev.onclick = () => { est.pagina = Math.max(1, (est.pagina || 1) - 1); pintar(); };
    if (next) next.onclick = () => { est.pagina = (est.pagina || 1) + 1; pintar(); };
  };
  const segEstado = t => { const el = document.getElementById('segEstado'); if (el) el.textContent = t; };
  document.querySelectorAll('[data-seg-aplicar]').forEach(b => { b.onclick = () => {
    const seg = (state.segmentos || []).find(s => s.id === b.dataset.segAplicar);
    if (seg) { aplicarSegmento(est, seg); recargar(); }
  }; });
  document.querySelectorAll('[data-seg-borrar]').forEach(b => { b.onclick = async () => {
    const seg = (state.segmentos || []).find(s => s.id === b.dataset.segBorrar);
    if (!seg || !confirm(`¿Borrar el segmento «${seg.nombre}»? Las personas no se tocan: solo se borra el atajo.`)) return;
    b.disabled = true;
    const err = await borrarSegmento(seg.id);
    if (err) { b.disabled = false; segEstado('No se pudo borrar: ' + err); return; }
    recargar();
  }; });
  const btnSeg = document.getElementById('btnSegGuardar');
  if (btnSeg) btnSeg.onclick = async () => {
    const nombre = (document.getElementById('inpSegNombre').value || '').trim();
    const filtros = filtrosDe(est);
    if (!hayFiltros(filtros)) return segEstado('Elegí algún filtro (etapa, origen, búsqueda…) para poder guardarlo como segmento.');
    if (!nombre) return segEstado('Escribí un nombre para el segmento.');
    btnSeg.disabled = true;
    const err = await guardarSegmento(nombre, filtros);
    if (err) { btnSeg.disabled = false; segEstado('No se pudo guardar: ' + err); return; }
    recargar();
  };
  document.querySelectorAll('[data-cont-etapa]').forEach(b => { b.onclick = () => { est.etapa = b.dataset.contEtapa; est.pagina = 1; recargar(); }; });
  document.querySelectorAll('[data-cont-origen]').forEach(b => { b.onclick = () => { est.origen = b.dataset.contOrigen; est.pagina = 1; recargar(); }; });
  const inp = document.getElementById('inpBuscarContactos');
  if (inp) inp.oninput = () => { est.busqueda = inp.value; est.pagina = 1; pintar(); };
  const chk = document.getElementById('chkContSoloGrupo');
  if (chk) chk.onchange = () => { est.soloGrupo = chk.checked; est.pagina = 1; pintar(); };
  const exp = document.getElementById('btnContExport');
  if (exp) exp.onclick = () => {
    const vis = filtrarContactos(filas || [], est);
    const cliente = state.clientes.find(c => c.id === state.clienteId);
    const nombre = `contactos_${cliente ? cliente.slug : 'cliente'}_${fechaAr(new Date()).slice(0, 10)}.csv`;
    const url = URL.createObjectURL(new Blob(['﻿' + csvContactos(vis, state.crudoSep || ';')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const lista = document.getElementById('contactosLista');
  if (lista) lista.onclick = e => {
    const tr = e.target.closest('[data-cont-ficha]');
    const boton = e.target.closest('button');   // en la agenda del celular la fila misma es un botón
    if (tr && (!boton || boton === tr)) abrirFicha(tr.dataset.contFicha);
  };
  ligarPaginas();
}
