// Canal de la persona (WhatsApp o Instagram) y el aviso de dónde viene el campo Nombre. Módulo nativo (PR 8).
import { esc } from './formato.js';

/* Canal de la persona: el identificador es un teléfono (WhatsApp) o "ig:<id>" (Instagram), ver db/008 */
export const esInstagram = id => String(id ?? '').startsWith('ig:');
export const canalPill = id => esInstagram(id) ? '<span class="pill pill-ig">Instagram</span>' : '<span class="pill">WhatsApp</span>';
export const idVisible = (id, payload) => {
  const user = payload && payload.contact && payload.contact.ig_username;
  return esInstagram(id) && user ? '@' + user : id;
};
/* Aviso de dónde viene el campo "Nombre": ⓘ en el encabezado (hover) + nota visible bajo el título */
export const NOMBRE_ORIGEN = 'Nombre: user name de WhatsApp o Instagram de la persona (según el canal). Lo envía ManyChat tal cual lo tiene el perfil; puede ser un alias, un emoji o un punto, y no es un dato verificado.';
export const thNombre = `<th>Nombre <span class="hint" title="${esc(NOMBRE_ORIGEN)}">ⓘ</span></th>`;
export const notaNombre = `<div class="nota-campo">ⓘ ${esc(NOMBRE_ORIGEN)}</div>`;
