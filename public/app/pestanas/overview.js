// Pestaña Overview: los totales del cliente (kpisDesdeComunidades), la tabla de distribución de comunidades, la tabla de miembros nuevos por semana y el formulario de comunidades (Mi/Mf y alta). Módulo nativo (PR 9, parte 2c).
// No importa main.js. El formulario se vuelve a dibujar solo (refrescarOverview) después de guardar.
import { esc, fmtInt, fmtMoney, fmtPct } from '../util/formato.js';
import { kpiGrid } from '../util/ui.js';
import { renderAcciones } from '../pestanas/acciones.js';
import { renderFiltrosPeriodo } from '../nucleo/periodo.js';
import { renderMiembrosSemanales } from '../pestanas/miembros-semanales.js';
import { renderRetencionSemanal } from '../pestanas/retencion-semanal.js';
import { actualizarComunidad, crearComunidad, loadComunidadesPerformance, loadKpisMacro } from '../datos/consultas.js';
import { abrirCargaMiembros } from '../pantallas/carga-miembros.js';
import { esMarketingDe } from '../nucleo/roles.js';
import { state } from '../nucleo/estado.js';

const esMarketing = () => esMarketingDe(state.acceso);

/* FILTROS-DATOS:INICIO */
// Filtros de fecha y comunidad de Overview, Base_Limpia, Data_Deduplicada y Data_Cruda. Las fechas se toman en hora de Buenos Aires (UTC-3, sin horario de verano).
// Los totales de Overview a partir de las filas por comunidad (las mismas de Control_Comunidades, para el período elegido).
export function kpisDesdeComunidades(cs){
  const l = Array.isArray(cs) ? cs : [];
  const suma = (campo) => l.reduce((s, c) => s + (Number(c[campo]) || 0), 0);
  const redondeo = (v) => (v == null ? null : Math.round(v * 100) / 100);
  const inv = l.some(c => c.inversion != null) ? suma('inversion') : null;    // null si el rol no ve la plata
  const conv = suma('conversaciones_meta'), mi = suma('miembros_iniciales'), mf = suma('miembros_finales');
  const medidas = l.filter(c => c.bajas_estimadas != null);
  const bajas = medidas.reduce((s, c) => s + (Number(c.bajas_estimadas) || 0), 0);
  const mfMedidas = medidas.reduce((s, c) => s + (Number(c.miembros_finales) || 0), 0);
  return {
    inversion_total: inv,
    conversaciones_totales: conv,
    cpl_global: inv != null && conv > 0 ? redondeo(inv / conv) : null,
    clics_unicos_totales: suma('clics_unicos'),
    miembros_efectivos_totales: mf,
    cpme_global: inv != null && mf - mi > 0 ? redondeo(inv / (mf - mi)) : null,
    tasa_fuga_global_pct: medidas.length && bajas + mfMedidas > 0 ? redondeo(bajas / (bajas + mfMedidas) * 100) : null,
  };
}
/* FILTROS-DATOS:FIN */

