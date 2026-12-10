// Pestaña Data_Deduplicada: el primer evento de cada teléfono (qué comunidad ganó la atribución). Módulo nativo (PR 8).
import { esc, fmtFecha } from '../util/formato.js';
import { canalPill } from '../util/canal.js';
import { filtroDatos, hayFiltroDatos, renderFiltrosDatos, avisoRecorte } from '../nucleo/filtros-datos.js';

export function renderDedup(eventos, comunidadesById, total = null, f = filtroDatos(), comunidades = []){
  const rows = eventos.length
    ? eventos.map(e => `<tr>
        <td class="mono">${canalPill(e.telefono_id)} ${esc(e.telefono_id)}</td>
        <td>${esc(comunidadesById.get(e.comunidad_atribuida_id) || '—')}</td>
        <td class="mono">${fmtFecha(e.fecha_primer_contacto)}</td>
      </tr>`).join('')
    : `<tr class="empty-row"><td colspan="3">${hayFiltroDatos(f) ? 'Sin eventos en el período o la comunidad elegidos.' : 'Sin eventos todavía.'}</td></tr>`;
  return renderFiltrosDatos(f, comunidades) + `<div class="card"><h3>Primer evento por teléfono</h3>
    <div class="sub">Vista técnica/auditable — permite verificar qué comunidad "ganó" la atribución cuando un usuario intentó unirse a varias. Con filtros, se ven los contactos cuyo <b>primer</b> evento cae en el período y la comunidad elegidos.</div>
    ${avisoRecorte(eventos.length, total ?? eventos.length)}
    <div class="tbl-wrap"><table><thead><tr><th>Contacto (ID)</th><th>Comunidad atribuida</th><th>Fecha de primer contacto</th></tr></thead><tbody>${rows}</tbody></table></div>
  </div>`;
}
