import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { logoDeCliente, pintarMarca } from "../public/app/nucleo/logos-cliente.js";

test("reconoce el logo por el nombre del cliente, sin importar tildes ni mayúsculas", () => {
  assert.deepEqual(logoDeCliente("Cortado en Jarrito"), { src: "assets/logos/cortado-en-jarrito.svg", oscuro: false });
  assert.equal(logoDeCliente("EL ENJAMBRE").oscuro, true);
  assert.equal(logoDeCliente("La Escapada").src, "assets/logos/la-escapada.svg");
  assert.equal(logoDeCliente("La Comunidad").src, "assets/logos/la-comunidad.svg");
  assert.equal(logoDeCliente("Comunidades V2"), null);
});
test("un cliente sin logo (o sin nombre) queda con el nombre en texto", () => {
  assert.equal(logoDeCliente("Todo un País"), null);
  assert.equal(logoDeCliente(""), null);
  assert.equal(logoDeCliente(undefined), null);
});
test("pintarMarca pone la imagen con el nombre como texto alternativo, o el nombre solo", () => {
  const cls = new Set(); const el = { classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, innerHTML: "", textContent: "" };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  pintarMarca(el, "El Enjambre", esc);
  assert.match(el.innerHTML, /<img src="assets\/logos\/el-enjambre\.svg" alt="El Enjambre">/);
  assert.ok(cls.has("con-logo") && cls.has("logo-oscuro"));
  pintarMarca(el, "Todo un País", esc);
  assert.equal(el.textContent, "Todo un País");
  assert.ok(!cls.has("con-logo") && !cls.has("logo-oscuro"));
  assert.doesNotThrow(() => pintarMarca(null, "x", esc));
});
test("los 4 archivos de logo existen y main.js usa pintarMarca", () => {
  for (const f of ["cortado-en-jarrito", "el-enjambre", "la-escapada", "la-comunidad"]) assert.ok(fs.existsSync(new URL(`../public/assets/logos/${f}.svg`, import.meta.url)), f);
  assert.match(fs.readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8"), /pintarMarca\(document\.getElementById\('clienteMarca'\)/);
});
