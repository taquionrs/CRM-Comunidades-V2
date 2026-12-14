import test from "node:test";
import assert from "node:assert/strict";
import { agregar, consumoPauta } from "../src/tools/pulso.js";

const FILAS = [
  { account_name: "Froneri", campaign: "A ", spend: "10.5", impressions: 100, clicks: 3 },
  { account_name: "Froneri", campaign: "A", spend: 4.5, impressions: 50, clicks: 1 },
  { account_name: "Otra", campaign: "B", spend: 1, impressions: 10, clicks: 0 },
];
test("agregar suma por cuenta y por campaña (recorta espacios)", () => {
  assert.deepEqual(agregar(FILAS, false)[0], { cuenta: "Froneri", gasto: 15, impresiones: 150, clics: 4 });
  assert.equal(agregar(FILAS, true).length, 2);
});
test("consumo: sin clave avisa; con clave filtra y nunca filtra la clave en errores", async () => {
  await assert.rejects(() => consumoPauta.run({ desde: "2026-12-01", hasta: "2026-12-14" }, { config: {}, fetch: (async () => { throw new Error("x"); }) as any }), /WINDSOR_API_KEY/);
  const fetch: any = async (u: string) => { assert.ok(u.startsWith("https://connectors.windsor.ai/facebook?")); return new Response(JSON.stringify({ data: FILAS })); };
  const r: any = await consumoPauta.run({ desde: "2026-12-01", hasta: "2026-12-14", cuenta: "fron" }, { config: { windsorKey: "SECRETO" }, fetch });
  assert.equal(r.gasto_total, 15);
  assert.equal(JSON.stringify(r).includes("SECRETO"), false);
  const mal: any = async () => new Response("no", { status: 500 });
  await assert.rejects(() => consumoPauta.run({ desde: "2026-12-01", hasta: "2026-12-14" }, { config: { windsorKey: "SECRETO" }, fetch: mal }), (e: Error) => !e.message.includes("SECRETO"));
});
