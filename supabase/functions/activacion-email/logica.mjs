// Activación (Email): capa común y elección del PROVEEDOR de email. El resto de la función (index.ts) y las pruebas hablan con este contrato;
// cada proveedor vive en su propio archivo y es el único que conoce la API de su servicio. Para sumar otro (MailerLite, Brevo, MailerSend...):
//   1. crear proveedor-<nombre>.mjs que exporte lo mismo que proveedor-mailchimp.mjs (contrato de abajo);
//   2. agregarlo a PROVEEDORES;
//   3. cargar el secreto EMAIL_PROVEEDOR=<nombre> (sin él, se usa mailchimp) y la clave del nuevo proveedor.
//
// CONTRATO de un proveedor:
//   VARIABLE_CLAVE                                                   nombre del secreto de Supabase con su clave
//   leerEstado(clave)                                                → { conectado, cuenta, servidor, audiencias:[{id,nombre,contactos,tieneBarrio}], campanas:[...] } | { conectado:false, error }
//   crearCampoBarrio({ clave, audiencia })                           → { ok, yaExistia } | { ok:false, error }   (escribe)
//   subirAudiencia({ clave, audiencia, destinatarios, clienteSlug }) → { ok, enviados, nuevos, actualizados, errores } | { ok:false, error }   (escribe; nunca re-suscribe a quien se dio de baja)
import * as mailchimp from "./proveedor-mailchimp.mjs";

export const PROVEEDORES = { mailchimp };
export const PROVEEDOR_POR_OMISION = "mailchimp";

/** El proveedor pedido (por omisión, Mailchimp). Null si el nombre no existe. */
export function proveedorDe(nombre) {
  const n = String(nombre ?? "").trim().toLowerCase() || PROVEEDOR_POR_OMISION;
  return Object.prototype.hasOwnProperty.call(PROVEEDORES, n) ? PROVEEDORES[n] : null;
}

// Compatibilidad: lo que ya importaban las pruebas y otros módulos.
export const { VARIABLE_CLAVE, leerEstado, crearCampoBarrio, subirAudiencia, servidorDe, mensajeDeError } = mailchimp;
