// Pestaña Biblioteca: los documentos de documentación del CRM (PDF), ordenados por categoría, con la versión vigente a la vista y las anteriores plegadas.
// Los archivos no son públicos: se piden a /api/biblioteca con la sesión del CRM y se abren en otra pestaña. Módulo nativo: no importa main.js.
import { esc } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { CATEGORIAS, seriesDe } from '../nucleo/biblioteca.js';

export const fechaDoc = (f) => { const [a, m, d] = String(f).split('-'); return `${d}/${m}/${a}`; };   // AAAA-MM-DD → DD/MM/AAAA, sin pasar por zonas horarias
export const textoDeBusqueda = (d) => `${d.titulo} ${d.descripcion} ${d.version}`.toLowerCase();

function filaBiblioteca(d, anterior){
  return `<li class="bib-doc${anterior ? ' bib-anterior' : ''}" data-bib-texto="${esc(textoDeBusqueda(d))}">
    <div class="bib-info"><b>${esc(d.titulo)}</b> <span class="pill">${esc(d.version)}</span>${anterior ? '' : ' <span class="pill pill-ok">Vigente</span>'}
      <div class="sub">${esc(d.descripcion)} · ${fechaDoc(d.fecha)}</div></div>
    <button class="btn btn-mini" type="button" data-bib-abrir="${esc(d.id)}">Abrir PDF</button>
  </li>`;
}
export function renderBiblioteca(){
  const bloques = CATEGORIAS.map(c => {
    const series = seriesDe(c.key);
    if (!series.length) return '';
    const items = series.map(s => `${filaBiblioteca(s.vigente, false)}${s.anteriores.length
      ? `<li class="bib-previas"><details><summary>Versiones anteriores (${s.anteriores.length})</summary><ul class="bib-lista">${s.anteriores.map(a => filaBiblioteca(a, true)).join('')}</ul></details></li>` : ''}`).join('');
    return `<div class="card bib-cat"><h3>${esc(c.titulo)}</h3><div class="sub">${esc(c.detalle)}</div><ul class="bib-lista">${items}</ul></div>`;
  }).join('');
  return `<div class="card"><input id="bibBuscar" type="search" placeholder="Buscar un documento…" aria-label="Buscar un documento" style="width:100%">
    <div class="sub" id="bibAviso" role="status" style="margin:8px 0 0"></div></div>${bloques}<div class="card" id="bibVacio" hidden><div class="sub">No hay documentos que coincidan con la búsqueda.</div></div>`;
}
const avisoBiblioteca = (t, malo) => { const e = document.getElementById('bibAviso'); if (e) { e.textContent = t || ''; e.style.color = malo ? 'var(--danger)' : ''; } };
async function abrirDocumento(id){
  const ventana = window.open('', '_blank');   // se abre ya (con el clic) para que el navegador no la bloquee
  try {
    const { data } = await supabase.auth.getSession();
    const token = data && data.session && data.session.access_token;
    if (!token) throw new Error('Tu sesión venció. Volvé a entrar.');
    avisoBiblioteca('Abriendo el documento…');
    const r = await fetch(`/api/biblioteca?id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch (_) {} throw new Error(m || `No se pudo abrir (${r.status})`); }
    const url = URL.createObjectURL(await r.blob());
    if (ventana) ventana.location.href = url;
    else { const a = document.createElement('a'); a.href = url; a.download = `${id}.pdf`; a.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
    avisoBiblioteca('');
  } catch (err) {
    if (ventana) ventana.close();
    avisoBiblioteca(err.message, true);
  }
}
export function wireBiblioteca(){
  document.querySelectorAll('[data-bib-abrir]').forEach(b => b.onclick = () => abrirDocumento(b.dataset.bibAbrir));
  const buscar = document.getElementById('bibBuscar');
  if (buscar) buscar.oninput = () => {
    const q = buscar.value.trim().toLowerCase();
    document.querySelectorAll('.bib-cat').forEach(cat => {
      let visibles = 0;
      cat.querySelectorAll('li.bib-doc').forEach(li => {
        const ok = !q || li.dataset.bibTexto.includes(q);
        li.hidden = !ok;
        if (ok && !li.classList.contains('bib-anterior')) visibles++;
        if (ok && li.classList.contains('bib-anterior') && q) { const d = li.closest('details'); if (d) d.open = true; visibles++; }
      });
      cat.querySelectorAll('li.bib-previas').forEach(p => { p.hidden = !!q && ![...p.querySelectorAll('li.bib-doc')].some(l => !l.hidden); });
      cat.hidden = visibles === 0;
    });
    document.getElementById('bibVacio').hidden = [...document.querySelectorAll('.bib-cat')].some(c => !c.hidden);
  };
}
