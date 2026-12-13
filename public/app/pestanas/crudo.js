// Pestaña Data_Cruda: registro de eventos de ManyChat (aceptados, rechazados, sin clasificar), estado en la planilla, contactos repetidos y exportación a CSV.
// Módulo nativo (PR 8). wireCrudo y wireRepetidos reciben `recargar` (volver a dibujar): nunca importa main.js.
import { esc, fmtInt, fmtFecha, haceCuanto, fechaAr } from '../util/formato.js';
import { kpiGrid, avisoLimite } from '../util/ui.js';
import { celdaCsv, celdaContacto } from '../util/csv.js';
import { esInstagram, canalPill, idVisible, notaNombre, thNombre } from '../util/canal.js';
import { filtroDatos, hayFiltroDatos } from '../nucleo/filtros-datos.js';
import { supabase } from '../datos/cliente.js';
import { aplicarFiltrosDatos } from '../datos/filtros.js';
import { state } from '../nucleo/estado.js';
import { LIMITE_CRUDO, LIMITE_ENVIOS_PLANILLA, loadComunidades } from '../datos/consultas.js';

/* REPETIDOS:INICIO */
// Contactos que se registraron más de una vez (db/032). Un registro es un evento aceptado. La cuenta sale de la base sobre toda la historia.
export const TIPOS_REPETIDO = [['todos', 'Todos'], ['misma', 'En una misma comunidad'], ['varias', 'En más de una comunidad']];
export function filtrarRepetidos(filas, tipo){
  const l = Array.isArray(filas) ? filas : [];
  if (tipo === 'misma') return l.filter(f => Number(f.n_comunidades) === 1);
  if (tipo === 'varias') return l.filter(f => Number(f.n_comunidades) > 1);
  return l;
}
export function intervaloRepetido(f){
  const ms = new Date(f.ultima).getTime() - new Date(f.primera).getTime();
  if (!(ms >= 0)) return '—';
  const dias = Math.floor(ms / 86400000);
  if (dias >= 1) return dias + (dias === 1 ? ' día' : ' días');
  const h = Math.floor(ms / 3600000);
  return h >= 1 ? h + ' h' : 'menos de 1 h';
}
/* REPETIDOS:FIN */

