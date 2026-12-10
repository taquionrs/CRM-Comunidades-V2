// Filtros de fecha y comunidad que comparten Base_Limpia, Data_Deduplicada y Data_Cruda (y la barra de Respuestas_Formularios usa los mismos ids). Módulo nativo (PR 8).
// wireFiltrosDatos recibe `recargar` (la función para volver a dibujar): los módulos nunca importan main.js.
import { esc, fmtInt } from '../util/formato.js';
import { state } from './estado.js';

export const hayFiltroDatos = (f) => !!(f && (f.desde || f.hasta || f.comunidad));
// Los datos de personas (Base_Limpia, Data_Deduplicada y Data_Cruda) comparten el mismo filtro de comunidad y fechas.
export const filtroDatos = () => state.datosFiltro || (state.datosFiltro = { comunidad: '', desde: '', hasta: '' });
export function renderFiltrosDatos(f, comunidades, nota = ''){
  const opc = '<option value="">Todas las comunidades</option>' + comunidades.map(c => `<option value="${c.id}" ${f.comunidad === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
  return `<div class="card"><h3>Filtros</h3>
    <div class="filters" style="margin:8px 0">
      <label>Comunidad<select id="fdCom">${opc}</select></label>
      <label>Desde<input type="date" id="fdDesde" value="${esc(f.desde)}"></label>
      <label>Hasta<input type="date" id="fdHasta" value="${esc(f.hasta)}"></label>
      <button class="btn ${hayFiltroDatos(f) ? '' : 'on'}" id="fdLimpiar" type="button">Todo el histórico</button>
    </div>
    <div class="sub" style="margin:0">Valen para Base_Limpia, Data_Deduplicada y Data_Cruda. Las fechas son de Argentina y el día "hasta" está incluido.${nota ? ' ' + nota : ''}</div>
  </div>`;
}
export function wireFiltrosDatos(recargar, alCambiar){
  const f = filtroDatos();
  const set = (id, campo) => { const el = document.getElementById(id); if (el) el.onchange = () => { f[campo] = el.value || ''; if (alCambiar) alCambiar(); recargar(); }; };
  set('fdCom', 'comunidad'); set('fdDesde', 'desde'); set('fdHasta', 'hasta');
  const limpiar = document.getElementById('fdLimpiar');
  if (limpiar) limpiar.onclick = () => { f.comunidad = ''; f.desde = ''; f.hasta = ''; if (alCambiar) alCambiar(); recargar(); };
}
// Aviso cuando una lista tiene más filas que las que entrega la API por pedido.
export const avisoRecorte = (mostradas, total) => total > mostradas
  ? `<div class="sub" style="color:var(--warn)">Se muestran ${fmtInt(mostradas)} de ${fmtInt(total)}: la lista está recortada. Acotá el período o la comunidad para ver el resto.</div>` : '';
