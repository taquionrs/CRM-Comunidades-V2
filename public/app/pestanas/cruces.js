// Pestaña Cruces (Fase 5): qué personas están en más de un grupo del MISMO cliente, solo con cantidades. Lee cruces_grupos (db/068).
// Nunca muestra datos de personas ni cruza clientes. Solo rol Marketing. Módulo nativo: no importa main.js.
import { esc, fmtInt } from '../util/formato.js';
import { kpiGrid } from '../util/ui.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

// null = no se pudo leer (por ejemplo, db/068 sin aplicar): la pantalla lo explica.
export async function loadCruces(){
  const { data, error } = await supabase.rpc('cruces_grupos', { p_cliente: state.clienteId });
  if (error) { console.warn('cruces_grupos:', error.message); return null; }
  return data || null;
}
const clave = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
// Personas que están en los dos grupos (0 si ninguna); el mismo grupo da sus integrantes.
export function compartidos(r, a, b){
  if (a === b) return ((r.grupos || []).find(g => g.id === a) || {}).miembros || 0;
  const m = new Map((r.cruces || []).map(c => [clave(c.a, c.b), c.personas]));
  return m.get(clave(a, b)) || 0;
}
// Los pares con personas en común, del más grande al más chico (para la lectura en palabras).
export function paresOrdenados(r){
  const nom = new Map((r.grupos || []).map(g => [g.id, g.nombre]));
  return [...(r.cruces || [])].filter(c => c.personas > 0 && nom.has(c.a) && nom.has(c.b))
    .map(c => ({ a: nom.get(c.a), b: nom.get(c.b), personas: c.personas })).sort((x, y) => y.personas - x.personas || x.a.localeCompare(y.a));
}
export const pctDe = (n, total) => total > 0 ? Math.round((n / total) * 100) : 0;

export function renderCruces(r){
  const intro = `<div class="card"><h3>Cruces entre grupos</h3>
    <div class="sub">Cuántas personas están en más de un grupo del mismo cliente. Se cuenta con las listas de miembros actuales (sin quienes ya salieron) y se une a la persona por su teléfono. <b>Son solo cantidades:</b> acá no se ve quién es cada persona ni se cruzan datos con otros clientes.</div>`;
  if (!r) return intro + `<div class="sub" style="margin-top:8px">No se pudo cargar (¿falta aplicar la migración db/068?). El resto del CRM no cambia.</div></div>`;
  const grupos = r.grupos || [];
  if (!grupos.length) return intro + `<div class="sub" style="margin-top:8px">Todavía no hay listas de miembros cargadas para cruzar.</div></div>`;
  const max = Math.max(1, ...(r.cruces || []).map(c => c.personas));
  const celda = (a, b) => {
    const n = compartidos(r, a.id, b.id);
    if (a.id === b.id) return `<td class="num" style="font-weight:600; background:var(--panel-sunken)" title="Integrantes de ${esc(a.nombre)}">${fmtInt(n)}</td>`;
    const alfa = n ? (0.15 + 0.6 * (n / max)).toFixed(2) : 0;
    return `<td class="num" style="${n ? `background:rgba(91,156,245,${alfa})` : 'opacity:.5'}" title="${fmtInt(n)} en ${esc(a.nombre)} y en ${esc(b.nombre)}">${fmtInt(n)}</td>`;
  };
  const matriz = `<div class="tbl-wrap"><table><thead><tr><th></th>${grupos.map(g => `<th class="num">${esc(g.nombre)}</th>`).join('')}</tr></thead><tbody>${
    grupos.map(a => `<tr><td><b>${esc(a.nombre)}</b></td>${grupos.map(b => celda(a, b)).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="sub" style="margin:8px 0 0">La diagonal (en gris) es el total de integrantes de cada grupo; el resto, cuántas personas están a la vez en el grupo de la fila y en el de la columna.</div>`;
  const pares = paresOrdenados(r);
  const lectura = pares.length
    ? `<ul style="margin:8px 0 0 18px">${pares.map(p => `<li><b>${fmtInt(p.personas)}</b> persona(s) están en ${esc(p.a)} y en ${esc(p.b)}</li>`).join('')}</ul>`
    : '<div class="sub" style="margin:8px 0 0">Ninguna persona está en más de un grupo.</div>';
  return intro + kpiGrid([
    [fmtInt(r.unicas), 'Personas distintas en algún grupo'],
    [fmtInt(r.en_varios), `Están en 2 o más grupos (${pctDe(r.en_varios, r.unicas)} %)`],
    [fmtInt(grupos.length), 'Grupos'],
  ]) + `</div><div class="card"><h3>Personas en común</h3>${matriz}</div><div class="card"><h3>En palabras</h3>${lectura}</div>`;
}
