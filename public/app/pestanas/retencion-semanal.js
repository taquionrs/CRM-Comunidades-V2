// Vista general: "Retención semanal, por comunidad" (db/094). De quienes estaban un lunes, cuántos siguen el siguiente.
// Semáforo sobre las bajas de la semana (confirmado el 31/12/2026): verde hasta 3 %, amarillo de 3 a 6 %,
// rojo más de 6 % y al menos 3 personas. Con más de 6 % pero menos de 3 personas queda en amarillo.
import { esc } from '../util/formato.js';

export const SEMANAS_PROMEDIO = 4;

export function semaforoRetencion(base, siguen){
  if (!base) return null;
  const bajas = base - siguen;
  const pct = (bajas * 100) / base;
  if (pct <= 3) return 'verde';
  return pct > 6 && bajas >= 3 ? 'rojo' : 'amarillo';
}

const porciento = (siguen, base) => `${(Math.round((siguen * 1000) / base) / 10).toLocaleString('es-AR')} %`;
const dm = (iso) => { const [, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}`; };
const COLOR = { verde: 'var(--ok, #4ADE80)', amarillo: 'var(--warn)', rojo: 'var(--danger)' };
const NOMBRE = { verde: 'Verde: hasta 3 % de bajas', amarillo: 'Amarillo: atención', rojo: 'Rojo: más de 6 % de bajas y 3 personas o más' };

// Promedio de las últimas 4 semanas cerradas: personas que siguieron ÷ personas que estaban. null si todavía no hay 4.
export function promedioUltimas(celdas){
  const cerradas = celdas.filter((c) => c && c.estado === 'cerrada' && c.base > 0).slice(-SEMANAS_PROMEDIO);
  if (cerradas.length < SEMANAS_PROMEDIO) return null;
  return { base: cerradas.reduce((t, c) => t + c.base, 0), siguen: cerradas.reduce((t, c) => t + c.siguen, 0) };
}

// filas: [{ comunidad_id, nombre, semana_inicio, base, siguen, estado }] → { semanas, comunidades:[{ nombre, celdas, promedio }], totales, promedioTotal }
export function armarRetencion(filas){
  const lista = Array.isArray(filas) ? filas : [];
  const semanas = [...new Set(lista.map((f) => String(f.semana_inicio).slice(0, 10)))].sort();
  const porCom = new Map();
  for (const f of lista) {
    const k = f.comunidad_id ?? f.nombre;
    if (!porCom.has(k)) porCom.set(k, { nombre: f.nombre, porSemana: new Map() });
    porCom.get(k).porSemana.set(String(f.semana_inicio).slice(0, 10), { base: Number(f.base) || 0, siguen: Number(f.siguen) || 0, estado: f.estado });
  }
  const comunidades = [...porCom.values()]
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))
    .map((c) => { const celdas = semanas.map((s) => c.porSemana.get(s) || null); return { nombre: c.nombre, celdas, promedio: promedioUltimas(celdas) }; });
  // El total de una semana solo se calcula si ninguna comunidad que ya contaba está incompleta.
  const totales = semanas.map((_, i) => {
    const hay = comunidades.map((c) => c.celdas[i]).filter(Boolean);
    const estado = hay.some((c) => c.estado === 'incompleta') ? 'incompleta' : hay.some((c) => c.estado === 'parcial') ? 'parcial' : 'cerrada';
    return { base: hay.reduce((t, c) => t + c.base, 0), siguen: hay.reduce((t, c) => t + c.siguen, 0), estado };
  });
  return { semanas, comunidades, totales, promedioTotal: promedioUltimas(totales) };
}

function celda(c){
  if (!c || !c.base) return '<td class="mono"><span class="na">—</span></td>';
  if (c.estado === 'incompleta') return '<td><span class="na" title="Faltó el conteo de alguno de los dos lunes">Incompleta</span></td>';
  const s = c.estado === 'cerrada' ? semaforoRetencion(c.base, c.siguen) : null;
  const punto = s ? `<span style="color:${COLOR[s]}" title="${NOMBRE[s]}" aria-label="${s}">●</span> ` : '';
  return `<td class="mono">${punto}${porciento(c.siguen, c.base)} <span class="sub">${c.siguen} de ${c.base}</span></td>`;
}

export function renderRetencionSemanal(filas){
  const t = armarRetencion(filas);
  if (!t.semanas.length) return '';
  const conPromedio = t.comunidades.some((c) => c.promedio);
  const prom = (p) => conPromedio ? (p ? `<td class="mono">${porciento(p.siguen, p.base)}</td>` : '<td><span class="na">—</span></td>') : '';
  const cab = t.semanas.map((s, i) => `<th>${esc(dm(s))}${t.totales[i].estado === 'parcial' ? ' <span class="sub">(en curso)</span>' : ''}</th>`).join('');
  const cuerpo = t.comunidades.map((c) => `<tr><td>${esc(c.nombre)}</td>${c.celdas.map(celda).join('')}${prom(c.promedio)}</tr>`).join('') +
    (t.comunidades.length > 1 ? `<tr class="totales"><td>Total</td>${t.totales.map(celda).join('')}${prom(t.promedioTotal)}</tr>` : '');
  return `<div class="card" id="retencionSemanal"><h3>Retención semanal, por comunidad</h3>` +
    `<div class="sub">De las personas que estaban en el grupo un lunes (columna), cuántas seguían el lunes siguiente. Quien entra durante la semana cuenta desde la siguiente. ` +
    `Semáforo según las bajas de la semana: <b>verde</b> hasta 3 %, <b>amarillo</b> de 3 a 6 %, <b>rojo</b> más de 6 % y al menos 3 personas. ` +
    `La semana en curso no lleva color.${conPromedio ? '' : ' El promedio de 4 semanas aparece cuando haya 4 semanas completas.'}</div>` +
    `<div class="tbl-wrap"><table><thead><tr><th>Comunidad</th>${cab}${conPromedio ? '<th>Promedio 4 semanas</th>' : ''}</tr></thead><tbody>${cuerpo}</tbody></table></div></div>`;
}
