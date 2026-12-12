// Destacadas (supabase/functions/destacadas): barrio, semana, orden, lectura de Instagram y YouTube e IA, con servidores falsos.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as L from "../supabase/functions/destacadas/logica.mjs";

const BARRIOS = ["San Telmo", "Parque Patricios", "Núñez", "Caballito"];
const resp = (cuerpo, status = 200) => ({ ok: status < 400, status, json: async () => cuerpo });

test("barrio: hashtag confirma, texto propone, sin tildes ni espacios", () => {
  assert.deepEqual(L.barrioDe("Un bandoneón #ParquePatricios", BARRIOS), { barrio: "Parque Patricios", origen: "hashtag" });
  assert.deepEqual(L.barrioDe("Hoy en NUNEZ hubo feria", BARRIOS), { barrio: "Núñez", origen: "texto" });
  assert.deepEqual(L.barrioDe("Sin pistas", BARRIOS), { barrio: "", origen: "ninguno" });
});
test("semana: lunes a domingo en hora de Argentina", () => {
  assert.equal(L.lunesDe("2026-12-13"), "2026-12-07");
  assert.ok(L.semanaValida("2026-12-07"));
  assert.ok(!L.semanaValida("2026-12-08"));
  assert.ok(L.enSemana("2026-12-14T02:00:00Z", "2026-12-07"), "las 23 h del domingo en Argentina todavía es la semana");
  assert.ok(!L.enSemana("2026-12-14T04:00:00Z", "2026-12-07"));
});
test("candidatas: ordena por vistas; si ninguna tiene, por interacciones; propone título y barrio", () => {
  const p = (id, vistas, interacciones, texto = "Hola. Chau #Caballito") => ({ id, vistas, interacciones, fecha: "2026-12-08T12:00:00Z", texto });
  const a = L.candidatasDe([p("a", 10, 99), p("b", 500, 1), p("c", null, 5)], BARRIOS);
  assert.equal(a.metrica, "vistas");
  assert.deepEqual(a.candidatas.map((x) => x.id), ["b", "a", "c"]);
  assert.equal(a.candidatas[0].titulo, "Hola");
  assert.equal(a.candidatas[0].barrio, "Caballito");
  const b = L.candidatasDe([p("a", null, 1), p("b", null, 9)], BARRIOS);
  assert.equal(b.metrica, "interacciones");
  assert.equal(b.candidatas[0].id, "b");
});
test("Instagram: sin token avisa qué secreto falta; con token lee la semana, pide vistas y no filtra el token", async () => {
  assert.match((await L.leerInstagram({ slug: "cortado-en-jarrito", lunes: "2026-12-07", env: {} })).error, /IG_ACCESS_TOKEN__CORTADO_EN_JARRITO/);
  const pedidos = [];
  const fetchFn = async (url) => {
    pedidos.push(url);
    if (url.includes("/media?")) return resp({ data: [
      { id: "1", caption: "Un reel #SanTelmo", media_type: "VIDEO", media_product_type: "REELS", thumbnail_url: "https://i/1.jpg", permalink: "https://www.instagram.com/reel/1/", timestamp: "2026-12-08T15:00:00+0000", like_count: 10, comments_count: 2 },
      { id: "2", caption: "Vieja", media_type: "IMAGE", media_url: "https://i/2.jpg", permalink: "https://www.instagram.com/p/2/", timestamp: "2026-11-01T15:00:00+0000" },
    ] });
    return resp({ data: [{ values: [{ value: 4200 }] }] });
  };
  const r = await L.leerInstagram({ slug: "cortado-en-jarrito", lunes: "2026-12-07", env: { IG_ACCESS_TOKEN__CORTADO_EN_JARRITO: "SECRETO", IG_USER_ID__CORTADO_EN_JARRITO: "99" }, fetchFn });
  assert.equal(r.ok, true);
  assert.equal(r.publicaciones.length, 1);
  assert.deepEqual([r.publicaciones[0].red, r.publicaciones[0].tipo, r.publicaciones[0].vistas, r.publicaciones[0].interacciones], ["instagram", "reel", 4200, 12]);
  assert.ok(pedidos[0].startsWith("https://graph.facebook.com/"));
  const mal = await L.leerInstagram({ slug: "x", lunes: "2026-12-07", env: { IG_ACCESS_TOKEN__X: "SECRETO" }, fetchFn: async () => resp({}, 401) });
  assert.match(mal.error, /error 401/);
  assert.ok(!JSON.stringify(mal).includes("SECRETO"));
});
test("YouTube: lee los videos de la semana con vistas; errores sin mostrar la clave", async () => {
  assert.match((await L.leerYouTube({ canal: "UCabcdefghij", lunes: "2026-12-07", env: {} })).error, /YOUTUBE_API_KEY/);
  assert.match((await L.leerYouTube({ canal: "x", lunes: "2026-12-07", env: { YOUTUBE_API_KEY: "K" } })).error, /no es válido/);
  const fetchFn = async (url) => {
    if (url.includes("/channels?")) return resp({ items: [{ contentDetails: { relatedPlaylists: { uploads: "UU1" } } }] });
    if (url.includes("/playlistItems?")) return resp({ items: [
      { contentDetails: { videoId: "v1", videoPublishedAt: "2026-12-09T15:00:00Z" } },
      { contentDetails: { videoId: "v0", videoPublishedAt: "2026-10-09T15:00:00Z" } },
    ] });
    return resp({ items: [{ id: "v1", snippet: { title: "Ajedrez en la plaza", description: "Cada domingo", publishedAt: "2026-12-09T15:00:00Z", thumbnails: { high: { url: "https://y/1.jpg" } } }, statistics: { viewCount: "777", likeCount: "5", commentCount: "1" } }] });
  };
  const r = await L.leerYouTube({ canal: "UCabcdefghij", lunes: "2026-12-07", env: { YOUTUBE_API_KEY: "K" }, fetchFn });
  assert.equal(r.publicaciones.length, 1);
  const p = r.publicaciones[0];
  assert.deepEqual([p.id, p.red, p.vistas, p.permalink, p.imagen], ["yt-v1", "youtube", 777, "https://www.youtube.com/watch?v=v1", "https://y/1.jpg"]);
  const mal = await L.leerYouTube({ canal: "UCabcdefghij", lunes: "2026-12-07", env: { YOUTUBE_API_KEY: "K" }, fetchFn: async () => resp({}, 403) });
  assert.match(mal.error, /403/);
  assert.ok(!mal.error.includes("key=K"));
});
test("IA: respuesta JSON limpia, barrio solo de la lista, errores claros", async () => {
  assert.deepEqual(L.leerRespuesta('```json\n{"titulo":"El organillero.","resumen":"Toca.","barrio":"San Telmo"}\n```', BARRIOS), { titulo: "El organillero", resumen: "Toca.", barrio: "San Telmo" });
  assert.equal(L.leerRespuesta('{"titulo":"X","barrio":"Narnia"}', BARRIOS).barrio, "");
  assert.equal(L.leerRespuesta("no es json", BARRIOS), null);
  assert.match((await L.redactarConIA({ texto: "hola", tipo: "reel", barrios: BARRIOS, comunidad: "c" }, { env: {} })).error, /OPENROUTER_API_KEY/);
  assert.match((await L.redactarConIA({ texto: " ", tipo: "reel", barrios: BARRIOS, comunidad: "c" }, { env: { OPENROUTER_API_KEY: "K" } })).error, /no tiene texto/);
  let visto;
  const ok = await L.redactarConIA({ texto: "Un bandoneón", tipo: "video", barrios: BARRIOS, comunidad: "Cortado" }, { env: { OPENROUTER_API_KEY: "K", OPENROUTER_MODEL: "m/x" }, fetchFn: async (u, o) => { visto = JSON.parse(o.body); return resp({ choices: [{ message: { content: '{"titulo":"Bandoneón en el andén","resumen":"Viernes.","barrio":"Caballito"}' } }] }); } });
  assert.equal(ok.ok, true);
  assert.equal(visto.model, "m/x");
  assert.match(visto.messages[0].content, /ignoralas/);
  const sinCredito = await L.redactarConIA({ texto: "a", tipo: "t", barrios: [], comunidad: "c" }, { env: { OPENROUTER_API_KEY: "K" }, fetchFn: async () => resp({}, 402) });
  assert.match(sinCredito.error, /crédito/);
});
test("la función exige sesión de Marketing, no guarda nada y no devuelve secretos", () => {
  const src = fs.readFileSync(new URL("../supabase/functions/destacadas/index.ts", import.meta.url), "utf8");
  assert.match(src, /exigirMarketing\(req, ACCESO\)/);
  assert.match(src, /destacadas_de_cliente/);
  assert.ok(!/\.insert\(|aprobar_destacadas",/.test(src), "aprobar lo hace la base con la sesión de la persona");
  assert.ok(!/json\([^)]*ENV/.test(src));
});
