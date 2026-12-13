// Pruebas de la pestaña Integraciones (bloque INTEGRACIONES de public/index.html). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { html } from "./helpers/fuente.mjs";
import * as api from "../public/app/pestanas/integraciones.js";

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

test("Meta Ads: se distingue cuándo llegaron datos de Windsor del último día con pauta", () => {
  const ahoraReal = Date.now();
  const hace = (min) => new Date(ahoraReal - min * 60000).toISOString();
  const f = Object.fromEntries(api.fuentesDeDatos({
    ...DATOS, meta: { ultima: hace(5), consulta: hace(5), consultaFilas: 120, ultimaPauta: new Date(ahoraReal - 26 * 86400000).toISOString().slice(0, 10) },
  }, ahoraReal).map((x) => [x.key, x]));
  assert.equal(f.meta.estado, "activa", "Windsor consultó hace 5 minutos: la conexión está al día");
  assert.match(f.meta.detalle, /Última consulta a Windsor: hace 5 min \(120 filas\)/);
  assert.match(f.meta.detalle, /último día con datos de pauta: hace 26 días/);
  assert.match(f.meta.detalle, /Windsor está al día: las campañas no tuvieron gasto/);
  const viejo = Object.fromEntries(api.fuentesDeDatos({ ...DATOS, meta: { ultima: new Date(ahoraReal - 10 * 86400000).toISOString(), consulta: new Date(ahoraReal - 10 * 86400000).toISOString(), ultimaPauta: "2026-11-01" } }, ahoraReal).map((x) => [x.key, x]));
  assert.equal(viejo.meta.estado, "quieta", "si hace 10 días que no llega nada de Windsor, sí es una falla");
  assert.doesNotMatch(viejo.meta.detalle, /está al día/);
});
test("Integraciones se actualiza sola y tiene botón para actualizar", () => {
  const src = fs.readFileSync(new URL("../public/app/pestanas/integraciones.js", import.meta.url), "utf8");
  assert.match(src, /id="intRefresh"/);
  assert.match(src, /setInterval\(/);
  assert.match(src, /consultas_windsor/);
  assert.match(fs.readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8"), /wireFuentes\(\(\) => renderAll\(\), fuentes\)/);
});
