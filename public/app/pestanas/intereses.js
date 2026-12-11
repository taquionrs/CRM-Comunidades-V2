// Intereses de las personas (Fase 5): lo que a cada una le gusta hacer, declarado por ella en un formulario con el campo estándar «Intereses».
// Lee intereses_personas y resumen_intereses (db/070). Hoy ningún formulario lo pide, así que las pantallas lo muestran solo cuando hay datos.
// Módulo nativo: no importa main.js.
import { esc, fmtInt } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

// La lista cerrada de intereses que ofrece el editor de formularios (Norte-KPI) tiene que ser la misma; vive en admin/lib/blocks.ts.
export const INTERESES_INICIALES = ['Música', 'Gastronomía', 'Plazas y paseos', 'Deporte', 'Libros', 'Arte', 'Mascotas', 'Cine y series', 'Juegos de mesa', 'Bienestar', 'Emprendimientos y oficios'];

// null = no se pudo leer (por ejemplo, db/070 sin aplicar): las pantallas siguen sin intereses.
export async function loadIntereses(){
  const { data, error } = await supabase.rpc('intereses_personas', { p_cliente: state.clienteId });
  if (error) { console.warn('intereses_personas:', error.message); return null; }
  return Array.isArray(data) ? data : [];
}
export async function loadResumenIntereses(){
  const { data, error } = await supabase.rpc('resumen_intereses', { p_cliente: state.clienteId });
  if (error) { console.warn('resumen_intereses:', error.message); return null; }
  return data && Array.isArray(data.por_interes) ? data : null;
}
// Suma los intereses a cada contacto (por persona_clave). Sin datos (null) devuelve los contactos como vienen.
export function unirIntereses(contactos, intereses){
  if (!Array.isArray(contactos) || !Array.isArray(intereses)) return contactos;
  const m = new Map(intereses.map(x => [x.persona_clave, x.intereses || []]));
  return contactos.map(c => m.has(c.persona_clave) ? { ...c, intereses: m.get(c.persona_clave) } : c);
}
export const textoIntereses = c => (c && Array.isArray(c.intereses) ? c.intereses : []).join(', ');

// La tarjeta del Resumen: cuántas personas declararon cada interés. Sin datos todavía, lo explica; si no se pudo leer, no se dibuja.
export function renderTarjetaIntereses(r, totalPersonas){
  if (!r) return '';
  const intro = `<div class="card"><h3>Intereses</h3>`;
  if (!r.personas) return intro + `<div class="sub">Todavía nadie declaró intereses: ningún formulario los pide hoy. Cuando se agregue el campo «Intereses» a un formulario (desde el editor de Norte-KPI, es opcional), acá se verá qué les gusta hacer a las personas.</div></div>`;
  const max = Math.max(1, ...r.por_interes.map(x => x.personas));
  const pct = totalPersonas > 0 ? Math.round((r.personas / totalPersonas) * 100) : 0;
  return intro + `<div class="sub" style="margin:0 0 8px"><b>${fmtInt(r.personas)}</b> persona(s) declararon al menos un interés${totalPersonas > 0 ? ` (${pct} % de la base)` : ''}. Pueden elegir más de uno, por eso las filas suman más.</div>
    <div class="tbl-wrap"><table><thead><tr><th>Interés</th><th class="num">Personas</th><th style="width:45%"></th></tr></thead><tbody>${
      r.por_interes.map(x => `<tr><td>${esc(x.interes)}</td><td class="num">${fmtInt(x.personas)}</td><td><div style="height:8px; border-radius:4px; background:var(--accent, #5b9cf5); width:${Math.max(2, Math.round((x.personas / max) * 100))}%"></div></td></tr>`).join('')
    }</tbody></table></div></div>`;
}
