// Pestañas y estado del panel (public/app/nucleo/tabs.js y estado.js): módulos nativos, se importan directo. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { TABS, TAB_SUB, tabValida, tituloDeTab } from "../public/app/nucleo/tabs.js";
import { state } from "../public/app/nucleo/estado.js";
import { tabsVisiblesDe } from "../public/app/nucleo/roles.js";

test("toda pestaña (y usuarios y configuración) tiene su subtítulo, y las claves no se repiten", () => {
  assert.equal(new Set(TABS.map((t) => t.key)).size, TABS.length);
  for (const t of [...TABS, { key: "usuarios" }, { key: "configuracion" }]) assert.ok(TAB_SUB[t.key], `falta subtítulo de ${t.key}`);
});

test("tabValida: respeta lo que el rol ve, deja pasar Configuración y vuelve a Overview si no", () => {
  const general = tabsVisiblesDe(TABS, { rol: "general", admin: false });
  assert.equal(tabValida("control", general), "control");
  assert.equal(tabValida("crudo", general), "overview", "General no ve Data_Cruda");
  assert.equal(tabValida("usuarios", general), "overview");
  assert.equal(tabValida("configuracion", general), "configuracion");
  assert.equal(tabValida("usuarios", tabsVisiblesDe(TABS, { rol: "marketing", admin: true })), "usuarios");
  assert.equal(tabValida("x", null), "overview");
});

test("tituloDeTab: la etiqueta de la pestaña; Configuración aparte; desconocida cae a Overview", () => {
  const v = tabsVisiblesDe(TABS, { rol: "marketing", admin: false });
  assert.equal(tituloDeTab("control", v), "Control_Comunidades");
  assert.equal(tituloDeTab("configuracion", v), "Configuración");
  assert.equal(tituloDeTab("zzz", v), "Overview");
});

test("el estado es un único objeto compartido y arranca en Overview sin cliente", () => {
  assert.equal(state.tab, "overview");
  assert.equal(state.clienteId, null);
  assert.equal(state.entered, false);
  assert.strictEqual((state.tab = "control", state).tab, "control");
  state.tab = "overview";
});
