import test from "node:test";
import assert from "node:assert/strict";
import { semaforoRetencion, armarRetencion, renderRetencionSemanal } from "../public/app/pestanas/retencion-semanal.js";

const fila = (semana, base, siguen, estado = "cerrada", com = "a") => ({ comunidad_id: com, nombre: "Com " + com, semana_inicio: semana, base, siguen, estado });

test("semáforo: verde hasta 3 %, rojo solo con más de 6 % y 3 personas o más", () => {
  assert.equal(semaforoRetencion(100, 97), "verde");
  assert.equal(semaforoRetencion(100, 96), "amarillo");
  assert.equal(semaforoRetencion(100, 94), "amarillo");
  assert.equal(semaforoRetencion(100, 93), "rojo");
  assert.equal(semaforoRetencion(20, 18), "amarillo"); // 10 % pero 2 personas
  assert.equal(semaforoRetencion(0, 0), null);
});

test("el promedio aparece recién con 4 semanas cerradas y no cuenta la que está en curso", () => {
  const tres = ["2026-12-28", "2027-01-04", "2027-01-11"].map((s) => fila(s, 50, 49));
  assert.equal(armarRetencion([...tres, fila("2027-01-18", 50, 50, "parcial")]).comunidades[0].promedio, null);
  assert.deepEqual(armarRetencion([...tres, fila("2027-01-18", 50, 45)]).comunidades[0].promedio, { base: 200, siguen: 192 });
});

test("la tabla muestra la cantidad, no colorea la semana en curso y no inventa un número si está incompleta", () => {
  const h = renderRetencionSemanal([fila("2026-12-28", 16, 15, "parcial")]);
  assert.match(h, /93,8 % <span class="sub">15 de 16<\/span>/);
  assert.match(h, /en curso/);
  assert.doesNotMatch(h, /●/);
  const i = renderRetencionSemanal([fila("2026-12-28", 16, 15, "incompleta"), fila("2026-12-28", 10, 10, "cerrada", "b")]);
  assert.match(i, /<tr class="totales"><td>Total<\/td><td><span class="na"[^>]*>Incompleta/);
  assert.equal(renderRetencionSemanal([]), "");
});

test("se muestra en la Vista general, no en Comunidades", async () => {
  const { readFileSync } = await import("node:fs");
  const leer = (p) => readFileSync(new URL("../public/app/pestanas/" + p, import.meta.url), "utf8");
  assert.match(leer("vista-general.js"), /renderRetencionSemanal\(datos\.retencion\)/);
  assert.doesNotMatch(leer("overview.js"), /renderRetencionSemanal/);
});
