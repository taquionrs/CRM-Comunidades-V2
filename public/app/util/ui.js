// Piezas de pantalla compartidas por varias pestañas. Módulo nativo (PR 6).
import { esc, fmtInt } from './formato.js';

export function kpiGrid(items){
  return '<div class="kpi-grid">' + items.map(([v,l,,info]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}${info ? ` <button type="button" class="info-btn" data-info="${esc(info)}" aria-label="Qué significa: ${esc(l)}">i</button>` : ''}</div></div>`).join('') + '</div>';
}

// Si una lista llega justo al límite de filas que se piden, puede haber más que no se ven: se avisa en pantalla.
export const avisoLimite = (n, limite, que) => n >= limite
  ? `<div class="sub" style="color:var(--warn)">⚠ ${esc(que)}: llegó al límite de ${fmtInt(limite)} filas, así que puede haber más que no se ven. Acotá el período o la comunidad.</div>` : '';
