// Pestaña Encuentros (db/056): quién se anotó a cada encuentro y el recordatorio por WhatsApp. Módulo nativo (PR 6).
// renderEncuentros (pantalla) + wireEncuentros (eventos; recibe `recargar` para volver a dibujar sin importar main.js) + loadEncuentros (consulta).
import { esc, fmtInt, fmtFecha, fmtDia, fechaAr, soloDigitos } from '../util/formato.js';
import { kpiGrid } from '../util/ui.js';
import { nombrePagina } from '../util/paginas.js';
import { celdaCsv, celdaContacto } from '../util/csv.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

export const LIMITE_ENCUENTROS = 20000;
/* ENCUENTROS:INICIO */
// Pestaña Encuentros (db/056): quién se anotó a cada encuentro y el recordatorio por WhatsApp. Los encuentros se CARGAN y publican en Norte-KPI
// (clave __encuentros del contenido de la página); acá solo se ven. Las anotaciones son las respuestas del formulario oculto «enc-<id>» (db/055).
export const PREFIJO_ENCUENTRO = 'enc-';
export const valorRespuesta = (f, re) => ((f.answers || []).find(a => re.test(a.label) && a.value) || {}).value?.trim() || '';
// Quiénes se anotaron a un encuentro (sin repetir el mismo WhatsApp), del más nuevo al más viejo.
export function anotadosDe(encuentro, filas){
  const vistos = new Set();
  const res = [];
  const lista = [...(filas || [])].sort((a, b) => String(b.creado_en).localeCompare(String(a.creado_en)));
  for (const f of lista) {
    if (f.form_id !== PREFIJO_ENCUENTRO + encuentro.id) continue;
    const whatsapp = valorRespuesta(f, /whats|tel/i);
    const k = soloDigitos(whatsapp).slice(-10) || f.id;
    if (vistos.has(k)) continue;
    vistos.add(k);
    const digitos = soloDigitos(whatsapp);
    res.push({ nombre: valorRespuesta(f, /nombre/i) || 'Sin nombre', whatsapp, fecha: f.creado_en, clave: digitos.length >= 8 ? digitos.slice(-10) : '' });
  }
  return res;
}
export const DIAS_ENC = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const MESES_ENC = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// «sábado 12 de diciembre, 17 h» (la fecha se guarda sin zona, hora de Argentina, y se lee tal cual).
export function fechaLargaEncuentro(fecha){
  const d = new Date(fecha + ':00Z');
  if (Number.isNaN(d.getTime())) return fecha || '';
  const m = d.getUTCMinutes();
  return `${DIAS_ENC[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES_ENC[d.getUTCMonth()]}, ${d.getUTCHours()}${m ? ':' + String(m).padStart(2, '0') : ''} h`;
}
export function mensajeRecordatorio(e){
  return `¡Hola! Te recordamos que te anotaste a “${e.titulo}” (${e.barrio}): ${fechaLargaEncuentro(e.fecha)}${e.lugar ? ', ' + e.lugar : ''}. ¡Te esperamos!`;
}
export function linkWhatsApp(tel, texto){
  let d = soloDigitos(tel);
  if (d.length >= 10 && !d.startsWith('54')) d = '549' + d.replace(/^0/, '').replace(/^(\d{2,4})15/, '$1');
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}
export function csvAnotados(e, anotados){
  const lineas = [['Encuentro', 'Nombre', 'WhatsApp', 'Se anotó (AR)'].map(celdaCsv).join(';')];
  for (const a of anotados) lineas.push([e.titulo, a.nombre, a.whatsapp, fechaAr(a.fecha)].map(celdaCsv).join(';'));
  return lineas.join('\r\n') + '\r\n';
}
// Primero lo que viene; los que ya pasaron, al final. `hoy` = fecha de Argentina con el mismo formato que `fecha` (AAAA-MM-DDTHH:MM).
export function ordenarEncuentros(items, hoy){
  const asc = [...(items || [])].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  return { proximos: asc.filter(e => e.fecha >= hoy), pasados: asc.filter(e => e.fecha < hoy).reverse() };
}
export const hoyAr = (ahora = Date.now()) => new Date(ahora - 3 * 3600000).toISOString().slice(0, 16);
// Asistencia marcada a mano (db/062). `marcas` = Map 'pagina|encuentro|clave' → true/false; null = la migración todavía no está aplicada.
export const claveAsistencia = (landing, encuentroId, clave) => `${landing}|${encuentroId}|${clave}`;
export function mapaAsistencia(filas){
  return new Map((filas || []).map(a => [claveAsistencia(a.landing, a.encuentro_id, a.persona_clave), a.asistio === true]));
}
// De los anotados de un encuentro: cuántos asistieron, cuántos no y cuántos faltan marcar. Sin marcas (null) no hay resumen.
export function resumenAsistencia(landing, encuentro, anotados, marcas){
  if (!marcas) return null;
  let si = 0, no = 0;
  for (const a of anotados) { const v = a.clave ? marcas.get(claveAsistencia(landing, encuentro.id, a.clave)) : undefined; if (v === true) si++; else if (v === false) no++; }
  const marcados = si + no;
  return { si, no, sinMarcar: anotados.length - marcados, marcados, tasa: marcados ? Math.round(si / marcados * 100) : null };
}
// Plazo de la meta de cada encuentro (db/076): en cuántos días se espera llenar el cupo. `metas` = Map 'pagina|encuentro' → { dias, desde }; null = sin la migración.
export const PLAZOS_META = [7, 14, 21, 30, 45, 60, 90];
export const claveMeta = (landing, encuentroId) => `${landing}|${encuentroId}`;
export function mapaMetas(filas){
  return new Map((filas || []).map(m => [claveMeta(m.landing, m.encuentro_id), { dias: Number(m.dias), desde: String(m.desde || '').slice(0, 10) }]));
}
const aDia = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
// Estado de la meta: días que pasaron y que quedan, y si el ritmo de anotados alcanza para llegar al cupo dentro del plazo.
// Ritmo esperado = cupo × días transcurridos ÷ plazo. «al ritmo» si anotados ≥ 90 % de lo esperado; «atrasada» si no; «adelantada» si pasa el 110 %.
export function estadoMeta(meta, cupo, anotados, hoy){
  if (!meta || !meta.dias) return null;
  const pasaron = meta.desde ? Math.max(0, Math.round((aDia(hoy) - aDia(meta.desde)) / 86400000)) : 0;
  const quedan = meta.dias - pasaron;
  const completo = cupo > 0 && anotados >= cupo;
  const esperado = cupo ? cupo * Math.min(pasaron, meta.dias) / meta.dias : 0;
  let ritmo = null;
  if (cupo && !completo && quedan > 0) ritmo = anotados >= esperado * 1.1 ? 'adelantada' : anotados >= esperado * 0.9 ? 'al_ritmo' : 'atrasada';
  const faltan = Math.max(0, cupo - anotados);
  return { dias: meta.dias, desde: meta.desde, pasaron, quedan, completo, vencida: !completo && quedan <= 0, ritmo, esperado: Math.round(esperado), faltan, porDia: quedan > 0 && faltan ? Math.ceil(faltan / quedan * 10) / 10 : 0 };
}
export function lineaMeta(estado){
  if (!estado) return 'Meta seleccionada: sin elegir';
  const base = `Meta seleccionada: ${estado.dias}D`;
  if (estado.completo) return `${base} · cupo completo`;
  if (estado.vencida) return `${base} · el plazo terminó (faltaron ${estado.faltan} lugares)`;
  const r = { adelantada: 'por encima del ritmo esperado', al_ritmo: 'al ritmo esperado', atrasada: 'por debajo del ritmo esperado' }[estado.ritmo] || '';
  return `${base} · ${estado.quedan === 1 ? 'queda 1 día' : `quedan ${estado.quedan} días`}${estado.desde ? ` (desde el ${estado.desde.split('-').reverse().join('/')})` : ''}${r ? ' · ' + r : ''}`;
}
export function resumenEncuentros(items, filas, hoy){
  const o = ordenarEncuentros(items, hoy);
  let anotados = 0; for (const e of items || []) anotados += anotadosDe(e, filas).length;
  return { total: (items || []).length, proximos: o.proximos.length, anotados };
}
export const porcentajeAsistencia = (si, total) => total ? Math.round(si / total * 100) : 0;
// Botones Sí / No de cada anotado; tocar el que ya está activo borra la marca. Sin teléfono válido no se puede marcar.
export function botonesAsistencia(landing, encuentroId, a, marcas){
  if (!a.clave) return '<span class="sub" title="Sin un teléfono válido no se puede marcar">—</span>';
  const v = marcas.get(claveAsistencia(landing, encuentroId, a.clave));
  const b = (valor, texto) => `<button class="btn${v === valor ? ' btn-on' : ''}" type="button" data-enc-asiste="${esc(landing)}|${esc(encuentroId)}|${esc(a.clave)}|${valor}" aria-pressed="${v === valor}" style="padding:4px 10px">${texto}</button>`;
  return `<span style="display:inline-flex; gap:4px">${b(true, 'Sí')}${b(false, 'No')}</span>`;
}
export function renderEncuentros(data, ui = {}, hoy = hoyAr()){
  const paginas = data.paginas || [];
  if (!paginas.length) return `<div class="card"><h3>Todavía no hay encuentros publicados</h3><div class="sub">Los encuentros se cargan y publican en Norte-KPI (pantalla Encuentros). Cuando haya uno publicado, aparece acá con quién se anotó.</div></div>`;
  const slug = paginas.some(p => p.landing === ui.pagina) ? ui.pagina : paginas[0].landing;
  const items = (paginas.find(p => p.landing === slug) || { encuentros: [] }).encuentros;
  const r = resumenEncuentros(items, data.filas, hoy);
  const marcas = data.asistencia || null;
  let asis = 0, noAsis = 0;
  if (marcas) for (const e of items) { const x = resumenAsistencia(slug, e, anotadosDe(e, data.filas), marcas); asis += x.si; noAsis += x.no; }
  const abiertos = new Set(ui.abiertos || []);
  const { proximos, pasados } = ordenarEncuentros(items, hoy);
  const tarjeta = (e, pasado) => {
    const an = anotadosDe(e, data.filas);
    const cupo = Number(e.cupo) || 0;
    const pct = cupo ? Math.min(100, Math.round(an.length / cupo * 100)) : 0;
    const msg = mensajeRecordatorio(e);
    const asist = resumenAsistencia(slug, e, an, marcas);
    const metaEst = data.metas ? estadoMeta(data.metas.get(claveMeta(slug, e.id)), cupo, an.length, hoy) : null;
    const metaHtml = !data.metas ? '' : `<div class="sub" style="margin:4px 0 0; display:flex; gap:8px; align-items:center; flex-wrap:wrap">${(() => { const [cab, ...resto] = lineaMeta(metaEst).split(' · '); return `<b><span class="meta-fucsia">${esc(cab)}</span>${resto.length ? `<span${metaEst && metaEst.ritmo === 'atrasada' ? ' style="color:var(--warn)"' : ''}> · ${esc(resto.join(' · '))}</span>` : ''}</b>`; })()}${pasado ? '' : `<select data-enc-meta="${esc(slug)}|${esc(e.id)}" aria-label="Plazo de la meta"><option value="">Sin plazo</option>${PLAZOS_META.map(d => `<option value="${d}"${metaEst && metaEst.dias === d ? ' selected' : ''}>${d}D</option>`).join('')}</select>`}${metaEst && metaEst.porDia ? `<span>· hacen falta ${String(metaEst.porDia).replace('.', ',')} anotados por día</span>` : ''}</div>`;
    const abierto = abiertos.has(e.id);
    const tabla = abierto && an.length ? `<div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>Nombre</th><th>WhatsApp</th><th>Se anotó</th>${marcas ? '<th>¿Asistió?</th>' : ''}<th>Recordatorio</th></tr></thead><tbody>${an.map(a => `<tr><td><b>${esc(a.nombre)}</b></td><td>${esc(a.whatsapp)}</td><td class="sub">${fmtFecha(a.fecha)}</td>${marcas ? `<td>${botonesAsistencia(slug, e.id, a, marcas)}</td>` : ''}<td><a class="btn" href="${esc(linkWhatsApp(a.whatsapp, msg))}" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a></td></tr>`).join('')}</tbody></table></div>` : '';
    return `<div class="card" style="${pasado ? 'opacity:.75' : ''}">
      ${e.barrio ? `<span class="pill">${esc(e.barrio)}</span>` : ''}
      <h3 style="margin:6px 0 2px">${esc(e.titulo || 'Encuentro sin título')}</h3>
      <div class="sub">${esc(fechaLargaEncuentro(e.fecha))}${e.lugar ? ' · ' + esc(e.lugar) : ''}</div>
      <div style="height:10px; border:1px solid var(--border); border-radius:6px; margin:12px 0 4px; overflow:hidden"><div style="width:${pct}%; height:100%; background:var(--accent)"></div></div>
      <div class="sub" style="margin:0"><b>${fmtInt(an.length)} de ${fmtInt(cupo)} lugares</b>${cupo && an.length >= cupo ? ' · completo' : ''}</div>
      ${metaHtml}
      ${asist && asist.marcados ? `<div class="sub" style="margin:4px 0 0"><b>Asistieron ${fmtInt(asist.si)} de ${fmtInt(asist.marcados)} marcados (${asist.tasa} %)</b>${asist.sinMarcar ? ` · ${fmtInt(asist.sinMarcar)} sin marcar` : ''}</div>` : ''}
      ${an.length === 0 ? '<div class="sub">Todavía no se anotó nadie.</div>' : `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px">
        <button class="btn" type="button" data-enc-abrir="${esc(e.id)}">${abierto ? 'Ocultar anotados' : `Ver los ${an.length} anotados`}</button>
        <button class="btn" type="button" data-enc-csv="${esc(e.id)}">Exportar lista</button>
        <button class="btn" type="button" data-enc-copiar="${esc(e.id)}">Copiar mensaje de recordatorio</button>
      </div>`}
      ${tabla}
    </div>`;
  };
  const selector = paginas.length > 1 ? `<label style="display:inline-flex; gap:6px; align-items:center">Página <select id="encPagina">${paginas.map(p => `<option value="${esc(p.landing)}"${p.landing === slug ? ' selected' : ''}>${esc(nombrePagina(p.landing))}</option>`).join('')}</select></label>` : `<span class="sub" style="margin:0">${esc(nombrePagina(slug))}</span>`;
  return `<div class="card"><h3>Encuentros de la comunidad</h3>
      <div class="sub">Quién se anotó a cada encuentro. Los encuentros se cargan y publican en <b>Norte-KPI</b> (pantalla Encuentros); acá se ve la lista de anotados, se exporta y se arma el recordatorio. Son datos personales: usalos solo para lo que la comunidad espera.</div>
      <div style="display:flex; gap:14px; align-items:center; margin:10px 0 0; flex-wrap:wrap">${selector}<button class="btn btn-azul" id="encRefresh" type="button">Actualizar</button><span class="sub" id="encEstado" style="margin:0">cargado ${fmtFecha(new Date())}</span></div>
    </div>
    ${data.truncado ? `<div class="card"><div class="sub" style="color:var(--warn); margin:0">⚠ Se leyeron las ${fmtInt(LIMITE_ENCUENTROS)} respuestas más nuevas de todas las páginas: los anotados más viejos pueden no figurar.</div></div>` : ''}
    ${kpiGrid([[fmtInt(r.total), 'Encuentros publicados'], [fmtInt(r.proximos), 'Próximos'], [fmtInt(r.anotados), 'Anotados en total'], ...(marcas ? [[asis + noAsis ? `${porcentajeAsistencia(asis, asis + noAsis)} %` : '—', `Asistencia (de ${fmtInt(asis + noAsis)} marcados)`]] : [])])}
    ${proximos.length ? proximos.map(e => tarjeta(e, false)).join('') : '<div class="card"><div class="sub">No hay encuentros próximos.</div></div>'}
    ${pasados.length ? '<h3 style="margin:18px 0 8px">Ya pasaron</h3>' + pasados.map(e => tarjeta(e, true)).join('') : ''}`;
}
export async function loadEncuentros(){
  const [pub, resp, asis, metas] = await Promise.all([
    supabase.rpc('encuentros_publicados'),
    supabase.rpc('respuestas_formularios_todas', { p_desde: null, p_hasta: null, p_limite: LIMITE_ENCUENTROS }),
    supabase.rpc('asistencia_encuentros'),
    supabase.rpc('metas_encuentros'),
  ]);
  const falta = (e) => e && (e.code === 'PGRST202' || /Could not find the function/i.test(e.message || ''));
  if (falta(pub.error) || falta(resp.error)) return { falta: true };
  if (pub.error) throw pub.error;
  if (resp.error) throw resp.error;
  const filas = (resp.data || []).filter(f => String(f.form_id || '').startsWith(PREFIJO_ENCUENTRO));
  // Sin db/062 (la función no existe) la pestaña sigue igual, sin la columna de asistencia.
  return { paginas: pub.data || [], filas, truncado: (resp.data || []).length >= LIMITE_ENCUENTROS, asistencia: asis.error ? null : mapaAsistencia(asis.data), metas: metas.error ? null : mapaMetas(metas.data) };
}
export function wireEncuentros(data, recargar){
  const estado = (t) => { const el = document.getElementById('encEstado'); if (el) el.textContent = t; };
  const ui = () => (state.enc = state.enc || { abiertos: [] });
  const buscar = (id) => { for (const p of data.paginas) { const e = (p.encuentros || []).find(x => x.id === id); if (e) return e; } return null; };
  const sel = document.getElementById('encPagina'); if (sel) sel.onchange = () => { ui().pagina = sel.value; recargar(); };
  document.getElementById('encRefresh').onclick = () => recargar();
  document.querySelectorAll('[data-enc-asiste]').forEach(b => { b.onclick = async () => {
    const [landing, enc, clave, valor] = b.dataset.encAsiste.split('|');
    const ya = (data.asistencia || new Map()).get(claveAsistencia(landing, enc, clave));
    const quiere = valor === 'true';
    b.disabled = true;
    try {
      const { error } = await supabase.rpc('marcar_asistencia', { p_landing: landing, p_encuentro: enc, p_clave: clave, p_asistio: ya === quiere ? null : quiere });
      if (error) throw error;
      recargar();
    } catch (err) { b.disabled = false; estado('No se pudo guardar la asistencia: ' + err.message); }
  }; });
  document.querySelectorAll('[data-enc-meta]').forEach(s => { s.onchange = async () => {
    const [landing, enc] = s.dataset.encMeta.split('|');
    s.disabled = true;
    try {
      const { error } = await supabase.rpc('fijar_meta_encuentro', { p_landing: landing, p_encuentro: enc, p_dias: s.value ? Number(s.value) : null });
      if (error) throw error;
      recargar();
    } catch (err) { s.disabled = false; estado('No se pudo guardar el plazo: ' + err.message); }
  }; });
  document.querySelectorAll('[data-enc-abrir]').forEach(b => { b.onclick = () => { const a = new Set(ui().abiertos); const id = b.dataset.encAbrir; if (a.has(id)) a.delete(id); else a.add(id); ui().abiertos = [...a]; recargar(); }; });
  document.querySelectorAll('[data-enc-csv]').forEach(b => { b.onclick = () => {
    const e = buscar(b.dataset.encCsv); if (!e) return;
    const url = URL.createObjectURL(new Blob(['\ufeff' + csvAnotados(e, anotadosDe(e, data.filas))], { type:'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'anotados-' + String(e.titulo || 'encuentro').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }; });
  document.querySelectorAll('[data-enc-copiar]').forEach(b => { b.onclick = async () => {
    const e = buscar(b.dataset.encCopiar); if (!e) return;
    try { await navigator.clipboard.writeText(mensajeRecordatorio(e)); estado('Mensaje copiado.'); } catch (_) { estado('No se pudo copiar; usá el botón WhatsApp de cada persona.'); }
  }; });
}
/* ENCUENTROS:FIN */
