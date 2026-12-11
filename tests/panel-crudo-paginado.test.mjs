// Data_Cruda paginada (Fase 9): se dibujan 25/50/100 filas a la vez; el CSV y los conteos siguen con todo. Módulo nativo, se importa directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { paginarCrudo, renderPagerCrudo, renderCrudo, POR_PAGINA_CRUDO, POR_PAGINA_CRUDO_INICIAL } from "../public/app/pestanas/crudo.js";
import { state } from "../public/app/nucleo/estado.js";

const lista = (n) => Array.from({ length: n }, (_, i) => i + 1);
const eventos = (n) => Array.from({ length: n }, (_, i) => ({ id: "e" + i, recibido_en: new Date(Date.UTC(2026, 11, 11, 12, 0, 0) - i * 60000).toISOString(), telefono_id: "54911" + String(10000000 + i), comunidad_id: "c1", payload: { contact: { name: "Persona " + i } } }));

test("pagina de a 50 por defecto, con los límites bien calculados", () => {
  assert.deepEqual(POR_PAGINA_CRUDO, [25, 50, 100]);
  assert.equal(POR_PAGINA_CRUDO_INICIAL, 50);
  const p = paginarCrudo(lista(120), 1, undefined);
  assert.deepEqual([p.visibles.length, p.total, p.pagina, p.paginas, p.por, p.desde, p.hasta], [50, 120, 1, 3, 50, 1, 50]);
  const u = paginarCrudo(lista(120), 3, 50);
  assert.deepEqual([u.visibles.length, u.desde, u.hasta, u.visibles[0]], [20, 101, 120, 101]);
  assert.equal(paginarCrudo(lista(120), 99, 50).pagina, 3);            // una página de más se corrige a la última
  assert.equal(paginarCrudo(lista(120), -4, 50).pagina, 1);
  assert.equal(paginarCrudo(lista(120), 1, 7).por, 50);                // una cantidad rara vuelve a 50
  assert.equal(paginarCrudo(lista(120), 1, 100).paginas, 2);
  const v = paginarCrudo([], 1, 50);
  assert.deepEqual([v.visibles.length, v.total, v.pagina, v.paginas, v.desde, v.hasta], [0, 0, 1, 1, 0, 0]);
  assert.deepEqual(paginarCrudo(null, 1, 50).visibles, []);
});

test("los botones se apagan en los extremos y el texto dice qué filas se ven", () => {
  const primera = renderPagerCrudo(paginarCrudo(lista(120), 1, 50));
  assert.ok(primera.includes("Mostrando 1–50 de 120") && primera.includes("página 1 de 3"));
  assert.ok(/id="crudoPagPrev" type="button" disabled/.test(primera) && !/id="crudoPagNext" type="button" disabled/.test(primera));
  const ultima = renderPagerCrudo(paginarCrudo(lista(120), 3, 50));
  assert.ok(ultima.includes("Mostrando 101–120 de 120") && /id="crudoPagNext" type="button" disabled/.test(ultima));
  assert.ok(primera.includes('<option value="50" selected>') && primera.includes('<option value="25">') && primera.includes('<option value="100">'));
  assert.equal(renderPagerCrudo(paginarCrudo([], 1, 50)), "");
});

test("la pestaña dibuja solo la página, los conteos y avisos siguen con todo, y al cambiar de filtro no queda una página inexistente", () => {
  state.crudoPag = undefined;
  const com = new Map([["c1", "Boedo"]]);
  const h = renderCrudo(eventos(120), [], com, "todos");
  assert.equal((h.match(/Ver JSON<\/summary>/g) || []).length, 50);               // 50 filas, no 120
  assert.ok(h.includes("Todos (120)") && h.includes("Aceptados (120)"));   // los conteos son de todo
  assert.ok(h.includes('id="crudoCuerpo"') && h.includes('id="crudoPager"') && h.includes("Mostrando 1–50 de 120"));
  state.crudoPag = { pagina: 5, porPagina: 25 };
  const h2 = renderCrudo(eventos(120), [], com, "todos");
  assert.ok(h2.includes("Mostrando 101–120 de 120") && (h2.match(/Ver JSON<\/summary>/g) || []).length === 20);
  state.crudoPag = { pagina: 9, porPagina: 25 };                        // quedó fuera de rango (menos filas que antes)
  assert.ok(renderCrudo(eventos(30), [], com, "todos").includes("Mostrando 26–30 de 30"));
  state.crudoPag = undefined;
  const vacio = renderCrudo([], [], com, "todos");
  assert.ok(vacio.includes("Sin eventos todavía") && !vacio.includes("Mostrando"));
});

test("cambiar de página no vuelve a pedir datos y el filtro vuelve a la primera", () => {
  const src = readFileSync(new URL("../public/app/pestanas/crudo.js", import.meta.url), "utf8");
  const f = src.slice(src.indexOf("function cablearPagerCrudo"), src.indexOf("export function wireCrudo"));
  assert.ok(f.includes("crudoCuerpo") && f.includes("renderPagerCrudo") && !f.includes("recargar"));
  assert.ok(/state\.crudoFiltro = b\.dataset\.crudoFiltro; state\.crudoPag = \{ \.\.\.\(state\.crudoPag \|\| \{\}\), pagina: 1 \}/.test(src));
  assert.ok(src.includes("construirCsv"));                               // la exportación sigue siendo de toda la historia
});
