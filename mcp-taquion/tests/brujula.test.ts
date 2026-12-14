import test from "node:test";
import assert from "node:assert/strict";
import { respuestasFormularios, tests as testsTool, linksUtm, estadoPaginas } from "../src/tools/brujula.js";
import { formatear } from "../src/tool.js";

const cfg = { supabaseUrl: "https://x.supabase.co", supabaseKey: "K" };
function falso(respuesta: unknown) {
  const llamadas: { url: string; body: any; headers: any }[] = [];
  const fetch: any = async (url: string, init: any) => { llamadas.push({ url, body: init?.body ? JSON.parse(init.body) : null, headers: init?.headers }); return new Response(JSON.stringify(respuesta), { status: 200 }); };
  return { ctx: { config: cfg, fetch }, llamadas };
}

test("respuestas: pide forms_list con los filtros y cuenta por página", async () => {
  const { ctx, llamadas } = falso([{ landing: "el-enjambre", answers: { email: "ana@mail.com" } }, { landing: "el-enjambre" }, { landing: "la-comunidad" }]);
  const r: any = await respuestasFormularios.run({ landing: "el-enjambre", desde: "2026-12-14" }, ctx);
  assert.equal(llamadas[0].url, "https://x.supabase.co/rest/v1/rpc/landings_admin");
  assert.deepEqual(llamadas[0].body, { p_op: "forms_list", p_args: { landing: "el-enjambre", form_id: null, desde: "2026-12-14", limit: 30 } });
  assert.deepEqual(r.por_pagina, { "el-enjambre": 2, "la-comunidad": 1 });
});
test("respuestas: el correo sale enmascarado salvo completo", () => {
  const datos = { respuestas: [{ answers: { email: "ana@mail.com" } }] };
  assert.ok(formatear(datos, true, false).includes("a***@mail.com"));
  assert.ok(formatear(datos, true, true).includes("ana@mail.com"));
});
test("tests: filtra por estado", async () => {
  const { ctx } = falso([{ key: "a", status: "running" }, { key: "b", status: "paused" }]);
  const r: any = await testsTool.run({ estado: "running" }, ctx);
  assert.equal(r.length, 1); assert.equal(r[0].key, "a");
});
test("links utm: filtra por campaña sin distinguir mayúsculas", async () => {
  const { ctx } = falso([{ landing: "x", campaign: "Navidad" }, { landing: "x", campaign: "otra" }]);
  const r: any = await linksUtm.run({ campana: "navi" }, ctx);
  assert.equal(r.total, 1);
});
test("estado de páginas: marca caída la que falla", async () => {
  const fetch: any = async (u: string) => { if (u.includes("enjambre")) throw new Error("timeout"); return new Response("ok", { status: 200 }); };
  const r = (await estadoPaginas.run({}, { config: {}, fetch })) as any[];
  assert.equal(r.find((x) => x.slug === "el-enjambre").responde, false);
  assert.equal(r.find((x) => x.slug === "la-comunidad").responde, true);
});