/* AYUDAS-OVERVIEW:INICIO */
// Qué significa cada sigla y cada métrica de Overview. Se muestran con el botón "i". Pensado para personas que no vienen de marketing.
const AYUDAS_OVERVIEW = {
  inversion: 'Lo gastado en publicidad de Meta (Facebook e Instagram) en las campañas que cuentan, las que se definen en Control_Comunidades → Campañas.',
  conversaciones: 'Conversaciones iniciadas desde los anuncios de Meta: personas que tocaron el anuncio y escribieron por WhatsApp. Es el dato que informa Meta; no es lo mismo que entrar al flow.',
  cpmi: 'CPMI = costo por mensaje iniciado. Inversión ÷ conversaciones iniciadas en Meta: cuánto costó cada vez que alguien empezó una conversación.',
  entradas: 'Personas únicas que entraron al flow, contadas por su primer contacto, sumadas de todas las comunidades. Incluye pruebas del equipo y personas que llegan sin pasar por la pauta.',
  entradas_totales: 'Toda persona que entró al flow o le escribió al número: las que eligieron su comunidad (entradas únicas) más las que le escribieron y todavía no eligieron. Es el total de ingresantes de ManyChat.',
  consultas_generales: 'Consultas generales: personas distintas que le escribieron al número oficial sin elegir comunidad (por ejemplo "¡Hola! Quiero más información") en el período, estén o no registradas todavía. Son las consultas sin registrar más las que después eligieron una comunidad.',
  consultas_sin_registrar: 'Consultas generales sin registrar: escribieron al número oficial y todavía no eligieron comunidad, así que no figuran como entrada de ninguna comunidad. Si después eligen, pasan a registradas y este número baja.',
  consultas_registradas: 'Consultas generales registradas: escribieron primero una consulta general y después eligieron una comunidad. Ya están contadas como entradas de su comunidad (no se cuentan dos veces en el total).',
  sin_clasificar: 'Personas que le escribieron al número con otro texto (por ejemplo "¡Hola! Quiero más información") y todavía no eligieron comunidad. Si después eligen, pasan a las entradas por comunidad y este número baja.',
  tasa_clasificacion: 'Tasa de clasificación = entradas únicas ÷ entradas totales: de todas las personas que escribieron, cuántas llegaron a elegir su comunidad. Cuanto más alta, menos gente se pierde antes de entrar a un grupo.',
  miembros_efectivos: 'Personas que hoy están en los grupos: suma de los miembros finales (Mf) de todas las comunidades. Es una carga manual.',
  cpme: 'CPME = costo por miembro efectivo. Inversión ÷ (miembros finales − miembros iniciales): cuánto costó cada persona que sumó el grupo. Necesita Mi y Mf cargados.',
  fuga: 'Tasa de fuga = bajas ÷ (bajas + miembros finales): de todas las personas que estuvieron en el grupo, cuántas se fueron. Se calcula desde la segunda carga de la lista completa de cada comunidad, porque antes no hay con qué comparar.',
  mi: 'Miembros iniciales (Mi): cuántas personas había en el grupo al empezar. Hoy es una carga manual.',
  entradas_tabla: 'Personas nuevas que entraron al flow, contadas por su primer contacto. Es un tope: entrar al flow no es lo mismo que unirse al grupo.',
  bajas: 'Bajas (B): personas que quedaron como salidas al cargar la lista completa del grupo. Se puede calcular desde la segunda carga.',
  mf: 'Miembros efectivos finales (Mf): cuántas personas hay hoy en el grupo. Carga manual.',
  participacion: 'Qué parte del total de miembros finales tiene cada comunidad.',
};
/* AYUDAS-OVERVIEW:FIN */
const thAyuda = (texto, ayuda) => `<th>${texto} <button type="button" class="info-btn" data-info="${esc(ayuda)}" aria-label="Qué significa: ${esc(texto)}">i</button></th>`;
// filtros: { todas, comunidad, desde, hasta } — `comunidades` ya viene filtrada por período y comunidad; `todas` alimenta el selector y el formulario de Mi/Mf.
export function renderOverview(kpis, comunidades, filtros = null, acciones = null, semanales = null, retencion = null){
  const k = kpis || {};
  const kpiCards = kpiGrid([
    [fmtMoney(k.inversion_total), 'Inversión total Meta', true, AYUDAS_OVERVIEW.inversion],
    [fmtInt(k.conversaciones_totales), 'Conversaciones totales (Meta)', false, AYUDAS_OVERVIEW.conversaciones],
    [fmtMoney(k.cpl_global), 'CPMI global', true, AYUDAS_OVERVIEW.cpmi],
    [fmtInt(k.clics_unicos_totales), 'Entradas únicas al flow (todas las comunidades)', false, AYUDAS_OVERVIEW.entradas],
    [fmtInt(k.miembros_efectivos_totales), 'Miembros efectivos totales', false, AYUDAS_OVERVIEW.miembros_efectivos],
    [fmtMoney(k.cpme_global), 'CPME global', true, AYUDAS_OVERVIEW.cpme],
    [fmtPct(k.tasa_fuga_global_pct), k.tasa_fuga_global_pct == null ? 'Tasa de fuga global (se calcula desde la segunda carga de la lista completa)' : 'Tasa de fuga global', false, AYUDAS_OVERVIEW.fuga],
  ].filter(([, , plata]) => esMarketing() || !plata));
  // Entradas con las que le escribieron al número y no eligieron comunidad (db/035). Solo cuando hay datos y sin comunidad elegida.
  const ef = k.entradas_flow;
  const entradasFlowCards = ef ? kpiGrid([
    [fmtInt(ef.total), 'Entradas totales al flow (con y sin comunidad)', false, AYUDAS_OVERVIEW.entradas_totales],
    ...(ef.consultas_generales != null ? [
      [fmtInt(ef.consultas_generales), 'Entradas totales al flow (sin comunidad): consultas generales', false, AYUDAS_OVERVIEW.consultas_generales],
      [fmtInt(ef.sin_clasificar), 'Entradas de consultas generales sin registrar', false, AYUDAS_OVERVIEW.consultas_sin_registrar],
      [fmtInt(ef.consultas_registradas), 'Entradas de consultas generales registradas', false, AYUDAS_OVERVIEW.consultas_registradas],
    ] : [
      [fmtInt(ef.sin_clasificar), 'Escribieron y no eligieron comunidad', false, AYUDAS_OVERVIEW.sin_clasificar],
    ]),
    [fmtPct(ef.tasa_clasificacion_pct), 'Tasa de clasificación', false, AYUDAS_OVERVIEW.tasa_clasificacion],
  ]) : '';

  const totalMf = comunidades.reduce((s,c) => s + (c.miembros_finales||0), 0);
  const rows = comunidades.length
    ? comunidades.map(c => {
        const pct = totalMf ? (c.miembros_finales/totalMf*100) : 0;
        return `<tr>
          <td>${esc(c.nombre)}</td>
          <td class="mono">${fmtInt(c.miembros_iniciales)}</td>
          <td class="mono">${fmtInt(c.clics_unicos)}</td>
          <td class="mono">${c.bajas_estimadas == null ? '<span class="na" title="Se calcula desde la segunda carga de la lista completa del grupo">No calculable</span>' : fmtInt(c.bajas_estimadas)}</td>
          <td class="mono">${fmtInt(c.miembros_finales)}</td>
          <td class="mono">${fmtPct(pct)}</td>
        </tr>`;
      }).join('') + `<tr class="totales">
          <td>Totales</td>
          <td class="mono">${fmtInt(comunidades.reduce((s,c)=>s+(c.miembros_iniciales||0),0))}</td>
          <td class="mono">${fmtInt(comunidades.reduce((s,c)=>s+(c.clics_unicos||0),0))}</td>
          <td class="mono">${comunidades.some(c => c.bajas_estimadas != null) ? fmtInt(comunidades.reduce((s,c)=>s+(c.bajas_estimadas||0),0)) : '<span class="na" title="Se calcula desde la segunda carga de la lista completa del grupo">No calculable</span>'}</td>
          <td class="mono">${fmtInt(totalMf)}</td>
          <td class="mono">100%</td>
        </tr>`
    : `<tr class="empty-row"><td colspan="6">Sin comunidades cargadas todavía — agregá una abajo.</td></tr>`;

  return renderAcciones(acciones) + (filtros ? renderFiltrosPeriodo(filtros.todas, filtros.comunidad, filtros.desde, filtros.hasta, filtros.aviso) : '') + kpiCards + entradasFlowCards +
    `<div class="card"><h3>Distribución de comunidad</h3><div class="sub">Miembros iniciales/finales son snapshots manuales; las entradas al flow se calculan solas (First-Contact Attribution) y las bajas salen de las cargas de la lista completa de cada grupo (desde la segunda carga).</div>
      <div class="tbl-wrap"><table><thead><tr><th>Comunidad / Barrio</th>${thAyuda('Miembros iniciales (Mi)', AYUDAS_OVERVIEW.mi)}${thAyuda('Entradas al flow (CRM)', AYUDAS_OVERVIEW.entradas_tabla)}${thAyuda('Bajas (B)', AYUDAS_OVERVIEW.bajas)}${thAyuda('Miembros efectivos finales (Mf)', AYUDAS_OVERVIEW.mf)}${thAyuda('% Participación', AYUDAS_OVERVIEW.participacion)}</tr></thead><tbody>${rows}</tbody></table></div>
    </div>` +
    (semanales ? renderMiembrosSemanales(semanales) : '') +
    (retencion ? renderRetencionSemanal(retencion) : '') +
    (esMarketing() ? renderComunidadesForm(filtros ? filtros.todas : comunidades) : '');
}

