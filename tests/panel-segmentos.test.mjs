// Segmentos guardados de Contactos (db/067). Módulos nativos, se importan directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filtrosDe, hayFiltros, describirFiltros, aplicarSegmento, mismosFiltros, renderSegmentos, FILTROS_VACIOS } from "../public/app/pestanas/segmentos.js";
import { renderContactos, filtrarContactos } from "../public/app/pestanas/contactos.js";
import { state } from "../public/app/nucleo/estado.js";
import { NOVEDADES } from "../public/app/nucleo/novedades.js";

const SEG = { id: "s1", nombre: "En riesgo del bot", filtros: { busqueda: "", origen: "Bot de WhatsApp", etapa: "en_riesgo", soloGrupo: true }, creado_por: "mkt@taquion.com.ar" };
const FILAS = [
  { persona_clave: "1", nombre: "Ana", telefono: "1", origenes: ["Bot de WhatsApp"], en_grupo: ["Boedo"], etapa: "en_riesgo", puntaje: 3 },
  { persona_clave: "2", nombre: "Beto", telefono: "2", origenes: ["Instagram"], en_grupo: [], etapa: "nuevo", puntaje: 1 },
];
const F = { comunidad: "", desde: "", hasta: "" };

test("de la pantalla se guardan solo los filtros que cuentan, y se detecta si hay alguno", () => {
  assert.deepEqual(filtrosDe({ busqueda: " pal ", origen: "Instagram", etapa: "nuevo", soloGrupo: 1, pagina: 4 }), { busqueda: "pal", origen: "Instagram", etapa: "nuevo", soloGrupo: true });
  assert.deepEqual(filtrosDe({}), FILTROS_VACIOS);
  assert.equal(hayFiltros(filtrosDe({})), false);
  assert.equal(hayFiltros(filtrosDe({ etapa: "nuevo" })), true);
  assert.equal(hayFiltros(filtrosDe({ busqueda: "x" })), true);
  assert.equal(mismosFiltros({ etapa: "nuevo" }, { ...FILTROS_VACIOS, etapa: "nuevo" }), true);
});

test("describe un segmento en palabras y lo aplica a la pantalla volviendo a la primera página", () => {
  assert.equal(describirFiltros(SEG.filtros), "etapa En riesgo · pasó por Bot de WhatsApp · sigue en un grupo");
  assert.equal(describirFiltros({}), "sin filtros");
  const est = { busqueda: "otra", origen: "todos", etapa: "todas", soloGrupo: false, pagina: 7 };
  aplicarSegmento(est, SEG);
  assert.deepEqual(est, { busqueda: "", origen: "Bot de WhatsApp", etapa: "en_riesgo", soloGrupo: true, pagina: 1 });
  assert.deepEqual(filtrarContactos(FILAS, SEG.filtros).map((c) => c.nombre), ["Ana"]);
});

test("la franja muestra cada segmento con su cantidad, resalta el activo y escapa los nombres", () => {
  const raro = { ...SEG, id: "s2", nombre: "<b>x</b>", filtros: { etapa: "nuevo" } };
  const h = renderSegmentos([SEG, raro], { etapa: "en_riesgo", origen: "Bot de WhatsApp", soloGrupo: true }, (f) => filtrarContactos(FILAS, f).length);
  assert.ok(h.includes("En riesgo del bot (1)") && h.includes('data-seg-aplicar="s1"') && h.includes('data-seg-borrar="s2"') && h.includes("btn-on"));
  assert.ok(h.includes("&lt;b&gt;x&lt;/b&gt;") && !h.includes("<b>x</b>"));
  assert.ok(h.includes('id="btnSegGuardar"') && h.includes("Guardar estos filtros"));
  assert.ok(renderSegmentos([], {}, () => 0).includes("Todavía no hay ninguno"));
  assert.equal(renderSegmentos(null, {}, () => 0), "");                                  // sin db/067 no hay franja
});

test("Contactos dibuja la franja de segmentos solo si se pudieron leer", () => {
  state.segmentos = [SEG];
  const con = renderContactos(FILAS, [], F, { busqueda: "", origen: "todos", soloGrupo: false, etapa: "todas", pagina: 1 });
  assert.ok(con.includes("Segmentos guardados") && con.includes("En riesgo del bot (1)"));
  state.segmentos = null;
  assert.ok(!renderContactos(FILAS, [], F, { busqueda: "", origen: "todos", soloGrupo: false, etapa: "todas", pagina: 1 }).includes("Segmentos guardados"));
});

test("guardar y borrar llaman a las funciones de la base y hay novedad", () => {
  const src = readFileSync(new URL("../public/app/pestanas/segmentos.js", import.meta.url), "utf8");
  assert.ok(src.includes("rpc('guardar_segmento'") && src.includes("rpc('borrar_segmento'") && src.includes("rpc('segmentos_guardados'"));
  const c = readFileSync(new URL("../public/app/pestanas/contactos.js", import.meta.url), "utf8");
  assert.ok(c.includes("data-seg-aplicar") && c.includes("btnSegGuardar") && c.includes("confirm("));
  assert.ok(NOVEDADES.some((n) => n.id === "2026-12-11-segmentos-guardados" && n.marketing === true));
});
