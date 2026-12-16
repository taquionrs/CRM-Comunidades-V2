// Lógica pura de la función "meta-anuncios" (PR #71, ampliada en PR #188): qué campos se piden a Windsor por anuncio y cómo se
// preparan las filas para la base. JavaScript plano para probarla con Node: tests/meta-anuncios.test.mjs. La importa index.ts.

export const CAMPO_CLICS_ENLACE = "actions_link_click";
export const CAMPO_CONVERSACIONES = "actions_onsite_conversion_messaging_conversation_started_7d";

/** Campos que siempre se piden (sin ellos no hay anuncio que guardar). */
export const CAMPOS_BASE = [
  "date", "account_id", "campaign", "adset_name", "ad_id", "ad_name", "spend", "impressions", "clicks", CAMPO_CONVERSACIONES,
];

/**
 * Campos opcionales: la clave es el nombre que espera la base (lc, reach, v3, tp, pv, fol) y el valor, los ids de Windsor que se
 * prueban en orden (el primero que Windsor acepte). Si Windsor rechaza uno, el resto se guarda igual y ese queda NULL (no 0).
 *   lc    clics en el enlace            reach alcance
 *   v3    reproducciones de 3 s         tp    ThruPlays (15 s)
 *   pv    visitas al perfil de IG       fol   seguidores nuevos de IG
 * Los ids vienen de la lista oficial https://connectors.windsor.ai/facebook/fields; el de ThruPlay tiene dos variantes en la
 * documentación de Windsor y todavía no se confirmó cuál acepta la cuenta: por eso hay candidatos.
 */
export const CAMPOS_OPCIONALES = {
  lc: [CAMPO_CLICS_ENLACE],
  reach: ["reach"],
  v3: ["actions_video_view"],
  tp: ["video_thruplay_watched_actions_video_view", "video_thruplay_watched_actions"],
  pv: ["instagram_profile_visits"],
  fol: ["instagram_profile_follow"],
};

/** Todos los campos (primer candidato de cada opcional): lo que se pide la primera vez. */
export const CAMPOS_ANUNCIO = [...CAMPOS_BASE, ...Object.values(CAMPOS_OPCIONALES).map((c) => c[0])];
/** Los mismos sin los clics en el enlace (versión de emergencia histórica). */
export const CAMPOS_ANUNCIO_SIN_ENLACE = CAMPOS_ANUNCIO.filter((c) => c !== CAMPO_CLICS_ENLACE);

/** Lista a pedir = base + el id aceptado de cada opcional. `aceptados`: { clave: idDeWindsor }. */
export function camposConAceptados(aceptados) {
  return [...CAMPOS_BASE, ...Object.values(aceptados ?? {}).filter(Boolean)];
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v) => (v == null ? "" : String(v));
const numero = (v) => (v == null || v === "" ? "0" : String(v));
/** Primer candidato que la fila trae con valor; "" = el dato no llegó (la base lo guarda como NULL, no como 0). */
const opcional = (f, candidatos) => {
  for (const c of candidatos) if (f[c] != null && f[c] !== "") return String(f[c]);
  return "";
};

/** Filas de Windsor → filas para meta_anuncios_aplicar. Descarta las que no tienen una fecha válida (con ad_id vacío se conservan: la base las cuenta). */
export function prepararFilasAnuncio(datos) {
  const out = [];
  for (const f of datos ?? []) {
    const d = String(f.date ?? "").slice(0, 10);
    if (!FECHA.test(d)) continue;
    out.push({
      d,
      account_id: f.account_id == null ? null : String(f.account_id),
      campaign: texto(f.campaign),
      adset_name: texto(f.adset_name),
      ad_id: texto(f.ad_id).trim(),
      ad_name: texto(f.ad_name),
      spend: numero(f.spend),
      impressions: numero(f.impressions),
      clicks: numero(f.clicks),
      lc: opcional(f, CAMPOS_OPCIONALES.lc),
      conv: numero(f[CAMPO_CONVERSACIONES]),
      reach: opcional(f, CAMPOS_OPCIONALES.reach),
      v3: opcional(f, CAMPOS_OPCIONALES.v3),
      tp: opcional(f, CAMPOS_OPCIONALES.tp),
      pv: opcional(f, CAMPOS_OPCIONALES.pv),
      fol: opcional(f, CAMPOS_OPCIONALES.fol),
    });
  }
  return out;
}
