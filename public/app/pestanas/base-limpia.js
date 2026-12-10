// Pestaña Base_Limpia: usuarios nominados (primer contacto, comunidad atribuida) con búsqueda, paginación y "Sincronizar nombres". Módulo nativo (PR 8).
// wireBaseLimpia recibe `recargar` (volver a dibujar): nunca importa main.js.
import { esc, fmtInt, fmtFecha } from '../util/formato.js';
import { kpiGrid } from '../util/ui.js';
import { canalPill, notaNombre, thNombre } from '../util/canal.js';
import { filtroDatos, hayFiltroDatos, renderFiltrosDatos, wireFiltrosDatos, avisoRecorte } from '../nucleo/filtros-datos.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

export function renderBaseLimpia(usuarios, comunidades, filtro, total = null, f = filtroDatos()){
  const stockCards = kpiGrid(comunidades.map(c => [fmtInt(c.miembros_finales), esc(c.nombre) + ' — miembros reales']));

  let filtrados = usuarios;   // el período y la comunidad ya vienen filtrados desde la base (renderFiltrosDatos)
  if (filtro.busqueda) {
    const q = filtro.busqueda.toLowerCase();
    filtrados = filtrados.filter(u => (u.nombre||'').toLowerCase().includes(q) || (u.phone_id||'').includes(q));
  }

  const porPagina = 20;
  const pagina = filtro.pagina || 1;
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const pageRows = filtrados.slice((pagina-1)*porPagina, pagina*porPagina);

  const rows = pageRows.length
    ? pageRows.map(u => `<tr>
        <td class="mono">${canalPill(u.phone_id)} ${esc(u.phone_id)}</td>
        <td>${esc(u.nombre)}</td>
        <td>${esc(u.email)}</td>
        <td>${esc(u.comunidad_atribuida || '—')}</td>
        <td class="mono">${fmtFecha(u.fecha_primer_contacto)}</td>
        <td>${(u.etiquetas||[]).map(t=>`<span class="pill">${esc(t)}</span>`).join(' ') || '—'}</td>
        <td><span class="pill">${esc(u.estado)}</span></td>
      </tr>`).join('')
    : `<tr class="empty-row"><td colspan="7">${hayFiltroDatos(f) || filtro.busqueda ? 'Sin usuarios con los filtros elegidos.' : 'Sin usuarios todavía.'}</td></tr>`;

  return stockCards + renderFiltrosDatos(f, comunidades, 'Se filtra por la fecha del primer contacto y la comunidad atribuida.') +
    `<div class="card">
      <h3>Usuarios nominados</h3>
      <div class="sub">Nombre/email se completan al correr "Sincronizar nombres" (requiere MANYCHAT_API_KEY configurada del lado del backend).</div>
      ${notaNombre}
      <div class="filters">
        <label>Buscar<input type="text" id="inpBuscarBaseLimpia" placeholder="Nombre o teléfono" value="${esc(filtro.busqueda||'')}"></label>
        <button class="btn" id="btnNominacionSync" type="button">Sincronizar nombres</button>
        <div id="nominacionResultado" style="font-size:12px; align-self:center"></div>
      </div>
      ${avisoRecorte(usuarios.length, total ?? usuarios.length)}
      <div class="tbl-wrap"><table><thead><tr><th>Contacto (ID)</th>${thNombre}<th>Email</th><th>Comunidad atribuida</th><th>Fecha 1º contacto</th><th>Etiquetas</th><th>Estado</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; font-size:12px; color:var(--text-muted)">
        <span>${filtrados.length} usuario(s) — página ${pagina} de ${totalPaginas}</span>
        <div style="display:flex; gap:6px">
          <button class="btn" id="btnPagPrev" ${pagina<=1?'disabled':''} style="padding:5px 10px">←</button>
          <button class="btn" id="btnPagNext" ${pagina>=totalPaginas?'disabled':''} style="padding:5px 10px">→</button>
        </div>
      </div>
    </div>`;
}

export function wireBaseLimpia(recargar){
  const inp = document.getElementById('inpBuscarBaseLimpia');
  if (inp) inp.oninput = () => { state.baseLimpiaFiltro.busqueda = inp.value; state.baseLimpiaFiltro.pagina = 1; recargar(); };
  wireFiltrosDatos(recargar, () => { state.baseLimpiaFiltro.pagina = 1; });
  const prev = document.getElementById('btnPagPrev');
  if (prev) prev.onclick = () => { state.baseLimpiaFiltro.pagina = Math.max(1, (state.baseLimpiaFiltro.pagina||1)-1); recargar(); };
  const next = document.getElementById('btnPagNext');
  if (next) next.onclick = () => { state.baseLimpiaFiltro.pagina = (state.baseLimpiaFiltro.pagina||1)+1; recargar(); };
  const btn = document.getElementById('btnNominacionSync');
  if (btn) btn.onclick = async () => {
    const resultado = document.getElementById('nominacionResultado');
    btn.disabled = true; btn.textContent = 'Sincronizando…';
    try {
      const { data, error } = await supabase.functions.invoke('nominacion-sync', { body: { cliente_id: state.clienteId } });
      if (error) throw error;
      resultado.textContent = data?.error ? data.error : `Actualizados: ${data?.data?.actualizados ?? 0}, sin match: ${data?.data?.sin_match ?? 0}`;
      await recargar();
    } catch (err) {
      resultado.innerHTML = `<span style="color:var(--danger)">${esc(err.message)}</span>`;
    } finally {
      btn.disabled = false; btn.textContent = 'Sincronizar nombres';
    }
  };
}
