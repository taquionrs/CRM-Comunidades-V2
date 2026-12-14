import test from "node:test";
import assert from "node:assert/strict";
import { parseEnv, loadConfig } from "../src/config.js";
import { enmascarar } from "../src/privacidad.js";
import { estado } from "../src/tools/estado.js";

test("parseEnv ignora comentarios y comillas", () => {
  assert.deepEqual(parseEnv("# x\nA=1\nB=\"dos\"\n\nC = 3 "), { A: "1", B: "dos", C: "3" });
});
test("loadConfig: el entorno manda sobre el archivo y se limpia la barra final", () => {
  const c = loadConfig({ SUPABASE_URL: "https://x.supabase.co/" } as any, "no-existe");
  assert.equal(c.supabaseUrl, "https://x.supabase.co");
  assert.equal(c.supabaseKey, undefined);
});
test("enmascarar oculta correos y teléfonos, también anidados", () => {
  const r = enmascarar({ a: "juan.perez@gmail.com", b: [{ t: "+54 9 11 5555-1234" }], n: 5, ok: "hola" });
  assert.equal(r.a, "j***@gmail.com");
  assert.equal(r.b[0].t, "***234");
  assert.equal(r.n, 5); assert.equal(r.ok, "hola");
});
test("taquion_estado nunca devuelve el valor de las claves", async () => {
  const fetch: any = async () => new Response("[]", { status: 200 });
  const out: any = await estado.run({}, { config: { supabaseUrl: "https://x", supabaseKey: "SECRETO-123", windsorKey: "SECRETO-456" }, fetch });
  assert.equal(out.servicios.supabase.ok, true);
  assert.equal(JSON.stringify(out).includes("SECRETO"), false);
  assert.deepEqual(out.claves_cargadas, { SUPABASE_URL: true, SUPABASE_SERVICE_ROLE_KEY: true, WINDSOR_API_KEY: true });
});
test("taquion_estado sin claves avisa sin llamar a nadie", async () => {
  const fetch: any = async () => { throw new Error("no debía llamar"); };
  const out: any = await estado.run({}, { config: {}, fetch });
  assert.equal(out.servicios.supabase.ok, false);
});
