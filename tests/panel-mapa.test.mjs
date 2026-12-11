// Pestaña Mapa (db/069): los grupos sobre los barrios de CABA, solo cantidades. Módulos nativos, se importan directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderMapa, barrioDeGrupo, ubicarGrupos, repartoEtapas, cartelGrupo, normBarrio, COLORES_MAPA } from "../public/app/pestanas/mapa.js";
import { BARRIOS_CABA, MAPA_ANCHO, MAPA_ALTO, FUENTE_MAPA } from "../public/app/datos/barrios-caba.js";
import { TABS, TAB_SUB } from "../public/app/nucleo/tabs.js";
import { tabsVisiblesDe } from "../public/app/nucleo/roles.js";
import { NOVEDADES } from "../public/app/nucleo/novedades.js";

const R = {
  grupos: [
    { id: "b", nombre: "Boedo", miembros: 51, en_otros: 15, por_etapa: { en_grupo: 40, participa: 8, nuevo: 3 } },
    { id: "p", nombre: "Palermo", miembros: 1, en_otros: 0, por_etapa: { nuevo: 1 } },
    { id: "d", nombre: "Devoto", miembros: 56, en_otros: 15, por_etapa: { en_grupo: 56 } },
    { id: "x", nombre: "<Zona> inventada", miembros: 7, en_otros: 0, por_etapa: {} },
  ],
};

test("los contornos de CABA están completos: 48 barrios con trazo, centro y fuente citada", () => {
  assert.equal(BARRIOS_CABA.length, 48);
  assert.ok(BARRIOS_CABA.every((b) => b.nombre && b.d.startsWith("M") && Number.isFinite(b.cx) && Number.isFinite(b.cy)));
  for (const n of ["Boedo", "Palermo", "Villa Devoto", "Nuñez", "La Boca"]) assert.ok(BARRIOS_CABA.some((b) => b.nombre === n), n);
  assert.ok(MAPA_ANCHO > 0 && MAPA_ALTO > 0 && FUENTE_MAPA.includes("CC-BY-2.5-AR"));
  assert.ok(readFileSync(new URL("../public/app/datos/barrios-caba.js", import.meta.url), "utf8").includes("data.buenosaires.gob.ar"));
});

test("un grupo se ubica por el nombre de su barrio (con o sin tildes, o un nombre parcial), y solo si es un único barrio", () => {
  assert.equal(barrioDeGrupo("Boedo").nombre, "Boedo");
  assert.equal(barrioDeGrupo("  PALERMO ").nombre, "Palermo");
  assert.equal(barrioDeGrupo("Villa Devoto").nombre, "Villa Devoto");
  assert.equal(barrioDeGrupo("Devoto").nombre, "Villa Devoto");
  assert.equal(barrioDeGrupo("Nunez").nombre, "Nuñez");
  assert.equal(barrioDeGrupo("Parque"), null);          // hay varios «Parque …»: no se adivina
  assert.equal(barrioDeGrupo("Zona inventada"), null);
  assert.equal(barrioDeGrupo(""), null);
  assert.equal(normBarrio("Nuñez"), "nunez");
});

test("cada grupo recibe su color y su barrio; dos grupos no se pintan en el mismo barrio", () => {
  const u = ubicarGrupos(R.grupos);
  assert.deepEqual(u.map((g) => g.barrio && g.barrio.nombre), ["Boedo", "Palermo", "Villa Devoto", null]);
  assert.equal(new Set(u.map((g) => g.color)).size, 4);
  const dup = ubicarGrupos([{ id: "1", nombre: "Boedo" }, { id: "2", nombre: "boedo" }]);
  assert.deepEqual(dup.map((g) => !!g.barrio), [true, false]);
  assert.ok(COLORES_MAPA.length >= 8);
});

test("el cartel muestra integrantes, cuántos están en otro grupo y el reparto por etapa, con texto escapado y sin datos de personas", () => {
  const [b, p] = ubicarGrupos(R.grupos);
  const c = cartelGrupo(b);
  for (const t of ["Boedo", "<b>51</b> integrantes", "15 también están en otro grupo", "En el grupo: <b>40</b>", "Participa: <b>8</b>", "Nuevo: <b>3</b>"]) assert.ok(c.includes(t), t);
  assert.ok(cartelGrupo(p).includes("<b>1</b> integrante en el grupo") && cartelGrupo(p).includes("0 también están"));
  assert.deepEqual(repartoEtapas(b).map((e) => e.nombre), ["Participa", "Nuevo", "En el grupo"]);   // en el orden de las etapas, solo con gente
  const raro = cartelGrupo({ ...p, nombre: "<script>x</script>" });
  assert.ok(!raro.includes("<script>") && raro.includes("&lt;script&gt;"));
});

test("el mapa pinta solo los grupos ubicados, deja los demás grises y lista lo que no pudo ubicar", () => {
  const h = renderMapa(R);
  assert.equal((h.match(/data-mapa-grupo=/g) || []).length, 3);
  assert.equal((h.match(/<path /g) || []).length, 48);
  for (const t of ["Mapa de grupos", "Pasá el mouse", "id=\"mapaCartel\"", "Los grupos en números", "sin ubicar en el mapa", "CC-BY-2.5-AR", "solo cantidades"]) assert.ok(h.includes(t), t);
  assert.ok(h.includes("&lt;Zona&gt; inventada") && !h.includes("<Zona>"));
  assert.ok(h.includes('tabindex="0"'));                                        // se puede recorrer con el teclado
});

test("sin datos explica qué falta, sin listas dice que no hay", () => {
  assert.ok(renderMapa(null).includes("db/069"));
  assert.ok(renderMapa({ grupos: [] }).includes("Todavía no hay listas"));
});

test("la pestaña está en el menú solo para Marketing, con subtítulo, novedad y conectada en main.js", () => {
  assert.ok(TABS.some((t) => t.key === "mapa") && TAB_SUB.mapa);
  assert.ok(tabsVisiblesDe(TABS, { rol: "marketing", admin: false }).some((t) => t.key === "mapa"));
  assert.ok(!tabsVisiblesDe(TABS, { rol: "general", admin: false }).some((t) => t.key === "mapa"));
  assert.ok(NOVEDADES.some((n) => n.ruta === "mapa" && n.marketing === true));
  const src = readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  assert.ok(src.includes("state.tab === 'mapa'") && src.includes("wireMapa(mapa)"));
});
