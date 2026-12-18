// «Pedir que se actualice»: cuando los datos de una pantalla están viejos, el botón de actualizar se destaca con una animación suave.
// Módulo nativo. Las reglas son puras (se prueban en tests/panel-actualizar.test.mjs); la consulta usa consultas_windsor (db/018).
import { supabase } from '../datos/cliente.js';

export const CLASE_PULSO = 'btn-pulso';
// Meta se consulta solo cada hora, de 08 a 22 h de Argentina (db/081; antes cada 4 horas, db/075): pasadas 6 horas sin una consulta, algo no está llegando y se invita a actualizar.
export const HORAS_META_VIEJA = 6;

export const consultaVieja = (ultima, horas = HORAS_META_VIEJA, ahora = Date.now()) => !ultima || ahora - new Date(ultima).getTime() > horas * 3600000;
// Hay que actualizar Integraciones si alguna fuente que debería recibir datos está quieta o no se pudo leer.
export const fuentesNecesitanActualizar = (fuentes) => (fuentes || []).some(f => f.estado === 'quieta' || f.estado === 'no_leyo');

export function pulso(id, activo){
  const b = document.getElementById(id);
  if (!b) return;
  b.classList.toggle(CLASE_PULSO, !!activo);
  if (activo) b.addEventListener('click', () => b.classList.remove(CLASE_PULSO), { once: true });
}
// Última vez que llegaron datos de Windsor (entrega, conversión o CSV). null si no se pudo saber.
export async function ultimaConsultaMeta(){
  try {
    const c = await supabase.rpc('consultas_windsor', { p_limite: 100 });
    if (c.error) return null;
    const f = (c.data || []).find(x => x.estado === 'ok' && ['entrega', 'conversion', 'csv'].includes(x.tipo));
    return f ? f.ocurrio_en : null;
  } catch { return null; }
}
// Resalta «Traer de Meta ahora» (Control_Comunidades) si hace más de 6 horas que no llegan datos de Windsor. No bloquea la pantalla.
export async function resaltarMetaSiHaceFalta(id){
  const ultima = await ultimaConsultaMeta();
  if (ultima !== null) pulso(id, consultaVieja(ultima));
}
