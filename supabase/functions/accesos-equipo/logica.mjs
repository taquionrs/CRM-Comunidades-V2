// El pedido HTTP de la función accesos-equipo, sin nada de Deno para probarlo con Node (tests/accesos-equipo.test.mjs).
// Lo que hace la reconciliación está en _shared/equipo.mjs (reconciliar); acá solo se decide quién la puede pedir y qué se contesta.

import { crearLocal, mismaClave, reconciliar } from "../_shared/equipo.mjs";
import { crearCentral } from "../_shared/equipo-central.mjs";

const json = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/**
 * @param {object} o
 * @param {Record<string, string|undefined>} o.env   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y, si está, EQUIPO_DATABASE_URL.
 * @param {Function} [o.postgres]                    postgres.js ya cargado (las pruebas).
 * @param {Function} [o.cargarPostgres]              O cómo cargarlo cuando haga falta (index.ts).
 */
export function crearManejador({ env, postgres = null, cargarPostgres = null, fetchFn = fetch, avisar = console.error }) {
  const supabaseUrl = String(env.SUPABASE_URL || "");
  const serviceKey = String(env.SUPABASE_SERVICE_ROLE_KEY || "");

  return async function manejar(req) {
    if (req.method !== "POST") return json({ error: "Método no soportado, usar POST" }, 405);
    // Solo la clave de servicio: la manda la tarea programada (db/078), que la lee del Vault. No hay sesión de panel que valga acá,
    // porque esto cambia quién entra al CRM.
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!(await mismaClave(token, serviceKey))) return json({ error: "Esta función solo se llama con la clave de servicio." }, 401);
    if (!supabaseUrl) return json({ error: "Falta SUPABASE_URL." }, 500);

    // Sin EQUIPO_DATABASE_URL no hay central: reconciliar contesta «apagado» sin tocar nada.
    const central = crearCentral({ url: env.EQUIPO_DATABASE_URL, postgres, cargarPostgres });
    try {
      const r = await reconciliar({ central, local: crearLocal({ supabaseUrl, serviceKey, fetchFn }), avisar });
      // Un estado distinto de 200 queda a la vista en net._http_response, que es donde se mira cómo le fue a la tarea programada.
      return json(r, r.ok ? 200 : r.estado === "sin_respuesta" ? 503 : 500);
    } catch (e) {
      avisar(`equipo: la reconciliación falló: ${e?.message ?? e}`);
      return json({ ok: false, estado: "error", error: "La reconciliación falló. El detalle está en el registro de la función." }, 500);
    } finally {
      // La conexión no se deja abierta hasta la próxima corrida: ocuparía un lugar del pooler sin usarlo.
      await central?.cerrar();
    }
  };
}
