// Formatos y utilidades de texto/fecha del panel: funciones puras (no tocan la pantalla ni el estado). Módulo nativo; las pruebas lo importan directo.
// Salen de public/app/main.js (PR 1 de la modularización; ver docs/explanation/modularizacion-del-panel.md).
export const fmtMoney = v => v==null ? '—' : '$' + Number(v).toLocaleString('es-AR', { maximumFractionDigits:2 });
export const fmtInt = v => v==null ? '—' : Number(v).toLocaleString('es-AR');
export const fmtPct = v => v==null ? '—' : Math.round(v*10)/10 + '%';
export const fmtFecha = v => v ? new Date(v).toLocaleString('es-AR') : '—';
export const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
// Dinero con siempre dos decimales y separadores argentinos: $5.401,40 · $7.844.266,43
export const fmtMonedaTabla = (v) => '$' + Number(v).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtPctTabla = (v) => Number(v).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
export const fmtEnteroTabla = (v) => Number(v).toLocaleString('es-AR', { maximumFractionDigits: 0 });
export const fmtFechaAR = (d) => d ? new Date(d).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
export const fmtDia = (d) => { if (!d) return '—'; const [a, m, x] = String(d).slice(0, 10).split('-'); return `${x}/${m}/${a}`; };
export function haceCuanto(v){
  const s = Math.max(0, Math.round((Date.now() - new Date(v).getTime()) / 1000));
  if (s < 60) return 'hace ' + s + ' s';
  if (s < 3600) return 'hace ' + Math.floor(s/60) + ' min';
  if (s < 86400) return 'hace ' + Math.floor(s/3600) + ' h';
  return 'hace ' + Math.floor(s/86400) + ' d';
}
export const fechaAr = v => v ? new Date(v).toLocaleString('sv-SE', { timeZone:'America/Argentina/Buenos_Aires' }) : '';
export const soloDigitos = (v) => String(v || '').replace(/\D/g, '');
