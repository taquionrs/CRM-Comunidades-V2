import test from "node:test";
import assert from "node:assert/strict";
import { crmClientes, crmResumen, crmRespuestasFormularios, resolverCliente } from "../src/tools/crm.js";

const CLIENTES = [{ id: "11111111-1111-1111-1111-111111111111", nombre: "El Enjambre", slug: "el-enjambre", activo: true }];
function falso() {
  const llamadas: { url: string; init: any }[] = [];
  const fetch: any = async (url: string, init: any) => {
    llamadas.push({ url, init });
    if (url.includes("/rest/v1/cliente")) return new Response(JSON.stringify(CLIENTES), { status: 200 });
    return new Response(JSON.stringify([{ landing: "el-enjambre" }]), { status: 200 });
  };
  return { ctx: { config: { supabaseUrl: "https://x.supabase.co", supabaseKey: "K" }, fetch }, llamadas };
}

test("clientes: lee la tabla cliente del esquema del CRM", async () => {
  const { ctx, llamadas } = falso();
  const r: any = await crmClientes.run({}, ctx);
  assert.equal(r[0].slug, "el-enjambre");
  assert.equal(llamadas[0].init.headers["Accept-Profile"], "crm_comunidades_v2");
  assert.equal(llamadas[0].init.method, undefined); // solo GET
});
test("resolverCliente acepta slug o nombre y falla claro si no existe", async () => {
  const { ctx } = falso();
  assert.equal(await resolverCliente(ctx, "EL-ENJAMBRE"), CLIENTES[0].id);
  assert.equal(await resolverCliente(ctx, "El Enjambre"), CLIENTES[0].id);
  await assert.rejects(() => resolverCliente(ctx, "nadie"), /No encontré el cliente/);
});
test("resumen: manda el id resuelto y las fechas", async () => {
  const { ctx, llamadas } = falso();
  await crmResumen.run({ cliente: "el-enjambre", desde: "2026-12-01" }, ctx);
  const ult = llamadas[llamadas.length - 1];
  assert.ok(ult.url.endsWith("/rpc/resumen_crm"));
  assert.deepEqual(JSON.parse(ult.init.body), { p_cliente: CLIENTES[0].id, p_desde: "2026-12-01", p_hasta: null });
});
test("respuestas del CRM: usa respuestas_formularios_todas", async () => {
  const { ctx, llamadas } = falso();
  const r: any = await crmRespuestasFormularios.run({}, ctx);
  assert.ok(llamadas[0].url.endsWith("/rpc/respuestas_formularios_todas"));
  assert.deepEqual(r.por_pagina, { "el-enjambre": 1 });
});
