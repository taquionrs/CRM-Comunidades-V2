// Lectura para Pulso («Vista general» de Pulso = copia de lectura de este CRM). Lógica sin dependencias de Deno: la prueba
// tests/pulso-lectura.test.mjs la corre con Node y un acceso a la base simulado. index.ts solo conecta la base y llama a `atender`.
//
// Por qué una función aparte y no `panel-data`: panel-data acepta la clave de servicio de Supabase, que da acceso total a la base.
// A Pulso NO se le da esa clave: tiene un token propio (PULSO_LECTURA_TOKEN), de solo lectura y limitado a estas cuatro consultas.
//
// GET ?recurso=semaforo                                  → semaforo_clientes()
// GET ?recurso=video&cliente=<slug>&desde=&hasta=[&comunidad=<uuid>]  → video_por_anuncio(...)
// GET ?recurso=embudo&cliente=<slug>&desde=&hasta=       → embudo_cliente(...)
// GET ?recurso=eventos&cliente=<slug>&desde=&hasta=      → eventos_landing_cliente(...)
// Respuesta: { timestamp_update, ultimo_dia_meta, datos }. Errores: 401 sin token o token malo, 400 parámetros, 404 cliente,
// 405 método, 429 demasiados pedidos, 503 función cerrada (no hay PULSO_LECTURA_TOKEN) o base caída.
// Sin datos personales: solo agregados (nada de nombres ni teléfonos de personas). El token no se escribe en respuestas ni en logs.

export const RECURSOS = ["semaforo", "video", "embudo", "eventos"];
export const MAX_PEDIDOS_POR_MINUTO = 60;
export const MAX_DIAS = 366;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const esFecha = (v) => typeof v === "string" && ISO.test(v) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;

/** Compara dos textos en tiempo constante: se comparan los resúmenes SHA-256 (siempre del mismo largo), sin cortar en la primera diferencia. */
export async function igualesSeguro(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(String(a))), crypto.subtle.digest("SHA-256", enc.encode(String(b)))]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let dif = 0;
  for (let i = 0; i < u.length; i++) dif |= u[i] ^ v[i];
  return dif === 0;
}

/** Tope de pedidos por minuto (en memoria de esta instancia: alcanza para una sola pantalla que consulta cada tanto). */
export function crearLimitador({ max = MAX_PEDIDOS_POR_MINUTO, ventanaMs = 60000, ahora = () => Date.now() } = {}) {
  let marcas = [];
  return () => {
    const t = ahora();
    marcas = marcas.filter((m) => t - m < ventanaMs);
    if (marcas.length >= max) return false;
    marcas.push(t);
    return true;
  };
}

/** Interpreta y valida los parámetros. Devuelve el pedido o { error, status }. */
export function interpretarPedido(url) {
  const sp = new URL(url).searchParams;
  const recurso = sp.get("recurso") || "";
  if (!RECURSOS.includes(recurso)) return { error: "El recurso tiene que ser semaforo, video, embudo o eventos.", status: 400 };
  if (recurso === "semaforo") return { recurso };
  const cliente = sp.get("cliente") || "";
  if (!SLUG.test(cliente)) return { error: "Falta el cliente (slug).", status: 400 };
  const desde = sp.get("desde") || "";
  const hasta = sp.get("hasta") || "";
  if (!esFecha(desde) || !esFecha(hasta)) return { error: "desde y hasta tienen que ser fechas AAAA-MM-DD.", status: 400 };
  if (desde > hasta) return { error: "desde no puede ser posterior a hasta.", status: 400 };
  const dias = (Date.parse(hasta + "T00:00:00Z") - Date.parse(desde + "T00:00:00Z")) / 86400000 + 1;
  if (dias > MAX_DIAS) return { error: `El período no puede pasar de ${MAX_DIAS} días.`, status: 400 };
  let comunidad = null;
  if (recurso === "video" && sp.get("comunidad")) {
    comunidad = sp.get("comunidad");
    if (!UUID.test(comunidad)) return { error: "La comunidad no es válida.", status: 400 };
  }
  return { recurso, cliente, desde, hasta, comunidad };
}

const respuesta = (cuerpo, status = 200) => ({ status, cuerpo });

/**
 * Atiende un pedido. `deps`:
 *   token                       PULSO_LECTURA_TOKEN (vacío = función cerrada)
 *   limitador()                 true si todavía puede responder
 *   buscarCliente(slug)         → { id } | null   (solo clientes activos)
 *   semaforo()                  → filas de semaforo_clientes()
 *   consultar(recurso, args)    → filas de la función de base del recurso (args: { cliente, desde, hasta, comunidad })
 *   ultimoDiaMeta(clienteId)    → 'AAAA-MM-DD' | null
 *   ahora()                     → Date
 * Devuelve { status, cuerpo }.
 */
export async function atender(req, deps) {
  if (req.method !== "GET") return respuesta({ error: "Método no soportado, usar GET." }, 405);
  if (!deps.token) return respuesta({ error: "La conexión con Pulso está apagada: falta cargar PULSO_LECTURA_TOKEN." }, 503);
  const recibido = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!recibido || !(await igualesSeguro(recibido, deps.token))) return respuesta({ error: "Token inválido." }, 401);
  if (!deps.limitador()) return respuesta({ error: "Demasiados pedidos seguidos: probá de nuevo en un minuto." }, 429);

  const p = interpretarPedido(req.url);
  if (p.error) return respuesta({ error: p.error }, p.status);

  try {
    if (p.recurso === "semaforo") {
      const filas = await deps.semaforo();
      const datos = filas.map(({ cliente_id, ...resto }) => resto); // el id interno no sale del CRM
      const ultimo = datos.map((f) => f.ultimo_dia_meta).filter(Boolean).sort().pop() ?? null;
      return respuesta({ timestamp_update: deps.ahora().toISOString(), ultimo_dia_meta: ultimo, datos });
    }
    const cli = await deps.buscarCliente(p.cliente);
    if (!cli) return respuesta({ error: "No existe un cliente activo con ese nombre." }, 404);
    const [datos, ultimo] = await Promise.all([
      deps.consultar(p.recurso, { cliente: cli.id, desde: p.desde, hasta: p.hasta, comunidad: p.comunidad }),
      deps.ultimoDiaMeta(cli.id),
    ]);
    return respuesta({ timestamp_update: deps.ahora().toISOString(), ultimo_dia_meta: ultimo ?? null, datos });
  } catch {
    // No se devuelve el detalle del error de la base: puede traer nombres internos.
    return respuesta({ error: "No se pudo leer la base del CRM." }, 503);
  }
}
