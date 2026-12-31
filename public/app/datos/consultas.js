// Consultas del CRM a Supabase (vistas del esquema crm_comunidades_v2): una función por pantalla de datos. Las pantallas llaman a estas
// funciones y no conocen las tablas. Leen el cliente activo de `state`. Módulo nativo (PR 4).
import { supabase } from './cliente.js';
import { state } from '../nucleo/estado.js';
import { esMarketingDe } from '../nucleo/roles.js';
import { aplicarFiltrosDatos } from './filtros.js';

export const LIMITE_CRUDO = 200;
const esMarketing = () => esMarketingDe(state.acceso);

export async function loadKpisMacro(){
  const { data, error } = await supabase.from('kpis_macro').select('*').eq('cliente_id', state.clienteId).maybeSingle();
  if (error) throw error;
  return data;
}
// Las vistas devuelven comunidad_id; el panel identifica cada comunidad por `id` (selectores, filtros y el botón Guardar de Overview).
// Sin este alias esos controles recibían "undefined" y no filtraban ni guardaban.
export const conIdComunidad = (filas) => (filas || []).map((r) => ({ ...r, id: r.id ?? r.comunidad_id }));
export async function loadComunidadesPerformance(){
  const { data, error } = await supabase.from('comunidad_performance').select('*').eq('cliente_id', state.clienteId).order('nombre');
  if (error) throw error;
  return conIdComunidad(data);
}
// Matriz de Control_Comunidades filtrable por fechas (db/006). desde/hasta nulos = todo el histórico.
export async function loadComunidadesRango(desde, hasta, canal){
  const { data, error } = await supabase.rpc('comunidad_performance_rango', {
    p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta, p_canal: canal || 'todos',
  });
  if (error) throw error;
  return conIdComunidad(data);
}
/* GLOBAL-CLIENTE:INICIO */
// Lo que gastan y logran las campañas globales del cliente (db/034): no pertenecen a ninguna comunidad, así que van en una fila propia y en los totales.
// La fila lleva las mismas columnas que una comunidad; las de miembros y entradas quedan vacías. Sin datos no hay fila.
export const NOMBRE_FILA_GLOBAL = 'Campañas globales (sin comunidad)';
export function filaGlobalCliente(g){
  if (!g) return null;
  const n = (v) => Number(v) || 0;
  const inv = g.inversion == null ? null : n(g.inversion), conv = n(g.conversaciones_meta), imp = n(g.impresiones), clics = n(g.clics), leads = n(g.leads_meta);
  // Clics en el enlace (db/036): null = ningún día trae el dato todavía. CTR y costo usan las impresiones y la inversión de los días que sí lo traen.
  const enlace = g.clics_enlace == null ? null : n(g.clics_enlace), impEnlace = n(g.impresiones_enlace), invEnlace = g.inversion_enlace == null ? null : n(g.inversion_enlace);
  if (!(n(g.inversion) || conv || imp || clics || leads)) return null;
  const razon = (a, b) => (a != null && b > 0 ? Math.round(a / b * 100) / 100 : null);
  return {
    id: '__global__', comunidad_id: null, es_global: true, nombre: NOMBRE_FILA_GLOBAL,
    miembros_iniciales: 0, miembros_finales: 0, crecimiento_neto: 0, bajas_estimadas: null, tasa_fuga_pct: null,
    inversion: inv, conversaciones_meta: conv, impresiones: imp, clics, leads_meta: leads,
    clics_enlace: enlace, impresiones_enlace: impEnlace, inversion_enlace: invEnlace, dias_sin_clics_enlace: 0,
    ctr_enlace_pct: enlace != null && impEnlace > 0 ? Math.round(enlace / impEnlace * 10000) / 100 : null,
    cpc_enlace: enlace != null && invEnlace != null && enlace > 0 ? Math.round(invEnlace / enlace * 100) / 100 : null,
    ctr_anuncio_pct: imp > 0 ? Math.round(clics / imp * 10000) / 100 : null,
    clics_unicos: 0, triggers_entregados: 0, clics_me_sumo: 0,
    cpl: razon(inv, conv), costo_por_lead: razon(inv, leads), cpcu: null, cpmn: null, costo_por_clic_me_sumo: null,
  };
}
/* GLOBAL-CLIENTE:FIN */
export async function loadGlobalCliente(desde, hasta){
  const { data, error } = await supabase.rpc('metricas_globales_cliente', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta });
  if (error) { console.warn('metricas_globales_cliente:', error.message); return null; }   // si falla, las comunidades se ven igual
  return filaGlobalCliente(Array.isArray(data) ? data[0] : data);
}
// Campañas "sin ManyChat" del cliente en el período (db/082): el bloque aparte de Control_Comunidades. Si falla o falta la migración, devuelve null y no se muestra.
export async function loadCampanasSinManychat(desde, hasta){
  const { data, error } = await supabase.rpc('campanas_sin_manychat', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta });
  if (error) { console.warn('campanas_sin_manychat:', error.message); return null; }
  return data || [];
}
// Campañas de Windsor con su canal, para el aviso del paso previo (solo Marketing). Se guarda 5 minutos por cliente: la consulta recorre toda la tabla de Windsor.
export async function loadCampanasParaPasoPrevio(forzar = false){
  const c = state.pasoPrevioCampanas;
  if (!forzar && c && c.cliente === state.clienteId && Date.now() - c.t < 300000) return c.filas;
  const { data, error } = await supabase.rpc('campanas_windsor', { p_dias: 90 });
  if (error) { console.warn('campanas_windsor:', error.message); return null; }
  state.pasoPrevioCampanas = { cliente: state.clienteId, t: Date.now(), filas: data || [] };
  return state.pasoPrevioCampanas.filas;
}
// Miembros nuevos por comunidad y por semana (db/057): solo conteos. 6 semanas = las 5 que se muestran + 1 para comparar la primera.
// Si la función todavía no está en la base (falta aplicar db/057) o falla, devuelve null y Overview se ve igual, sin esta tabla.
export async function loadMiembrosNuevosSemana(semanas = 6){
  const { data, error } = await supabase.rpc('miembros_nuevos_por_semana', { p_cliente: state.clienteId, p_semanas: semanas });
  if (error) { console.warn('miembros_nuevos_por_semana:', error.message); return null; }
  return data || [];
}
// Retención semanal por comunidad (db/094). Si la función todavía no está en la base o falla, devuelve null y la tabla no aparece.
export async function loadRetencionSemanal(semanas = 8){
  const { data, error } = await supabase.rpc('retencion_semanal', { p_cliente: state.clienteId, p_semanas: semanas });
  if (error) { console.warn('retencion_semanal:', error.message); return null; }
  return data || [];
}
export const LIMITE_ENVIOS_PLANILLA = 1000;   // si la lectura llega justo al límite, puede haber más: se avisa en pantalla (avisoLimite)
// Estado de cada evento en la planilla de Google (db/023). Si la tabla todavía no existe devuelve vacío y Data_Cruda sigue mostrando todo lo demás.
export async function loadEnviosPlanilla(){
  const { data, error } = await supabase.from('envio_planilla').select('evento_id,estado,motivo').eq('cliente_id', state.clienteId).limit(LIMITE_ENVIOS_PLANILLA);
  if (error) return new Map(); // si la tabla todavía no existe (db/023), Data_Cruda sigue mostrando todo lo demás
  return new Map((data || []).map(x => [x.evento_id, x]));
}

