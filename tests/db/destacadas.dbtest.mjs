// Pruebas de Destacadas (db/073) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const C = "00000000-0000-0000-0000-0000000000d1";
const SIN_CONFIG = "00000000-0000-0000-0000-0000000000d2";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.usuario_crm (email, rol, admin) values ('mkt@taquion.com.ar', 'marketing', false), ('gen@taquion.com.ar', 'general', false);
    insert into ${S}.cliente (id, nombre, slug) values ('${C}', 'Cliente Prueba', 'prueba-dest'), ('${SIN_CONFIG}', 'Sin config', 'sin-config');
    insert into ${S}.destacadas_config (cliente_id, landing, barrios) values ('${C}', 'prueba-dest', array['San Telmo', 'Caballito', 'Palermo']);
    create schema landings;
    create table landings.content_versions (id uuid primary key default gen_random_uuid(), created_at timestamptz default now(), landing text, note text, author text, state jsonb);
    insert into landings.content_versions (landing, state, created_at) values ('prueba-dest', '{"titulo":"Hola","__encuentros":[{"id":"e1"}]}', now() - interval '1 day');
  `);
  const sesion = async (email) => {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    return { rol: "authenticated", claims: { sub: u.id, email, session_id: s.id } };
  };
  MKT = await sesion("mkt@taquion.com.ar");
  GEN = await sesion("gen@taquion.com.ar");
});

const item = (o = {}) => ({ id: "ig1", red: "instagram", url: "https://www.instagram.com/reel/abc/", imagen: "https://img.example/1.jpg", titulo: "El organillero", resumen: "Toca los domingos.", barrio: "San Telmo", tipo: "reel", vistas: 48200, redaccion: "ia", editada: false, ...o });
const aprobar = (ctx, items, semana = "2026-12-07", cli = C) => como(db, ctx, (tx) => tx.query(`select ${S}.aprobar_destacadas($1, $2::date, $3::jsonb) as r`, [cli, semana, JSON.stringify(items)]).then((r) => r.rows[0].r));
const falla = (p, re) => assert.rejects(p, re);
const ULTIMO = `select * from landings.content_versions where landing = 'prueba-dest' order by created_at desc, id desc limit 1`;
// Cada prueba corre en una transacción que se deshace: se aprueba y se lee dentro de la misma. Devuelve { r, v (última versión), vig }.
const aprobarYLeer = (ctx, items, semana = "2026-12-07", extra = null) => como(db, ctx, async (tx) => {
  const r = (await tx.query(`select ${S}.aprobar_destacadas($1, $2::date, $3::jsonb) as r`, [C, semana, JSON.stringify(items)])).rows[0].r;
  const vig = (await tx.query(`select ${S}.destacadas_de_cliente($1) as r`, [C])).rows[0].r;
  await tx.exec("reset role"); // para leer el esquema landings directo, como la base
  if (extra) await extra(tx);
  const v = (await tx.query(ULTIMO)).rows[0];
  return { r, v, vig };
});

test("la configuración de un cliente, con las vigentes; sin config devuelve null; General no puede", async () => {
  const r = await como(db, MKT, (tx) => tx.query(`select ${S}.destacadas_de_cliente($1) as r`, [C]).then((x) => x.rows[0].r));
  assert.deepEqual(r.barrios, ["San Telmo", "Caballito", "Palermo"]);
  assert.equal(r.landing, "prueba-dest");
  assert.equal(r.vigentes, null);
  assert.equal(await como(db, MKT, (tx) => tx.query(`select ${S}.destacadas_de_cliente($1) as r`, [SIN_CONFIG]).then((x) => x.rows[0].r)), null);
  await falla(como(db, GEN, (tx) => tx.query(`select ${S}.destacadas_de_cliente($1)`, [C])), /solo para el rol Marketing/);
});
test("aprobar publica una versión nueva, conserva el resto del contenido y guarda quién y cuándo", async () => {
  const { r, v, vig } = await aprobarYLeer(MKT, [item(), item({ id: "yt1", red: "youtube", url: "https://youtu.be/xyz", tipo: "video", barrio: "Caballito", vistas: null, redaccion: "reglas", editada: true })]);
  assert.deepEqual(r, { ok: true, landing: "prueba-dest", items: 2 });
  assert.equal(v.note, "Destacadas de la semana del 7 dic al 13 dic");
  assert.equal(v.author, "mkt@taquion.com.ar");
  assert.equal(v.state.titulo, "Hola");
  assert.deepEqual(v.state.__encuentros, [{ id: "e1" }]);
  assert.equal(v.state.__destacadas.semana, "2026-12-07");
  assert.equal(v.state.__destacadas.aprobada_por, "mkt@taquion.com.ar");
  assert.equal(v.state.__destacadas.items.length, 2);
  assert.equal(v.state.__destacadas.items[1].red, "youtube");
  assert.equal(v.state.__destacadas.items[1].vistas, null);
  assert.equal(v.state.__destacadas.items[1].editada, true);
  assert.equal(vig.vigentes.items.length, 2);
});
test("aprobar de nuevo reemplaza las vigentes y mantiene lo demás", async () => {
  // dentro de una misma transacción now() es fijo: la 2.ª versión se ordena por id; se separa el tiempo a mano
  const { v } = await aprobarYLeer(MKT, [item()], "2026-12-07", async (tx) => {
    await tx.query(`update landings.content_versions set created_at = now() - interval '1 hour' where note is not null`);
    await tx.exec("set local role authenticated");
    await tx.query(`select ${S}.aprobar_destacadas($1, '2026-12-14'::date, $2::jsonb)`, [C, JSON.stringify([item({ id: "otro" })])]);
    await tx.exec("reset role");
  });
  assert.equal(v.state.__destacadas.items.length, 1);
  assert.equal(v.state.__destacadas.items[0].id, "otro");
  assert.equal(v.state.titulo, "Hola");
  assert.equal(v.note, "Destacadas de la semana del 14 dic al 20 dic");
});
test("reglas: de 1 a 3, sin repetir, título, links por red, imagen https y barrio de la lista", async () => {
  await falla(aprobar(MKT, []), /al menos una/);
  await falla(aprobar(MKT, [item({ id: "a" }), item({ id: "b" }), item({ id: "c" }), item({ id: "d" })]), /hasta 3/);
  await falla(aprobar(MKT, [item(), item()]), /repetida/);
  await falla(aprobar(MKT, [item({ titulo: "  " })]), /no tiene título/);
  await falla(aprobar(MKT, [item({ url: "https://evil.com/x" })]), /no es de Instagram/);
  await falla(aprobar(MKT, [item({ red: "youtube", url: "https://www.instagram.com/p/1/" })]), /no es de YouTube/);
  await falla(aprobar(MKT, [item({ red: "tiktok" })]), /la red no es válida/);
  await falla(aprobar(MKT, [item({ imagen: "http://x.com/a.jpg" })]), /imagen/);
  await falla(aprobar(MKT, [item({ barrio: "" })]), /falta el barrio/);
  await falla(aprobar(MKT, [item({ barrio: "Narnia" })]), /no está en la lista/);
  await falla(aprobar(MKT, [item()], "2026-12-08"), /lunes/);
  await falla(aprobar(MKT, [item()], "2026-12-07", SIN_CONFIG), /no usa Destacadas/);
});
test("se limpia lo que manda el navegador: tipo raro pasa a foto, vistas inválidas a null, textos recortados", async () => {
  const { v } = await aprobarYLeer(MKT, [item({ tipo: "hack", vistas: -5, resumen: "x".repeat(400), titulo: "y".repeat(200) })]);
  const it = v.state.__destacadas.items[0];
  assert.equal(it.tipo, "foto");
  assert.equal(it.vistas, null);
  assert.equal(it.resumen.length, 300);
  assert.equal(it.titulo.length, 120);
});
test("General y anónimos no pueden aprobar", async () => {
  await falla(aprobar(GEN, [item()]), /solo para el rol Marketing/);
  await assert.rejects(como(db, { rol: "anon", claims: {} }, (tx) => tx.query(`select ${S}.aprobar_destacadas($1, '2026-12-07'::date, '[]'::jsonb)`, [C])), /permission denied/);
});
