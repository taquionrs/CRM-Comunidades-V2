// Pruebas de la función «pulso-lectura» (supabase/functions/pulso-lectura/logica.mjs): lectura para la Vista general de Pulso.
// La base se simula con funciones falsas. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { atender, crearLimitador, igualesSeguro, interpretarPedido, MAX_PEDIDOS_POR_MINUTO } from "../supabase/functions/pulso-lectura/logica.mjs";

const TOKEN = "t".repeat(43);
const CLI = { id: "11111111-1111-1111-1111-111111111111" };
const AHORA = new Date("2026-12-18T15:00:00Z");

function deps(extra = {}) {
  const llamadas = [];
  const d = {
    token: TOKEN,
    limitador: () => true,
    ahora: () => AHORA,
    buscarCliente: async (slug) => (slug === "el-enjambre" ? CLI : null),
    semaforo: async () => [
      { cliente_id: "x", nombre: "El Enjambre", slug: "el-enjambre", rojas: 1, amarillas: 0, otras: 0, principal: "Falta cargar miembros", ultimo_dia_meta: "2026-12-17" },
      { cliente_id: "y", nombre: "La Escapada", slug: "la-escapada", rojas: 0, amarillas: 1, otras: 0, principal: null, ultimo_dia_meta: "2026-12-16" },
    ],
    consultar: async (recurso, args) => { llamadas.push({ recurso, args }); return [{ ok: recurso }]; },
    ultimoDiaMeta: async () => "2026-12-17",
    ...extra,
  };
  return { d, llamadas };
}
const pedir = (query, { metodo = "GET", token = TOKEN } = {}) =>
  new Request(`https://crm.example.co/functions/v1/pulso-lectura?${query}`, { method: metodo, headers: token ? { Authorization: `Bearer ${token}` } : {} });
const RANGO = "desde=2026-12-01&hasta=2026-12-07";

test("seguridad: sin token cargado la función queda cerrada (503); sin token o con token malo, 401", async () => {
  const { d } = deps({ token: "" });
  assert.equal((await atender(pedir("recurso=semaforo"), d)).status, 503);
  const ok = deps().d;
  assert.equal((await atender(pedir("recurso=semaforo", { token: "" }), ok)).status, 401);
  assert.equal((await atender(pedir("recurso=semaforo", { token: "otro-token" }), ok)).status, 401);
  assert.equal((await atender(pedir("recurso=semaforo", { token: TOKEN + "x" }), ok)).status, 401);
  assert.equal((await atender(pedir("recurso=semaforo"), ok)).status, 200);
});

test("seguridad: solo GET y la respuesta nunca incluye el token", async () => {
  const { d } = deps();
  for (const metodo of ["POST", "PUT", "DELETE"]) assert.equal((await atender(pedir("recurso=semaforo", { metodo }), d)).status, 405);
  for (const q of ["recurso=semaforo", `recurso=video&cliente=el-enjambre&${RANGO}`, "recurso=nada", `recurso=embudo&cliente=no-existe&${RANGO}`]) {
    const r = await atender(pedir(q), d);
    assert.ok(!JSON.stringify(r).includes(TOKEN));
  }
  // ni siquiera cuando la base falla con un mensaje que lo contenga
  const rota = deps({ semaforo: async () => { throw new Error(`explotó con ${TOKEN}`); } }).d;
  const r = await atender(pedir("recurso=semaforo"), rota);
  assert.equal(r.status, 503);
  assert.ok(!JSON.stringify(r).includes(TOKEN));
});

test("igualesSeguro: iguales sí, distintos no (también de otro largo)", async () => {
  assert.equal(await igualesSeguro("abc", "abc"), true);
  assert.equal(await igualesSeguro("abc", "abd"), false);
  assert.equal(await igualesSeguro("abc", "abcd"), false);
  assert.equal(await igualesSeguro("", "abc"), false);
});

test("límite: pasado el tope por minuto responde 429 y se libera al pasar la ventana", async () => {
  let t = 0;
  const lim = crearLimitador({ max: 3, ventanaMs: 60000, ahora: () => t });
  assert.deepEqual([lim(), lim(), lim(), lim()], [true, true, true, false]);
  t = 61000;
  assert.equal(lim(), true);
  const { d } = deps({ limitador: () => false });
  assert.equal((await atender(pedir("recurso=semaforo"), d)).status, 429);
  assert.equal(MAX_PEDIDOS_POR_MINUTO, 60);
});

test("parámetros: recurso, cliente y fechas inválidos dan 400", async () => {
  const { d } = deps();
  for (const q of [
    "recurso=otra-cosa",
    "",
    `recurso=video&${RANGO}`, // sin cliente
    `recurso=video&cliente=El%20Enjambre&${RANGO}`, // slug inválido
    "recurso=video&cliente=el-enjambre&desde=2026-12-07&hasta=2026-12-01", // al revés
    "recurso=video&cliente=el-enjambre&desde=2026-02-30&hasta=2026-03-01", // fecha imposible
    "recurso=video&cliente=el-enjambre&desde=2025-01-01&hasta=2026-12-18", // más de un año
    "recurso=embudo&cliente=el-enjambre&desde=ayer&hasta=hoy",
    `recurso=video&cliente=el-enjambre&${RANGO}&comunidad=no-es-uuid`,
  ]) assert.equal((await atender(pedir(q), d)).status, 400, q);
  assert.equal(interpretarPedido(`https://x.co/f?recurso=video&cliente=el-enjambre&${RANGO}&comunidad=22222222-2222-2222-2222-222222222222`).comunidad, "22222222-2222-2222-2222-222222222222");
});

test("cliente inexistente o inactivo: 404 y no se consulta nada", async () => {
  const { d, llamadas } = deps();
  const r = await atender(pedir(`recurso=embudo&cliente=fantasma&${RANGO}`), d);
  assert.equal(r.status, 404);
  assert.equal(llamadas.length, 0);
});

test("semáforo: devuelve las filas sin el id interno y el último día de Meta más reciente", async () => {
  const r = await atender(pedir("recurso=semaforo"), deps().d);
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.timestamp_update, AHORA.toISOString());
  assert.equal(r.cuerpo.ultimo_dia_meta, "2026-12-17");
  assert.equal(r.cuerpo.datos.length, 2);
  assert.ok(r.cuerpo.datos.every((f) => !("cliente_id" in f)));
  assert.equal(r.cuerpo.datos[0].slug, "el-enjambre");
});

test("video, embudo y eventos: traducen el slug al id y pasan el período a la función de base", async () => {
  const { d, llamadas } = deps();
  for (const recurso of ["video", "embudo", "eventos"]) {
    const r = await atender(pedir(`recurso=${recurso}&cliente=el-enjambre&${RANGO}`), d);
    assert.equal(r.status, 200);
    assert.deepEqual(r.cuerpo.datos, [{ ok: recurso }]);
    assert.equal(r.cuerpo.ultimo_dia_meta, "2026-12-17");
  }
  assert.deepEqual(llamadas.map((l) => l.recurso), ["video", "embudo", "eventos"]);
  assert.deepEqual(llamadas[0].args, { cliente: CLI.id, desde: "2026-12-01", hasta: "2026-12-07", comunidad: null });
});

test("base caída: 503 con un mensaje general (sin el detalle del error)", async () => {
  const { d } = deps({ consultar: async () => { throw new Error('relation "crm_comunidades_v2.secreta" does not exist'); } });
  const r = await atender(pedir(`recurso=video&cliente=el-enjambre&${RANGO}`), d);
  assert.equal(r.status, 503);
  assert.ok(!JSON.stringify(r.cuerpo).includes("secreta"));
});
