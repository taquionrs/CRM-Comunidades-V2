// Tema del CRM: "claro" es el de siempre desde la etapa 5; "oscuro" queda como opción en Configuración (quien ya lo eligió lo conserva).
// Es una preferencia de ESTE navegador (localStorage), como el orden del menú. Funciones sin dependencias salvo el documento que se les pasa.
export const CLAVE_TEMA = 'crm_v2_tema';
let temaMemoria = null;   // si el navegador no deja guardar, la preferencia vale hasta cerrar la pestaña
export function leerTema(){
  try { const v = localStorage.getItem(CLAVE_TEMA); return v === 'claro' || v === 'oscuro' ? v : (temaMemoria || 'claro'); } catch (_) { return temaMemoria || 'claro'; }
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
    <h3>Tema de colores</h3>
    <div class="sub">El tema claro (marcos negros, fondo blanco y un degradé de la marca en el área donde estás) es el que se ve por defecto. Si preferís el oscuro, apagá el interruptor. Es una preferencia de este navegador: no cambia lo que ven tus compañeros.</div>
    <label class="menu-cfg-fila" style="display:flex; align-items:center; gap:12px; margin-top:12px; cursor:pointer">
      <span class="sw"><input type="checkbox" role="switch" id="temaClaro" aria-label="Usar el tema claro" ${claro ? 'checked' : ''}><span class="sw-pista"></span></span>
      <span><b>Tema claro</b><span class="sub" style="display:block; margin:2px 0 0" id="temaEstado" role="status">${claro ? 'Prendido.' : 'Apagado: se ve el tema oscuro.'}</span></span>
    </label>
  </div>`;
}
// Solo para pruebas: olvida lo guardado en memoria.
export function olvidarTemaEnMemoria(){ temaMemoria = null; }
