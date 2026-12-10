// Nombre legible de cada landing (slug → nombre). Módulo nativo (PR 6).
export const NOMBRE_PAGINA = { 'la-escapada':'La Escapada', 'cortado-en-jarrito':'Cortado en Jarrito', 'cortado-home':'Cortado en Jarrito · Home', 'el-enjambre':'El Enjambre', 'la-comunidad':'La Comunidad' };
export const nombrePagina = (slug) => NOMBRE_PAGINA[slug] || slug || '—';
