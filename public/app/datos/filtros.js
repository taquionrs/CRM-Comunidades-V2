// Filtros de período y comunidad para las consultas de personas: fechas en hora de Buenos Aires (UTC-3, sin horario de verano).
// Funciones puras sobre una consulta de supabase-js. Módulo nativo (PR 4).
export const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
export function limitesFecha(desde, hasta){
  const mas1 = (f) => { const [a, m, d] = f.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10); };
  return {
    gte: desde && FECHA_ISO.test(desde) ? `${desde}T00:00:00-03:00` : null,
    lt: hasta && FECHA_ISO.test(hasta) ? `${mas1(hasta)}T00:00:00-03:00` : null,   // hasta incluido: el límite es el día siguiente
  };
}
// Agrega a una consulta de supabase-js el período y la comunidad. colComunidad puede ser null si la tabla no la tiene.
export function aplicarFiltrosDatos(q, f, colFecha, colComunidad){
  const l = limitesFecha(f && f.desde, f && f.hasta);
  if (l.gte) q = q.gte(colFecha, l.gte);
  if (l.lt) q = q.lt(colFecha, l.lt);
  if (f && f.comunidad && colComunidad) q = q.eq(colComunidad, f.comunidad);
  return q;
}
