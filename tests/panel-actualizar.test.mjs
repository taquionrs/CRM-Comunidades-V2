// Botón de actualizar que se destaca cuando los datos están viejos, y la consulta programada de Meta (db/075).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as A from "../public/app/util/actualizar.js";

const leer = (r) => fs.readFileSync(new URL(r, import.meta.url), "utf8");
const ahora = Date.parse("2026-12-13T12:00:00Z");
const hace = (h) => new Date(ahora - h * 3600000).toISOString();

test("la consulta de Meta está vieja pasadas 6 horas o si no se sabe", () => {
  assert.equal(A.consultaVieja(hace(1), 6, ahora), false);
  assert.equal(A.consultaVieja(hace(5.9), 6, ahora), false);
  assert.equal(A.consultaVieja(hace(6.1), 6, ahora), true);
  assert.equal(A.consultaVieja(null, 6, ahora), true);
});
test("Integraciones pide actualizar si una fuente está quieta o no se pudo leer; no por las que no tienen datos todavía", () => {
  assert.equal(A.fuentesNecesitanActualizar([{ estado: "activa" }, { estado: "etapa2" }, { estado: "sin_datos" }]), false);
  assert.equal(A.fuentesNecesitanActualizar([{ estado: "activa" }, { estado: "quieta" }]), true);
  assert.equal(A.fuentesNecesitanActualizar([{ estado: "no_leyo" }]), true);
  assert.equal(A.fuentesNecesitanActualizar(null), false);
});
test("la animación existe, respeta «menos movimiento» y está conectada a los dos botones", () => {
  const html = leer("../public/index.html");
  assert.match(html, /\.btn\.btn-pulso\{[^}]*animation:btnPulso/);
  assert.match(html, /@keyframes btnPulso/);
  assert.match(html, /prefers-reduced-motion: reduce\)\{\.btn\.btn-pulso\{animation:none/);
  assert.match(leer("../public/app/pestanas/integraciones.js"), /pulso\('intRefresh', fuentesNecesitanActualizar\(fuentes\)\)/);
  assert.match(leer("../public/app/main.js"), /resaltarMetaSiHaceFalta\('btnMetaVivo'\)/);
  assert.match(leer("../public/app/util/actualizar.js"), /classList\.remove\(CLASE_PULSO\)/);
});
test("la consulta programada: cada 4 horas, 3 días, clave en el Vault y la función acepta la clave de servicio", () => {
  const sql = leer("../db/075_meta_programada.sql");
  assert.match(sql, /cron\.schedule\('meta-en-vivo-programado', '0 \*\/4 \* \* \*'/);
  assert.match(sql, /vault\.decrypted_secrets/);
  assert.match(sql, /\(v_hoy - 2\)::text/);
  assert.ok(!/eyJ[A-Za-z0-9_-]{20,}/.test(sql), "no hay ninguna clave escrita");
  assert.match(sql, /revoke all on function crm_comunidades_v2\.meta_en_vivo_programado\(\) from public, anon, authenticated/);
  assert.match(leer("../supabase/functions/meta-en-vivo/index.ts"), /aceptarServicio: true/);
});
test("la consulta cada hora (db/081): agregado y por anuncio, de 08 a 22 h de Argentina, con los mismos secretos del Vault", () => {
  const sql = leer("../db/081_meta_cada_hora.sql");
  assert.match(sql, /cron\.schedule\('meta-en-vivo-programado', '0 0,1,11-23 \* \* \*'/);
  assert.match(sql, /cron\.schedule\('meta-anuncios-programado', '20 0,1,11-23 \* \* \*'/);
  assert.match(sql, /functions\/v1\/meta-anuncios/);
  assert.match(sql, /vault\.decrypted_secrets/);
  assert.match(sql, /\(v_hoy - 2\)::text/);
  assert.ok(!/eyJ[A-Za-z0-9_-]{20,}/.test(sql) && !/sb_secret_/.test(sql), "no hay ninguna clave escrita");
  assert.match(sql, /revoke all on function crm_comunidades_v2\.meta_anuncios_programado\(\) from public, anon, authenticated/);
  assert.match(leer("../supabase/functions/meta-anuncios/index.ts"), /aceptarServicio: true/);
});

test("el repaso nocturno (db/084): últimos 14 días, agregado y por anuncio, de madrugada, solo las dos funciones de Meta y sin claves escritas", () => {
  const sql = leer("../db/084_meta_repaso_nocturno.sql");
  assert.match(sql, /cron\.schedule\('meta-repaso-en-vivo', '30 6 \* \* \*'/);
  assert.match(sql, /cron\.schedule\('meta-repaso-anuncios', '50 6 \* \* \*'/);
  assert.match(sql, /\(v_hoy - 13\)::text/);
  assert.match(sql, /p_funcion not in \('meta-en-vivo', 'meta-anuncios'\)/);
  assert.match(sql, /vault\.decrypted_secrets/);
  assert.ok(!/eyJ[A-Za-z0-9_-]{20,}/.test(sql) && !/sb_secret_/.test(sql), "no hay ninguna clave escrita");
  assert.match(sql, /revoke all on function crm_comunidades_v2\.meta_repaso_programado\(text\) from public, anon, authenticated/);
});

test("db/085: el detalle por anuncio guarda también las campañas globales y video_por_anuncio no las descarta", () => {
  const sql = leer("../db/085_anuncios_de_campanas_globales.sql");
  assert.match(sql, /alter column comunidad_id drop not null/);
  assert.ok(!/ad_id is not null and comunidad_id is not null/.test(sql), "ya no se descartan las globales");
  assert.match(sql, /where cuenta and ad_id is not null;/);
  assert.match(sql, /left join crm_comunidades_v2\.comunidad co/);
  assert.match(sql, /Campaña global \(sin comunidad\)/);
  assert.match(sql, /grant execute on function crm_comunidades_v2\.meta_anuncios_aplicar\(jsonb, date, date\) to service_role/);
});
