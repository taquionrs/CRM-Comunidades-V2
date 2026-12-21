// Bloque "Sin ManyChat" y aviso del paso previo de Control_Comunidades (db/082). Se extrae el bloque SIN-MANYCHAT del panel (no tiene build). Datos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { html } from "./helpers/fuente.mjs";
import { esc, fmtMoney, fmtInt, fmtPct, fmtDia } from "../public/app/util/formato.js";

const ini = html.indexOf("/* SIN-MANYCHAT:INICIO */"), fin = html.indexOf("/* SIN-MANYCHAT:FIN */");
assert.ok(ini >= 0 && fin > ini, "no se encontró el bloque SIN-MANYCHAT");
const armar = (marketing) => new Function("esc", "fmtMoney", "fmtInt", "fmtPct", "fmtDia", "esMarketing", html.slice(ini, fin) + "\nreturn { renderPasoPrevioCanal, renderSinManychat };")(esc, fmtMoney, fmtInt, fmtPct, fmtDia, () => marketing);

const INTE = { campana: "TQN_INTE_MANUAL", conjuntos: 2, impresiones: 2100000, dias: 21, inversion: "6040746", conversaciones: 29, clics_enlace: 96874, impresiones_enlace: 2000000, inversion_enlace: "2549830", ultimo_dia: "2026-12-06" };

test("sin campañas 'sin ManyChat' no se dibuja nada: Control se ve como antes", () => {
  const { renderSinManychat, renderPasoPrevioCanal } = armar(true);
  assert.equal(renderSinManychat([]), "");
  assert.equal(renderSinManychat(null), "");
  assert.equal(renderPasoPrevioCanal(null), "");
});
test("el bloque muestra inversión, clics en el enlace, CTR y costo por clic, y aclara que no entra en costo por mensaje ni cobertura", () => {
  const h = armar(true).renderSinManychat([INTE]);
  assert.match(h, /Sin ManyChat/);
  assert.match(h, /TQN_INTE_MANUAL/);
  assert.match(h, /\$6\.040\.746/);
  assert.match(h, /96\.874/);
  assert.match(h, /4[.,]8%/);          // 96.874 / 2.000.000
  assert.match(h, /\$26,32/);            // 2.549.830 / 96.874
  assert.match(h, /06\/12\/2026|06\/12/);
  assert.match(h, /costo por mensaje, por miembro ni en la cobertura/);
  assert.doesNotMatch(h, /Total sin ManyChat/);   // con una sola campaña no hace falta total
});
test("con varias campañas suma el total; el rol General no ve la plata", () => {
  const otra = { ...INTE, campana: "TQN_ALCANCE", inversion: "1000", clics_enlace: 100, impresiones_enlace: 10000, inversion_enlace: "1000", conjuntos: 1 };
  const h = armar(true).renderSinManychat([INTE, otra]);
  assert.match(h, /Total sin ManyChat/);
  const g = armar(false).renderSinManychat([INTE]);
  assert.doesNotMatch(g, /\$6\.040\.746/);
  assert.doesNotMatch(g, /\$26,32/);
  assert.match(g, /96\.874/);   // los conteos sí
});
test("sin clics en el enlace muestra guiones, no ceros", () => {
  const h = armar(true).renderSinManychat([{ ...INTE, clics_enlace: null, impresiones_enlace: 0, inversion_enlace: null }]);
  assert.doesNotMatch(h, /96\.874/);
  assert.match(h, /—/);
});
test("paso previo: con pendientes invita a clasificar; sin pendientes solo ofrece revisar", () => {
  const { renderPasoPrevioCanal } = armar(true);
  const con = renderPasoPrevioCanal({ conManychat: 3, sinManychat: 1, porClasificar: 2 });
  assert.match(con, /Clasificar ahora/);
  assert.match(con, /2 sin clasificar/);
  assert.match(con, /3 con ManyChat/);
  assert.match(con, /id="btnClasificarCanal"/);
  const sin = renderPasoPrevioCanal({ conManychat: 3, sinManychat: 1, porClasificar: 0 });
  assert.match(sin, /Revisar/);
  assert.doesNotMatch(sin, /sin clasificar/);
});
test("main.js dibuja el paso previo antes de la tabla y el bloque sin ManyChat después del desglose, y abre el asistente desde el botón", () => {
  assert.match(html, /renderPasoPrevioCanal\(state\.canalesControl[^\n]*\n\s*<div class="card"><div class="tabla-cab"><h3 style="margin:0">Métricas por comunidad/);
  assert.match(html, /renderDesglose\([^\n]*\n\s*\$\{renderSinManychat\(state\.canalesControl/);
  assert.match(html, /btnClasificarCanal'\)[\s\S]{0,120}abrirCampanas\(\{ clasificar: true/);
});
test("la tabla por comunidad y el desglose llevan la etiqueta 'Con ManyChat'", () => {
  assert.match(html, /Métricas por comunidad\$\{CHIP_CON_MANYCHAT\}<\/h3>/);
  assert.equal((html.match(/Desglose de campañas contempladas\$\{CHIP_CON_MANYCHAT\}/g) || []).length, 2);
  assert.match(html, /const CHIP_CON_MANYCHAT = [^\n]*Con ManyChat/);
});

test("la tabla suma impresiones y días con gasto, y avisa dónde ver alcance, frecuencia, CPM y seguidores (Pulso)", () => {
  const h = armar(true).renderSinManychat([INTE]);
  assert.match(h, /<th>Impresiones<\/th>/);
  assert.match(h, /<th>Días con gasto<\/th>/);
  assert.match(h, /2\.100\.000/);
  assert.match(h, /id="avisoPulsoSinManychat"/);
  assert.match(h, /href="https:\/\/dashboard-consumos-ignite\.vercel\.app\/cuentas" target="_blank" rel="noopener noreferrer"/);
  assert.match(h, /pauta junto al orgánico de la cuenta \(seguidores, impresiones, alcance y clics en el enlace\)/);
  const dos = armar(true).renderSinManychat([INTE, { ...INTE, campana: "OTRA", impresiones: 900000 }]);
  assert.match(dos, /3\.000\.000/);   // total de impresiones
});

test("Rendimiento por anuncio queda oculto con un solo interruptor, sin borrar el código", () => {
  assert.match(html, /const MOSTRAR_RENDIMIENTO_POR_ANUNCIO = false;/);
  assert.match(html, /!esMarketing\(\) \|\| !MOSTRAR_RENDIMIENTO_POR_ANUNCIO \? '' : renderRendimiento\(rendimiento,/);
});
