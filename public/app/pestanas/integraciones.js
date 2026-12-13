// Pestaña Integraciones: por dónde entran las personas al CRM, qué fuente está al día y cuál falta conectar. Módulo nativo (PR 5).
// Pantalla (renderFuentes) + reglas puras (estadoFuente, fuentesDeDatos) + su consulta (loadFuentes). Esta pestaña no tiene eventos.
import { esc, haceCuanto } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { loadFrescura, loadRespuestasFormularios } from '../datos/consultas.js';
import { pulso, fuentesNecesitanActualizar } from '../util/actualizar.js';

/* INTEGRACIONES:INICIO */
// Pestaña Integraciones: por dónde entran las personas al CRM y si cada fuente está recibiendo datos. Todo se calcula con lo que ya hay en la base (sin migración).
// Las fuentes de contenido (Instagram, YouTube) no son datos del CRM: se ven en Norte-KPI → Configuración → Integraciones.
export const FUENTES_DIAS = { bot: 7, formularios: 14, encuentros: 30, miembros: 5, meta: 3 };
export const FUENTE_ESTADO = {
  activa:    { texto: 'Recibiendo datos',        clase: 'pill pill-ok' },
  quieta:    { texto: 'Sin datos recientes',     clase: 'pill pill-warn' },
  sin_datos: { texto: 'Sin datos todavía',       clase: 'pill pill-bad' },
  falta:     { texto: 'Falta aplicar migración', clase: 'pill pill-bad' },
  no_leyo:   { texto: 'No se pudo leer',         clase: 'pill pill-bad' },
  etapa2:    { texto: 'Etapa 2',                 clase: 'pill' },
};
// Estado de una fuente con datos: d = { ultima (fecha ISO o null), falta, error }.
export function estadoFuente(d, maxDias, ahora = Date.now()){
  if (!d) return 'no_leyo';
  if (d.falta) return 'falta';
  if (d.error) return 'no_leyo';
  if (!d.ultima) return 'sin_datos';
  const ms = ahora - new Date(d.ultima).getTime();
  return ms <= maxDias * 86400000 ? 'activa' : 'quieta';
}
export function haceDias(fecha, ahora = Date.now()){
  if (!fecha) return 'nunca';
  const dias = Math.floor((ahora - new Date(fecha).getTime()) / 86400000);
  return dias <= 0 ? 'hoy' : dias === 1 ? 'ayer' : 'hace ' + dias + ' días';
}
// datos: { bot, formularios, encuentros, miembros, meta } con { ultima, n30, ... } cada uno (o null si no se pudo leer).
// Meta Ads tiene DOS fechas distintas: cuándo llegaron datos de Windsor (consulta o conversión) y a qué día de pauta corresponde el último dato.
// Si las campañas no tuvieron gasto en los últimos días, el día de pauta queda viejo aunque Windsor esté al día: no es una falla de la conexión.
export function detalleMeta(m, ahora = Date.now()){
  if (!m || m.falta || m.error || !m.ultima) return '';
  const partes = [];
  if (m.consulta) partes.push('Última consulta a Windsor: ' + haceCuanto(m.consulta) + (m.consultaFilas != null ? ' (' + m.consultaFilas + ' filas)' : ''));
  if (m.ultimaPauta) {
    partes.push('último día con datos de pauta: ' + haceDias(m.ultimaPauta, ahora));
    if (m.consulta && ahora - new Date(m.consulta).getTime() <= FUENTES_DIAS.meta * 86400000 && ahora - new Date(m.ultimaPauta).getTime() > FUENTES_DIAS.meta * 86400000) partes.push('Windsor está al día: las campañas no tuvieron gasto en los últimos días');
  }
  return partes.length ? partes.join(' · ') + '.' : '';
}
export function fuentesDeDatos(datos, ahora = Date.now()){
  const d = datos || {};
  const ult = (x, maxDias) => ({ estado: estadoFuente(x, maxDias, ahora), cuando: x && x.ultima ? haceDias(x.ultima, ahora) : '' });
  const detalle = (x, maxDias, unidad) => {
    const u = ult(x, maxDias);
    if (u.estado === 'falta') return 'La base todavía no tiene la función necesaria. Ver las migraciones en db/.';
    if (u.estado === 'no_leyo') return 'No se pudo consultar esta fuente. Probá de nuevo en un rato.';
    if (u.estado === 'sin_datos') return 'Todavía no llegó nada.';
    return 'Último dato: ' + u.cuando + ' · ' + (x.n30 ?? 0) + ' ' + unidad + ' en los últimos 30 días.';
  };
  const miembrosD = d.miembros;
  const mEstado = ult(miembrosD, FUENTES_DIAS.miembros);
  return [
    { key: 'bot', grupo: 'personas', titulo: 'Bot de WhatsApp', sub: 'Alta por chat (ManyChat)', texto: 'Cada alta del bot llega al CRM por el webhook de ManyChat y queda en Data_Cruda.',
      estado: ult(d.bot, FUENTES_DIAS.bot).estado, detalle: detalle(d.bot, FUENTES_DIAS.bot, 'eventos') },
    { key: 'formularios', grupo: 'personas', titulo: 'Portada y suscripción', sub: 'Formularios de las landings y homes', texto: 'Lo que la gente completa en los formularios. Se ve en Respuestas_Formularios; se copia al CRM solo en los formularios que lo piden.',
      estado: ult(d.formularios, FUENTES_DIAS.formularios).estado, detalle: detalle(d.formularios, FUENTES_DIAS.formularios, 'envíos') + (d.formularios && d.formularios.copiadas != null && d.formularios.ultima ? ' · ' + d.formularios.copiadas + ' copiados al CRM.' : '') },
    { key: 'miembros', grupo: 'personas', titulo: 'Listas de miembros', sub: 'Conteo de los grupos de WhatsApp (Cargar miembros)', texto: 'Se cargan los lunes y jueves. De ahí salen los miembros que se quedan y la fuga real.',
      estado: mEstado.estado, detalle: miembrosD && !miembrosD.falta && !miembrosD.error && miembrosD.ultima ? 'Última carga: ' + mEstado.cuando + ' · ' + (miembrosD.conCarga ?? 0) + ' de ' + (miembrosD.total ?? 0) + ' comunidades con lista cargada.' : detalle(miembrosD, FUENTES_DIAS.miembros, 'cargas') },
    { key: 'encuentros', grupo: 'personas', titulo: 'Encuentros', sub: 'Anotación en la home de la comunidad', texto: 'Quien se anota a un encuentro desde la home queda en Respuestas_Formularios y pasa al CRM con la etiqueta encuentro. Los encuentros se cargan en Norte-KPI.',
      estado: ult(d.encuentros, FUENTES_DIAS.encuentros).estado, detalle: detalle(d.encuentros, FUENTES_DIAS.encuentros, 'anotaciones') + (d.encuentros && d.encuentros.ultima && d.encuentros.copiadas != null ? ' · ' + d.encuentros.copiadas + ' copiadas al CRM.' : '') },
    { key: 'meta', grupo: 'personas', titulo: 'Meta Ads', sub: 'Gasto y resultados de la pauta (Windsor)', texto: 'De acá salen la inversión y el costo por miembro de cada comunidad.',
      estado: ult(d.meta, FUENTES_DIAS.meta).estado, detalle: detalleMeta(d.meta, ahora) || detalle(d.meta, FUENTES_DIAS.meta, 'filas') },
    { key: 'encuestas', grupo: 'otras', titulo: 'Encuestas', sub: 'Respuestas de miembros', texto: 'Todavía no hay una fuente de encuestas conectada.', estado: 'etapa2', detalle: '' },
  ];
}
export function renderFuentes(fuentes){
  const tarjeta = (f) => {
    const e = FUENTE_ESTADO[f.estado] || FUENTE_ESTADO.no_leyo;
    return `<div class="card" style="margin:0;display:flex;flex-direction:column;gap:6px">
      <h3 style="margin:0">${esc(f.titulo)}</h3>
      <div class="sub" style="margin:0">${esc(f.sub)}</div>
      <div style="font-size:13px">${esc(f.texto)}</div>
      ${f.detalle ? `<div class="sub" style="margin:0">${esc(f.detalle)}</div>` : ''}
      <div style="margin-top:auto;padding-top:6px"><span class="${e.clase}">● ${esc(e.texto)}</span></div>
    </div>`;
  };
  const grupo = (g, titulo) => {
    const lista = fuentes.filter(f => f.grupo === g);
    return lista.length ? `<div class="sub" style="margin:14px 0 6px;font-weight:700;text-transform:uppercase;letter-spacing:.06em">${titulo}</div><div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">${lista.map(tarjeta).join('')}</div>` : '';
  };
  return `<div class="card"><h3>Integraciones</h3><div class="sub">Por dónde entran las personas al CRM y si cada fuente está recibiendo datos. El estado sale de lo que llegó a la base: no depende de que alguien lo marque a mano. Las fuentes de contenido (Instagram, YouTube) no son datos del CRM: se ven en Norte-KPI → Configuración → Integraciones.</div>
    <div class="sub" style="margin-top:8px">Leído a las ${esc(new Date().toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit' }))} · se actualiza solo cada 2 minutos mientras esta pantalla está abierta. <button type="button" class="btn btn-azul btn-mini" id="intRefresh">Actualizar ahora</button></div></div>${grupo('personas', 'Por dónde entran las personas')}${grupo('otras', 'Otras fuentes')}`;
}
// Botón «Actualizar ahora» y actualización automática cada 2 minutos mientras la pantalla está a la vista (cada persona lee ~8 consultas chicas por vez).
export const INTERVALO_FUENTES_MS = 120000;
export function wireFuentes(recargar, fuentes){
  const b = document.getElementById('intRefresh');
  if (b) b.onclick = () => recargar();
  pulso('intRefresh', fuentesNecesitanActualizar(fuentes));
  if (window.__intTimer) clearInterval(window.__intTimer);
  window.__intTimer = setInterval(() => {
    if (state.tab !== 'integraciones') { clearInterval(window.__intTimer); window.__intTimer = null; return; }
    if (!document.hidden) recargar();
  }, INTERVALO_FUENTES_MS);
}
export async function loadFuentes(){
  const cli = state.clienteId;
  const desde30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const seguro = async (fn) => { try { return await fn(); } catch (e) { console.warn('fuentes:', e && e.message); return null; } };
  const [bot, fr, miembros, meta] = await Promise.all([
    seguro(async () => {
      const u = await supabase.from('evento_crudo').select('recibido_en').eq('cliente_id', cli).order('recibido_en', { ascending:false }).limit(1);
      if (u.error) throw u.error;
      const n = await supabase.from('evento_crudo').select('id', { count:'exact', head:true }).eq('cliente_id', cli).gte('recibido_en', desde30);
      return { ultima: (u.data && u.data[0] && u.data[0].recibido_en) || null, n30: n.count ?? 0 };
    }),
    seguro(async () => {
      const r = await loadRespuestasFormularios({ desde: '', hasta: '' }, 1000);
      if (r.falta) return { falta: true };
      const resumen = (filas) => ({ ultima: filas.reduce((m, f) => (!m || f.creado_en > m ? f.creado_en : m), null), n30: filas.filter(f => f.creado_en >= desde30).length, copiadas: filas.filter(f => /^(copiada|ya estaba)/.test(f.crm || '')).length });
      const todas = r.filas || [];
      // Las anotaciones a encuentros llegan como envíos de un formulario oculto cuyo id empieza con enc-.
      return { forms: resumen(todas.filter(f => !/^enc-/.test(f.form_id || ''))), enc: resumen(todas.filter(f => /^enc-/.test(f.form_id || ''))) };
    }),
    seguro(async () => {
      const f = await loadFrescura();
      if (f === null) return { falta: true };
      const ultima = f.reduce((m, x) => (x.ultima_carga && (!m || x.ultima_carga > m) ? x.ultima_carga : m), null);
      return { ultima, conCarga: f.filter(x => x.ultima_carga).length, total: f.length };
    }),
    seguro(async () => {
      const { data, error } = await supabase.from('meta_ads_metrica').select('fecha').eq('cliente_id', cli).order('fecha', { ascending:false }).limit(1);
      if (error) throw error;
      const ultimaPauta = (data && data[0] && data[0].fecha) || null;
      // Cuándo llegaron datos de Windsor (entrega, conversión o consulta en vivo). Sin db/018 se usa el día de pauta como antes.
      let consulta = null, consultaFilas = null;
      try {
        const c = await supabase.rpc('consultas_windsor', { p_limite: 100 });
        if (!c.error) {
          const f = (c.data || []).find(x => x.estado === 'ok' && ['entrega', 'conversion', 'csv'].includes(x.tipo));
          if (f) { consulta = f.ocurrio_en; consultaFilas = f.filas_origen; }
        }
      } catch (e) { console.warn('consultas_windsor:', e && e.message); }
      return { ultima: consulta || ultimaPauta, consulta, consultaFilas, ultimaPauta };
    }),
  ]);
  const formularios = fr ? (fr.falta ? { falta: true } : fr.forms) : null;
  const encuentros = fr ? (fr.falta ? { falta: true } : fr.enc) : null;
  return { bot, formularios, encuentros, miembros, meta };
}
/* INTEGRACIONES:FIN */
