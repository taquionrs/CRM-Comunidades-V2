// Pestaña Vista general: la primera pantalla del CRM, pensada para el daily y el weekly (15 minutos). Reúne en una sola pantalla lo importante del
// cliente elegido: los números del período contra el período anterior, qué cambió, la comunidad, lo que falta completar y las notas de la reunión.
// Solo lee lo que ya existe (mismas filas que Overview y Control_Comunidades); no agrega consultas nuevas. Módulo nativo: no importa main.js.
import { esc, fmtInt, fmtMoney, fmtPct } from '../util/formato.js';
import { renderAcciones } from './acciones.js';
import { renderFiltrosPeriodo } from '../nucleo/periodo.js';
import { kpisDesdeComunidades } from './overview.js';
import { esMarketingDe } from '../nucleo/roles.js';
import { state } from '../nucleo/estado.js';

const DIA_MS = 86400000;
const aIso = (ms) => new Date(ms).toISOString().slice(0, 10);

// Período anterior de igual largo, pegado al elegido (por ejemplo 15–30 → 1–14). null si falta una de las dos fechas.
export function periodoAnterior(desde, hasta){
  if (!desde || !hasta) return null;
  const d = Date.parse(desde.slice(0, 10) + 'T00:00:00Z'), h = Date.parse(hasta.slice(0, 10) + 'T00:00:00Z');
  if (!(h >= d)) return null;
  const dias = Math.round((h - d) / DIA_MS) + 1;
  return { desde: aIso(d - dias * DIA_MS), hasta: aIso(d - DIA_MS), dias };
}

// Cambio de un número contra el anterior. `mejorSiBaja`: en costos, bajar es bueno. null si no se puede comparar.
export function cambioContra(actual, anterior, mejorSiBaja = false){
  if (actual == null || anterior == null || !(Number(anterior) > 0)) return null;
  const pct = Math.round(((Number(actual) - Number(anterior)) / Number(anterior)) * 100);
  const bueno = pct === 0 ? null : (pct < 0) === mejorSiBaja;
  return { pct, signo: pct > 0 ? '▲' : pct < 0 ? '▼' : '=', bueno };
}

