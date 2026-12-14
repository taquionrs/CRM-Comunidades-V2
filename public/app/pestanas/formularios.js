// Pestaña Respuestas_Formularios: respuestas de los formularios de la landing del cliente (db/052), envíos rechazados (db/053) y la vista Personas.
// Módulo nativo (PR 7). Nunca importa main.js: wireFormularios recibe la función para volver a dibujar (`recargar`) y la del período (`filtroDatos`).
import { esc, fmtInt, fmtFecha, haceCuanto, fechaAr, soloDigitos } from '../util/formato.js';
import { kpiGrid, avisoLimite } from '../util/ui.js';
import { nombrePagina } from '../util/paginas.js';
import { celdaCsv } from '../util/csv.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { renderFiltrosDatos } from '../nucleo/filtros-datos.js';
import { LIMITE_RECHAZADOS_FORM, loadRespuestasFormularios } from '../datos/consultas.js';

// Respuestas de los formularios de la landing del cliente (db/052). Cada envío se guarda en landings.form_submissions (Supabase de las landings) y
// la función respuestas_formularios las trae para el cliente elegido (landing con el mismo nombre interno que el slug del cliente). Solo Marketing.
const CRM_FORM_OK = ['copiada', 'ya estaba'];
export function pillCrmForm(crm){
  if (!crm) return '<span class="na" title="Este formulario no copia las altas a la ficha del CRM">—</span>';
  const ok = CRM_FORM_OK.some(p => String(crm).startsWith(p));
  const ayuda = ok ? 'La persona quedó en la ficha del CRM con la etiqueta lead_formulario' : 'No se pudo copiar a la ficha del CRM; la respuesta está guardada igual';
  return `<span class="pill ${ok ? 'pill-ok' : 'badge-warn'}" title="${esc(ayuda)}">${esc(crm)}</span>`;
}
export function formulariosDeFilas(filas){
  const m = new Map();
  for (const f of filas || []) {
    const x = m.get(f.form_id) || { id: f.form_id, nombre: f.form_name || 'Formulario', n: 0 };
    x.n += 1; m.set(f.form_id, x);
  }
  return [...m.values()];
}
export const filtrarFormularios = (filas, formId) => (filas || []).filter(f => !formId || f.form_id === formId);
export function resumenFormularios(filas, ahora = Date.now()){
  const l = filas || [];
  return {
    total: l.length,
    ultimos7: l.filter(f => ahora - new Date(f.creado_en).getTime() < 7 * 86400000).length,
    copiadas: l.filter(f => f.crm && CRM_FORM_OK.some(p => String(f.crm).startsWith(p))).length,
    conProblema: l.filter(f => f.crm && !CRM_FORM_OK.some(p => String(f.crm).startsWith(p))).length,
  };
}
// Los formularios de cada comunidad nombran distinto el mismo dato («Mail», «Email», «Teléfono (WhatsApp)», «WhatsApp»…). Para que en el CSV y en
// las columnas caigan juntos, esos datos de contacto se agrupan bajo un solo nombre. Lo demás (cargo, organización, preguntas propias) va por su texto.
export function etiquetaCanonica(label){
  const t = String(label || '').trim();
  if (/^nombre( y apellido)?$/i.test(t)) return 'Nombre';
  if (/^(e-?mail|mail|correo)( electr[oó]nico)?$/i.test(t)) return 'Email';
  if (/^(tel[eé]fono|whatsapp|celu(lar)?)\b/i.test(t)) return 'Teléfono';
  return t;
}
// Una columna por pregunta (por su nombre canónico), en el orden en que aparecen.
export function columnasFormularios(filas){
  const cols = [];
  for (const f of filas || []) for (const a of f.answers || []) { const c = etiquetaCanonica(a.label); if (!cols.includes(c)) cols.push(c); }
  return cols;
}
// Páginas (comunidades) presentes en las filas, con su cantidad; y filtro por página.
export function paginasDeFilas(filas){
  const m = new Map();
  for (const f of filas || []) { const x = m.get(f.landing) || { id: f.landing, nombre: nombrePagina(f.landing), n: 0 }; x.n += 1; m.set(f.landing, x); }
  return [...m.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
export const filtrarPagina = (filas, pagina) => (filas || []).filter(f => !pagina || f.landing === pagina);
// Ordena por página (A→Z) y, dentro de cada una, de la más nueva a la más vieja. Es el orden de «Todas las páginas».
export const ordenarPorPagina = (filas) => [...(filas || [])].sort((a, b) => nombrePagina(a.landing).localeCompare(nombrePagina(b.landing), 'es') || new Date(b.creado_en) - new Date(a.creado_en));
export function origenFormulario(f){
  const utm = [f.utm_source, f.utm_medium, f.utm_campaign].filter(Boolean).join(' · ');
  return utm || (f.referrer ? 'Referido' : 'Directo');
}
export function csvFormularios(filasEntrada, conPagina = false){
  const filas = conPagina ? ordenarPorPagina(filasEntrada) : filasEntrada;
  const cols = columnasFormularios(filas);
  const lineas = [['Fecha y hora (AR)', 'Fecha y hora (UTC)', ...(conPagina ? ['Página'] : []), 'Formulario', ...cols, 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'Dispositivo', 'País', 'En el CRM'].map(celdaCsv).join(';')];
  for (const f of filas || []) {
    const porPregunta = new Map();
    for (const a of f.answers || []) { const c = etiquetaCanonica(a.label); if (!porPregunta.get(c)) porPregunta.set(c, a.value); }
    lineas.push([fechaAr(f.creado_en), f.creado_en, ...(conPagina ? [nombrePagina(f.landing)] : []), f.form_name || '', ...cols.map(c => porPregunta.get(c) ?? ''),
      f.utm_source, f.utm_medium, f.utm_campaign, f.utm_content, f.device, f.country, f.crm].map(celdaCsv).join(';'));
  }
  return lineas.join('\r\n') + '\r\n';
}
// Envíos que NO se guardaron (db/053): "descartado" = parecía un robot; "error" = falló una validación.
export function motivoRechazoForm(tipo, motivo){
  const m = String(motivo || '');
  if (tipo === 'form_descartado') {
    if (m === 'sin_interaccion') return 'Se envió sin ningún clic, toque ni tecla en la página: parece un robot que mandó el envío directo';
    if (m === 'campo_trampa_completo') return 'Se llenó el campo oculto anti-robots (un robot, o el autocompletado del navegador)';
    const r = m.match(/^demasiado_rapido_(\d+)ms$/);
    if (r) return 'Enviado ' + r[1] + ' ms después de mostrarse el formulario (menos de 0,8 s: parece un robot, o un autocompletado muy rápido)';
    return m || 'Sin detalle';
  }
  const e = m.match(/^(\d{3}): ([\s\S]*)$/);
  return e ? e[2] + ' (código ' + e[1] + ')' : (m || 'Sin detalle');
}
export function renderRechazadosFormularios(filas){
  if (!filas) return '<div class="card"><h3>Envíos rechazados</h3><div class="sub">No se pudieron cargar. Las respuestas de arriba no cambian.</div></div>';
  const desc = filas.filter(x => x.tipo === 'form_descartado').length;
  const rows = filas.length ? filas.map(x => `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(x.creado_en)}<div class="sub" style="margin:0">${haceCuanto(x.creado_en)}</div></td>
    <td>${x.tipo === 'form_descartado' ? '<span class="pill" title="Parecía un robot: respondió gracias pero no se guardó">Descartado</span>' : '<span class="pill pill-bad" title="Falló una validación: la persona vio el aviso y no se guardó">Con error</span>'}</td>
    <td>${esc(motivoRechazoForm(x.tipo, x.motivo))}</td>
    <td class="sub">${x.device ? (x.device === 'mobile' ? 'Celular' : 'Computadora') : '—'}${x.country ? ' · ' + esc(x.country) : ''}</td>
  </tr>`).join('') : '<tr class="empty-row"><td colspan="4">Sin envíos rechazados en este período — es lo esperado si todo funciona.</td></tr>';
  return `<div class="card"><h3>Envíos rechazados (${fmtInt(filas.length)})</h3>${avisoLimite(filas.length, LIMITE_RECHAZADOS_FORM, 'Envíos rechazados')}
    <div class="sub">Intentos de enviar el formulario que <b>no se guardaron</b>. <b>Descartado</b> (${fmtInt(desc)}): el sistema creyó que era un robot; la persona vio “gracias” igual. <b>Con error</b> (${fmtInt(filas.length - desc)}): falló una validación (por ejemplo, no tildó la aceptación o el teléfono no es válido) y la persona vio el aviso. Si una persona real dice que se registró y no está en las respuestas, buscá acá a esa hora. Se ven hasta 500, con el mismo período de arriba.</div>
    <div class="tbl-wrap"><table><thead><tr><th>Cuándo</th><th>Qué pasó</th><th>Motivo</th><th>Dispositivo</th></tr></thead><tbody>${rows}</tbody></table></div>
  </div>`;
}
// ---- Personas: la vista por persona de los formularios (una fila por persona, no por envío) ----
// Con el modelo de registro por landings, cada alta es un envío de formulario. Acá se agrupan por persona (teléfono, o email, o el envío suelto).
const PERSONA_NOMBRE = /nombre/i, PERSONA_BARRIO = /barrio|localidad/i, PERSONA_CARGO = /^cargo/i, PERSONA_ORG = /organizaci[oó]n|empresa/i, PERSONA_ACEPTO = /^acepto/i, PERSONA_TEL = /tel[eé]fono|whats|celu/i, PERSONA_MAIL = /e-?mail|correo|mail/i, PERSONA_NEWS = /news|suscri|bolet[ií]n/i;
const respuestaDe = (f, re) => { const a = (f.answers || []).find(x => re.test(x.label || '') && x.value); return a ? String(a.value).trim() : ''; };
export function personasDeFilas(filas){
  const m = new Map();
  for (const f of [...(filas || [])].sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en))) {
    const tel = respuestaDe(f, PERSONA_TEL), mail = respuestaDe(f, PERSONA_MAIL);
    const dig = soloDigitos(tel);
    const key = dig.length >= 8 ? 'tel:' + dig.slice(-10) : mail ? 'mail:' + mail.toLowerCase() : 'envio:' + f.id;
    const p = m.get(key) || { key, nombre: '', barrio: '', cargo: '', org: '', email: '', tel: '', newsletter: false, whatsapp: false, primera: f.creado_en, ultima: f.creado_en, envios: [] };
    p.nombre = respuestaDe(f, PERSONA_NOMBRE) || p.nombre;
    p.barrio = respuestaDe(f, PERSONA_BARRIO) || p.barrio;
    p.cargo = respuestaDe(f, PERSONA_CARGO) || p.cargo;
    p.org = respuestaDe(f, PERSONA_ORG) || p.org;
    p.email = mail || p.email; p.tel = tel || p.tel;
    if (PERSONA_NEWS.test(f.form_name || '') || (f.answers || []).some(a => PERSONA_NEWS.test(a.label || '') && a.value && !/^(no|false)$/i.test(String(a.value).trim()))) p.newsletter = true;
    if (dig.length >= 8) p.whatsapp = true;
    p.ultima = f.creado_en; p.envios.push(f); m.set(key, p);
  }
  return [...m.values()].sort((a, b) => new Date(b.ultima) - new Date(a.ultima));
}
// Lo que la persona contestó además de sus datos de contacto (cargo, organización, temas, preguntas propias…): así ningún campo del formulario queda sin verse en la ficha.
export const otrosDatos = (f) => (f.answers || []).filter(a => a.value && !PERSONA_NOMBRE.test(a.label || '') && !PERSONA_TEL.test(a.label || '') && !PERSONA_MAIL.test(a.label || '') && !PERSONA_BARRIO.test(a.label || '') && !PERSONA_ACEPTO.test(a.label || ''));
export const nombreDePersona = (p) => p.nombre || (p.email ? p.email.split('@')[0] : '') || 'Sin nombre';
export const inicialesDe = (p) => nombreDePersona(p).split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase() || '?';
export function ocultarMail(v){ const [l, d] = String(v || '').split('@'); return d ? l.slice(0, 7) + (l.length > 7 ? '…' : '') + '@…' : ''; }
export function ocultarTel(v){ const d = soloDigitos(v); return d.length >= 8 ? '+' + d.slice(0, 4) + '••••' + d.slice(-4) : ''; }
export function actividadDePersona(p){
  const u = p.envios[p.envios.length - 1];
  const que = p.envios.length === 1 ? 'Se sumó por la web' : 'Completó “' + (u.form_name || 'un formulario') + '”';
  return que + ' · ' + fmtFecha(u.creado_en);
}
export function resumenPersonas(personas, ahora = Date.now()){
  const l = personas || [];
  return { total: l.length, newsletter: l.filter(p => p.newsletter).length, whatsapp: l.filter(p => p.whatsapp).length, nuevas7: l.filter(p => ahora - new Date(p.primera).getTime() < 7 * 86400000).length };
}
export function filtrarPersonas(personas, { q = '', barrio = '' } = {}){
  const t = String(q || '').trim().toLowerCase();
  return (personas || []).filter(p => (!barrio || p.barrio === barrio) && (!t || (nombreDePersona(p) + ' ' + p.email + ' ' + p.tel).toLowerCase().includes(t) || (soloDigitos(t).length >= 3 && soloDigitos(p.tel).includes(soloDigitos(t)))));
}
export function csvPersonas(personas){
  const lineas = [['Nombre', 'Barrio', 'Email', 'Teléfono', 'Entró por', 'Newsletter', 'WhatsApp', 'Primer envío (AR)', 'Última actividad (AR)', 'Envíos', 'Cargo', 'Organización'].map(celdaCsv).join(';')];
  for (const p of personas || []) lineas.push([nombreDePersona(p), p.barrio, p.email, p.tel, 'Web', p.newsletter ? 'Sí' : 'No', p.whatsapp ? 'Sí' : 'No', fechaAr(p.primera), fechaAr(p.ultima), p.envios.length, p.cargo, p.org].map(celdaCsv).join(';'));
  return lineas.join('\r\n') + '\r\n';
}
export function renderFichaPersona(p){
  if (!p) return '<div class="card" style="margin:0"><div class="sub" style="margin:0">Tocá una persona para ver su ficha y su línea de tiempo.</div></div>';
  const linea = [...p.envios].reverse().map(f => '<div style="margin:0 0 10px"><div class="mono" style="font-size:12px">' + esc(fmtFecha(f.creado_en)) + '</div><div>' + esc(f.form_name || 'Formulario') + '</div>'
    + otrosDatos(f).map(a => '<div class="sub" style="margin:0"><span class="na">' + esc(a.label) + ':</span> ' + esc(a.value) + '</div>').join('') + '</div>').join('');
  return '<div class="card" style="margin:0"><h3 style="margin:0">' + esc(nombreDePersona(p)) + '</h3>'
    + '<div class="sub" style="margin:2px 0 10px">' + esc([p.cargo, p.org, p.barrio, ocultarMail(p.email), p.tel].filter(Boolean).join(' · ') || 'Sin más datos') + '</div>'
    + '<div style="display:flex; gap:6px; flex-wrap:wrap; margin:0 0 12px"><span class="pill">Entró por: Web</span>' + (p.newsletter ? '<span class="pill pill-ok">Newsletter</span>' : '') + (p.whatsapp ? '<span class="pill pill-ok">Dejó WhatsApp</span>' : '') + '</div>'
    + '<div class="sub" style="margin:0 0 6px"><b>Línea de tiempo</b></div>' + linea + '</div>';
}
export function renderPersonas(personas, ui = {}){
  const barrios = [...new Set((personas || []).map(p => p.barrio).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const vis = filtrarPersonas(personas, ui);
  const sel = vis.find(p => p.key === ui.sel) || null;
  const r = resumenPersonas(personas);
  const filas = vis.length ? vis.map(p => '<tr data-persona="' + esc(p.key) + '" style="cursor:pointer' + (sel && sel.key === p.key ? '; background:var(--panel-raised)' : '') + '">'
    + '<td><b>' + esc(nombreDePersona(p)) + '</b></td><td class="mono" style="white-space:nowrap">' + (p.tel ? esc(p.tel) : '<span class="na">—</span>') + '</td><td>' + (p.barrio ? esc(p.barrio) : '<span class="na">—</span>') + '</td>'
    + '<td><span class="pill">Web</span></td><td>' + (p.newsletter ? '<span class="pill pill-ok">Suscripta/o</span>' : '<span class="na">—</span>') + '</td>'
    + '<td>' + (p.whatsapp ? 'Sí' : '<span class="na">No</span>') + '</td><td class="sub">' + esc(actividadDePersona(p)) + '</td></tr>').join('')
    : '<tr class="empty-row"><td colspan="7">Todavía no hay personas con estos filtros.</td></tr>';
  return '<div class="card"><h3>Personas</h3>'
    + '<div class="sub">Una fila por persona (no por envío): quienes entraron por los formularios de la landing, agrupadas por teléfono o email. Entran más puertas (el bot de WhatsApp, eventos, encuestas) cuando existan esas fuentes en el CRM.</div>'
    + kpiGrid([[fmtInt(r.total), 'Personas'], [fmtInt(r.newsletter), 'Suscriptas a la newsletter'], [fmtInt(r.whatsapp), 'Dejaron su WhatsApp'], [fmtInt(r.nuevas7), 'Nuevas esta semana']])
    + '<div class="filters" style="display:flex; gap:10px; align-items:center; margin:0 0 12px; flex-wrap:wrap"><span class="pill pill-ok">Entró por la web (' + fmtInt(r.total) + ')</span>'
    + '<select id="perBarrio" aria-label="Barrio"><option value="">Todos los barrios</option>' + barrios.map(b => '<option value="' + esc(b) + '"' + (ui.barrio === b ? ' selected' : '') + '>' + esc(b) + '</option>').join('') + '</select>'
    + '<input type="search" id="perBuscar" placeholder="Buscar por nombre, mail o teléfono" value="' + esc(ui.q || '') + '" aria-label="Buscar por nombre, mail o teléfono">'
    + '<button class="btn" id="perExport" type="button">Descargar CSV de personas</button></div>'
    + '<div style="display:flex; flex-wrap:wrap; gap:14px; align-items:flex-start"><div style="flex:2 1 520px; min-width:0">'
    + '<div class="tbl-wrap"><table><thead><tr><th>Nombre</th><th>Teléfono</th><th>Barrio</th><th>Entró por</th><th>Newsletter</th><th>WhatsApp</th><th>Última actividad</th></tr></thead><tbody>' + filas + '</tbody></table></div>'
    + '</div><div style="flex:1 1 260px; min-width:0">' + renderFichaPersona(sel) + '</div></div></div>';
}
export function renderFormularios(filas, formId, f, limite, rechazados = undefined, uiPersonas = {}, todas = false, pagina = ''){
  const dePagina = todas ? filtrarPagina(filas, pagina) : filas;
  const forms = formulariosDeFilas(dePagina);
  const vis = todas && !pagina ? ordenarPorPagina(filtrarFormularios(dePagina, formId)) : filtrarFormularios(dePagina, formId);
  const paginas = todas ? paginasDeFilas(filas) : [];
  const chipsPagina = todas && paginas.length > 1
    ? `<div style="display:flex; gap:8px; margin:0 0 12px; flex-wrap:wrap; align-items:center"><span class="sub" style="margin:0">Página:</span><button class="btn${!pagina ? ' btn-on' : ''}" type="button" data-form-pagina="">Todas (${filas.length})</button>${paginas.map(x => `<button class="btn${pagina === x.id ? ' btn-on' : ''}" type="button" data-form-pagina="${esc(x.id)}">${esc(x.nombre)} (${x.n})</button>`).join('')}</div>` : '';
  const r = resumenFormularios(vis);
  const chips = forms.length > 1
    ? `<div style="display:flex; gap:8px; margin:0 0 12px; flex-wrap:wrap"><button class="btn${!formId ? ' btn-on' : ''}" type="button" data-form-filtro="">Todos (${dePagina.length})</button>${forms.map(x => `<button class="btn${formId === x.id ? ' btn-on' : ''}" type="button" data-form-filtro="${esc(x.id)}">${esc(x.nombre)} (${x.n})</button>`).join('')}</div>` : '';
  const filaHtml = (x) => `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(x.creado_en)}<div class="sub" style="margin:0">${haceCuanto(x.creado_en)}</div></td>
    ${todas ? `<td>${esc(nombrePagina(x.landing))}</td>` : ''}
    <td>${esc(x.form_name || 'Formulario')}</td>
    <td>${(x.answers || []).map(a => `<div><span class="na">${esc(a.label)}:</span> ${a.value ? esc(a.value) : '—'}</div>`).join('')}</td>
    <td class="sub">${esc(origenFormulario(x))}${x.device ? `<div>${x.device === 'mobile' ? 'Celular' : 'Computadora'}${x.country ? ' · ' + esc(x.country) : ''}</div>` : ''}</td>
    <td>${pillCrmForm(x.crm)}</td>
    <td><button class="btn" type="button" data-form-borrar="${esc(x.id)}" title="Borrar esta respuesta (no se puede deshacer)">Borrar</button></td>
  </tr>`;
  const rows = vis.length ? vis.map(filaHtml).join('') : '<tr class="empty-row"><td colspan="${todas ? 7 : 6}">Todavía no hay respuestas en este período. Los formularios se arman y publican en Brújula (Editor de landings); cada envío aparece acá.</td></tr>';
  const recorte = filas.length >= limite ? `<div class="sub" style="color:var(--warn)">Se muestran las ${fmtInt(limite)} más nuevas. Acotá el período para ver otras; el CSV baja hasta 20.000.</div>` : '';
  return `${renderFiltrosDatos(f, null)}
  ${kpiGrid([[fmtInt(r.total), 'Respuestas'], [fmtInt(r.ultimos7), 'Últimos 7 días'], [fmtInt(r.copiadas), 'Copiadas a la ficha del CRM', null, 'Personas que quedaron en la ficha del CRM con la etiqueta lead_formulario (formularios que copian al CRM).'], [fmtInt(r.conProblema), 'Con problema al copiar', null, 'Respuestas guardadas pero que no se pudieron copiar a la ficha del CRM (por ejemplo, teléfono no válido).']])}
  <div id="personasBox">${renderPersonas(personasDeFilas(vis), uiPersonas)}</div>
  <div class="card"><h3>Respuestas de los formularios de la landing</h3>
    <div class="sub">Lo que completó cada persona en los formularios publicados desde Brújula, de lo más nuevo a lo más viejo. Incluye el origen (UTMs y dispositivo) y si la alta se copió a la ficha del CRM. Son datos personales: usalos solo para lo que la persona aceptó (cada formulario guarda el texto de la aceptación como una pregunta más). No se editan ni se borran desde el CRM; el borrado se hace en Brújula.</div>
    <div style="display:flex; gap:8px; margin:0 0 12px; flex-wrap:wrap; align-items:center">
      <button class="btn${todas ? '' : ' btn-on'}" type="button" data-form-alcance="cliente">Solo este cliente</button>
      <button class="btn${todas ? ' btn-on' : ''}" type="button" data-form-alcance="todas">Todas las páginas</button>
      <span class="sub" style="margin:0">${todas ? 'Se ven las respuestas de todas las páginas, sean o no de un cliente del CRM.' : 'Se ven las respuestas de las páginas asignadas al cliente elegido arriba.'}</span>
    </div>
    ${chipsPagina}${chips}
    <div style="display:flex; gap:14px; align-items:center; margin:0 0 12px; flex-wrap:wrap">
      <button class="btn btn-azul" id="formRefresh" type="button">Actualizar</button>
      <button class="btn" id="formExport" type="button">Descargar CSV${f.desde || f.hasta ? ' (según el período)' : ''}</button>
      <span class="sub" id="formExportEstado" style="margin:0">cargado ${fmtFecha(new Date())}</span>
    </div>
    ${recorte}
    <div class="tbl-wrap"><table><thead><tr><th>Recibida</th>${todas ? '<th>Página</th>' : ''}<th>Formulario</th><th>Respuestas</th><th>Origen</th><th>En el CRM</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  </div>
  ${rechazados === undefined ? '' : renderRechazadosFormularios(rechazados)}`;
}

let PERSONAS_ACTUALES = [];
export function wirePersonas(filas){
  PERSONAS_ACTUALES = personasDeFilas(filtrarFormularios(state.formTodas ? filtrarPagina(filas || [], state.formPagina || '') : (filas || []), state.formFiltro || ''));
  const box = document.getElementById('personasBox');
  if (!box) return;
  const dibujar = () => { box.innerHTML = renderPersonas(PERSONAS_ACTUALES, state.personas || {}); conectar(); };
  const conectar = () => {
    const ui = () => (state.personas = state.personas || {});
    const b = document.getElementById('perBarrio'); if (b) b.onchange = () => { ui().barrio = b.value; ui().sel = null; dibujar(); };
    const q = document.getElementById('perBuscar'); if (q) q.oninput = () => { ui().q = q.value; ui().sel = null; dibujar(); const n = document.getElementById('perBuscar'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
    box.querySelectorAll('[data-persona]').forEach(tr => { tr.onclick = () => { ui().sel = tr.dataset.persona; dibujar(); }; });
    const x = document.getElementById('perExport');
    if (x) x.onclick = () => {
      const lista = filtrarPersonas(PERSONAS_ACTUALES, state.personas || {});
      const cliente = state.clientes.find(c => c.id === state.clienteId);
      const url = URL.createObjectURL(new Blob(['\ufeff' + csvPersonas(lista)], { type:'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = 'personas_' + (cliente ? cliente.slug : 'cliente') + '_' + fechaAr(new Date()).slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
  };
  conectar();
}
export function wireFormularios(recargar, filtroDatos){
  const estado = (t) => { const el = document.getElementById('formExportEstado'); if (el) el.textContent = t; };
  document.querySelectorAll('[data-form-filtro]').forEach(b => { b.onclick = () => { state.formFiltro = b.dataset.formFiltro || ''; recargar(); }; });
  document.querySelectorAll('[data-form-pagina]').forEach(b => { b.onclick = () => { state.formPagina = b.dataset.formPagina || ''; state.formFiltro = ''; recargar(); }; });
  document.getElementById('formRefresh').onclick = () => recargar();
  document.querySelectorAll('[data-form-alcance]').forEach(b => { b.onclick = () => { state.formTodas = b.dataset.formAlcance === 'todas'; state.formFiltro = ''; state.formPagina = ''; recargar(); }; });
  document.querySelectorAll('[data-form-borrar]').forEach(b => { b.onclick = async () => {
    if (!confirm('¿Borrar esta respuesta? Se elimina de la base y NO se puede deshacer. Si la persona ya quedó en la ficha del CRM, la ficha no se borra.')) return;
    b.disabled = true; estado('Borrando…');
    try {
      const { data, error } = await supabase.rpc('borrar_respuesta_formulario', { p_id: b.dataset.formBorrar });
      if (error) throw error;
      estado(data ? 'Respuesta borrada.' : 'Esa respuesta ya no estaba.');
      recargar();
    } catch (err) { estado('No se pudo borrar: ' + err.message); b.disabled = false; }
  }; });
  document.getElementById('formExport').onclick = async () => {
    const btn = document.getElementById('formExport');
    btn.disabled = true; estado('Exportando…');
    try {
      const r = await loadRespuestasFormularios(filtroDatos(), 20000);
      const filas = filtrarFormularios(state.formTodas ? filtrarPagina(r.filas || [], state.formPagina || '') : (r.filas || []), state.formFiltro || '');
      const cliente = state.clientes.find(c => c.id === state.clienteId);
      const nombre = `respuestas_formularios_${state.formTodas ? 'todas-las-paginas' : (cliente ? cliente.slug : 'cliente')}_${fechaAr(new Date()).slice(0, 10)}.csv`;
      const url = URL.createObjectURL(new Blob(['﻿' + csvFormularios(filas, !!state.formTodas)], { type:'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = nombre;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      estado(`Listo: ${filas.length} filas → ${nombre}`);
    } catch (err) {
      estado('Error al exportar: ' + err.message);
    } finally { btn.disabled = false; }
  };
}
