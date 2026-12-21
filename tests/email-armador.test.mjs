// Armador de emails de Activación (Email): tema por cliente, bloques y HTML. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { TEMA_BASE, FUENTES, normalizarTema, urlSegura, bloqueNuevo, bloquesIniciales, limpiarBloques, revisarBloques, construirEmail, TIPOS_BLOQUE, MAX_BLOQUES } from "../public/app/nucleo/email.js";

const CORTADO = { nombre: "Cortado en Jarrito", fondo: "#F3ECE0", hoja: "#ffffff", texto: "#000000", acento: "#e66749", acento2: "#283bbc", botonTexto: "#ffffff", fuente: "impacto", logo: "https://crm-comunidades-v2.vercel.app/assets/email/cortado-en-jarrito/logo.png", logoAncho: 220 };

test("tema: completa lo que falta, descarta colores, tipografías y logos inválidos y limita el ancho del logo", () => {
  assert.deepEqual(normalizarTema(null), TEMA_BASE);
  const t = normalizarTema({ ...CORTADO, acento: "rojo", fuente: "comic", logo: "javascript:alert(1)", logoAncho: 9999 });
  assert.equal(t.acento, TEMA_BASE.acento);
  assert.equal(t.fuente, TEMA_BASE.fuente);
  assert.equal(t.logo, "");
  assert.equal(t.logoAncho, 400);
  assert.equal(normalizarTema(CORTADO).fondo, "#f3ece0", "colores en minúscula");
  assert.equal(normalizarTema({ logo: "https://x.com/logo.svg" }).logo, "", "SVG no sirve en email");
  assert.equal(normalizarTema({ logo: "https://x.com/logo.png?v=2" }).logo, "https://x.com/logo.png?v=2");
});

test("urlSegura: solo https, sin comillas ni espacios", () => {
  assert.equal(urlSegura("https://a.com/x?y=1"), "https://a.com/x?y=1");
  for (const m of ["http://a.com", "javascript:alert(1)", "https://a.com/ x", 'https://a.com/"onload="x', "", null, "//a.com"]) assert.equal(urlSegura(m), null, String(m));
});

test("bloques: tipos conocidos, campos como texto, máximo y revisión de problemas", () => {
  assert.deepEqual(bloquesIniciales().map((b) => b.tipo), ["encabezado", "titulo", "texto", "boton"]);
  for (const tipo of Object.keys(TIPOS_BLOQUE)) assert.equal(bloqueNuevo(tipo).tipo, tipo);
  assert.equal(bloqueNuevo("inventado"), null);
  const sucio = limpiarBloques([{ tipo: "texto", texto: 5, extra: "x" }, { tipo: "raro" }, null]);
  assert.deepEqual(sucio, [{ tipo: "texto", texto: "5" }]);
  assert.equal(limpiarBloques(Array.from({ length: 50 }, () => ({ tipo: "separador" }))).length, MAX_BLOQUES);
  assert.deepEqual(revisarBloques([{ tipo: "titulo", texto: "Hola" }, { tipo: "texto", texto: "Chau" }]), []);
  const p = revisarBloques([{ tipo: "boton", texto: "", url: "http://x.com" }, { tipo: "imagen", url: "https://x.com/a.svg" }, { tipo: "texto", texto: "  " }]);
  assert.ok(p.length >= 4);
  assert.deepEqual(revisarBloques([]), ["El email no tiene bloques."]);
});

test("email: tablas y estilos en línea, tema de Cortado aplicado, logo PNG, baja y dirección de Mailchimp", () => {
  const html = construirEmail(CORTADO, [
    { tipo: "encabezado" }, { tipo: "titulo", texto: "Nueva edición" }, { tipo: "texto", texto: "Primer párrafo\nsegunda línea\n\nSegundo párrafo" },
    { tipo: "imagen", url: "https://x.com/a.jpg", alt: "Foto", enlace: "https://x.com/nota" }, { tipo: "boton", texto: "Leer", url: "https://x.com/nota" }, { tipo: "separador" }, { tipo: "pie", texto: "Chau" },
  ]);
  assert.match(html, /^<!doctype html>/);
  assert.ok(html.includes("background-color:#f3ece0"), "fondo hueso");
  assert.ok(html.includes("color:#e66749"), "acento rojo en el título");
  assert.ok(html.includes('bgcolor="#e66749"'), "botón con el acento");
  assert.ok(html.includes("logo.png") && html.includes('width="220"'));
  assert.ok(html.includes("Impact"), "tipografía del tema");
  assert.ok(html.includes("text-transform:uppercase"), "Cortado va en mayúsculas");
  assert.ok(html.includes("Primer párrafo<br>segunda línea"), "salto de línea simple");
  assert.equal((html.match(/<p style=/g) || []).length >= 3, true);
  assert.ok(html.includes("*|UNSUB|*") && html.includes("*|LIST:ADDRESS|*"), "lo que Mailchimp exige");
  assert.ok(!/<script|<style|class=/i.test(html), "nada que Gmail ignore o filtre");
});