/* PLANILLA-ESTADO:INICIO */
// Estado de cada evento en la planilla de Google (lo informa n8n, db/023). Sin fila = n8n no avisó (evento anterior a la integración, o n8n no llegó a avisar).
export const PLANILLA_ESTADOS = {
  registrado: { texto: 'Registrado',           clase: 'pill pill-ok',  ayuda: 'Se escribió en la planilla de Google' },
  ignorado:   { texto: 'Ignorado (Instagram)', clase: 'pill',          ayuda: 'No es un contacto de WhatsApp: a propósito no va a la planilla' },
  error:      { texto: 'Error',                clase: 'pill pill-bad', ayuda: 'n8n no pudo escribir en la planilla' },
};
export function pillPlanilla(envio){
  if (!envio) return '<span class="pill" style="opacity:.6" title="n8n no informó el resultado de este evento: es anterior a la integración o n8n no llegó a avisar">Sin registro</span>';
  const e = PLANILLA_ESTADOS[envio.estado] || { texto: String(envio.estado), clase: 'pill', ayuda: '' };
  const motivo = envio.estado === 'error' && envio.motivo ? `<div style="color:var(--danger); font-size:11px; max-width:220px; margin-top:3px">${esc(envio.motivo)}</div>` : '';
  return `<span class="${e.clase}" title="${esc(e.ayuda)}">${esc(e.texto)}</span>${motivo}`;
}
/* PLANILLA-ESTADO:FIN */
export function filaAceptada(e, comunidadesById, envios = new Map()){
  const p = e.payload || {};
  const c = p.contact || {};
  const nombre = c.name || [c.first_name, c.last_name].filter(Boolean).join(' ') || '—';
  const comunidad = comunidadesById.get(e.comunidad_id);
  return `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(e.recibido_en)}<div class="sub" style="margin:0">${haceCuanto(e.recibido_en)}</div></td>
    <td><span class="pill pill-ok">Aceptado</span></td>
    <td>${pillPlanilla(envios.get(e.id))}</td>
    <td class="mono">${canalPill(e.telefono_id)} ${esc(idVisible(e.telefono_id, p))}</td>
    <td>${esc(nombre)}</td>
    <td>${comunidad ? esc(comunidad) : '<span class="pill badge-warn">Sin comunidad</span>'}</td>
    <td class="codeblock">${esc(p.community_id ?? '—')}</td>
    <td><details><summary class="pill" style="cursor:pointer">Ver JSON</summary><div class="codeblock" style="margin-top:6px">${esc(JSON.stringify(p, null, 2))}</div></details></td>
  </tr>`;
}
// Nombre del contacto dentro de un payload de ManyChat (aceptado o rechazado).
export function nombreDePayload(p){
  const c = (p && p.contact) || {};
  return c.name || [c.first_name, c.last_name].filter(Boolean).join(' ') || '';
}
export function filaRechazada(i){
  const p = i.payload || null; // los rechazos anteriores a db/009 no guardaron el contenido
  return `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(i.creado_en)}<div class="sub" style="margin:0">${haceCuanto(i.creado_en)}</div></td>
    <td><span class="pill pill-bad">Rechazado ${esc(i.estado)}</span></td>
    <td>—</td>
    <td class="mono">${i.telefono_id ? canalPill(i.telefono_id) + " " + esc(idVisible(i.telefono_id, p)) : "—"}</td>
    <td>${esc(nombreDePayload(p) || '—')}</td>
    <td>—</td>
    <td class="codeblock">${esc(i.comunidad_recibida ?? '—')}</td>
    <td style="font-size:12px; max-width:300px"><div style="color:var(--danger)">${esc(i.motivo)}</div>${p ? `<details style="margin-top:6px"><summary class="pill" style="cursor:pointer">Ver JSON</summary><div class="codeblock" style="margin-top:6px">${esc(JSON.stringify(p, null, 2))}</div></details>` : ''}</td>
  </tr>`;
}
// Aviso de "le escribió al número y todavía no eligió comunidad" (db/035). No es un contacto: no tiene comunidad.
export function filaSinClasificar(s){
  const p = s.payload || null;
  return `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(s.recibido_en)}<div class="sub" style="margin:0">${haceCuanto(s.recibido_en)}</div></td>
    <td><span class="pill badge-warn" title="Le escribió al número pero no disparó ningún flow de comunidad. No cuenta como entrada a una comunidad hasta que elija una.">Sin clasificar</span></td>
    <td>—</td>
    <td class="mono">${canalPill(s.telefono_id)} ${esc(idVisible(s.telefono_id, p))}</td>
    <td>${esc(nombreDePayload(p) || '—')}</td>
    <td><span class="pill badge-warn">Sin comunidad</span></td>
    <td class="codeblock">${esc(s.mensaje ?? '—')}</td>
    <td>${p ? `<details><summary class="pill" style="cursor:pointer">Ver JSON</summary><div class="codeblock" style="margin-top:6px">${esc(JSON.stringify(p, null, 2))}</div></details>` : ''}</td>
  </tr>`;
}
// Paginación del registro: se dibujan pocas filas a la vez (antes eran miles de golpe). El CSV y los conteos siguen usando todo.
export const POR_PAGINA_CRUDO = [25, 50, 100];
export const POR_PAGINA_CRUDO_INICIAL = 50;
export function paginarCrudo(items, pagina, porPagina){
  const total = Array.isArray(items) ? items.length : 0;
  const por = POR_PAGINA_CRUDO.includes(Number(porPagina)) ? Number(porPagina) : POR_PAGINA_CRUDO_INICIAL;
  const paginas = Math.max(1, Math.ceil(total / por));
  const pag = Math.min(Math.max(1, Number(pagina) || 1), paginas);
  const desde = (pag - 1) * por;
  return { visibles: total ? items.slice(desde, desde + por) : [], total, pagina: pag, paginas, por, desde: total ? desde + 1 : 0, hasta: Math.min(total, desde + por) };
}
export function renderPagerCrudo(p){
  if (!p.total) return '';
  return `<div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-top:12px; font-size:12px; color:var(--text-muted)">
    <span>Mostrando ${fmtInt(p.desde)}–${fmtInt(p.hasta)} de ${fmtInt(p.total)} — página ${fmtInt(p.pagina)} de ${fmtInt(p.paginas)}</span>
    <div style="display:flex; gap:6px; align-items:center">
      <label style="display:flex; gap:6px; align-items:center">Filas por página
        <select id="crudoPorPag" style="background:var(--panel-raised); border:1px solid var(--border-strong); color:#fff; font-size:12px; padding:5px 8px; border-radius:var(--r-in)">${POR_PAGINA_CRUDO.map(n => `<option value="${n}"${n === p.por ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <button class="btn" id="crudoPagPrev" type="button" ${p.pagina <= 1 ? 'disabled' : ''} style="padding:5px 10px" aria-label="Página anterior">←</button>
      <button class="btn" id="crudoPagNext" type="button" ${p.pagina >= p.paginas ? 'disabled' : ''} style="padding:5px 10px" aria-label="Página siguiente">→</button>
    </div></div>`;
}
let itemsCrudo = [];   // las filas del último dibujo, para cambiar de página sin volver a pedir datos
export const FILTROS_CRUDO = [['todos','Todos'], ['aceptados','Aceptados'], ['rechazados','Rechazados'], ['sin_clasificar','Sin clasificar'], ['planilla_error','Error en planilla']];
export function renderCrudo(eventos, intentos, comunidadesById, filtro, envios = new Map(), sinClasificar = []){
  const conErrorPlanilla = eventos.filter(e => (envios.get(e.id) || {}).estado === 'error');
  const eventosVisibles = filtro === 'planilla_error' ? conErrorPlanilla : eventos;
  const items = [
    ...(filtro !== 'rechazados' && filtro !== 'sin_clasificar' ? eventosVisibles.map(e => ({ t: new Date(e.recibido_en).getTime(), html: filaAceptada(e, comunidadesById, envios) })) : []),
    ...(filtro !== 'aceptados' && filtro !== 'planilla_error' && filtro !== 'sin_clasificar' ? intentos.map(i => ({ t: new Date(i.creado_en).getTime(), html: filaRechazada(i) })) : []),
    ...(filtro === 'todos' || filtro === 'sin_clasificar' ? sinClasificar.map(s => ({ t: new Date(s.recibido_en).getTime(), html: filaSinClasificar(s) })) : []),
  ].sort((a, b) => b.t - a.t);
  const vacio = filtro === 'rechazados'
    ? 'Sin intentos rechazados — es lo esperado si todo funciona.'
    : filtro === 'sin_clasificar'
    ? 'Sin avisos de personas que escribieron y no eligieron comunidad (o la respuesta por defecto de ManyChat todavía no avisa — ver docs/how-to/configurar-webhook-manychat.md).'
    : filtro === 'planilla_error'
    ? 'Sin errores al escribir en la planilla — es lo esperado si todo funciona.'
    : 'Sin eventos todavía — necesita el webhook de ManyChat configurado (ver docs/how-to/configurar-webhook-manychat.md).';
  itemsCrudo = items;
  const pag = paginarCrudo(items, (state.crudoPag || {}).pagina, (state.crudoPag || {}).porPagina);
  const rows = items.length ? pag.visibles.map(x => x.html).join('') : `<tr class="empty-row"><td colspan="8">${vacio}</td></tr>`;
  const conteo = { todos: eventos.length + intentos.length + sinClasificar.length, aceptados: eventos.length, rechazados: intentos.length, sin_clasificar: sinClasificar.length, planilla_error: conErrorPlanilla.length };
  const chips = FILTROS_CRUDO.map(([k, label]) =>
    `<button class="btn${filtro === k ? ' btn-on' : ''}" type="button" data-crudo-filtro="${k}">${label} (${conteo[k]})</button>`).join('');
  return `<div class="card"><h3>Registro de eventos recibidos de ManyChat</h3>
    <div class="sub">Cada POST que un flow envía al CRM aparece acá: <b>Aceptado</b> si se guardó, <b>Rechazado</b> (con el código y el motivo) si el CRM lo rechazó. Incluye duplicados y reintentos — acá se ven los últimos 200 de cada tipo; el botón <b>Exportar CSV</b> descarga toda la historia del cliente elegido (con el período y la comunidad de los filtros de arriba, si hay alguno). Con una comunidad elegida, los rechazados se filtran por el id de comunidad que mandó el flow. Nunca se edita ni se borra una fila acá. Los <b>Sin clasificar</b> son personas que le escribieron al número y no eligieron comunidad: no son entradas a ninguna comunidad (no cambian la atribución) y quedan acá para poder contactarlas. Los rechazos guardan el contenido completo del POST (botón Ver JSON). Los que no identifican a un cliente (encabezados ausentes o cliente inexistente) se guardan aparte y no se ven acá.</div>
    ${notaNombre}
    ${avisoLimite(eventos.length, LIMITE_CRUDO, 'Aceptados')}${avisoLimite(intentos.length, LIMITE_CRUDO, 'Rechazados')}${avisoLimite(sinClasificar.length, LIMITE_CRUDO, 'Sin clasificar')}${avisoLimite(envios.size, LIMITE_ENVIOS_PLANILLA, 'El estado de la planilla')}
    <div style="display:flex; gap:8px; margin:12px 0 0; flex-wrap:wrap">${chips}</div>
    <div style="display:flex; gap:14px; align-items:center; margin:10px 0 12px; flex-wrap:wrap">
      <button class="btn btn-azul" id="crudoRefresh" type="button">Actualizar</button>
      <label style="font-size:12px; color:var(--text-muted); display:flex; gap:6px; align-items:center"><input type="checkbox" id="crudoAuto"> Actualizar cada 30 s</label>
      <span class="sub" style="margin:0">cargado ${fmtFecha(new Date())}</span>
    </div>
    <div style="display:flex; gap:14px; align-items:center; margin:0 0 12px; flex-wrap:wrap">
      <button class="btn" id="crudoExport" type="button">${hayFiltroDatos(filtroDatos()) ? 'Exportar CSV (según los filtros)' : 'Exportar CSV (toda la base)'}</button>
      <label style="font-size:12px; color:var(--text-muted); display:flex; gap:6px; align-items:center">Separador
        <select id="crudoSep" style="background:var(--panel-raised); border:1px solid var(--border-strong); color:#fff; font-size:12px; padding:6px 8px; border-radius:var(--r-in)">
          <option value=";">; (Excel en español)</option>
          <option value=",">, (estándar)</option>
        </select></label>
      <span class="sub" id="crudoExportEstado" style="margin:0"></span>
    </div>
    <div class="tbl-wrap"><table><thead><tr><th>Recibido</th><th>Resultado</th><th>Planilla <span class="hint" title="Resultado de enviar el contacto a la planilla de Google (n8n): Registrado, Ignorado (Instagram) o Error. Sin registro = n8n no avisó.">ⓘ</span></th><th>Contacto</th>${thNombre}<th>Comunidad asignada</th><th>Texto recibido</th><th>Detalle</th></tr></thead><tbody id="crudoCuerpo">${rows}</tbody></table></div>
    <div id="crudoPager">${renderPagerCrudo(pag)}</div>
  </div>`;
}
/* ---------- Contactos repetidos (db/032) ---------- */
export const MAX_FILAS_REPETIDOS = 100;
export function renderRepetidos(datos, comunidades, f){
  // El período y la comunidad son los filtros de arriba (los mismos de toda la pestaña).
  if (!datos) return `<div class="card"><h3>Contactos repetidos</h3><div class="sub">No se pudo cargar. El registro de eventos de abajo no cambia.</div></div>`;
  const r = datos.resumen || {};
  const todas = Array.isArray(datos.filas) ? datos.filas : [];
  const filas = filtrarRepetidos(todas, f.tipo);
  const chips = TIPOS_REPETIDO.map(([k, label]) => {
    const n = k === 'todos' ? Number(r.contactos_repetidos) || 0 : k === 'misma' ? Number(r.misma_comunidad) || 0 : Number(r.varias_comunidades) || 0;
    return `<button class="btn${f.tipo === k ? ' btn-on' : ''}" type="button" data-rep-tipo="${k}">${label} (${fmtInt(n)})</button>`;
  }).join('');
  const visibles = filas.slice(0, MAX_FILAS_REPETIDOS);
  const cuerpo = visibles.length ? visibles.map(x => `<tr>
      <td class="mono" style="white-space:nowrap">${canalPill(x.telefono_id)} ${esc(idVisible(x.telefono_id, { contact: { ig_username: x.usuario_instagram } }))}</td>
      <td>${esc(x.nombre || '—')}</td>
      <td class="num"><b>${fmtInt(x.veces)}</b></td>
      <td class="mono">${fmtFecha(x.primera)}</td>
      <td class="mono">${fmtFecha(x.ultima)}</td>
      <td>${esc(intervaloRepetido(x))}</td>
      <td>${(x.comunidades || []).map(esc).join(', ')}</td>
    </tr>`).join('') : `<tr class="empty-row"><td colspan="7">${Number(r.contactos_repetidos) ? 'Ningún contacto de este tipo en el período.' : 'No hay contactos repetidos en el período elegido.'}</td></tr>`;
  const nota = filas.length > MAX_FILAS_REPETIDOS ? `Mostrando los ${MAX_FILAS_REPETIDOS} con más registros de ${fmtInt(filas.length)}; el CSV trae todos.` : '';
  return `<div class="card"><h3>Contactos repetidos</h3>
    <div class="sub">Personas que tienen más de un registro en el CRM: por pruebas, porque entraron a una comunidad, salieron y volvieron, o tocaron más de una vez. Se cuentan los eventos aceptados de toda la historia (no solo los últimos 200). El CRM no puede saber el motivo: acá se ven los datos para decidirlo. Con una comunidad elegida solo se cuentan los eventos de esa comunidad.</div>
    ${kpiGrid([
      [fmtInt(r.contactos_repetidos), `Contactos repetidos (de ${fmtInt(r.contactos)} contactos)`],
      [fmtInt(r.registros_de_mas), 'Registros de más (eventos − 1 por contacto)'],
      [fmtInt(r.misma_comunidad), 'Repetidos dentro de una misma comunidad'],
      [fmtInt(r.varias_comunidades), 'Aparecen en más de una comunidad'],
    ])}
    <div style="display:flex; gap:8px; margin:12px 0; flex-wrap:wrap; align-items:center">${chips}
      <button class="btn" id="repExport" type="button" ${filas.length ? '' : 'disabled'}>Exportar CSV (${fmtInt(filas.length)})</button>
      <span class="sub" id="repExportEstado" style="margin:0">${esc(nota)}</span></div>
    <div class="tbl-wrap"><table><thead><tr><th>Contacto</th><th>Nombre</th><th class="num">Veces</th><th>Primer registro</th><th>Último registro</th><th>Entre el primero y el último</th><th>Comunidades</th></tr></thead><tbody>${cuerpo}</tbody></table></div>
  </div>`;
}
export function exportarCsvRepetidos(datos, f){
  const sep = state.crudoSep || ';';
  const filas = filtrarRepetidos((datos && datos.filas) || [], f.tipo);
  const cab = ['canal', 'contacto', 'usuario_instagram', 'nombre', 'veces', 'primer_registro_ar', 'ultimo_registro_ar', 'comunidades', 'cantidad_comunidades'];
  const lineas = filas.map(x => [
    celdaCsv(esInstagram(x.telefono_id) ? 'Instagram' : 'WhatsApp'), celdaContacto(x.telefono_id), celdaCsv(x.usuario_instagram), celdaCsv(x.nombre),
    celdaCsv(x.veces), celdaCsv(fechaAr(x.primera)), celdaCsv(fechaAr(x.ultima)), celdaCsv((x.comunidades || []).join(' | ')), celdaCsv(x.n_comunidades),
  ].join(sep));
  const csv = [cab.map(celdaCsv).join(sep), ...lineas].join('\r\n') + '\r\n';
  const cliente = state.clientes.find(c => c.id === state.clienteId);
  const nombre = `contactos_repetidos_${cliente ? cliente.slug : 'cliente'}_${fechaAr(new Date()).slice(0, 10)}.csv`;
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  const el = document.getElementById('repExportEstado'); if (el) el.textContent = `Listo: ${filas.length} contactos → ${nombre}`;
}
export function wireRepetidos(datos, recargar){
  const f = state.repetidos || (state.repetidos = { tipo: 'todos' });
  document.querySelectorAll('[data-rep-tipo]').forEach(b => { b.onclick = () => { f.tipo = b.dataset.repTipo; recargar(); }; });
  const exp = document.getElementById('repExport');
  if (exp) exp.onclick = () => exportarCsvRepetidos(datos, f);
}

/* ---------- Exportar CSV de Data_Cruda: toda la historia del cliente, no solo las 200 filas visibles ---------- */
export const COLUMNAS_CSV = ['fecha_hora_ar','fecha_hora_utc','resultado','codigo_http','canal','contacto','usuario_instagram','nombre','comunidad','comunidad_enviada','mensaje_de_la_persona','motivo_rechazo','payload_json'];
export function construirCsv(eventos, intentos, comunidadesById, sep){
  const items = [
    ...eventos.map(e => {
      const p = e.payload || {}, c = p.contact || {};
      const nombre = c.name || [c.first_name, c.last_name].filter(Boolean).join(' ') || '';
      return { t: new Date(e.recibido_en).getTime(), celdas: [
        celdaCsv(fechaAr(e.recibido_en)), celdaCsv(e.recibido_en), celdaCsv('Aceptado'), celdaCsv(200),
        celdaCsv(esInstagram(e.telefono_id) ? 'Instagram' : 'WhatsApp'), celdaContacto(e.telefono_id), celdaCsv(c.ig_username),
        celdaCsv(nombre), celdaCsv(comunidadesById.get(e.comunidad_id)), celdaCsv(p.community_id),
        celdaCsv(c.last_input_text), celdaCsv(''), celdaCsv(JSON.stringify(p)),
      ] };
    }),
    ...intentos.map(i => {
      const p = i.payload || null, c = (p && p.contact) || {};
      return { t: new Date(i.creado_en).getTime(), celdas: [
        celdaCsv(fechaAr(i.creado_en)), celdaCsv(i.creado_en), celdaCsv('Rechazado'), celdaCsv(i.estado),
        celdaCsv(i.telefono_id ? (esInstagram(i.telefono_id) ? 'Instagram' : 'WhatsApp') : ''), celdaContacto(i.telefono_id), celdaCsv(c.ig_username),
        celdaCsv(nombreDePayload(p)), celdaCsv(''), celdaCsv(i.comunidad_recibida), celdaCsv(c.last_input_text), celdaCsv(i.motivo),
        celdaCsv(p ? JSON.stringify(p) : ''),
      ] };
    }),
  ].sort((a, b) => b.t - a.t);
  return [COLUMNAS_CSV.map(celdaCsv).join(sep), ...items.map(x => x.celdas.join(sep))].join('\r\n') + '\r\n';
}
// Trae todas las filas del cliente de a 1000 (el máximo por consulta). El orden secundario por id evita saltear o repetir filas entre páginas.
export async function traerTodo(tabla, columnaFecha, filtros = null, columnaComunidad = null){
  const filas = [], PAG = 1000;
  for (let desde = 0; desde < 200000; desde += PAG) {
    const base = supabase.from(tabla).select('*').eq('cliente_id', state.clienteId);
    const { data, error } = await aplicarFiltrosDatos(base, filtros, columnaFecha, columnaComunidad)
      .order(columnaFecha, { ascending:false }).order('id', { ascending:false }).range(desde, desde + PAG - 1);
    if (error) throw error;
    filas.push(...(data || []));
    if (!data || data.length < PAG) break;
  }
  return filas;
}
export function estadoExport(texto){ const el = document.getElementById('crudoExportEstado'); if (el) el.textContent = texto; }
export async function exportarCsvCrudo(){
  if (state.exportando) return;
  state.exportando = true;
  const btn = document.getElementById('crudoExport');
  if (btn) btn.disabled = true;
  estadoExport('Exportando…');
  try {
    const sep = state.crudoSep || ';';
    const [eventos, intentos, comunidades] = await Promise.all([
      traerTodo('evento_crudo', 'recibido_en', filtroDatos(), 'comunidad_id'),
      traerTodo('webhook_intento', 'creado_en', filtroDatos(), 'comunidad_recibida').catch(() => []),
      loadComunidades(),
    ]);
    const csv = construirCsv(eventos, intentos, new Map(comunidades.map(c => [c.id, c.nombre])), sep);
    const cliente = state.clientes.find(c => c.id === state.clienteId);
    const nombre = `data_cruda_${cliente ? cliente.slug : 'cliente'}_${fechaAr(new Date()).slice(0, 10)}.csv`;
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type:'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    estadoExport(`Listo: ${eventos.length + intentos.length} filas (${eventos.length} aceptados, ${intentos.length} rechazados) → ${nombre}`);
  } catch (err) {
    estadoExport('Error al exportar: ' + err.message);
  } finally {
    state.exportando = false;
    const b = document.getElementById('crudoExport');
    if (b) b.disabled = false;
  }
}

let crudoTimer = null;
// main.js lo llama al cambiar de pantalla: apaga el refresco automático de Data_Cruda.
export function detenerRefrescoCrudo(){ clearInterval(crudoTimer); }
// El refresco automático se salta mientras hay una exportación en curso.
// Cambia de página (o de cantidad por página) sin volver a pedir datos: redibuja solo el cuerpo de la tabla y los botones.
function cablearPagerCrudo(){
  const mover = cambio => {
    state.crudoPag = { pagina: 1, porPagina: POR_PAGINA_CRUDO_INICIAL, ...(state.crudoPag || {}), ...cambio };
    const p = paginarCrudo(itemsCrudo, state.crudoPag.pagina, state.crudoPag.porPagina);
    state.crudoPag.pagina = p.pagina;
    const cuerpo = document.getElementById('crudoCuerpo'), pager = document.getElementById('crudoPager');
    if (cuerpo) cuerpo.innerHTML = p.visibles.map(x => x.html).join('');
    if (pager) pager.innerHTML = renderPagerCrudo(p);
    cablearPagerCrudo();
  };
  const cur = () => paginarCrudo(itemsCrudo, (state.crudoPag || {}).pagina, (state.crudoPag || {}).porPagina);
  const prev = document.getElementById('crudoPagPrev'), next = document.getElementById('crudoPagNext'), por = document.getElementById('crudoPorPag');
  if (prev) prev.onclick = () => mover({ pagina: cur().pagina - 1 });
  if (next) next.onclick = () => mover({ pagina: cur().pagina + 1 });
  if (por) por.onchange = () => mover({ porPagina: Number(por.value), pagina: 1 });
}
export function wireCrudo(recargar){
  const refrescarCrudo = () => { if (!state.exportando) recargar(); };
  document.querySelectorAll('[data-crudo-filtro]').forEach(b => {
    b.onclick = () => { state.crudoFiltro = b.dataset.crudoFiltro; state.crudoPag = { ...(state.crudoPag || {}), pagina: 1 }; recargar(); };
  });
  cablearPagerCrudo();
  document.getElementById('crudoRefresh').onclick = () => recargar();
  document.getElementById('crudoExport').onclick = exportarCsvCrudo;
  const sepSel = document.getElementById('crudoSep');
  sepSel.value = state.crudoSep || ';';
  sepSel.onchange = () => { state.crudoSep = sepSel.value; };
  const auto = document.getElementById('crudoAuto');
  auto.checked = !!state.crudoAuto;
  auto.onchange = () => { state.crudoAuto = auto.checked; if (auto.checked) crudoTimer = setInterval(refrescarCrudo, 30000); else clearInterval(crudoTimer); };
  if (state.crudoAuto) crudoTimer = setInterval(refrescarCrudo, 30000);
}