// Contactos que se registraron más de una vez (db/032).
export async function loadContactosRepetidos(f){
  const { data, error } = await supabase.rpc('contactos_repetidos', {
    p_cliente: state.clienteId, p_desde: f.desde || null, p_hasta: f.hasta || null, p_comunidad: f.comunidad || null, p_limite: 2000,
  });
  if (error) { console.warn('contactos_repetidos:', error.message); return null; }
  return data || null;
}
// Usuarios del CRM y su auditoría (db/030). Solo administradores: la función de la base lo exige. Si falla, lanza el error para que la pantalla lo muestre.
export async function loadUsuariosCrm(){
  const { data, error } = await supabase.rpc('usuarios_crm');
  if (error) throw error;
  return data;
}
/* ENTRADAS-FLOW:INICIO */
// Entradas al flow con las personas que le escribieron al número y todavía no eligieron comunidad (db/035). La fila de la base trae
// clasificadas, sin_clasificar, total, tasa_clasificacion_pct y hay_registro. Sin ningún aviso registrado todavía (hay_registro = false) no
// hay nada que mostrar: "100 % clasificadas" sería engañoso si ManyChat aún no avisa a los que no eligen. Devuelve null en ese caso.
export function entradasFlowDesdeFila(r){
  if (!r || !r.hay_registro) return null;
  const n = (v) => Number(v) || 0;
  const clasificadas = n(r.clasificadas), sinClasificar = n(r.sin_clasificar), total = n(r.total) || clasificadas + sinClasificar;
  return {
    clasificadas, sin_clasificar: sinClasificar, total,
    tasa_clasificacion_pct: total > 0 ? Math.round(clasificadas / total * 1000) / 10 : null,
    // Consultas generales (db/050): personas que escribieron sin elegir comunidad, registradas o no. Solo si la base ya las trae.
    ...(r.consultas_generales != null ? { consultas_generales: n(r.consultas_generales), consultas_registradas: n(r.consultas_registradas) } : {}),
  };
}
/* ENTRADAS-FLOW:FIN */
// Entradas totales al flow del período elegido. Si falla o la función todavía no existe (db/035), Overview se ve igual, sin esas tarjetas.
export async function loadEntradasFlow(desde, hasta, canal){
  const { data, error } = await supabase.rpc('entradas_flow_cliente', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta, p_canal: canal || 'todos' });
  if (error) { console.warn('entradas_flow_cliente:', error.message); return null; }
  return entradasFlowDesdeFila(Array.isArray(data) ? data[0] : data);
}
// Los avisos "sin clasificar" no tienen comunidad: con una comunidad elegida no se muestran. Solo Marketing los lee (llevan el teléfono).
export async function loadSinClasificar(f){
  if ((f && f.comunidad) || !esMarketing()) return [];
  const q = supabase.from('ingreso_sin_clasificar').select('*').eq('cliente_id', state.clienteId);
  const { data, error } = await aplicarFiltrosDatos(q, f, 'recibido_en', null).order('recibido_en', { ascending:false }).limit(LIMITE_CRUDO);
  if (error) return [];   // si la tabla todavía no existe (db/035), Data_Cruda sigue igual
  return data || [];
}
// Desglose por campaña de lo que cuenta (db/029). Si falla, devuelve null: la tabla de arriba se muestra igual.
export async function loadDesgloseCampanas(desde, hasta, comunidad){
  const { data, error } = await supabase.rpc('desglose_campanas', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta, p_comunidad: comunidad });
  if (error) { console.warn('desglose_campanas:', error.message); return null; }
  return data || [];
}
// Rendimiento por anuncio (db/041): Meta por anuncio + entradas del CRM por código. Es plata: solo Marketing. Si falla, el resto de la página sigue igual.
export async function loadRendimientoAnuncios(desde, hasta, comunidad){
  const { data, error } = await supabase.rpc('rendimiento_por_anuncio', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta, p_comunidad: comunidad });
  if (error) { console.warn('rendimiento_por_anuncio:', error.message); return null; }
  return data || [];
}
// Video y perfil por anuncio (db/079): para Hook y Hold. Solo Marketing; null si falta la migración.
export async function loadVideoPorAnuncio(desde, hasta, comunidad){
  if (!esMarketing()) return null;
  const { data, error } = await supabase.rpc('video_por_anuncio', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta, p_comunidad: comunidad });
  if (error) { console.warn('video_por_anuncio:', error.message); return null; }
  return data || [];
}
// Embudo del cliente (db/080): cada paso con su valor y su fuente (landing, ManyChat, Meta o cargas de miembros). Solo Marketing; null si falta la migración.
export async function loadEmbudoCliente(desde, hasta){
  if (!esMarketing()) return null;
  const { data, error } = await supabase.rpc('embudo_cliente', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta });
  if (error) { console.warn('embudo_cliente:', error.message); return null; }
  return data || [];
}
// Semáforo de todos los clientes (db/079): acciones pendientes por prioridad. Solo Marketing; null si falta la migración.
export async function loadSemaforoClientes(){
  if (!esMarketing()) return null;
  const { data, error } = await supabase.rpc('semaforo_clientes');
  if (error) { console.warn('semaforo_clientes:', error.message); return null; }
  return data || [];
}
// CRR: retención de miembros entre dos cargas de lista completa (db/043). Solo conteos: lo ve cualquier usuario del CRM. Si falla, el resto de la página sigue igual.
export async function loadCrr(desde, hasta){
  // Con la inversión del período (db/046) para el costo por miembro neto; si esa función todavía no está aplicada, los conteos salen igual (db/043).
  const args = { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta };
  let r = await supabase.rpc('crr_por_carga_con_inversion', args);
  if (r.error) r = await supabase.rpc('crr_por_carga', args);
  if (r.error) { console.warn('crr_por_carga:', r.error.message); return null; }
  return r.data || [];
}
// Centro de acciones "Para completar" (db/045): lo que el CRM necesita que completes. Solo Marketing; si falla, el resto de la página sigue igual.
export async function loadAcciones(){
  if (!esMarketing()) return null;
  const { data, error } = await supabase.rpc('acciones_pendientes', { p_cliente: state.clienteId });
  if (error) { console.warn('acciones_pendientes:', error.message); return null; }
  // Acciones que salen de las etapas de las personas (db/065). Si todavía no está aplicada, la franja sigue igual.
  const p = await supabase.rpc('acciones_personas', { p_cliente: state.clienteId });
  if (p.error) console.warn('acciones_personas:', p.error.message);
  // Alertas de funcionamiento y configuración (db/091). Misma regla: si falta, la franja sigue igual.
  const s = await supabase.rpc('acciones_sistema', { p_cliente: state.clienteId });
  if (s.error) console.warn('acciones_sistema:', s.error.message);
  return [...(data || []), ...(p.error ? [] : p.data || []), ...(s.error ? [] : s.data || [])];
}
// Frescura de la lista de miembros (db/049): última carga de lista completa de cada comunidad. Si la función todavía no existe, el semáforo de frescura dice que falta aplicarla.
export async function loadFrescura(){
  const { data, error } = await supabase.rpc('frescura_miembros', { p_cliente: state.clienteId });
  if (error) { console.warn('frescura_miembros:', error.message); return null; }
  return data || [];
}
export async function loadComunidades(){
  const { data, error } = await supabase.from('comunidad').select('*').eq('cliente_id', state.clienteId).order('nombre');
  if (error) throw error;
  return (data || []).filter(c => !c.oculta);   // db/047: las comunidades ocultas (el canal oficial "(general)") no se muestran en ningún lado
}
export async function crearComunidad(payload){
  const { error } = await supabase.from('comunidad').insert({ ...payload, cliente_id: state.clienteId });
  if (error) throw error;
}
export async function actualizarComunidad(id, payload){
  const { error } = await supabase.from('comunidad').update(payload).eq('id', id);
  if (error) throw error;
}
export async function loadMetaAdsMetrica(){
  const { data, error } = await supabase.from('meta_ads_metrica').select('*').eq('cliente_id', state.clienteId).order('fecha', { ascending:false });
  if (error) throw error;
  return data || [];
}
// Estas listas pueden tener más de 1000 filas y la API entrega hasta 1000 por pedido: se pide también el total real (count) para avisar cuando la lista está recortada.
export async function loadBaseLimpia(f){
  const q = supabase.from('base_limpia').select('*', { count: 'exact' }).eq('cliente_id', state.clienteId);
  const { data, error, count } = await aplicarFiltrosDatos(q, f, 'fecha_primer_contacto', 'comunidad_atribuida_id').order('fecha_primer_contacto', { ascending:false });
  if (error) throw error;
  return { filas: data || [], total: count ?? (data || []).length };
}
export async function loadEventoDeduplicado(f){
  const q = supabase.from('evento_deduplicado').select('*', { count: 'exact' }).eq('cliente_id', state.clienteId);
  const { data, error, count } = await aplicarFiltrosDatos(q, f, 'fecha_primer_contacto', 'comunidad_atribuida_id').order('fecha_primer_contacto', { ascending:false });
  if (error) throw error;
  return { filas: data || [], total: count ?? (data || []).length };
}
export async function loadEventoCrudo(f){
  const q = supabase.from('evento_crudo').select('*').eq('cliente_id', state.clienteId);
  const { data, error } = await aplicarFiltrosDatos(q, f, 'recibido_en', 'comunidad_id').order('recibido_en', { ascending:false }).limit(LIMITE_CRUDO);
  if (error) throw error;
  return data || [];
}

