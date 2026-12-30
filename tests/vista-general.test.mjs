import test from "node:test";
import assert from "node:assert/strict";
import { periodoAnterior, cambioContra, queCambio, leerNotas, guardarNotas } from "../public/app/pestanas/vista-general.js";

test("período anterior: mismo largo, pegado al elegido", () => {
  assert.deepEqual(periodoAnterior("2026-12-15", "2026-12-30"), { desde: "2026-11-29", hasta: "2026-12-14", dias: 16 });
  assert.deepEqual(periodoAnterior("2026-12-01", "2026-12-01"), { desde: "2026-11-30", hasta: "2026-11-30", dias: 1 });
  assert.equal(periodoAnterior("", "2026-12-01"), null);
  assert.equal(periodoAnterior("2026-12-10", "2026-12-01"), null);
});
test("cambio: signo y si es bueno (en costos, bajar es bueno); sin base no compara", () => {
  assert.deepEqual(cambioContra(150, 100), { pct: 50, signo: "▲", bueno: true });
  assert.deepEqual(cambioContra(150, 100, true), { pct: 50, signo: "▲", bueno: false });
  assert.deepEqual(cambioContra(50, 100, true), { pct: -50, signo: "▼", bueno: true });
  assert.equal(cambioContra(100, 100).bueno, null);
  assert.equal(cambioContra(10, 0), null);
  assert.equal(cambioContra(null, 5), null);
});
test("qué cambió: solo lo que se movió 10 % o más, ordenado; sin plata no habla de costos", () => {
  const a = { clics_unicos_totales: 200, conversaciones_totales: 105, inversion_total: 1000, cpl_global: 9.5, cpme_global: null };
  const p = { clics_unicos_totales: 100, conversaciones_totales: 100, inversion_total: 500, cpl_global: 5, cpme_global: 3 };
  assert.deepEqual(queCambio(a, p, true).map(x => x.texto), ["Entradas únicas al flow", "Inversión en Meta", "Costo por mensaje iniciado"]);
  assert.deepEqual(queCambio(a, p, false).map(x => x.texto), ["Entradas únicas al flow"]);
  assert.deepEqual(queCambio(a, null, true), []);
});
test("notas: se guardan por cliente", () => {
  const m = new Map(); const alm = { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, v) };
  assert.equal(leerNotas("c1", alm), "");
  assert.equal(guardarNotas("c1", "hola", alm), true);
  assert.equal(leerNotas("c1", alm), "hola");
  assert.equal(leerNotas("c2", alm), "");
});

import { hookHold, diagnosticoAnuncio, colorSemaforo } from "../public/app/pestanas/vista-general.js";
test("Hook y Hold: salen de las sumas; sin dato de video es null y no cuenta como 0", () => {
  const f = { imp_con_video: 1000, reproducciones_3s: 400, thruplays: 100 };
  assert.deepEqual(hookHold(f), { hook: 40, hold: 25 });
  assert.deepEqual(hookHold({ imp_con_video: 0, reproducciones_3s: null, thruplays: null }), { hook: null, hold: null });
  assert.equal(hookHold({ imp_con_video: 1000, reproducciones_3s: 0, thruplays: 0 }).hold, null);
});
test("diagnóstico: Funciona, A revisar (qué falla) o Sin video", () => {
  assert.equal(diagnosticoAnuncio({ imp_con_video: 1000, reproducciones_3s: 400, thruplays: 100 }).texto, "Funciona");
  assert.equal(diagnosticoAnuncio({ imp_con_video: 1000, reproducciones_3s: 200, thruplays: 10 }).texto, "A revisar: Hook bajo y Hold bajo");
  assert.equal(diagnosticoAnuncio({ imp_con_video: 1000, reproducciones_3s: 400, thruplays: 20 }).texto, "A revisar: Hold bajo");
  assert.equal(diagnosticoAnuncio({ imp_con_video: 0, reproducciones_3s: null, thruplays: null }).tipo, "nd");
});
test("semáforo: rojo manda sobre amarillo", () => {
  assert.equal(colorSemaforo({ rojas: 1, amarillas: 3 }), "rojo");
  assert.equal(colorSemaforo({ rojas: 0, amarillas: 1 }), "amarillo");
  assert.equal(colorSemaforo({ rojas: 0, amarillas: 0 }), "verde");
});

import { usaManychat } from "../public/app/pestanas/vista-general.js";
test("la tarjeta de entradas al flow solo aplica si el embudo del cliente usa ManyChat", () => {
  assert.equal(usaManychat(null), true);
  assert.equal(usaManychat([]), true);
  assert.equal(usaManychat([{ fuente: "landing_formularios" }, { fuente: "meta_seguidores" }]), false);
  assert.equal(usaManychat([{ fuente: "landing_visitas" }, { fuente: "manychat_entradas" }]), true);
  const sinFlow = queCambio({ clics_unicos_totales: 200 }, { clics_unicos_totales: 100 }, false, false);
  assert.deepEqual(sinFlow, []);
});

// ---- TRG en la Vista general (definición del 30/12/2026): 100 − tasa de fuga, sin inventar datos
import { trgDeFuga, renderVistaGeneral } from "../public/app/pestanas/vista-general.js";
test("TRG: es 100 − fuga; sin fuga calculable es null (no 100 %)", () => {
  assert.equal(trgDeFuga(9.09), 90.91);
  assert.equal(trgDeFuga(0), 100);
  assert.equal(trgDeFuga(null), null);
  assert.equal(trgDeFuga(undefined), null);
});

test("la Vista general muestra el TRG en una tarjeta y en la tabla por comunidad", () => {
  const html = renderVistaGeneral({
    actual: { tasa_fuga_global_pct: 12.2, miembros_efectivos_totales: 176 }, previo: null, embudo: [],
    comunidades: [{ nombre: "Boedo", clics_unicos: 5, miembros_finales: 50, bajas_estimadas: 10, tasa_fuga_pct: 16.67 }, { nombre: "Nueva", clics_unicos: 0, miembros_finales: 3, bajas_estimadas: null, tasa_fuga_pct: null }],
  }, {});
  assert.match(html, /TRG \(retención del grupo\)/);
  assert.match(html, /87[.,]8\s?%/);          // 100 − 12,2
  assert.match(html, /<th>TRG<\/th>/);
  assert.match(html, /83[.,]3\s?%/);          // Boedo: 100 − 16,67
  assert.match(html, /No calculable/);     // la comunidad sin bajas medidas
});
