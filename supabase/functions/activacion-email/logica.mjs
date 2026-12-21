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
//   enviarPrueba({ clave, campana, emails })                         → { ok, enviados } | { ok:false, error }   (manda UN email de prueba del borrador a esos emails; nunca a la audiencia)
//   crearBorrador({ clave, audiencia, emails, asunto, titulo, texto, html? })  → { ok, campana, enlace, destinatarios, listo, problemas } | { ok:false, error }   (escribe; crea un BORRADOR, nunca envía)
//   segmentoDeCliente / crearCampanaDeCliente / datosDeCampana / enviarCampana   ENVÍO REAL a la audiencia de un cliente (etapa 2; solo en proveedor-<nombre>-envio.mjs)
//   subirAudiencia({ clave, audiencia, destinatarios, clienteSlug }) → { ok, enviados, nuevos, actualizados, errores } | { ok:false, error }   (escribe; nunca re-suscribe a quien se dio de baja)
import * as mailchimpBase from "./proveedor-mailchimp.mjs";
import * as mailchimpEnvio from "./proveedor-mailchimp-envio.mjs";

const mailchimp = { ...mailchimpBase, ...mailchimpEnvio };
export const PROVEEDORES = { mailchimp };
export const PROVEEDOR_POR_OMISION = "mailchimp";

/** El proveedor pedido (por omisión, Mailchimp). Null si el nombre no existe. */
export function proveedorDe(nombre) {
  const n = String(nombre ?? "").trim().toLowerCase() || PROVEEDOR_POR_OMISION;
  return Object.prototype.hasOwnProperty.call(PROVEEDORES, n) ? PROVEEDORES[n] : null;
}

// Compatibilidad: lo que ya importaban las pruebas y otros módulos.
export const { VARIABLE_CLAVE, leerEstado, crearCampoBarrio, subirAudiencia, crearBorrador, enviarPrueba, problemaDeHtml, servidorDe, mensajeDeError,
  segmentoDeCliente, crearCampanaDeCliente, datosDeCampana, enviarCampana } = mailchimp;

/** MODO PRUEBA: arma destinatarios solo con los emails indicados (máx. 5), sin leer a nadie del CRM. Devuelve { ok, destinatarios } o { ok:false, error }. */
export const MAX_PRUEBA = 5;
export function destinatariosDePrueba(emails) {
  if (!Array.isArray(emails) || !emails.length) return { ok: false, error: "Falta la lista de emails de prueba." };
  const lista = [...new Set(emails.map((e) => String(e ?? "").trim().toLowerCase()))];
  if (lista.length > MAX_PRUEBA) return { ok: false, error: `El modo prueba admite hasta ${MAX_PRUEBA} emails.` };
  const mala = lista.find((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (mala) return { ok: false, error: "Uno de los emails de prueba no es válido." };
  return { ok: true, destinatarios: lista.map((email) => ({ email, nombre: "Prueba CRM", barrio: "Prueba" })) };
}
