// Piezas de pantalla compartidas por varias pestañas. Módulo nativo (PR 6).
import { esc } from './formato.js';

export function kpiGrid(items){
  return '<div class="kpi-grid">' + items.map(([v,l,,info]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}${info ? ` <button type="button" class="info-btn" data-info="${esc(info)}" aria-label="Qué significa: ${esc(l)}">i</button>` : ''}</div></div>`).join('') + '</div>';
}
