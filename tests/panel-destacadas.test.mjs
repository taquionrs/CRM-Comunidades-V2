// Pestaña Destacadas del CRM (Crecimiento): lógica pura, pantalla y conexión con el menú, los roles y la base.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as D from "../public/app/pestanas/destacadas.js";
import { AREAS, areaDe } from "../public/app/nucleo/areas.js";
import { TABS, TAB_SUB } from "../public/app/nucleo/tabs.js";
import { TABS_SOLO_MARKETING } from "../public/app/nucleo/roles.js";

const leer = (r) => fs.readFileSync(new URL(r, import.meta.url), "utf8");
const cand = (id, o = {}) => ({ id, red: "instagram", permalink: `https://www.instagram.com/p/${id}/`, imagen: "https://i/x.jpg", tipo: "reel", vistas: 100, texto: "Texto", titulo: "Tít " + id, resumen: "Res " + id, barrio: "Boedo", ...o });

test("la pestaña está en Crecimiento, solo Marketing, con título y subtítulo", () => {
  assert.ok(TABS.some((t) => t.key === "destacadas" && t.label === "Destacadas"));
  assert.ok(TAB_SUB.destacadas);
  assert.equal(areaDe("destacadas").key, "crecimiento");
  assert.ok(AREAS.find((a) => a.key === "crecimiento").tabs.includes("destacadas"));
  assert.ok(TABS_SOLO_MARKETING.includes("destacadas"));
});
test("semana: lunes en hora de Argentina y etiqueta", () => {
  assert.equal(D.semanaActual(new Date("2026-12-13T01:00:00Z")), "2026-12-07"); // sábado 22 h en Argentina
  assert.equal(D.semanaActual(new Date("2026-12-14T04:00:00Z")), "2026-12-14");
  assert.equal(D.semanaMas("2026-12-07", -1), "2026-11-30");
  assert.equal(D.etiquetaSemana("2026-12-07"), "7 dic al 13 dic");
});
test("elegir, faltantes y lo que se manda a aprobar", () => {
  const cs = [cand("a"), cand("b", { red: "youtube", tipo: "video", vistas: null }), cand("c")];
  const ed = Object.fromEntries(cs.map((c) => [c.id, D.edicionInicial(c)]));
  assert.deepEqual(D.faltantes(cs, ed, ["Boedo"]), ["Elegí al menos una publicación."]);
  ed.a.incluir = true; ed.b.incluir = true;
  assert.deepEqual(D.faltantes(cs, ed, ["Boedo"]), []);
  ed.b.barrio = "";
  assert.match(D.faltantes(cs, ed, ["Boedo"])[0], /Falta el barrio/);
  assert.deepEqual(D.faltantes(cs, ed, []), [], "sin lista de barrios no se exige");
  ed.b.titulo = "  ";
  assert.match(D.faltantes(cs, ed, ["Boedo"])[0], /Falta el título/);
  ed.b.titulo = "Nuevo"; ed.b.barrio = "Boedo"; ed.b.redaccion = "ia"; ed.b.editada = true;
  const items = D.itemsParaAprobar(cs, ed);
  assert.equal(items.length, 2);
  assert.deepEqual(items[1], { id: "b", red: "youtube", url: "https://www.instagram.com/p/b/", imagen: "https://i/x.jpg", titulo: "Nuevo", resumen: "Res b", barrio: "Boedo", tipo: "video", vistas: null, redaccion: "ia", editada: true });
});
test("pantalla: sin migración, sin configuración y con lectura (escapa el texto y limita a 3)", () => {
  assert.match(D.renderDestacadas({ falta: true }, {}), /db\/073/);
  assert.match(D.renderDestacadas({ config: null }, {}), /no usa Destacadas/);
  const cs = [cand("a", { titulo: "<b>x</b>" }), cand("b"), cand("c"), cand("d")];
  const ed = Object.fromEntries(cs.map((c) => [c.id, D.edicionInicial(c)]));
  for (const id of ["a", "b", "c"]) ed[id].incluir = true;
  const html = D.renderDestacadas({ config: { landing: "cortado-en-jarrito", barrios: ["Boedo"], vigentes: null } },
    { semana: "2026-12-07", ed, lec: { candidatas: cs, metrica: "vistas", avisos: ["Instagram sin vistas"], redes: { instagram: true, youtube: null } } });
  assert.match(html, /Semana del 7 dic al 13 dic/);
  assert.match(html, /Todavía no hay destacadas publicadas/);
  assert.ok(!html.includes("<b>x</b>"), "el texto se escapa");
  assert.match(html, /Así queda la portada/);
  assert.match(html, /id="destAprobar"/);
  assert.match(html, /data-dest-elegir="d" disabled/, "con 3 seleccionadasDest, la cuarta no se puede destacar");
  assert.match(html, /Aprobar y publicar \(3\)/);
});
test("la pantalla usa la función y la base de Destacadas y el menú la abre", () => {
  const src = leer("../public/app/pestanas/destacadas.js");
  assert.match(src, /functions\.invoke\('destacadas'/);
  assert.match(src, /rpc\('aprobar_destacadas'/);
  assert.match(src, /rpc\('destacadas_de_cliente'/);
  assert.match(src, /window\.confirm/, "aprobar pide confirmar");
  const main = leer("../public/app/main.js");
  assert.match(main, /state\.tab === 'destacadas'/);
  assert.match(main, /wireDestacadas\(d, \(\) => renderAll\(\)\)/);
});
