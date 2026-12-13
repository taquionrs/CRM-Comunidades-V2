// Tema del CRM: tres opciones. «marca» (marcos negros, lienzo blanco y área activa en blanco) es la de siempre desde ahora;
// «degrade» es la misma con el degradé de la marca en el área activa; «oscuro» queda para quien ya lo eligió.
// Es una preferencia de ESTE navegador (localStorage), como el orden del menú. Funciones sin dependencias salvo el documento que se les pasa.
export const CLAVE_TEMA = 'crm_v2_tema';
export const TEMAS = [
  { id: 'marca', nombre: 'Marca Taquion', detalle: 'Marcos negros, fondo blanco y el área donde estás resaltada en blanco. Es la que se ve por defecto.' },
  { id: 'degrade', nombre: 'Marca con degradé', detalle: 'Igual, pero el área donde estás lleva el degradé fucsia y naranja de la marca.' },
  { id: 'oscuro', nombre: 'Oscuro', detalle: 'El tema oscuro de antes.' },
];
let temaMemoria = null;   // si el navegador no deja guardar, la preferencia vale hasta cerrar la pestaña
const valido = (v) => (v === 'claro' ? 'marca' : TEMAS.some(t => t.id === v) ? v : null);   // 'claro' fue el valor del tema claro anterior
export function leerTema(){
  try { return valido(localStorage.getItem(CLAVE_TEMA)) || temaMemoria || 'marca'; } catch (_) { return temaMemoria || 'marca'; }
}
export function guardarTema(tema){
  const t = valido(tema) || 'marca';
  temaMemoria = t;
  try { localStorage.setItem(CLAVE_TEMA, t); return true; } catch (_) { return false; }
}
// Marca el documento: los colores claros cuelgan de "tema-claro" (marca y degradé) y el degradé, además, de "tema-degrade".
export function aplicarTema(tema, doc = document){
  const t = valido(tema) || 'marca';
  doc.documentElement.classList.toggle('tema-claro', t !== 'oscuro');
  doc.documentElement.classList.toggle('tema-degrade', t === 'degrade');
}
export function renderTemaConfig(tema){
  const actual = valido(tema) || 'marca';
  return `<div class="card" style="max-width:760px">
    <h3>Tema de colores</h3>
    <div class="sub">Elegí cómo se ve el CRM. Es una preferencia de este navegador: no cambia lo que ven los demás.</div>
    <div role="radiogroup" aria-label="Tema de colores" style="display:flex; flex-direction:column; gap:8px; margin-top:12px">
      ${TEMAS.map(t => `<label style="display:flex; align-items:flex-start; gap:10px; cursor:pointer"><input type="radio" name="temaOpcion" value="${t.id}" ${t.id === actual ? 'checked' : ''}>
        <span><b>${t.nombre}</b>${t.id === 'marca' ? ' <span class="sub">(predeterminado)</span>' : ''}<span class="sub" style="display:block; margin:2px 0 0">${t.detalle}</span></span></label>`).join('')}
    </div>
    <div class="sub" id="temaEstado" role="status" style="margin-top:8px"></div>
  </div>`;
}
// Solo para pruebas: olvida lo guardado en memoria.
export function olvidarTemaEnMemoria(){ temaMemoria = null; }