function renderComunidadesForm(comunidades){
  const rows = comunidades.map(c => `<tr>
      <td>${esc(c.nombre)}</td>
      <td class="mono">${esc(c.adset_name || '—')}</td>
      <td><input type="number" class="mi-input" data-id="${c.id}" data-field="miembros_iniciales" value="${c.miembros_iniciales}" style="width:80px; background:var(--panel-sunken); border:1px solid var(--border-strong); color:#fff; padding:5px 7px; border-radius:var(--r-in)"></td>
      <td><input type="number" class="mi-input" data-id="${c.id}" data-field="miembros_finales" value="${c.miembros_finales}" style="width:80px; background:var(--panel-sunken); border:1px solid var(--border-strong); color:#fff; padding:5px 7px; border-radius:var(--r-in)"></td>
      <td><button class="btn btn-guardar-comunidad" data-id="${c.id}" style="padding:5px 10px; font-size:11px">Guardar</button></td>
    </tr>`).join('');

  return `<div class="card" id="comunidadesFormWrap"><div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px"><h3>Comunidades</h3><button class="btn btn-azul" id="btnCargarMiembros" type="button" title="Subir la lista de números de un grupo de WhatsApp">Cargar miembros</button></div><div class="sub">Alta de comunidad + carga manual de miembros iniciales/finales (Mi/Mf) y el adset_name para el mapeo de Windsor.ai.</div>
    <div class="tbl-wrap" style="margin-bottom:14px"><table><thead><tr><th>Nombre</th><th>adset_name</th><th>Mi</th><th>Mf</th><th></th></tr></thead><tbody>${rows || '<tr class="empty-row"><td colspan="5">Ninguna todavía</td></tr>'}</tbody></table></div>
    <form id="formNuevaComunidad" class="form-row">
      <label>Nombre<input type="text" name="nombre" required placeholder="San Luis"></label>
      <label>adset_name<input type="text" name="adset_name" placeholder="AdSet — San Luis"></label>
      <label>Miembros iniciales<input type="number" name="miembros_iniciales" value="0" style="width:110px"></label>
      <label>Miembros finales<input type="number" name="miembros_finales" value="0" style="width:110px"></label>
      <button type="submit" class="btn" style="background:var(--accent); border-color:var(--accent); color:#fff">+ Agregar comunidad</button>
    </form>
    <div id="comunidadResultado" style="margin-top:10px; font-size:12px"></div>
  </div>`;
}

