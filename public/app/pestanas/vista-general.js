// Pestaña Vista general: la primera pantalla del CRM, pensada para el daily y el weekly (15 minutos). Reúne en una sola pantalla lo importante del
// cliente elegido: los números del período contra el período anterior, qué cambió, la comunidad, lo que falta completar y las notas de la reunión.
// Solo lee lo que ya existe (mismas filas que Overview y Control_Comunidades); no agrega consultas nuevas. Módulo nativo: no importa main.js.
import { esc, fmtInt, fmtMoney, fmtPct } from '../util/formato.js';
import { renderAcciones } from './acciones.js';
import { renderRetencionSemanal } from './retencion-semanal.js';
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
export function queCambio(actual, previo, conPlata, conFlow = true){
  const filas = [
    
    ...(conFlow ? [['Entradas únicas al flow', 'clics_unicos_totales', false, fmtInt]] : []),
    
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

// Hook y Hold de un anuncio a partir de las sumas por anuncio. null = no hay dato (no es 0).
export function hookHold(f){
  const imp = Number(f.imp_con_video) || 0, v3 = f.reproducciones_3s == null ? null : Number(f.reproducciones_3s), tp = f.thruplays == null ? null : Number(f.thruplays);
  return { hook: v3 != null && imp > 0 ? v3 / imp * 100 : null, hold: tp != null && v3 > 0 ? tp / v3 * 100 : null };
}
// Criterios de «a revisar»: Hook bajo = menos de 30 %, Hold bajo = menos de 15 %. Son una pauta de trabajo, no una regla de Meta.
export const UMBRAL_HOOK = 30, UMBRAL_HOLD = 15;
export function diagnosticoAnuncio(f){
  const { hook, hold } = hookHold(f);
  if (hook == null) return { texto: 'Sin video', tipo: 'nd' };
  const falla = [hook < UMBRAL_HOOK ? 'Hook bajo' : '', hold != null && hold < UMBRAL_HOLD ? 'Hold bajo' : ''].filter(Boolean);
  return falla.length ? { texto: 'A revisar: ' + falla.join(' y '), tipo: 'rev' } : { texto: 'Funciona', tipo: 'ok' };
}
// Semáforo de un cliente: rojo si hay acciones de prioridad 1, amarillo si de prioridad 2, si no verde.
export function colorSemaforo(s){ return s.rojas > 0 ? 'rojo' : s.amarillas > 0 ? 'amarillo' : 'verde'; }

function bloqueSemaforo(sem){
  if (!sem) return '';
  const col = { rojo: 'var(--danger)', amarillo: 'var(--warn)', verde: 'var(--ok)' };
  const txt = { rojo: 'Rojo', amarillo: 'Amarillo', verde: 'Verde' };
  const tarj = sem.map(s => { const c = colorSemaforo(s); return `<div class="kpi" style="border-left:4px solid ${col[c]}"><div class="v" style="font-size:16px">${esc(s.nombre)}</div><div class="l"><b style="color:${col[c]}">${txt[c]}</b> · ${s.rojas} urgentes, ${s.amarillas} importantes</div><div class="sub" style="margin:4px 0 0">${esc(s.principal || 'Sin acciones pendientes')}</div></div>`; }).join('');
  return `<div class="card"><h3>Semáforo por cliente</h3><div class="sub">Sale de «Para completar»: rojo = hay algo urgente (prioridad 1), amarillo = algo importante (prioridad 2). Fuente: acciones pendientes del CRM.</div><div class="kpi-grid">${tarj}</div></div>`;
}
function bloqueAnuncios(video){
  if (video == null) return '';
  if (!video.length) return `<div class="card"><h3>Anuncios</h3><div class="sub">Todavía no hay anuncios con datos de este cliente en el período. Si es un cliente nuevo, falta traer el histórico de Meta (ver «Clientes y campañas de Meta» en la documentación).</div></div>`;
  const filas = video.map(f => {
    
    const { hook, hold } = hookHold(f), d = diagnosticoAnuncio(f);
    
    const color = d.tipo === 'ok' ? 'var(--ok)' : d.tipo === 'rev' ? 'var(--warn)' : 'var(--text-muted)';
    
    return `<tr><td title="${esc(f.ad_nombre)}">${esc(String(f.ad_nombre || f.ad_id).slice(0, 60))}</td><td>${esc(f.comunidad)}</td><td class="mono">${fmtMoney(f.inversion)}</td><td class="mono">${fmtInt(f.impresiones)}</td><td class="mono">${fmtPct(hook)}</td><td class="mono">${fmtPct(hold)}</td><td class="mono">${f.seguidores_ig == null ? '—' : fmtInt(f.seguidores_ig)}</td><td class="mono">${f.seguidores_ig > 0 ? fmtMoney(f.inversion / f.seguidores_ig) : '—'}</td><td style="color:${color}"><b>${esc(d.texto)}</b></td></tr>`;
  }).join('');
  return `<div class="card"><h3>Anuncios: Hook y Hold</h3>
    
    <div class="sub">Fuente: Meta (por Windsor), por anuncio. Hook = reproducciones de 3 s ÷ impresiones. Hold = ThruPlays ÷ reproducciones de 3 s. «A revisar» = Hook menor a ${UMBRAL_HOOK} % o Hold menor a ${UMBRAL_HOLD} % (pauta de trabajo). «—» = Meta no informó el dato.</div>
    
    <div class="table-wrap"><table><thead><tr><th>Anuncio</th><th>Comunidad</th><th>Inversión</th><th>Impresiones</th><th>Hook</th><th>Hold</th><th>Seguidores IG</th><th>Costo por seguidor</th><th>Diagnóstico</th></tr></thead><tbody>${filas}</tbody></table></div></div>`;
}

// ¿El cliente usa ManyChat? Si su embudo no tiene el paso «entradas al flow», esa tarjeta no aplica. Sin embudo cargado se muestra como siempre.
export const usaManychat = (embudo) => !Array.isArray(embudo) || !embudo.length || embudo.some(p => p.fuente === 'manychat_entradas');

function bloqueEmbudo(embudo){
  if (embudo == null) return '';
  if (!embudo.length) return `<div class="card"><h3>Embudo</h3><div class="sub">Este cliente todavía no tiene un embudo definido.</div></div>`;
  const pasos = embudo.map((p, i) => `<div class="kpi" title="${esc(p.nota || '')}"><div class="v">${p.valor == null ? '—' : fmtInt(p.valor)}</div><div class="l">${i + 1}. ${esc(p.etiqueta)}</div><div class="sub" style="margin:4px 0 0">Fuente: ${esc(p.origen || '')}</div></div>`).join('');
  return `<div class="card"><h3>Embudo del cliente</h3>
    <div class="sub">Cada cliente tiene su propio embudo y cada número dice de dónde sale. La landing solo ve el clic en «unirme» a WhatsApp: el <b>ingreso real al grupo</b> lo cuentan ManyChat y las cargas de listas de miembros. «—» = la fuente no tiene dato.</div>
    <div class="kpi-grid">${pasos}</div></div>`;
}

const CLAVE_NOTAS = (cliente) => 'crm_v2_vista_general_notas:' + (cliente || '');
export function leerNotas(cliente, almacen = almacenPorDefecto()){ try { return (almacen && almacen.getItem(CLAVE_NOTAS(cliente))) || ''; } catch (_) { return ''; } }
export function guardarNotas(cliente, texto, almacen = almacenPorDefecto()){ try { almacen.setItem(CLAVE_NOTAS(cliente), String(texto || '')); return true; } catch (_) { return false; } }
function almacenPorDefecto(){ try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { return null; } }

const flecha = (c) => c ? `<span style="color:${c.bueno == null ? 'var(--text-muted)' : c.bueno ? 'var(--ok)' : 'var(--danger)'}">${c.signo} ${c.pct > 0 ? '+' : ''}${c.pct} %</span> <span style="color:var(--text-muted)">vs. anterior</span>` : '<span style="color:var(--text-muted)">sin período anterior para comparar</span>';
// TRG (retención del grupo) = 100 − tasa de fuga, sobre la misma base (definición del 30/12/2026). Sin fuga calculable, no hay TRG.
export const trgDeFuga = (fuga) => fuga == null ? null : Math.round((100 - fuga) * 100) / 100;
const tarjetaVg = (valor, etiqueta, c) => `<div class="kpi"><div class="v">${valor}</div><div class="l">${etiqueta}</div><div class="sub" style="margin:4px 0 0">${flecha(c)}</div></div>`;

// datos: { actual, previo, comunidades (filas del período), entradasFlow, acciones, periodoPrev }
export function renderVistaGeneral(datos, filtros = {}){
  const marketing = esMarketingDe(state.acceso);
  const a = datos.actual || {}, p = datos.previo || null;
  const filtro = renderFiltrosPeriodo(filtros.todas || [], filtros.comunidad || '', filtros.desde || '', filtros.hasta || '', filtros.aviso || '');
  const cliente = (state.clientes || []).find(c => c.id === state.clienteId);
  const nombre = cliente ? cliente.nombre : 'El cliente';
  const flow = usaManychat(datos.embudo);
  const tarjetas = [
    
    ...(marketing ? [tarjetaVg(fmtMoney(a.inversion_total), 'Inversión en Meta', cambioContra(a.inversion_total, p && p.inversion_total))] : []),
    
    tarjetaVg(fmtInt(a.conversaciones_totales), 'Conversaciones de Meta', cambioContra(a.conversaciones_totales, p && p.conversaciones_totales)),
    
    ...(marketing ? [tarjetaVg(fmtMoney(a.cpl_global), 'Costo por mensaje iniciado', cambioContra(a.cpl_global, p && p.cpl_global, true))] : []),
    
    ...(flow ? [tarjetaVg(fmtInt(a.clics_unicos_totales), 'Entradas únicas al flow', cambioContra(a.clics_unicos_totales, p && p.clics_unicos_totales))] : []),
    
    tarjetaVg(fmtInt(a.miembros_efectivos_totales), 'Miembros efectivos', null),
    
    tarjetaVg(fmtPct(trgDeFuga(a.tasa_fuga_global_pct)), 'TRG (retención del grupo)', null),
    
    tarjetaVg(fmtPct(a.tasa_fuga_global_pct), 'Tasa de fuga', null),
  ].join('');
  const cambios = queCambio(a, p, marketing, flow);
  const ef = flow ? datos.entradasFlow : null;
  const lista = cambios.length
    
    ? cambios.map(c => `<li><b>${esc(c.signo)} ${esc(c.texto)} ${c.pct > 0 ? '+' : ''}${c.pct} %</b> <span style="color:var(--text-muted)">(de ${esc(c.desde)} a ${esc(c.hasta)})</span></li>`).join('')
    
    : `<li style="color:var(--text-muted)">${p ? 'Nada se movió 10 % o más contra el período anterior.' : 'Elegí un período con fecha de inicio y de fin para ver qué cambió contra el anterior.'}</li>`;
  const filasCom = (datos.comunidades || []).map(c => `<tr><td>${esc(c.nombre)}</td><td class="mono">${fmtInt(c.clics_unicos)}</td><td class="mono">${fmtInt(c.miembros_finales)}</td><td class="mono">${c.bajas_estimadas == null ? '<span class="na">No calculable</span>' : fmtInt(c.bajas_estimadas)}</td><td class="mono">${c.tasa_fuga_pct == null ? '<span class="na">No calculable</span>' : fmtPct(trgDeFuga(c.tasa_fuga_pct))}</td></tr>`).join('')
    
    || '<tr class="empty-row"><td colspan="5">Sin comunidades cargadas todavía.</td></tr>';
  return filtro + bloqueSemaforo(datos.semaforo) + (marketing ? bloqueEmbudo(datos.embudo) : '') + `
    
    <div class="card"><h3>Lo importante de ${esc(nombre)}</h3>
    
      <div class="sub">${p ? `Período elegido contra el anterior de igual largo (${esc(p.desde)} al ${esc(p.hasta)}).` : 'Sin período anterior para comparar.'} Fuente de los números: filas por comunidad del CRM (Meta, ManyChat y cargas de miembros).</div>
    
      <div class="kpi-grid">${tarjetas}</div>
    
      ${ef ? `<div class="sub">Entradas totales al flow (con y sin comunidad): <b>${fmtInt(ef.total)}</b> · sin elegir comunidad: <b>${fmtInt(ef.sin_clasificar)}</b> · tasa de clasificación: <b>${fmtPct(ef.tasa_clasificacion_pct)}</b></div>` : ''}
    
    </div>
    
    <div class="card"><h3>Qué cambió contra el período anterior</h3><ul style="margin:6px 0 0; padding-left:20px; display:flex; flex-direction:column; gap:6px">${lista}</ul></div>
    
    ${marketing ? renderAcciones(datos.acciones) : ''}
    
    <div class="card"><h3>Comunidad</h3>
    
      <div class="table-wrap"><table><thead><tr><th>Comunidad</th><th>Entradas al flow</th><th>Miembros</th><th>Bajas</th><th>TRG</th></tr></thead><tbody>${filasCom}</tbody></table></div>
    
    </div>
    ${datos.retencion ? renderRetencionSemanal(datos.retencion) : ''}
    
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
