// Segmentos guardados de Contactos (Fase 3, parte 3b): una combinación de filtros con nombre, para volver a usarla con un clic.
// Los guarda db/067 por cliente y los ve todo el equipo de Marketing. Módulo nativo: no importa main.js.
import { esc, fmtInt } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { etiquetaEtapa } from './etapas.js';

export const FILTROS_VACIOS = { busqueda: '', origen: 'todos', etapa: 'todas', soloGrupo: false };
// Los filtros que cuentan de la pantalla (lo demás, como la página, no se guarda).
export const filtrosDe = est => ({ busqueda: (est.busqueda || '').trim(), origen: est.origen || 'todos', etapa: est.etapa || 'todas', soloGrupo: !!est.soloGrupo });
export const hayFiltros = f => !!f && !!(f.busqueda || f.origen !== 'todos' || f.etapa !== 'todas' || f.soloGrupo);
// Frase corta de lo que filtra un segmento, para mostrarla debajo del nombre.
export function describirFiltros(f){
  const x = { ...FILTROS_VACIOS, ...(f || {}) };
  const partes = [];
  if (x.etapa !== 'todas') partes.push('etapa ' + etiquetaEtapa(x.etapa));
  if (x.origen !== 'todos') partes.push('pasó por ' + x.origen);
  if (x.soloGrupo) partes.push('sigue en un grupo');
  if (x.busqueda) partes.push(`busca «${x.busqueda}»`);
  return partes.length ? partes.join(' · ') : 'sin filtros';
}
// Aplica un segmento a lo que ve la pantalla (y vuelve a la primera página).
export function aplicarSegmento(est, seg){
  const f = { ...FILTROS_VACIOS, ...(seg.filtros || {}) };
  Object.assign(est, { busqueda: f.busqueda, origen: f.origen, etapa: f.etapa, soloGrupo: f.soloGrupo, pagina: 1 });
  return est;
}
export const mismosFiltros = (a, b) => JSON.stringify({ ...FILTROS_VACIOS, ...a }) === JSON.stringify({ ...FILTROS_VACIOS, ...b });

// null = no se pudo leer (por ejemplo, db/067 sin aplicar): Contactos sigue igual, sin segmentos.
export async function loadSegmentos(){
  const { data, error } = await supabase.rpc('segmentos_guardados', { p_cliente: state.clienteId });
  if (error) { console.warn('segmentos_guardados:', error.message); return null; }
  return Array.isArray(data) ? data : [];
}
export async function guardarSegmento(nombre, filtros){
  const { error } = await supabase.rpc('guardar_segmento', { p_cliente: state.clienteId, p_nombre: nombre, p_filtros: filtros });
  return error ? error.message : null;
}
export async function borrarSegmento(id){
  const { error } = await supabase.rpc('borrar_segmento', { p_cliente: state.clienteId, p_id: id });
  return error ? error.message : null;
}

// La franja de segmentos arriba de la lista. `contar(filtros)` dice cuántas personas tiene cada uno con los datos de la pantalla.
export function renderSegmentos(segmentos, est, contar){
  if (segmentos == null) return '';
  const actual = filtrosDe(est);
  const chips = segmentos.map(s => {
    const activo = mismosFiltros(s.filtros, actual);
    return `<span style="display:inline-flex; align-items:center; gap:2px">
      <button class="btn${activo ? ' btn-on' : ''}" type="button" data-seg-aplicar="${esc(s.id)}" title="${esc(describirFiltros(s.filtros))} · guardado por ${esc(s.creado_por || '')}">${esc(s.nombre)} (${fmtInt(contar ? contar(s.filtros) : 0)})</button>
      <button class="btn" type="button" data-seg-borrar="${esc(s.id)}" aria-label="Borrar el segmento ${esc(s.nombre)}" title="Borrar este segmento" style="padding:5px 8px">✕</button></span>`;
  }).join('');
  return `<div id="segmentosFranja" style="margin:12px 0 0">
    <div class="sub" style="margin:0 0 6px"><b>Segmentos guardados</b> — combinaciones de filtros con nombre, compartidas con el equipo de Marketing.</div>
    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center">${chips || '<span class="sub" style="margin:0">Todavía no hay ninguno.</span>'}
      <span style="display:inline-flex; gap:6px; align-items:center"><input type="text" id="inpSegNombre" maxlength="60" placeholder="Nombre para guardar los filtros actuales" style="min-width:230px">
      <button class="btn btn-azul" type="button" id="btnSegGuardar">Guardar estos filtros</button></span>
    </div>
    <div class="sub" id="segEstado" role="status" style="margin:6px 0 0"></div>
  </div>`;
}
