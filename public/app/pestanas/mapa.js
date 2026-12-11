// Pestaña Mapa (Fase 5): los grupos del cliente dibujados sobre el mapa de CABA, una zona de color por grupo (cada grupo es un barrio).
// Al pasar el mouse por una zona se ve cuántos integrantes tiene el grupo, cuántos están también en otro grupo y su reparto por etapa.
// Lee mapa_grupos (db/069): solo cantidades, nunca nombres ni teléfonos. Solo rol Marketing. Módulo nativo: no importa main.js.
import { esc, fmtInt } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { ETAPAS } from './etapas.js';
import { BARRIOS_CABA, MAPA_ANCHO, MAPA_ALTO, FUENTE_MAPA } from '../datos/barrios-caba.js';

// Un color distinto por grupo (legibles sobre el gris del mapa, con el texto oscuro o claro que corresponda).
export const COLORES_MAPA = ['#5b9cf5', '#f59e0b', '#34d399', '#f472b6', '#a78bfa', '#f87171', '#22d3ee', '#a3e635'];

// null = no se pudo leer (por ejemplo, db/069 sin aplicar): la pantalla lo explica.
export async function loadMapa(){
  const { data, error } = await supabase.rpc('mapa_grupos', { p_cliente: state.clienteId, p_hoy: null });
  if (error) { console.warn('mapa_grupos:', error.message); return null; }
  return data && Array.isArray(data.grupos) ? data : { grupos: [] };
}
export const normBarrio = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// A qué barrio corresponde un grupo, por su nombre: igual, o uno contiene al otro («Devoto» → Villa Devoto). Solo si hay UN barrio posible.
export function barrioDeGrupo(nombre, barrios = BARRIOS_CABA){
  const g = normBarrio(nombre);
  if (!g) return null;
  const igual = barrios.filter(b => normBarrio(b.nombre) === g);
  if (igual.length === 1) return igual[0];
  const parecidos = barrios.filter(b => { const n = normBarrio(b.nombre); return n.includes(g) || g.includes(n); });
  return parecidos.length === 1 ? parecidos[0] : null;
}
// Cada grupo con su barrio (o null) y su color; dos grupos nunca comparten barrio (el segundo queda «sin ubicar»).
export function ubicarGrupos(grupos, barrios = BARRIOS_CABA){
  const usados = new Set();
  return (grupos || []).map((g, i) => {
    const b = barrioDeGrupo(g.nombre, barrios);
    const ok = b && !usados.has(b.nombre);
    if (ok) usados.add(b.nombre);
    return { ...g, barrio: ok ? b : null, color: COLORES_MAPA[i % COLORES_MAPA.length] };
  });
}
// Reparto por etapa en el orden de las etapas, solo las que tienen gente.
export const repartoEtapas = g => ETAPAS.map(([k, nombre]) => ({ k, nombre, n: Number((g.por_etapa || {})[k] || 0) })).filter(e => e.n > 0);

// El contenido del cartel de un grupo (se arma con texto escapado).
export function cartelGrupo(g){
  const reparto = repartoEtapas(g);
  return `<div style="font-weight:600; margin-bottom:4px"><span style="display:inline-block; width:10px; height:10px; border-radius:2px; background:${g.color}; margin-right:6px"></span>${esc(g.nombre)}${g.barrio ? ` <span class="sub" style="margin:0">· ${esc(g.barrio.nombre)}</span>` : ''}</div>
    <div><b>${fmtInt(g.miembros)}</b> integrante${g.miembros === 1 ? '' : 's'} en el grupo</div>
    <div>${fmtInt(g.en_otros)} también ${g.en_otros === 1 ? 'está' : 'están'} en otro grupo</div>
    ${reparto.length ? `<div style="margin-top:6px" class="sub">Por etapa</div><ul style="margin:2px 0 0 16px; padding:0">${reparto.map(e => `<li>${esc(e.nombre)}: <b>${fmtInt(e.n)}</b></li>`).join('')}</ul>` : ''}`;
}

