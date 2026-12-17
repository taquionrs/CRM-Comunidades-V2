// Pantalla con la que abre el CRM: la primera vez, «Vista general» (área Inicio); después, la última donde se quedó cada usuario.
// Se recuerda en este navegador (localStorage) por persona (su email), sin tocar la base. «Configuración» no se recuerda
// (tiene cambios sin guardar). Módulo nativo: sin DOM ni estado global; recibe todo por parámetro.
export const PANTALLA_INICIAL = 'vista_general';
export const claveUltimaPantalla = (email) => 'crm_v2_ultima_pantalla:' + String(email || '').trim().toLowerCase();

export function leerUltimaPantalla(email, almacen = almacenPorDefecto()){
  try { return (almacen && almacen.getItem(claveUltimaPantalla(email))) || null; } catch (_) { return null; }
}
export function guardarUltimaPantalla(email, tab, almacen = almacenPorDefecto()){
  if (!email || !tab || tab === 'configuracion') return false;
  try { almacen.setItem(claveUltimaPantalla(email), tab); return true; } catch (_) { return false; }
}
// Con qué pantalla abre: la última de la persona si todavía puede verla; si no, Resumen; si tampoco, la primera del menú.
export function pantallaDeApertura({ ultima, enMenu, primera }){
  const hay = (k) => (enMenu || []).some(t => (t && t.key) === k);
  if (ultima && hay(ultima)) return ultima;
  if (hay(PANTALLA_INICIAL)) return PANTALLA_INICIAL;
  return primera || 'overview';
}
function almacenPorDefecto(){ try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { return null; } }
