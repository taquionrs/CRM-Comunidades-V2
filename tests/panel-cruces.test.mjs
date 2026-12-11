// Pestaña Cruces (db/068): personas en más de un grupo del mismo cliente, solo cantidades. Módulo nativo, se importa directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderCruces, compartidos, paresOrdenados, pctDe } from "../public/app/pestanas/cruces.js";
import { TABS, TAB_SUB } from "../public/app/nucleo/tabs.js";
import { tabsVisiblesDe } from "../public/app/nucleo/roles.js";
import { NOVEDADES } from "../public/app/nucleo/novedades.js";

const R = {
  grupos: [{ id: "b", nombre: "Boedo", miembros: 51 }, { id: "p", nombre: "Palermo", miembros: 43 }, { id: "d", nombre: "Villa <Devoto>", miembros: 56 }],
  cruces: [{ a: "b", b: "p", personas: 4 }, { a: "d", b: "b", personas: 12 }],   // el orden a/b puede venir en cualquier sentido
  unicas: 118, en_varios: 26,
};

test("la pestaña está en el menú, es solo de Marketing y tiene subtítulo y novedad", () => {
  assert.ok(TABS.some((t) => t.key === "cruces") && TAB_SUB.cruces);
  assert.ok(tabsVisiblesDe(TABS, { rol: "marketing", admin: false }).some((t) => t.key === "cruces"));
  assert.ok(!tabsVisiblesDe(TABS, { rol: "general", admin: false }).some((t) => t.key === "cruces"));
  assert.ok(NOVEDADES.some((n) => n.ruta === "cruces" && n.marketing === true));
});

test("personas en común de cada par (en cualquier sentido), el total en la diagonal y 0 si no comparten", () => {
  assert.equal(compartidos(R, "b", "p"), 4);
  assert.equal(compartidos(R, "p", "b"), 4);
  assert.equal(compartidos(R, "b", "d"), 12);
  assert.equal(compartidos(R, "p", "d"), 0);
  assert.equal(compartidos(R, "b", "b"), 51);
  assert.deepEqual(paresOrdenados(R).map((p) => [p.a, p.b, p.personas]), [["Villa <Devoto>", "Boedo", 12], ["Boedo", "Palermo", 4]]);
  assert.equal(pctDe(26, 118), 22);
  assert.equal(pctDe(1, 0), 0);
});

test("se dibuja con los números, la matriz, la lectura en palabras y los nombres escapados", () => {
  const h = renderCruces(R);
  for (const t of ["118", "26", "22 %", "Personas en común", "En palabras", "12</b> persona(s) están en Villa &lt;Devoto&gt; y en Boedo", "solo cantidades"]) assert.ok(h.includes(t), t);
  assert.ok(!h.includes("<Devoto>"));
  assert.ok(h.includes("51") && h.includes("43") && h.includes("56"));   // la diagonal
});

test("sin datos explica qué falta, sin listas dice que no hay, y sin cruces lo dice", () => {
  assert.ok(renderCruces(null).includes("db/068"));
  assert.ok(renderCruces({ grupos: [], cruces: [], unicas: 0, en_varios: 0 }).includes("Todavía no hay listas"));
  assert.ok(renderCruces({ ...R, cruces: [], en_varios: 0 }).includes("Ninguna persona está en más de un grupo"));
});

test("en main.js la pestaña pide los datos y los dibuja", () => {
  const src = readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  assert.ok(src.includes("state.tab === 'cruces'") && src.includes("renderCruces(await loadCruces())"));
});
