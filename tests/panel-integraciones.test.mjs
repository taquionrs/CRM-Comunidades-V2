// Pruebas de la pestaña Integraciones (bloque INTEGRACIONES de public/index.html). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8").split(String.fromCharCode(13)).join("");
const ini = html.indexOf("/* INTEGRACIONES:INICIO */");
const fin = html.indexOf("/* INTEGRACIONES:FIN */");
assert.ok(ini >= 0 && fin > ini, "no se encontró el bloque INTEGRACIONES en public/index.html");
const linea = (prefijo) => { const i = html.indexOf(prefijo); assert.ok(i >= 0, "falta en index.html: " + prefijo); return html.slice(i, html.indexOf("\n", i)); };
const api = new Function(linea("const esc = ") + "\n" + html.slice(ini, fin) + "\nreturn { estadoFuente, haceDias, fuentesDeDatos, renderFuentes, FUENTES_DIAS };")();

const ahora = Date.parse("2026-12-08T12:00:00Z");
const hace = (dias) => new Date(ahora - dias * 86400000).toISOString();

test("estado de una fuente según cuándo llegó su último dato", () => {
  assert.equal(api.estadoFuente({ ultima: hace(1) }, 7, ahora), "activa");
  assert.equal(api.estadoFuente({ ultima: hace(7) }, 7, ahora), "activa");
  assert.equal(api.estadoFuente({ ultima: hace(8) }, 7, ahora), "quieta");
  assert.equal(api.estadoFuente({ ultima: null }, 7, ahora), "sin_datos");
  assert.equal(api.estadoFuente({ falta: true }, 7, ahora), "falta");
  assert.equal(api.estadoFuente(null, 7, ahora), "no_leyo");
  assert.equal(api.estadoFuente({ error: true }, 7, ahora), "no_leyo");
});

test("hace cuántos días", () => {
  assert.equal(api.haceDias(null, ahora), "nunca");
  assert.equal(api.haceDias(hace(0), ahora), "hoy");
  assert.equal(api.haceDias(hace(1), ahora), "ayer");
  assert.equal(api.haceDias(hace(5), ahora), "hace 5 días");
});

const DATOS = {
  bot: { ultima: hace(0), n30: 120 },
  formularios: { ultima: hace(3), n30: 14, copiadas: 9 },
  encuentros: { ultima: hace(2), n30: 5, copiadas: 5 },
  miembros: { ultima: hace(2).slice(0, 10), conCarga: 3, total: 4 },
  meta: { ultima: hace(1).slice(0, 10) },
};

test("fuentes: cada una con su estado y su detalle", () => {
  const f = Object.fromEntries(api.fuentesDeDatos(DATOS, ahora).map((x) => [x.key, x]));
  assert.deepEqual(Object.keys(f), ["bot", "formularios", "miembros", "encuentros", "meta", "encuestas"]);
  assert.equal(f.bot.estado, "activa");
  assert.match(f.bot.detalle, /120 eventos/);
  assert.match(f.formularios.detalle, /14 envíos.*9 copiados al CRM/);
  assert.equal(f.encuentros.estado, "activa");
  assert.match(f.encuentros.detalle, /5 anotaciones.*5 copiadas al CRM/);
  assert.match(f.miembros.detalle, /3 de 4 comunidades/);
  assert.equal(f.encuestas.estado, "etapa2");
});

test("una fuente que falla no tumba a las demás; sin migración o sin datos se dice", () => {
  const f = Object.fromEntries(api.fuentesDeDatos({ ...DATOS, bot: null, formularios: { falta: true }, encuentros: { ultima: null, n30: 0 } }, ahora).map((x) => [x.key, x]));
  assert.equal(f.bot.estado, "no_leyo");
  assert.equal(f.formularios.estado, "falta");
  assert.match(f.formularios.detalle, /migraciones/);
  assert.equal(f.encuentros.estado, "sin_datos");
  assert.equal(f.meta.estado, "activa");
  assert.equal(api.fuentesDeDatos(null, ahora).every((x) => ["no_leyo", "etapa2"].includes(x.estado)), true);
});

test("el dibujo escapa el HTML y muestra el estado", () => {
  const out = api.renderFuentes([{ key: "x", grupo: "personas", titulo: "<b>X</b>", sub: "s", texto: "t", detalle: "<img onerror=1>", estado: "activa" }]);
  assert.ok(!out.includes("<b>X</b>") && !out.includes("<img"));
  assert.match(out, /Recibiendo datos/);
  assert.match(out, /Integraciones/);
});