export function wireComunidadesForm(){
  const wrap = document.getElementById('comunidadesFormWrap');
  if (!wrap) return;
  const resultado = document.getElementById('comunidadResultado');

  wrap.querySelectorAll('.btn-guardar-comunidad').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.id;
      const fila = btn.closest('tr');
      const payload = {};
      fila.querySelectorAll('.mi-input').forEach(inp => { payload[inp.dataset.field] = Number(inp.value); });
      btn.disabled = true; btn.textContent = 'Guardando…';
      try { await actualizarComunidad(id, payload); await refrescarOverview(); }
      catch (err) { resultado.innerHTML = `<span style="color:var(--danger)">Error: ${esc(err.message)}</span>`; }
    };
  });

  const btnCargar = document.getElementById('btnCargarMiembros');
  if (btnCargar) btnCargar.onclick = abrirCargaMiembros;

  const form = document.getElementById('formNuevaComunidad');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    try {
      await crearComunidad({
        nombre: fd.get('nombre'),
        adset_name: fd.get('adset_name') || null,
        miembros_iniciales: Number(fd.get('miembros_iniciales')) || 0,
        miembros_finales: Number(fd.get('miembros_finales')) || 0,
      });
      form.reset();
      await refrescarOverview();
    } catch (err) {
      resultado.innerHTML = `<span style="color:var(--danger)">Error: ${esc(err.message)}</span>`;
    }
  };
}

async function refrescarOverview(){
  const [kpis, comunidades] = await Promise.all([loadKpisMacro(), loadComunidadesPerformance()]);
  document.getElementById('content').innerHTML = renderOverview(kpis, comunidades);
  wireComunidadesForm();
}