// Los rechazados guardan el id de comunidad que mandó el flow (comunidad_recibida): con una comunidad elegida se filtra por ese valor.
export async function loadIntentosRechazados(f){
  const q = supabase.from('webhook_intento').select('*').eq('cliente_id', state.clienteId);
  const { data, error } = await aplicarFiltrosDatos(q, f, 'creado_en', 'comunidad_recibida').order('creado_en', { ascending:false }).limit(LIMITE_CRUDO);
  if (error) return []; // si la tabla todavía no existe (db/007), Data_Cruda sigue mostrando los aceptados
  return data || [];
}

// Lecturas de los envíos de formularios de la landing (RPC de db/053 y siguientes).
export const LIMITE_FORMULARIOS = 1000;
export const LIMITE_RECHAZADOS_FORM = 500;
export async function loadRespuestasFormularios(f, limite = LIMITE_FORMULARIOS){
  const todas = !!state.formTodas;
  const { data, error } = todas
    ? await supabase.rpc('respuestas_formularios_todas', { p_desde: f.desde || null, p_hasta: f.hasta || null, p_limite: limite })
    : await supabase.rpc('respuestas_formularios', { p_cliente: state.clienteId, p_desde: f.desde || null, p_hasta: f.hasta || null, p_limite: limite });
  if (error) {
    if (error.code === 'PGRST202' || /Could not find the function/i.test(error.message || '')) return { falta: true };
    throw error;
  }
  return { filas: data || [] };
}
export async function loadRechazadosFormularios(f){
  const { data, error } = await supabase.rpc('envios_rechazados_formularios', { p_cliente: state.clienteId, p_desde: f.desde || null, p_hasta: f.hasta || null, p_limite: LIMITE_RECHAZADOS_FORM });
  if (error) { console.warn('envios_rechazados_formularios:', error.message); return null; } // si todavía no existe (db/053), las respuestas siguen igual
  return data || [];
}
