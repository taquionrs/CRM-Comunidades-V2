import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PANTALLA_INICIAL, claveUltimaPantalla, leerUltimaPantalla, guardarUltimaPantalla, pantallaDeApertura } from "../public/app/nucleo/ultima-pantalla.js";

const memoria = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const menu = (...ks) => ks.map(key => ({ key }));

test("la primera vez abre en Vista general", () => {
  assert.equal(PANTALLA_INICIAL, "vista_general");
  assert.equal(pantallaDeApertura({ ultima: null, enMenu: menu("overview", "vista_general", "control"), primera: "overview" }), "vista_general");
});
test("después abre donde se quedó la persona", () => {
  assert.equal(pantallaDeApertura({ ultima: "control", enMenu: menu("overview", "resumen", "control"), primera: "overview" }), "control");
});
test("si la última ya no está en su menú o no la puede ver, vuelve a Vista general; y si tampoco está, a la primera", () => {
  assert.equal(pantallaDeApertura({ ultima: "usuarios", enMenu: menu("overview", "vista_general"), primera: "overview" }), "vista_general");
  assert.equal(pantallaDeApertura({ ultima: "vista_general", enMenu: menu("overview", "control"), primera: "overview" }), "overview");
  assert.equal(pantallaDeApertura({ ultima: null, enMenu: [], primera: undefined }), "overview");
});
test("se guarda por persona (su email, sin importar mayúsculas) y no se mezcla entre personas", () => {
  const a = memoria();
  assert.equal(guardarUltimaPantalla("Ana@Taquion.com.ar", "contactos", a), true);
  assert.equal(leerUltimaPantalla("ana@taquion.com.ar", a), "contactos");
  assert.equal(leerUltimaPantalla("otra@taquion.com.ar", a), null);
  assert.equal(claveUltimaPantalla(" Ana@X.com "), "crm_v2_ultima_pantalla:ana@x.com");
});
test("Configuración no se recuerda, y sin email o sin almacenamiento no falla", () => {
  const a = memoria();
  assert.equal(guardarUltimaPantalla("a@x.com", "configuracion", a), false);
  assert.equal(guardarUltimaPantalla("", "control", a), false);
  assert.equal(leerUltimaPantalla("a@x.com", a), null);
  assert.equal(guardarUltimaPantalla("a@x.com", "control", { setItem() { throw new Error("lleno"); } }), false);
  assert.equal(leerUltimaPantalla("a@x.com", { getItem() { throw new Error("bloqueado"); } }), null);
});
test("main.js abre con pantallaDeApertura y guarda la pantalla al dibujar", () => {
  const m = fs.readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  assert.match(m, /state\.tab = pantallaDeApertura\(\{ ultima: leerUltimaPantalla\(state\.acceso && state\.acceso\.email\)/);
  assert.match(m, /if \(state\.entered\) guardarUltimaPantalla\(state\.acceso && state\.acceso\.email, state\.tab\)/);
});
