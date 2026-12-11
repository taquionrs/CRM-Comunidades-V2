// El CRM en el celular (Fase 9): reglas de pantalla chica en public/index.html. Se prueba el texto del CSS: el aspecto real lo revisa una persona en su teléfono.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const bloque = (min) => { const i = html.indexOf(`@media (max-width:${min}px){`); assert.ok(i > 0, "falta @media " + min); return html.slice(i, html.indexOf("\n}\n", i)); };

test("a 768 px el menú pasa arriba en una sola columna y se desliza de costado", () => {
  const b = bloque(768);
  assert.ok(b.includes(".app, .app.menu-oculto{grid-template-columns:minmax(0,1fr)}"));
  assert.ok(/\.sidebar\{position:static; height:auto;/.test(b));                 // deja de ser una columna fija de pantalla completa
  assert.ok(/\.navlist\{flex-direction:row;[^}]*overflow-x:auto/.test(b));
  assert.ok(/\.navlist \.nav-item, \.nav-fijo \.nav-item\{width:auto; flex:none; white-space:nowrap/.test(b));
});

test("el contenido usa todo el ancho, los números van de a dos y las tablas se desplazan", () => {
  const b = bloque(768);
  assert.ok(/\.main\{padding:16px 14px 48px; min-width:0; max-width:none\}/.test(b));
  assert.ok(b.includes("#content{min-width:0}"));
  assert.ok(b.includes(".kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))"));
  assert.ok(b.includes(".tbl-wrap{-webkit-overflow-scrolling:touch}"));
  assert.ok(html.includes(".tbl-wrap{overflow-x:auto}"));                          // la base ya existía: todas las tablas están envueltas
});

test("botones y campos se pueden tocar con el dedo y no hacen zoom en iPhone", () => {
  const b = bloque(768);
  assert.ok(/\.btn\{min-height:40px/.test(b));
  assert.ok(/\.filters input, \.filters select\{[^}]*min-height:40px; font-size:16px\}/.test(b));
});

test("con pantallas muy chicas los números van de a uno; el escritorio no cambia", () => {
  assert.ok(bloque(380).includes(".kpi-grid{grid-template-columns:minmax(0,1fr)}"));
  assert.ok(html.includes(".app{display:grid; grid-template-columns:230px 1fr; min-height:calc(100vh - 56px)}"));   // la regla de escritorio sigue igual (descontada la barra superior)
  assert.ok(html.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'));
  // las tablas de Overview y Resumen están todas dentro de un contenedor que se desplaza
  for (const f of ["overview.js", "resumen.js"]) {
    const s = readFileSync(new URL("../public/app/pestanas/" + f, import.meta.url), "utf8");
    assert.equal((s.match(/<table/g) || []).length, (s.match(/tbl-wrap/g) || []).length, f);
  }
});
