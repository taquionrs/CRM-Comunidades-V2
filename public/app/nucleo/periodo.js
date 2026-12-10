// Período de Overview y Control_Comunidades: atajos de fecha (hora de Buenos Aires) y los controles de comunidad y período. Módulo nativo (PR 9, parte 2b).
// wireFiltrosPeriodo recibe `recargar` (volver a dibujar): nunca importa main.js.
import { state } from '../nucleo/estado.js';
import { esc } from '../util/formato.js';

/* ATAJOS-FECHAS:INICIO */
// Atajos de período de Control_Comunidades. Siempre en hora de Buenos Aires (la misma zona con que el CRM fecha las entradas).
// "Últimos N días" incluye HOY y los N-1 anteriores. "Ayer" es un solo día.
const ZONA_AR = 'America/Argentina/Buenos_Aires';
export function hoyAR(ahora = new Date()){ return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_AR }).format(ahora); }
function sumarDias(fecha, n){
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
const ATAJOS_FECHAS = [
  { id: 'ayer', etiqueta: 'Ayer',           rango: (hoy) => ({ desde: sumarDias(hoy, -1),  hasta: sumarDias(hoy, -1) }) },
  { id: '7',    etiqueta: 'Últimos 7 días',  rango: (hoy) => ({ desde: sumarDias(hoy, -6),  hasta: hoy }) },
  { id: '10',   etiqueta: 'Últimos 10 días', rango: (hoy) => ({ desde: sumarDias(hoy, -9),  hasta: hoy }) },
  { id: '15',   etiqueta: 'Últimos 15 días', rango: (hoy) => ({ desde: sumarDias(hoy, -14), hasta: hoy }) },
  { id: '30',   etiqueta: 'Últimos 30 días', rango: (hoy) => ({ desde: sumarDias(hoy, -29), hasta: hoy }) },
];
/* ATAJOS-FECHAS:FIN */

// Período rápido (Ayer, últimos 7 días…) usado por Overview y Control_Comunidades.
export function selAtajoHtml(desde, hasta){
  const hoy = hoyAR();
  const activo = ATAJOS_FECHAS.find(a => { const r = a.rango(hoy); return desde === r.desde && hasta === r.hasta; });
  const vacio = (desde || hasta) && !activo ? 'Personalizado' : 'Elegir…';
  return `<label>Período rápido<select id="selAtajo" aria-label="Período rápido"><option value="" ${activo ? '' : 'selected'}>${vacio}</option>` +
    ATAJOS_FECHAS.map(a => `<option value="${a.id}" ${activo && activo.id === a.id ? 'selected' : ''}>${a.etiqueta}</option>`).join('') + '</select></label>';
}
// Los controles de comunidad y período que comparten Overview y Control_Comunidades (mismos ids, nunca están los dos en pantalla).
export function wireFiltrosPeriodo(recargar){
  const sel = document.getElementById('selFiltroComunidad');
  if (sel) sel.onchange = () => { state.filtroComunidad = sel.value || null; recargar({ soloFiltro: true }); };
  const desde = document.getElementById('inpFechaDesde');
  const hasta = document.getElementById('inpFechaHasta');
  if (desde) desde.onchange = () => { state.fechaDesde = desde.value || null; recargar({ soloFiltro: true }); };
  if (hasta) hasta.onchange = () => { state.fechaHasta = hasta.value || null; recargar({ soloFiltro: true }); };
  const selAtajo = document.getElementById('selAtajo');
  if (selAtajo) selAtajo.onchange = () => {
    const a = ATAJOS_FECHAS.find(x => x.id === selAtajo.value);
    if (!a) { recargar({ soloFiltro: true }); return; }   // volvió a "Elegir…": se vuelve a mostrar el período que sigue vigente
    const r = a.rango(hoyAR());
    state.fechaDesde = r.desde; state.fechaHasta = r.hasta;
    recargar({ soloFiltro: true });
  };
  const limpiar = document.getElementById('btnFechasLimpiar');
  if (limpiar) limpiar.onclick = () => { state.fechaDesde = null; state.fechaHasta = null; recargar({ soloFiltro: true }); };
}
export function renderFiltrosPeriodo(comunidades, filtroComunidad, desde, hasta){
  const opc = '<option value="">Todas las comunidades</option>' + comunidades.map(c => `<option value="${c.id}" ${filtroComunidad === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
  const sinFiltro = !desde && !hasta;
  return `<div class="filters">
      <label>Comunidad<select id="selFiltroComunidad">${opc}</select></label>
      <label>Desde<input type="date" id="inpFechaDesde" value="${esc(desde)}"></label>
      <label>Hasta<input type="date" id="inpFechaHasta" value="${esc(hasta)}"></label>
      ${selAtajoHtml(desde, hasta)}
      <button class="btn ${sinFiltro ? 'on' : ''}" id="btnFechasLimpiar" type="button" aria-pressed="${sinFiltro ? 'true' : 'false'}">Todo el histórico</button>
    </div>
    <div class="sub" style="margin:0 0 10px">El período y la comunidad valen también para Control_Comunidades. Las fechas son de Argentina.${(desde || hasta) && (!hasta || hasta >= hoyAR()) ? ' <span style="color:var(--warn)">El período incluye hoy: las entradas del CRM están al día, pero la inversión y las conversaciones de Meta llegan a la mañana siguiente.</span>' : ''}</div>`;
}
