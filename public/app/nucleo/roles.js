// Qué ve cada rol (specs/2026-10-21-sso-cloudflare-y-roles.md). Quien decide es la base (db/031): esto solo evita mostrar
// pestañas, columnas y botones que para el rol General vendrían vacíos o fallarían. Funciones puras: reciben el acceso de la sesión.
// Módulo nativo (PR 2 de la modularización).
export const TABS_SOLO_MARKETING = ['resumen', 'base_limpia', 'contactos', 'cruces', 'mapa', 'ingresos', 'dedup', 'crudo', 'formularios', 'integraciones', 'encuentros', 'destacadas', 'activacion'];
export const esMarketingDe = (acceso) => !!acceso && acceso.rol === 'marketing';
export const esAdminDe = (acceso) => !!acceso && acceso.admin === true;
export function tabsVisiblesDe(tabs, acceso){
  return [...tabs.filter(t => esMarketingDe(acceso) || !TABS_SOLO_MARKETING.includes(t.key)),
          ...(esAdminDe(acceso) ? [{ key:'usuarios', label:'Usuarios' }] : [])];
}
export const ROL_LABEL = { marketing:'Marketing', general:'General' };
