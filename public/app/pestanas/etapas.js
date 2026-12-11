// Etapas y puntaje de participación de cada persona (Fase 3). Lee personas_etapa (db/064): se calcula al leer, no se guarda nada.
// Las reglas están acá y en db/064 (mismas palabras); cualquier cambio de reglas se hace en los dos lugares y en docs/reference/etapas-y-puntaje.md.
// Módulo nativo: no importa main.js.
import { esc } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

// Orden en que se evalúan (gana la primera que se cumple), con su explicación.
export const ETAPAS = [
  ['salio', 'Salió', 'Alguna vez estuvo en una lista de miembros y hoy ya no figura en ningún grupo.'],
  ['embajador', 'Embajador', 'Asistió a 2 o más encuentros.'],
  ['en_riesgo', 'En riesgo', 'Sigue en un grupo pero hace 60 días o más que no tiene ninguna actividad.'],
  ['participa', 'Participa', 'Se anotó a un encuentro, completó un formulario o asistió a un encuentro.'],
  ['nuevo', 'Nuevo', 'Su primera actividad fue hace menos de 14 días.'],
  ['en_grupo', 'En el grupo', 'Figura en algún grupo.'],
  ['contacto', 'Contacto', 'Habló con el bot o con Instagram y todavía no entró a un grupo ni participó.'],
];
export const PUNTOS = [['Alta (estar en la base)', 1], ['Figurar en un grupo', 2], ['Cada formulario web completado', 2], ['Cada anotación a un encuentro', 3], ['Cada asistencia a un encuentro', 5]];

export const etiquetaEtapa = k => (ETAPAS.find(e => e[0] === k) || [])[1] || 'Sin etapa';
export const pillEtapa = k => `<span class="pill" title="${esc((ETAPAS.find(e => e[0] === k) || [])[2] || '')}">${esc(etiquetaEtapa(k))}</span>`;

// null = no se pudo leer (por ejemplo, db/064 sin aplicar): las pantallas siguen sin etapas.
export async function loadEtapas(clave = null){
  const { data, error } = await supabase.rpc('personas_etapa', { p_cliente: state.clienteId, p_hoy: null, p_clave: clave });
  if (error) { console.warn('personas_etapa:', error.message); return null; }
  return Array.isArray(data) ? data : [];
}
// Suma etapa y puntaje a cada contacto (por persona_clave). Sin etapas (null) devuelve los contactos como vienen.
export function unirEtapas(contactos, etapas){
  if (!Array.isArray(contactos) || !Array.isArray(etapas)) return contactos;
  const m = new Map(etapas.map(e => [e.persona_clave, e]));
  return contactos.map(c => { const e = m.get(c.persona_clave); return e ? { ...c, etapa: e.etapa, puntaje: e.puntaje } : c; });
}
export function contarEtapas(etapas){
  const l = Array.isArray(etapas) ? etapas : [];
  return Object.fromEntries(ETAPAS.map(([k]) => [k, l.filter(e => e.etapa === k).length]));
}
export function textoReglas(){
  return `<details style="margin-top:8px"><summary class="sub" style="cursor:pointer; margin:0">¿Cómo se calculan la etapa y el puntaje?</summary>
    <div class="sub" style="margin:8px 0 0">Se calculan al mirar la pantalla con lo que ya tiene el CRM; no se guardan ni cambian ningún dato. La <b>etapa</b> es la primera que se cumple, en este orden:</div>
    <ol class="sub" style="margin:4px 0 8px 18px">${ETAPAS.map(e => `<li><b>${esc(e[1])}:</b> ${esc(e[2])}</li>`).join('')}</ol>
    <div class="sub" style="margin:0">El <b>puntaje</b> es la suma de lo que la persona hizo: ${PUNTOS.map(p => `${esc(p[0].toLowerCase())} = ${p[1]}`).join(' · ')}.</div>
  </details>`;
}