test("email: vista previa sin etiquetas de Mailchimp y todo el texto escapado", () => {
  const v = construirEmail(CORTADO, [{ tipo: "titulo", texto: "<script>alert(1)</script>" }, { tipo: "texto", texto: 'a "b" & <i>c</i>' }, { tipo: "boton", texto: "<b>x</b>", url: "javascript:alert(1)" }], { vista: true });
  assert.ok(!v.includes("*|"), "sin etiquetas de Mailchimp en la vista");
  assert.ok(!v.includes("<script") && !v.includes("<i>c</i>") && !v.includes("<b>x</b>"));
  assert.ok(v.includes("&lt;script&gt;") && v.includes("a &quot;b&quot; &amp; &lt;i&gt;c&lt;/i&gt;"));
  assert.ok(!v.includes("javascript:"), "un enlace que no es https no pasa");
});

test("email: sin logo muestra el nombre; con tipografías clásica o moderna no va en mayúsculas", () => {
  assert.ok(construirEmail({ ...CORTADO, logo: "" }, [{ tipo: "encabezado" }]).includes("Cortado en Jarrito"));
  const m = construirEmail({ ...CORTADO, fuente: "moderna" }, [{ tipo: "titulo", texto: "Hola" }]);
  assert.ok(!m.includes("text-transform:uppercase") && m.includes("Arial"));
  assert.equal(Object.keys(FUENTES).length, 3);
});

test("db/086 y el logo de Cortado: tabla solo para Marketing, el tema de Cortado cargado y el PNG publicado", () => {
  const sql = fs.readFileSync(new URL("../db/086_email_tema.sql", import.meta.url), "utf8");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /es_marketing/);
  assert.match(sql, /revoke all on crm_comunidades_v2\.email_tema from anon, authenticated/);
  assert.match(sql, /'acento', '#e66749'/);
  const png = fs.readFileSync(new URL("../public/assets/email/cortado-en-jarrito/logo.png", import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  const seed = /'logo', '([^']+)'/.exec(sql)[1];
  assert.ok(seed.endsWith("/assets/email/cortado-en-jarrito/logo.png"));
});

import { leerArmado, guardarArmado, htmlBloques, renderArmador } from "../public/app/pestanas/activacion-armador.js";
import { renderActivacion } from "../public/app/pestanas/activacion.js";

test("armador (pantalla): guarda y recupera lo armado por cliente, limpia lo viejo y no se rompe sin almacenamiento", () => {
  const mem = new Map(); const alm = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.deepEqual(leerArmado("c1", alm).bloques.map((b) => b.tipo), ["encabezado", "titulo", "texto", "boton"], "arranca con bloques iniciales");
  guardarArmado("c1", { bloques: [{ tipo: "titulo", texto: "Hola" }, { tipo: "raro" }], asunto: "Asunto" }, alm);
  assert.deepEqual(leerArmado("c1", alm), { bloques: [{ tipo: "titulo", texto: "Hola" }], asunto: "Asunto" });
  assert.equal(leerArmado("c2", alm).asunto, "", "cada cliente tiene lo suyo");
  mem.set("crm_email_armado_c3", "{no es json");
  assert.equal(leerArmado("c3", alm).bloques.length, 4);
  assert.equal(leerArmado("c4", undefined).bloques.length, 4, "sin localStorage no se rompe");
});

test("armador (pantalla): cada bloque trae sus campos escapados y sus botones; la tarjeta usa el diseño del cliente", () => {
  const h = htmlBloques([{ tipo: "titulo", texto: '"><script>' }, { tipo: "boton", texto: "Ir", url: "https://x.com" }, { tipo: "imagen", url: "", alt: "", enlace: "" }]);
  assert.ok(!h.includes("<script>") && h.includes("&lt;script&gt;"));
  assert.ok(h.includes('data-acc="subir" title="Subir" disabled'), "el primero no sube");
  assert.ok(h.includes('data-acc="bajar" title="Bajar" disabled'), "el último no baja");
  assert.ok(h.includes('data-campo="url"') && h.includes('data-campo="enlace"'));
  const r = renderArmador({ tema: { nombre: "Cortado en Jarrito", acento: "#e66749" } });
  assert.ok(r.includes('id="actArmador"') && r.includes('id="armVista"') && r.includes('sandbox=""') && r.includes("Cortado en Jarrito") && r.includes('data-agregar="boton"'));
  assert.ok(renderArmador({ tema: null }).includes("todavía no tiene diseño guardado"));
  assert.ok(renderArmador({ tema: null, temaError: true }).includes("db/086"));
});

test("Activación (Email) muestra el armador aunque Mailchimp no esté conectado", () => {
  const html = renderActivacion({ mc: { conectado: false, error: "x" }, personas: { total: 0, conEmail: 0, porBarrio: [] }, destacadas: false, tema: null });
  assert.ok(html.includes("actArmador"));
});
