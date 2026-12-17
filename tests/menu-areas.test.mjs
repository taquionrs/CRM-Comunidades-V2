// Menú por áreas (Opción A): agrupado, migas de pan y apertura. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { AREAS, areaDe, agruparMenu, migasDe } from "../public/app/nucleo/areas.js";
import { TABS } from "../public/app/nucleo/tabs.js";

test("toda pestaña del CRM (y Usuarios, Configuración) está en exactamente un área", () => {
  const todas = [...TABS.map(t => t.key), "usuarios", "configuracion", "biblioteca"];
  for (const k of todas) assert.equal(AREAS.filter(a => a.tabs.includes(k)).length, 1, k);
  const enAreas = AREAS.flatMap(a => a.tabs);
  assert.equal(new Set(enAreas).size, enAreas.length);
  for (const k of enAreas) assert.ok(todas.includes(k), "sobra " + k);
});
test("agrupar respeta el orden de la persona, omite áreas vacías y no pierde pestañas nuevas", () => {
  const tabs = [{ key: "mapa", label: "Mapa" }, { key: "overview", label: "Overview" }, { key: "control", label: "Control" }, { key: "nueva", label: "Nueva" }];
  const g = agruparMenu(tabs);
  assert.deepEqual(g.map(a => a.key), ["inicio", "comunidades", "datos"]);
  assert.deepEqual(g[1].tabs.map(t => t.key), ["mapa", "control"]);
  assert.deepEqual(g[2].tabs.map(t => t.key), ["nueva"]);
  assert.deepEqual(agruparMenu([]), []);
  assert.deepEqual(agruparMenu(null), []);
});
test("migas de pan y descripción de cada área", () => {
  assert.equal(migasDe("contactos", "Contactos"), "Personas › Contactos");
  assert.equal(migasDe("configuracion", "Configuración"), "Datos y ajustes › Configuración");
  for (const a of AREAS) assert.ok(a.sub && a.sub.length > 10, a.key);
});
test("main.js y index.html usan la barra superior de áreas con el lateral del área, y el celular lo aplana", () => {
  const main = fs.readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(main, /agruparMenu\(tabsEnMenu\(\), vigente\(\)\.areas\)/);
  assert.match(main, /hMigas/);
  assert.match(html, /id="hMigas"/);
  assert.match(main, /topAreas/);
  assert.match(main, /areaTitulo/);
  assert.match(main, /clienteMarca/);
  assert.match(html, /id="topAreas"/);
  assert.match(html, /\.nav-area:not\(\.activa\)\{display:none\}/);
  assert.match(html, /\.nav-area, \.nav-area:not\(\.activa\)\{display:contents\}/);
  assert.match(html, /id="selCliente"/);
});