// Frases de "qué cambió", ordenadas por tamaño del cambio; solo las que se movieron 10 % o más.
export function queCambio(actual, previo, conPlata){
  const filas = [
    ['Entradas únicas al flow', 'clics_unicos_totales', false, fmtInt],
    ['Conversaciones de Meta', 'conversaciones_totales', false, fmtInt],
    ...(conPlata ? [['Inversión en Meta', 'inversion_total', false, fmtMoney], ['Costo por mensaje iniciado', 'cpl_global', true, fmtMoney], ['Costo por miembro (CPME)', 'cpme_global', true, fmtMoney]] : []),
  ];
  const sal = [];
  for (const [txt, campo, mejorSiBaja, f] of filas) {
    const c = cambioContra(actual[campo], previo && previo[campo], mejorSiBaja);
    if (c && Math.abs(c.pct) >= 10) sal.push({ texto: txt, pct: c.pct, signo: c.signo, bueno: c.bueno, desde: f(previo[campo]), hasta: f(actual[campo]) });
  }
  return sal.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

const CLAVE_NOTAS = (cliente) => 'crm_v2_vista_general_notas:' + (cliente || '');
export function leerNotas(cliente, almacen = almacenPorDefecto()){ try { return (almacen && almacen.getItem(CLAVE_NOTAS(cliente))) || ''; } catch (_) { return ''; } }
export function guardarNotas(cliente, texto, almacen = almacenPorDefecto()){ try { almacen.setItem(CLAVE_NOTAS(cliente), String(texto || '')); return true; } catch (_) { return false; } }
function almacenPorDefecto(){ try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { return null; } }

const flecha = (c) => c ? `<span style="color:${c.bueno == null ? 'var(--text-muted)' : c.bueno ? 'var(--ok)' : 'var(--danger)'}">${c.signo} ${c.pct > 0 ? '+' : ''}${c.pct} %</span> <span style="color:var(--text-muted)">vs. anterior</span>` : '<span style="color:var(--text-muted)">sin período anterior para comparar</span>';
const tarjetaVg = (valor, etiqueta, c) => `<div class="kpi"><div class="v">${valor}</div><div class="l">${etiqueta}</div><div class="sub" style="margin:4px 0 0">${flecha(c)}</div></div>`;

// datos: { actual, previo, comunidades (filas del período), entradasFlow, acciones, periodoPrev }
export function renderVistaGeneral(datos, filtros = {}){
  const marketing = esMarketingDe(state.acceso);
  const a = datos.actual || {}, p = datos.previo || null;
  const filtro = renderFiltrosPeriodo(filtros.todas || [], filtros.comunidad || '', filtros.desde || '', filtros.hasta || '', filtros.aviso || '');
  const cliente = (state.clientes || []).find(c => c.id === state.clienteId);
  const nombre = cliente ? cliente.nombre : 'El cliente';
  const tarjetas = [
    ...(marketing ? [tarjetaVg(fmtMoney(a.inversion_total), 'Inversión en Meta', cambioContra(a.inversion_total, p && p.inversion_total))] : []),
    tarjetaVg(fmtInt(a.conversaciones_totales), 'Conversaciones de Meta', cambioContra(a.conversaciones_totales, p && p.conversaciones_totales)),
    ...(marketing ? [tarjetaVg(fmtMoney(a.cpl_global), 'Costo por mensaje iniciado', cambioContra(a.cpl_global, p && p.cpl_global, true))] : []),
    tarjetaVg(fmtInt(a.clics_unicos_totales), 'Entradas únicas al flow', cambioContra(a.clics_unicos_totales, p && p.clics_unicos_totales)),
    tarjetaVg(fmtInt(a.miembros_efectivos_totales), 'Miembros efectivos', null),
    tarjetaVg(fmtPct(a.tasa_fuga_global_pct), 'Tasa de fuga', null),
  ].join('');
  const cambios = queCambio(a, p, marketing);
  const ef = datos.entradasFlow;
  const lista = cambios.length
    ? cambios.map(c => `<li><b>${esc(c.signo)} ${esc(c.texto)} ${c.pct > 0 ? '+' : ''}${c.pct} %</b> <span style="color:var(--text-muted)">(de ${esc(c.desde)} a ${esc(c.hasta)})</span></li>`).join('')
    : `<li style="color:var(--text-muted)">${p ? 'Nada se movió 10 % o más contra el período anterior.' : 'Elegí un período con fecha de inicio y de fin para ver qué cambió contra el anterior.'}</li>`;
  const filasCom = (datos.comunidades || []).map(c => `<tr><td>${esc(c.nombre)}</td><td class="mono">${fmtInt(c.clics_unicos)}</td><td class="mono">${fmtInt(c.miembros_finales)}</td><td class="mono">${c.bajas_estimadas == null ? '<span class="na">No calculable</span>' : fmtInt(c.bajas_estimadas)}</td></tr>`).join('')
    || '<tr class="empty-row"><td colspan="4">Sin comunidades cargadas todavía.</td></tr>';
  return filtro + `
    <div class="card"><h3>Lo importante de ${esc(nombre)}</h3>
      <div class="sub">${p ? `Período elegido contra el anterior de igual largo (${esc(p.desde)} al ${esc(p.hasta)}).` : 'Sin período anterior para comparar.'} Los anuncios (Hook y Hold) llegan en la próxima entrega.</div>
      <div class="kpi-grid">${tarjetas}</div>
      ${ef ? `<div class="sub">Entradas totales al flow (con y sin comunidad): <b>${fmtInt(ef.total)}</b> · sin elegir comunidad: <b>${fmtInt(ef.sin_clasificar)}</b> · tasa de clasificación: <b>${fmtPct(ef.tasa_clasificacion_pct)}</b></div>` : ''}
    </div>
    <div class="card"><h3>Qué cambió contra el período anterior</h3><ul style="margin:6px 0 0; padding-left:20px; display:flex; flex-direction:column; gap:6px">${lista}</ul></div>
    ${marketing ? renderAcciones(datos.acciones) : ''}
    <div class="card"><h3>Comunidad</h3>
      <div class="table-wrap"><table><thead><tr><th>Comunidad</th><th>Entradas al flow</th><th>Miembros</th><th>Bajas</th></tr></thead><tbody>${filasCom}</tbody></table></div>
    </div>
    <div class="card"><h3>Decisiones de la reunión</h3>
      <div class="sub">Notas rápidas de ${esc(nombre)}. Se guardan en este navegador, sin mandar nada al servidor.</div>
      <textarea id="vgNotas" rows="4" style="width:100%; margin-top:8px" aria-label="Decisiones de la reunión">${esc(leerNotas(state.clienteId))}</textarea>
      <div class="sub" id="vgNotasEstado" role="status"></div>
    </div>`;
}

// Guarda las notas al escribir (con una pausa corta, para no escribir en cada tecla).
export function wireVistaGeneral(){
  const t = document.getElementById('vgNotas'), e = document.getElementById('vgNotasEstado');
  if (!t) return;
  let espera = null;
  t.addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(() => { const ok = guardarNotas(state.clienteId, t.value); if (e) e.textContent = ok ? 'Guardado.' : 'No se pudo guardar en este navegador.'; }, 400);
  });
}
