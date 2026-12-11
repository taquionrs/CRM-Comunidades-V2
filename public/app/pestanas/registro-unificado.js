// Data_Cruda: "Todas las fuentes, con su origen". Junta en una sola lista lo que entró por el bot, por Instagram, por las listas de
// miembros y por los formularios de las landings (función registro_unificado, db/058). Solo lee: no cambia la atribución ni ninguna métrica.
// Es dato personal (teléfonos): solo se pide y se muestra con rol Marketing. Módulo nativo: no importa main.js; wireRegistroUnificado recibe `recargar`.
import { esc, fmtInt, fmtFecha, haceCuanto } from '../util/formato.js';
import { kpiGrid, avisoLimite } from '../util/ui.js';
import { canalPill } from '../util/canal.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

export const LIMITE_REGISTRO = 2000;
export const MAX_FILAS_REGISTRO = 200;
// Orden en que se muestran los chips y qué significa cada origen.
export const ORIGENES = [
  ['Bot de WhatsApp', 'Entró al flow de ManyChat por WhatsApp'],
  ['Instagram', 'Entró al flow de ManyChat por Instagram (todavía sin teléfono)'],
  ['Lista de miembros', 'Figura en una lista de miembros de un grupo de WhatsApp'],
  ['Formulario web', 'Dejó sus datos en un formulario de una landing'],
  ['Formulario de encuentro', 'Se anotó a un encuentro desde la landing'],
];

// Trae el registro del cliente elegido. null = no se pudo leer (por ejemplo, db/058 sin aplicar): la pestaña sigue igual.
export async function loadRegistroUnificado(f){
  const { data, error } = await supabase.rpc('registro_unificado', {
    p_cliente: state.clienteId, p_desde: f.desde || null, p_hasta: f.hasta || null, p_origen: null, p_limite: LIMITE_REGISTRO,
  });
  if (error) { console.warn('registro_unificado:', error.message); return null; }
  return Array.isArray(data) ? data : [];
}

export function filtrarPorOrigen(filas, origen){
  const l = Array.isArray(filas) ? filas : [];
  return !origen || origen === 'todos' ? l : l.filter(x => x.origen === origen);
}
// Conteos por origen, personas distintas (por clave de persona) y personas que pasaron por más de un origen.
export function resumenRegistro(filas){
  const l = Array.isArray(filas) ? filas : [];
  const porOrigen = {};
  const origenesDe = new Map();
  for (const x of l) {
    porOrigen[x.origen] = (porOrigen[x.origen] || 0) + 1;
    if (x.persona_clave) {
      if (!origenesDe.has(x.persona_clave)) origenesDe.set(x.persona_clave, new Set());
      origenesDe.get(x.persona_clave).add(x.origen);
    }
  }
  return {
    hechos: l.length,
    porOrigen,
    personas: origenesDe.size,
    sinClave: l.filter(x => !x.persona_clave).length,
    enVariosOrigenes: [...origenesDe.values()].filter(s => s.size > 1).length,
  };
}
export const pillOrigen = origen => origen === 'Instagram'
  ? '<span class="pill pill-ig">Instagram</span>'
  : `<span class="pill" title="${esc((ORIGENES.find(o => o[0] === origen) || [])[1] || '')}">${esc(origen)}</span>`;

export function renderRegistroUnificado(filas, origenElegido = 'todos'){
  if (!filas) return `<div class="card"><h3>Todas las fuentes, con su origen</h3><div class="sub">No se pudo cargar (¿falta aplicar la migración db/058?). El resto de Data_Cruda no cambia.</div></div>`;
  const r = resumenRegistro(filas);
  const visibles = filtrarPorOrigen(filas, origenElegido);
  const chips = [['todos', 'Todos', r.hechos], ...ORIGENES.map(([k]) => [k, k, r.porOrigen[k] || 0])]
    .map(([k, label, n]) => `<button class="btn${origenElegido === k ? ' btn-on' : ''}" type="button" data-reg-origen="${esc(k)}">${esc(label)} (${fmtInt(n)})</button>`).join('');
  const cuerpo = visibles.slice(0, MAX_FILAS_REGISTRO).map(x => `<tr>
      <td class="mono" style="white-space:nowrap">${fmtFecha(x.fecha)}<div class="sub" style="margin:0">${haceCuanto(x.fecha)}</div></td>
      <td>${pillOrigen(x.origen)}</td>
      <td class="mono">${x.telefono ? canalPill(x.telefono) + ' ' + esc(x.telefono) : '<span style="opacity:.6">—</span>'}</td>
      <td>${x.comunidad ? esc(x.comunidad) : '<span style="opacity:.6">—</span>'}</td>
      <td>${esc(x.detalle || '')}</td>
    </tr>`).join('') || `<tr class="empty-row"><td colspan="5">${r.hechos ? 'Nada de este origen en el período.' : 'Sin registros en el período elegido.'}</td></tr>`;
  const nota = visibles.length > MAX_FILAS_REGISTRO ? `Mostrando los ${MAX_FILAS_REGISTRO} más recientes de ${fmtInt(visibles.length)}.` : '';
  return `<div class="card"><h3>Todas las fuentes, con su origen</h3>
    <div class="sub">Lo que entró por el bot, por Instagram, por las listas de miembros y por los formularios de las landings, en una sola lista y con su <b>origen</b>. Es solo una vista para ordenar: no cambia la atribución ni ninguna métrica. Las personas se unen por los últimos 10 dígitos del teléfono (las de Instagram se cuentan por su usuario y quedan aparte hasta que dejen un teléfono). Usa el período de arriba; la comunidad no filtra esta lista porque los formularios no la traen.</div>
    ${kpiGrid([
      [fmtInt(r.hechos), 'Registros (todas las fuentes)'],
      [fmtInt(r.personas), 'Personas distintas (por teléfono o Instagram)'],
      [fmtInt(r.enVariosOrigenes), 'Personas en más de un origen'],
      [fmtInt(r.sinClave), 'Registros sin identificar (formulario sin teléfono)'],
    ])}
    ${avisoLimite(filas.length, LIMITE_REGISTRO, 'Registros')}
    <div style="display:flex; gap:8px; margin:12px 0; flex-wrap:wrap; align-items:center">${chips}<span class="sub" style="margin:0">${esc(nota)}</span></div>
    <div class="tbl-wrap"><table><thead><tr><th>Fecha</th><th>Origen</th><th>Contacto</th><th>Comunidad</th><th>Detalle</th></tr></thead><tbody>${cuerpo}</tbody></table></div>
  </div>`;
}
export function wireRegistroUnificado(recargar){
  document.querySelectorAll('[data-reg-origen]').forEach(b => { b.onclick = () => { state.registroOrigen = b.dataset.regOrigen; recargar(); }; });
}
