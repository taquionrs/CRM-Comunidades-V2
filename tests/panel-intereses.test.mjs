// Intereses de las personas (db/070): columna en Contactos y tarjeta en Resumen. Módulos nativos, se importan directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unirIntereses, textoIntereses, renderTarjetaIntereses, INTERESES_INICIALES } from "../public/app/pestanas/intereses.js";
import { renderListaContactos, csvContactos, filtrarContactos } from "../public/app/pestanas/contactos.js";
import { NOVEDADES } from "../public/app/nucleo/novedades.js";

const FILAS = [
  { persona_clave: "1", nombre: "Ana", telefono: "1", origenes: ["Bot de WhatsApp"], en_grupo: [] },
  { persona_clave: "2", nombre: "Beto", telefono: "2", origenes: ["Instagram"], en_grupo: [] },
];
const INT = [{ persona_clave: "1", intereses: ["Libros", "Música"] }];
const EST = { busqueda: "", origen: "todos", etapa: "todas", soloGrupo: false, pagina: 1 };

test("la lista de intereses iniciales es la cerrada y sin repetidos", () => {
  assert.ok(INTERESES_INICIALES.length >= 8 && new Set(INTERESES_INICIALES).size === INTERESES_INICIALES.length);
  for (const i of ["Música", "Gastronomía", "Plazas y paseos", "Deporte", "Libros", "Arte", "Mascotas"]) assert.ok(INTERESES_INICIALES.includes(i), i);
});

test("se suman a cada contacto por persona_clave; sin datos todo queda igual", () => {
  const u = unirIntereses(FILAS, INT);
  assert.deepEqual(u[0].intereses, ["Libros", "Música"]);
  assert.equal(u[1].intereses, undefined);
  assert.equal(unirIntereses(FILAS, null), FILAS);
  assert.equal(textoIntereses(u[0]), "Libros, Música");
  assert.equal(textoIntereses(u[1]), "");
});

test("Contactos muestra la columna solo si alguien declaró intereses, los busca y los exporta", () => {
  const sin = renderListaContactos(FILAS, EST);
  assert.ok(!sin.includes("<th>Intereses</th>"));
  const con = renderListaContactos(unirIntereses(FILAS, INT), EST);
  assert.ok(con.includes("<th>Intereses</th>") && con.includes("Libros, Música"));
  assert.deepEqual(filtrarContactos(unirIntereses(FILAS, INT), { ...EST, busqueda: "musica" }).map((c) => c.nombre), ["Ana"]);   // sin tildes
  const csv = csvContactos(unirIntereses(FILAS, INT));
  assert.ok(csv.split("\r\n")[0].includes("intereses") && csv.includes("Libros | Música"));
});

test("la tarjeta del Resumen muestra las barras, explica cuando nadie declaró y no se dibuja si no se pudo leer", () => {
  const h = renderTarjetaIntereses({ personas: 2, por_interes: [{ interes: "Música", personas: 2 }, { interes: "<b>Libros</b>", personas: 1 }] }, 8);
  for (const t of ["Intereses", "<b>2</b> persona(s) declararon", "25 % de la base", "Música", "&lt;b&gt;Libros&lt;/b&gt;"]) assert.ok(h.includes(t), t);
  assert.ok(renderTarjetaIntereses({ personas: 0, por_interes: [] }, 8).includes("ningún formulario los pide hoy"));
  assert.equal(renderTarjetaIntereses(null, 8), "");
});

test("el Resumen la usa y hay novedad", () => {
  const r = readFileSync(new URL("../public/app/pestanas/resumen.js", import.meta.url), "utf8");
  assert.ok(r.includes("renderTarjetaIntereses(r.intereses, personas)") && r.includes("loadResumenIntereses()"));
  assert.ok(NOVEDADES.some((n) => n.id === "2026-12-11-intereses" && n.marketing === true));
});
