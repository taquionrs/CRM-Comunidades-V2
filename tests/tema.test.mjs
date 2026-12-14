// Tema claro (etapa 1): preferencia guardada, interruptor en Configuración y reglas de color. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as tema from "../public/app/nucleo/tema.js";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const main = fs.readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
const conStorage = (storage, fn) => { const antes = globalThis.localStorage; if (storage === undefined) delete globalThis.localStorage; else globalThis.localStorage = storage; tema.olvidarTemaEnMemoria(); try { return fn(); } finally { if (antes === undefined) delete globalThis.localStorage; else globalThis.localStorage = antes; } };
const memStorage = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

test("sin nada guardado el tema es el de la marca; guardar, leer y el valor viejo «claro»", () => {
  const s = memStorage();
  conStorage(s, () => {
    assert.equal(tema.leerTema(), "marca");
    assert.equal(tema.guardarTema("oscuro"), true);
    assert.equal(tema.leerTema(), "oscuro");
    tema.guardarTema("cualquier cosa");
    assert.equal(tema.leerTema(), "marca");
    tema.guardarTema("degrade");
    assert.equal(tema.leerTema(), "degrade");
    s.setItem(tema.CLAVE_TEMA, "claro");   // lo que guardaba el interruptor anterior
    assert.equal(tema.leerTema(), "marca");
  });
});
test("si el navegador no deja guardar, la preferencia vale hasta cerrar la pestaña", () => {
  const roto = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
  conStorage(roto, () => { assert.equal(tema.leerTema(), "marca"); assert.equal(tema.guardarTema("oscuro"), false); assert.equal(tema.leerTema(), "oscuro"); });
  conStorage(undefined, () => assert.equal(tema.leerTema(), "marca"));
});
test("aplicar el tema marca el documento: claro para marca y degradé, degradé solo en el suyo", () => {
  const doc = { documentElement: { classList: { _s: new Set(), toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); }, contains(c) { return this._s.has(c); } } } };
  const cl = doc.documentElement.classList;
  tema.aplicarTema("marca", doc); assert.ok(cl.contains("tema-claro")); assert.ok(!cl.contains("tema-degrade"));
  tema.aplicarTema("degrade", doc); assert.ok(cl.contains("tema-claro")); assert.ok(cl.contains("tema-degrade"));
  tema.aplicarTema("oscuro", doc); assert.ok(!cl.contains("tema-claro")); assert.ok(!cl.contains("tema-degrade"));
});
test("la tarjeta de Configuración ofrece las tres opciones y marca la actual", () => {
  const out = tema.renderTemaConfig("degrade");
  assert.equal((out.match(/name="temaOpcion"/g) || []).length, 3);
  assert.match(out, /value="degrade" checked/);
  assert.doesNotMatch(out, /value="marca" checked/);
  assert.match(tema.renderTemaConfig(undefined), /value="marca" checked/);
  assert.match(tema.renderTemaConfig("claro"), /value="marca" checked/);
  assert.match(out, /\(predeterminado\)/);
});
test("Configuración muestra el tema y no lo pierde al editar el menú; el claro se aplica sin parpadeo", () => {
  assert.equal((main.match(/renderTemaConfig\(leerTema\(\)\)/g) || []).length, 2);
  assert.equal((main.match(/wireTema\(\);/g) || []).length, 2);
  assert.match(html, /<script>try\{var t=localStorage\.getItem\('crm_v2_tema'\);if\(t!=='oscuro'\)document\.documentElement\.classList\.add\('tema-claro'\);if\(t==='degrade'\)document\.documentElement\.classList\.add\('tema-degrade'\)/);
});
test("reglas del tema claro: lienzo blanco, marcos negros y degradé en el área activa", () => {
  assert.match(html, /html\.tema-claro\{[^}]*--bg:#FFFFFF[^}]*--accent:#0026FF/);
  assert.match(html, /html\.tema-claro \.topbar, html\.tema-claro \.sidebar\{[^}]*--text-strong:#FFFFFF/);
  assert.match(html, /html\.tema-claro \.top-area\.activa\{background:#FFFFFF; color:#000000\}/);
  assert.match(html, /html\.tema-degrade \.top-area\.activa\{background:linear-gradient\(90deg,#FF00B8,#FFA900\); color:#000000\}/);
  assert.match(html, /html\.tema-claro \.sidebar\{background:#141414/);
});
test("el tema oscuro sigue igual: los valores de siempre en :root", () => {
  assert.match(html, /:root\{\s*--bg:#0B0D12; --panel:#12151C;/);
  assert.match(html, /--text-strong:#FFFFFF; --text-body:#C7CBD4;/);
});
test("no quedan textos fijos en blanco sobre fondos de la página (usan el color de texto del tema)", () => {
  const css = html.slice(0, html.indexOf("</style>"));
  const sueltos = css.split("\n").filter((l) => /(^|[;{ ])color:#fff/.test(l) && !/badge|sw-pista|tipFlotante|novedades-badge|ag-avatar/.test(l));
  assert.deepEqual(sueltos, []);
});

test("etapa 2: verdes y violetas salen de variables que el tema claro oscurece", () => {
  assert.doesNotMatch(main, /#5fd39a/i);
  assert.match(html, /:root\{[^}]*--ok:#5fd39a; --violet:#B79CFF;/);
  assert.match(html, /html\.tema-claro\{[^}]*--ok:#137A4B; --violet:#5B3FC4;/);
  assert.match(html, /html\.tema-claro \.tabla-metricas \.th-gr-in\{color:color-mix\(in srgb, var\(--gc\) 55%, #000000\)\}/);
  assert.match(html, /\.crr-flecha\.bien\{color:var\(--ok\)\}/);
});

test("etapa 3: etiquetas de Personas y mensajes de éxito legibles en claro", () => {
  for (const f of ["pantallas/campanas.js", "pantallas/carga-miembros.js", "pestanas/usuarios.js"]) assert.doesNotMatch(fs.readFileSync(new URL(`../public/app/${f}`, import.meta.url), "utf8"), /#5fd39a/i, f);
  assert.match(html, /html\.tema-claro \.pill-ig\{color:#A3215F/);
  assert.match(html, /html\.tema-claro \.pill-ok\{color:#137A4B/);
  assert.match(html, /html\.tema-claro \.pill-warn\{color:#8A5A00/);
});

test("etapa 4: el enlace Salir del lateral se lee sobre negro en claro", () => {
  assert.match(html, /html\.tema-claro \.sidebar \.link-btn\{color:#FFFFFF; text-decoration:underline\}/);
});
test("el oscuro de :root sigue ahí para quien lo elige", () => { assert.match(html, /:root\{\s*--bg:#0B0D12/); });

test("botón azul de acción principal y contorno fucsia del filtro Período, en todos los temas", () => {
  assert.match(html, /html\.tema-claro\{\s*(--panel-gris:#F6F6F7;\s*)?--azul-accion:#2F5BD8; --azul-accion-hover:#2449B5;/);
  assert.match(html, /:root\{[^}]*--azul-accion:#3D63E0;[^}]*--fucsia:#FF00B8;/);
  assert.match(html, /\.btn\.btn-azul\{background:var\(--azul-accion\); border-color:var\(--azul-accion\); color:#FFFFFF\}/);
  assert.match(html, /\.panel-filtros select\.campo-clave\{border:2px solid var\(--fucsia\)/);
  assert.match(html, /prefers-reduced-motion: reduce\)\{\.btn\.btn-azul\.btn-pulso\{animation:none/);
});
test("cada pantalla principal tiene su botón azul (uno por pantalla, el de la acción más usada)", () => {
  const donde = { "main.js": ['id="btnMetaVivo"', 'id="btnSsoEntrar"'], "pestanas/overview.js": ['id="btnCargarMiembros"'], "pestanas/integraciones.js": ['id="intRefresh"'],
    "pestanas/encuentros.js": ['id="encRefresh"'], "pestanas/formularios.js": ['id="formRefresh"'], "pestanas/crudo.js": ['id="crudoRefresh"'], "pestanas/contactos.js": ['id="btnContExport"'],
    "pestanas/destacadas.js": ['id="destJuntar"', 'id="destAprobar"'], "pestanas/activacion.js": ['id="actRefresh"'], "pestanas/segmentos.js": ['id="btnSegGuardar"'],
    "pantallas/carga-miembros.js": ['id="cmGuardar"'], "nucleo/menu.js": ['id="mcGuardar"'] };
  for (const [arch, ids] of Object.entries(donde)) {
    const src = fs.readFileSync(new URL(`../public/app/${arch}`, import.meta.url), "utf8");
    for (const id of ids) assert.match(src, new RegExp(`class="btn btn-azul[^"]*"[^>]*${id}|${id}[^>]*class="btn btn-azul`), `${arch} ${id}`);
  }
  assert.match(fs.readFileSync(new URL("../public/app/nucleo/periodo.js", import.meta.url), "utf8"), /id="\$\{ids\.per\}" class="campo-clave"/);
});

test("fucsia en el selector de cliente y en las metas; ámbar para la vista favorita y su estrella", () => {
  assert.match(html, /\.topbar \.cliente-sel select\{border:2px solid var\(--fucsia\)/);
  assert.match(html, /\.meta-fucsia\{color:var\(--fucsia\)/);
  assert.match(html, /\.vista-item \.vista-aplicar\.on\{background:var\(--favorito-fondo\); border-color:var\(--favorito\)/);
  assert.match(html, /\[data-vista-fav\]\[aria-pressed="true"\]\{color:var\(--favorito\)/);
  assert.match(html, /--favorito:#FFA900; --favorito-fondo:rgba\(255,169,0,\.16\)/);
  assert.match(html, /--favorito:#E69500; --favorito-fondo:#FFF2D0/);
});

test("tema Marca: contenedor gris (panel de filtros, Para completar, barra de acciones) con componentes blancos; los otros temas no cambian", () => {
  assert.match(html, /html\.tema-claro\{\s*--panel-gris:#F6F6F7;/);
  assert.match(html, /html\.tema-claro \.panel-filtros, html\.tema-claro \.card\.acciones, html\.tema-claro \.barra-acciones\{background:var\(--panel-gris\)\}/);
  assert.match(html, /\.btn:not\(\.btn-azul\):not\(\.on\):not\(\.btn-on\)\{background:#FFFFFF\}/);
  assert.doesNotMatch(html.match(/:root\{[^}]*\}/)[0], /--panel-gris/);   // el oscuro no lo tiene
  const main = fs.readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  assert.match(main, /<div class="filters barra-acciones">/);
});
