// Tema del CRM (etapa 1 del lienzo claro): "oscuro" es el de siempre; "claro" es opcional y se prende en Configuración.
// Es una preferencia de ESTE navegador (localStorage), como el orden del menú. Funciones sin dependencias salvo el documento que se les pasa.
export const CLAVE_TEMA = 'crm_v2_tema';
let temaMemoria = null;   // si el navegador no deja guardar, la preferencia vale hasta cerrar la pestaña
export function leerTema(){
  try { const v = localStorage.getItem(CLAVE_TEMA); return v === 'claro' || v === 'oscuro' ? v : (temaMemoria || 'oscuro'); } catch (_) { return temaMemoria || 'oscuro'; }
}
export function guardarTema(tema){
  const t = tema === 'claro' ? 'claro' : 'oscuro';
  temaMemoria = t;
  try { localStorage.setItem(CLAVE_TEMA, t); return true; } catch (_) { return false; }
}
// Marca el documento: las reglas de colores del tema claro cuelgan de la clase "tema-claro".
export function aplicarTema(tema, doc = document){
  doc.documentElement.classList.toggle('tema-claro', tema === 'claro');
}
export function renderTemaConfig(tema){
  const claro = tema === 'claro';
  return `<div class="card" style="max-width:760px">
    <h3>Tema de colores <span class="badge-warn" style="font-size:10.5px; padding:1px 7px; border-radius:99px; border:1px solid; margin-left:6px">En prueba</span></h3>
    <div class="sub">Probá el tema claro: marcos negros, fondo blanco y un degradé de la marca en el área donde estás. Lo estamos sumando por etapas: todavía hay pantallas con detalles oscuros. Podés volver al oscuro cuando quieras. Es una preferencia de este navegador: no cambia lo que ven tus compañeros.</div>
    <label class="menu-cfg-fila" style="display:flex; align-items:center; gap:12px; margin-top:12px; cursor:pointer">
      <span class="sw"><input type="checkbox" role="switch" id="temaClaro" aria-label="Usar el tema claro" ${claro ? 'checked' : ''}><span class="sw-pista"></span></span>
      <span><b>Tema claro</b><span class="sub" style="display:block; margin:2px 0 0" id="temaEstado" role="status">${claro ? 'Prendido.' : 'Apagado: se ve el tema oscuro de siempre.'}</span></span>
    </label>
  </div>`;
}
// Solo para pruebas: olvida lo guardado en memoria.
export function olvidarTemaEnMemoria(){ temaMemoria = null; }
