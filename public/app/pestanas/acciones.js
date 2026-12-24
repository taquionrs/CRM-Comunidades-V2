// Franja "Para completar" (acciones pendientes) de Overview y Control_Comunidades, y los botones que ejecutan cada acción. Módulo nativo (PR 9, parte 2b).
// wireAcciones recibe `recargar` y `traerMetaEnVivo` (que sigue en main.js hasta que se mueva Control): nunca importa main.js.
import { esc, fmtInt } from '../util/formato.js';
import { state } from '../nucleo/estado.js';
import { supabase } from '../datos/cliente.js';
import { abrirCampanas } from '../pantallas/campanas.js';
import { abrirConsultasWindsor } from '../pantallas/consultas-windsor.js';
import { abrirCargaMiembros } from '../pantallas/carga-miembros.js';

/* ACCIONES:INICIO */
// Centro de acciones "Para completar" (PR #77, db/045): el CRM te pide lo que le falta, directo y con el botón que lo resuelve.
// El CRM calcula las acciones y escribe el mensaje; el panel las muestra. Funciones puras (se prueban en tests/panel-acciones.test.mjs).
const MAX_ACCIONES = 5;
const MOTIVOS_POSPONER = ['Ya lo estoy haciendo', 'Campañas apagadas a propósito', 'No aplica por ahora'];
function acotarAcciones(filas, max = MAX_ACCIONES){
  const lista = (filas || []).slice().sort((a, b) => (Number(a.prioridad) || 9) - (Number(b.prioridad) || 9));
  return { visibles: lista.slice(0, max), ocultas: Math.max(0, lista.length - max) };
}
// A la carga de miembros se va con la comunidad ya elegida; si son varias, con "Todas las comunidades" ('' = todas).
function comunidadParaCarga(ids){ return Array.isArray(ids) && ids.length === 1 ? ids[0] : ''; }
/* ACCIONES:FIN */

// Franja "Para completar" (PR #77): arriba de Overview y de Control_Comunidades. Sin acciones dice que está todo al día; sin respuesta de la base, no muestra nada.
export function renderAcciones(filas){
  if (filas == null) return '';
  if (!filas.length) return `<div class="card acciones acciones-ok" role="status"><b>Todo al día.</b> <span style="color:var(--text-muted)">El CRM no necesita que completes nada ahora.</span></div>`;
  const { visibles, ocultas } = acotarAcciones(filas);
  const item = (a) => {
    const ids = (a.comunidad_ids || []).join(',');
    return `<li class="acc-p${esc(String(a.prioridad || 3))}">
      <div class="accion-texto">${esc(a.mensaje)}</div>
      <div class="accion-botones">
        ${a.destino ? `<button type="button" class="btn" data-accion-destino="${esc(a.destino)}" data-accion-ids="${esc(ids)}">${esc(a.boton)}</button>` : ''}
        <details class="accion-posponer"><summary>Posponer</summary>
          <select class="sel-motivo" aria-label="Motivo">${MOTIVOS_POSPONER.map(m => `<option>${esc(m)}</option>`).join('')}</select>
          <button type="button" class="btn btn-mini" data-posponer="${esc(a.codigo)}">Posponer 7 días</button>
        </details>
      </div></li>`;
  };
  return `<div class="card acciones" role="region" aria-label="Para completar"><h3 style="margin:0">Para completar <span style="color:var(--text-muted); font-weight:400">(${fmtInt(filas.length)})</span></h3>
    <ul>${visibles.map(item).join('')}</ul>
    ${ocultas ? `<div class="sub" style="margin-top:6px">Hay ${fmtInt(ocultas)} más: aparecen cuando resuelvas estas.</div>` : ''}
  </div>`;
}
async function ejecutarAccion(destino, ids, recargar, traerMetaEnVivo){
  if (destino === 'cargar_miembros') return abrirCargaMiembros({ comunidadId: comunidadParaCarga(ids) });
  if (destino === 'consultas') return abrirConsultasWindsor();
  if (destino === 'campanas') return abrirCampanas();
  if (destino.startsWith('contactos_')) {   // acciones de personas (db/065): se abre Contactos ya filtrado por esa etapa
    const est = state.contactos || (state.contactos = { busqueda: '', origen: 'todos', soloGrupo: false, etapa: 'todas', pagina: 1 });
    est.etapa = destino.slice('contactos_'.length); est.pagina = 1; state.tab = 'contactos'; return recargar();
  }
  if (destino === 'data_cruda') { state.tab = 'crudo'; return recargar(); }
  if (destino === 'traer_meta') { state.tab = 'control'; await recargar(); return traerMetaEnVivo(); }
}
export function wireAcciones(recargar, traerMetaEnVivo){
  document.querySelectorAll('[data-accion-destino]').forEach((b) => {
    b.onclick = () => ejecutarAccion(b.dataset.accionDestino, (b.dataset.accionIds || '').split(',').filter(Boolean), recargar, traerMetaEnVivo);
  });
  document.querySelectorAll('[data-posponer]').forEach((b) => {
    b.onclick = async () => {
      const motivo = (b.closest('details').querySelector('.sel-motivo') || {}).value || null;
      b.disabled = true;
      const { error } = await supabase.rpc('posponer_accion', { p_cliente: state.clienteId, p_codigo: b.dataset.posponer, p_dias: 7, p_motivo: motivo });
      if (error) { alert('No se pudo posponer: ' + error.message); b.disabled = false; return; }
      recargar();
    };
  });
}
