// Overview: tabla chica "Miembros nuevos por semana, por comunidad". Cada número lleva al lado un + o un − según se compare con la semana
// anterior (+ entraron más, − entraron menos, = igual). Módulo nativo (sin importar main.js). Los datos vienen de la consulta
// miembros_nuevos_por_semana (db/057): una fila por comunidad y semana, solo conteos.
import { esc, fmtInt } from '../util/formato.js';

export const SEMANAS_MOSTRADAS = 5;   // la consulta trae una más para poder comparar la primera que se muestra

const dm = (iso) => { const [, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}`; };

export function signoVs(n, anterior){
  if (anterior == null) return '';
  return n > anterior ? '+' : n < anterior ? '−' : '=';
}

// filas: [{ comunidad_id, nombre, semana_inicio: 'AAAA-MM-DD', nuevos }] → { semanas:[iso], comunidades:[{ nombre, celdas:[{ n, signo }] }], totales:[{ n, signo }] }
export function armarMiembrosSemanales(filas, mostradas = SEMANAS_MOSTRADAS){
  const lista = Array.isArray(filas) ? filas : [];
  const todas = [...new Set(lista.map((f) => String(f.semana_inicio).slice(0, 10)))].sort();
  if (!todas.length) return { semanas: [], comunidades: [], totales: [] };
  const semanas = todas.slice(-mostradas);
  const previa = todas.length > semanas.length ? todas[todas.length - semanas.length - 1] : null;
  const orden = previa ? [previa, ...semanas] : semanas;
  const porCom = new Map();
  for (const f of lista) {
    const k = f.comunidad_id ?? f.nombre;
    if (!porCom.has(k)) porCom.set(k, { nombre: f.nombre, porSemana: new Map() });
    porCom.get(k).porSemana.set(String(f.semana_inicio).slice(0, 10), Number(f.nuevos) || 0);
  }
  const celdasDe = (valorDe) => semanas.map((s) => {
    const i = orden.indexOf(s);
    const n = valorDe(s);
    return { n, signo: i > 0 ? signoVs(n, valorDe(orden[i - 1])) : '' };
  });
  const comunidades = [...porCom.values()]
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))
    .map((c) => ({ nombre: c.nombre, celdas: celdasDe((s) => c.porSemana.get(s) || 0) }));
  const totales = celdasDe((s) => [...porCom.values()].reduce((t, c) => t + (c.porSemana.get(s) || 0), 0));
  return { semanas, comunidades, totales };
}

const celda = ({ n, signo }) => {
  const color = signo === '+' ? 'var(--ok, #4ADE80)' : signo === '−' ? 'var(--danger)' : 'var(--text-3, #8A8FA3)';
  return `<td class="mono">${fmtInt(n)}${signo ? ` <span style="color:${color}; font-weight:700" title="${signo === '+' ? 'Más que la semana anterior' : signo === '−' ? 'Menos que la semana anterior' : 'Igual que la semana anterior'}">${signo}</span>` : ''}</td>`;
};

export function renderMiembrosSemanales(filas){
  const t = armarMiembrosSemanales(filas);
  if (!t.semanas.length) return '';
  const ult = t.semanas.length - 1;
  const cab = t.semanas.map((s, i) => `<th>${esc(dm(s))}${i === ult ? ' <span class="sub" title="La semana de hoy todavía no terminó">(en curso)</span>' : ''}</th>`).join('');
  const cuerpo = t.comunidades.length
    ? t.comunidades.map((c) => `<tr><td>${esc(c.nombre)}</td>${c.celdas.map(celda).join('')}</tr>`).join('') +
      `<tr class="totales"><td>Total</td>${t.totales.map(celda).join('')}</tr>`
    : `<tr class="empty-row"><td colspan="${t.semanas.length + 1}">Sin comunidades todavía.</td></tr>`;
  return `<div class="card" id="miembrosSemanales"><h3>Miembros nuevos por semana, por comunidad</h3>` +
    `<div class="sub">Personas que entraron al grupo cada semana (columna = lunes de esa semana), según la fecha de ingreso de la lista de miembros. ` +
    `El signo compara con la semana anterior: <b>+</b> entraron más, <b>−</b> entraron menos, <b>=</b> igual. La última semana todavía no terminó.</div>` +
    `<div class="tbl-wrap"><table><thead><tr><th>Comunidad</th>${cab}</tr></thead><tbody>${cuerpo}</tbody></table></div></div>`;
}