export function renderMapa(r){
  const intro = `<div class="card"><h3>Mapa de grupos</h3>
    <div class="sub">Cada grupo del cliente es un barrio de la Ciudad: se pinta de un color en el mapa. <b>Pasá el mouse por una zona</b> (o tocala) para ver cuántos integrantes tiene el grupo, cuántos están también en otro grupo y cómo se reparten por etapa. Son solo cantidades, sin nombres ni teléfonos.</div>`;
  if (!r) return intro + `<div class="sub" style="margin-top:8px">No se pudo cargar (¿falta aplicar la migración db/069?). El resto del CRM no cambia.</div></div>`;
  const grupos = ubicarGrupos(r.grupos);
  if (!grupos.length) return intro + `<div class="sub" style="margin-top:8px">Todavía no hay listas de miembros cargadas para dibujar.</div></div>`;
  const porBarrio = new Map(grupos.filter(g => g.barrio).map(g => [g.barrio.nombre, g]));
  const sinUbicar = grupos.filter(g => !g.barrio);
  const zonas = BARRIOS_CABA.map(b => {
    const g = porBarrio.get(b.nombre);
    if (!g) return `<path d="${b.d}" fill="var(--panel-sunken, #2a2f3a)" stroke="var(--border, #3a4050)" stroke-width="1.2"><title>${esc(b.nombre)}</title></path>`;
    return `<path d="${b.d}" fill="${g.color}" fill-opacity=".85" stroke="var(--text, #fff)" stroke-width="2" tabindex="0" role="img" data-mapa-grupo="${esc(g.id)}" aria-label="${esc(g.nombre)}: ${g.miembros} integrantes" style="cursor:pointer"></path>`;
  }).join('');
  const rotulos = grupos.filter(g => g.barrio).map(g =>
    `<text x="${g.barrio.cx}" y="${g.barrio.cy}" text-anchor="middle" font-size="26" font-weight="700" fill="#0b0d12" stroke="#fff" stroke-width="5" paint-order="stroke" pointer-events="none">${esc(g.nombre)}</text>`).join('');
  const filas = grupos.map(g => `<tr data-mapa-fila="${esc(g.id)}"><td><span style="display:inline-block; width:10px; height:10px; border-radius:2px; background:${g.color}; margin-right:6px"></span><b>${esc(g.nombre)}</b>${g.barrio ? '' : ' <span class="sub" style="margin:0">(sin ubicar en el mapa)</span>'}</td>
    <td class="num">${fmtInt(g.miembros)}</td><td class="num">${fmtInt(g.en_otros)}</td>
    <td>${repartoEtapas(g).map(e => `${esc(e.nombre)} ${fmtInt(e.n)}`).join(' · ') || '—'}</td></tr>`).join('');
  return intro + `</div>
    <div class="card" style="position:relative"><div id="mapaGrupos" style="max-width:640px; margin:0 auto; position:relative">
      <svg viewBox="0 0 ${MAPA_ANCHO} ${MAPA_ALTO}" role="group" aria-label="Mapa de la Ciudad de Buenos Aires con los grupos del cliente" style="width:100%; height:auto; display:block">${zonas}${rotulos}</svg>
      <div id="mapaCartel" role="status" style="display:none; position:absolute; z-index:5; pointer-events:none; min-width:200px; max-width:260px; padding:10px 12px; border-radius:8px; background:var(--panel, #161a22); border:1px solid var(--border, #3a4050); box-shadow:0 6px 20px rgba(0,0,0,.35); font-size:13px"></div>
    </div>
    <div class="sub" style="margin:8px 0 0; text-align:center">${esc(FUENTE_MAPA)}</div></div>
    <div class="card"><h3>Los grupos en números</h3><div class="tbl-wrap"><table><thead><tr><th>Grupo</th><th class="num">Integrantes</th><th class="num">También en otro grupo</th><th>Por etapa</th></tr></thead><tbody>${filas}</tbody></table></div>
    ${sinUbicar.length ? `<div class="sub" style="margin-top:8px">Los grupos «sin ubicar» no tienen un barrio con el mismo nombre en la Ciudad (por ejemplo, un grupo que reúne varios barrios o uno de otra localidad): se cuentan en la tabla pero no se pintan.</div>` : ''}</div>`;
}

// Cartel al pasar el mouse (o enfocar con el teclado / tocar) por una zona pintada.
export function wireMapa(r){
  const caja = document.getElementById('mapaGrupos'), cartel = document.getElementById('mapaCartel');
  if (!caja || !cartel || !r) return;
  const grupos = new Map(ubicarGrupos(r.grupos).map(g => [g.id, g]));
  const ocultar = () => { cartel.style.display = 'none'; };
  const mostrar = (el, x, y) => {
    const g = grupos.get(el.dataset.mapaGrupo);
    if (!g) return;
    cartel.innerHTML = cartelGrupo(g);
    cartel.style.display = 'block';
    const c = caja.getBoundingClientRect(), w = cartel.offsetWidth, h = cartel.offsetHeight;
    let px = x - c.left + 14, py = y - c.top + 14;
    if (px + w > c.width) px = Math.max(0, x - c.left - w - 14);      // si no entra a la derecha, va a la izquierda del cursor
    if (py + h > c.height) py = Math.max(0, c.height - h);
    cartel.style.left = px + 'px'; cartel.style.top = py + 'px';
  };
  caja.querySelectorAll('[data-mapa-grupo]').forEach(el => {
    el.onmouseenter = e => mostrar(el, e.clientX, e.clientY);
    el.onmousemove = e => mostrar(el, e.clientX, e.clientY);
    el.onmouseleave = ocultar;
    el.onfocus = () => { const b = el.getBoundingClientRect(); mostrar(el, b.left + b.width / 2, b.top + b.height / 2); };
    el.onblur = ocultar;
    el.onclick = e => mostrar(el, e.clientX, e.clientY);              // en el celular: un toque abre el cartel
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') ocultar(); }, { once: true });
}
