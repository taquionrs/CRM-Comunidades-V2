// Celdas de CSV seguras para Excel: funciones puras. Módulo nativo; las pruebas lo importan directo.
// Toda celda va entre comillas. Si empieza con = + - @ (o tab/CR) se antepone ' para que Excel no la ejecute como fórmula
// (los nombres de perfil los escribe cualquiera).
export function celdaCsv(v){
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
// Un teléfono (solo dígitos) va como ="…" para que Excel lo muestre completo y no como 5,49E+12.
export const celdaContacto = id => /^\d{8,}$/.test(String(id ?? '')) ? '="' + id + '"' : celdaCsv(id);
