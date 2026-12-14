// Período de 30 días como máximo y vistas guardadas de los filtros (Fase «Filtros»). Todo puro salvo el almacén del navegador, que se recibe por parámetro.
// Las vistas se guardan en este navegador (localStorage), por cliente: comunidad, canal y período. Una sola puede ser la favorita: es la que se abre sola al entrar.
export const MAX_DIAS = 30;
export const PERIODOS = [7, 14, 30];
// Las tablas de Datos (Personas, Respuestas, Base_Limpia, Data_Deduplicada, Data_Cruda) también ofrecen 60 y 90 días.
export const MAX_DIAS_DATOS = 90;
export const PERIODOS_DATOS = [7, 14, 30, 60, 90];

export function sumarDias(fecha, n){
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
export function diasEntre(desde, hasta){
  const t = (s) => { const [a, m, d] = s.split('-').map(Number); return Date.UTC(a, m - 1, d); };
  return Math.round((t(hasta) - t(desde)) / 86400000) + 1;
}
export const rangoUltimos = (hoy, n) => ({ desde: sumarDias(hoy, -(n - 1)), hasta: hoy });
const dm = (f) => f.slice(8, 10) + '/' + f.slice(5, 7);

// Siempre devuelve un período válido: sin fechas = últimos 30 días; más de 30 días = se acorta el «Desde» y se avisa.
export function normalizarPeriodo(desde, hasta, hoy, max = MAX_DIAS){
  let d = desde || null, h = hasta || null;
  if (!d && !h) return { ...rangoUltimos(hoy, MAX_DIAS), aviso: '', porDefecto: true };
  if (!h) h = d > hoy ? d : hoy;
  if (!d) d = sumarDias(h, -(max - 1));
  if (d > h) [d, h] = [h, d];
  let aviso = '';
  if (diasEntre(d, h) > max) {
    d = sumarDias(h, -(max - 1));
    aviso = `El período máximo es de ${max} días: se ajustó el «Desde» al ${dm(d)}/${d.slice(0, 4)}.`;
  }
  return { desde: d, hasta: h, aviso, porDefecto: false };
}
// '7' | '14' | '30' si el período termina hoy y dura eso; si no, 'personalizado'.
export function periodoId(desde, hasta, hoy){
  const n = PERIODOS_DATOS.find(p => { const r = rangoUltimos(hoy, p); return desde === r.desde && hasta === r.hasta; });
  return n ? String(n) : 'personalizado';
}
export function etiquetaPeriodo(desde, hasta, hoy){
  const id = periodoId(desde, hasta, hoy);
  return id === 'personalizado' ? `Del ${dm(desde)} al ${dm(hasta)} (${diasEntre(desde, hasta)} días)` : `Últimos ${id} días (${dm(desde)} al ${dm(hasta)})`;
}

// ---- Vistas guardadas ----
// `area`: '' = Control_Comunidades (la clave de siempre); 'datos' = las tablas de Datos. Cada área tiene sus propias vistas.
const clave = (cliente, area = '') => 'crm_v2_vistas_filtros:' + (cliente || 'sin-cliente') + (area ? ':' + area : '');
const almacenPorDefecto = () => { try { return globalThis.localStorage || null; } catch { return null; } };
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
export function leerVistas(cliente, almacen = almacenPorDefecto(), area = ''){
  try {
    const v = JSON.parse((almacen && almacen.getItem(clave(cliente, area))) || '[]');
    return (Array.isArray(v) ? v : []).filter(x => x && typeof x.id === 'string' && typeof x.nombre === 'string' && x.periodo
      && (PERIODOS_DATOS.includes(x.periodo) || (FECHA.test(x.periodo.desde || '') && FECHA.test(x.periodo.hasta || '')))).slice(0, 12);
  } catch { return []; }
}
export function guardarVistas(cliente, vistas, almacen = almacenPorDefecto(), area = ''){
  try { if (almacen) almacen.setItem(clave(cliente, area), JSON.stringify(vistas.slice(0, 12))); return true; } catch { return false; }
}
export function nuevaVista(nombre, f, hoy, id){
  const n = String(nombre || '').trim().slice(0, 40);
  if (!n) return null;
  const pid = periodoId(f.desde, f.hasta, hoy);
  return { id: id || 'v' + Date.now().toString(36), nombre: n, comunidad: f.comunidad || null, canal: f.canal || 'todos',
    periodo: pid === 'personalizado' ? { desde: f.desde, hasta: f.hasta } : Number(pid), favorita: false };
}
export function filtrosDeVista(v, hoy, max = MAX_DIAS){
  const r = typeof v.periodo === 'number' ? rangoUltimos(hoy, v.periodo) : normalizarPeriodo(v.periodo.desde, v.periodo.hasta, hoy, max);
  return { comunidad: v.comunidad || null, canal: v.canal || 'todos', desde: r.desde, hasta: r.hasta };
}
export const favorita = (vistas) => (vistas || []).find(v => v.favorita) || null;
export const alternarFavorita = (vistas, id) => vistas.map(v => ({ ...v, favorita: v.id === id ? !v.favorita : false }));
export const quitarVista = (vistas, id) => vistas.filter(v => v.id !== id);
