// Control_Comunidades reutiliza lo que no depende de los filtros solo al cambiar un filtro (bloque CONTROL-CACHE). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { html } from "./helpers/fuente.mjs";
const ini = html.indexOf("/* CONTROL-CACHE:INICIO */"), fin = html.indexOf("/* CONTROL-CACHE:FIN */");
assert.ok(ini >= 0 && fin > ini);
const { fijosVigentes, VIDA } = new Function(html.slice(ini, fin) + "\nreturn { fijosVigentes, VIDA: VIDA_FIJOS_CONTROL_MS };")();

const C = { cliente: "c1", t: 1000, crr: [], acciones: [], frescura: [] };

test("se reutiliza solo al cambiar un filtro, del mismo cliente y hace menos de 5 minutos", () => {
  assert.equal(fijosVigentes(C, "c1", true, 1000 + 1000), C);
  assert.equal(fijosVigentes(C, "c1", false, 1000 + 1000), null, "entrar a la pestaña o guardar algo vuelve a pedir");
  assert.equal(fijosVigentes(C, "c2", true, 1000 + 1000), null, "otro cliente");
  assert.equal(fijosVigentes(C, "c1", true, 1000 + VIDA), null, "vencido");
  assert.equal(fijosVigentes(C, "c1", true, 1000 + VIDA - 1), C);
  assert.equal(fijosVigentes(null, "c1", true, 1000), null);
});

test("los filtros piden con soloFiltro y lo demás redibuja pidiendo todo", () => {
  assert.equal((html.match(/(?:renderAll|recargar)\(\{ soloFiltro: true \}\)/g) || []).length, 7);   // los de los controles de período viven en nucleo/periodo.js
  assert.match(html, /fijos \? fijos\.crr : loadCrr\(null, null\)/);
  assert.match(html, /fijos \? fijos\.acciones : loadAcciones\(\)/);
  assert.match(html, /fijos \? fijos\.frescura : loadFrescura\(\)/);
  assert.match(html, /if \(!fijos\) state\.fijosControl = \{ cliente: state\.clienteId/);
  // posponer una acción, cargar miembros, etc. llaman renderAll() sin opciones: no reutilizan nada
  assert.match(html, /posponer_accion[\s\S]{0,400}(?:renderAll|recargar)\(\);/);
});
