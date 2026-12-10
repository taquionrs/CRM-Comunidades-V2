// Red de seguridad de la modularización: un módulo de public/app/{datos,pestanas,nucleo,util} no puede usar una constante en MAYÚSCULAS
// que no defina ni importe (si vive en main.js, el navegador falla recién al abrir esa pantalla: pasó con LIMITE_RECHAZADOS_FORM). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { modulos } from "./helpers/fuente.mjs";

const GLOBALES = new Set(["JSON", "URL", "NaN", "NULL"]);
const sinTextos = (t) => t.replace(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "");

for (const m of modulos.filter((x) => !x.ruta.endsWith("main.js") && !x.ruta.startsWith("public/app/package"))) {
  test(`${m.ruta}: toda constante en mayúsculas que usa está definida o importada ahí`, () => {
    const usadas = new Set([...sinTextos(m.texto).matchAll(/(?<![.\w$])([A-Z][A-Z0-9_]{2,})\b/g)].map((r) => r[1]));
    const sueltas = [...usadas].filter((n) => !GLOBALES.has(n) && !new RegExp(`\\b${n}\\s*=|import[^;]*\\b${n}\\b`).test(m.texto));
    assert.deepEqual(sueltas, []);
  });
}
