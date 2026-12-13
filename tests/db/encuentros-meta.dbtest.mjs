// Plazo de la meta de los encuentros (db/076) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.usuario_crm (email, rol, admin) values ('mkt@taquion.com.ar', 'marketing', false), ('gen@taquion.com.ar', 'general', false);
    create schema landings;
    create table landings.content_versions (landing text, created_at timestamptz default now(), state jsonb);
    insert into landings.content_versions (landing, created_at, state) values
      ('cortado-home', '2026-12-01 15:00+00', '{}'),
      ('cortado-home', '2026-12-05 15:00+00', '{"__encuentros":[{"id":"e1","titulo":"Picnic","fecha":"2026-12-30T17:00","cupo":30,"barrio":"Boedo"}]}'),
      ('cortado-home', '2026-12-10 15:00+00', '{"__encuentros":[{"id":"e1","titulo":"Picnic","fecha":"2026-12-30T17:00","cupo":30,"barrio":"Boedo"},{"id":"e2","titulo":"Cine","fecha":"2027-01-10T17:00","cupo":20,"barrio":"Almagro"}]}');
  `);
  const sesion = async (email) => {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    return { rol: "authenticated", claims: { sub: u.id, email, session_id: s.id } };
  };
  MKT = await sesion("mkt@taquion.com.ar");
  GEN = await sesion("gen@taquion.com.ar");
});

test("elegir el plazo, cambiarlo y borrarlo; el inicio es la primera publicación del encuentro", async () => {
  const filas = await como(db, MKT, async (tx) => {
    await tx.query(`select ${S}.fijar_meta_encuentro('cortado-home','e1', 14)`);
    await tx.query(`select ${S}.fijar_meta_encuentro('cortado-home','e1', 30)`);   // cambia de idea
    await tx.query(`select ${S}.fijar_meta_encuentro('cortado-home','e2', 60)`);
    await tx.query(`select ${S}.fijar_meta_encuentro('cortado-home','e2', null)`); // borra
    return (await tx.query(`select landing, encuentro_id, dias, desde::text as desde, elegida_por from ${S}.metas_encuentros()`)).rows;
  });
  assert.equal(filas.length, 1);
  assert.deepEqual(filas[0], { landing: "cortado-home", encuentro_id: "e1", dias: 30, desde: "2026-12-05", elegida_por: "mkt@taquion.com.ar" });
});

test("rechaza plazos fuera de la lista, encuentros no publicados y datos incompletos", async () => {
  const fijar = (a, b, d) => como(db, MKT, (tx) => tx.query(`select ${S}.fijar_meta_encuentro($1, $2, $3::int)`, [a, b, d]));
  await assert.rejects(() => fijar("cortado-home", "e1", 31), /tiene que ser de 7, 14/);
  await assert.rejects(() => fijar("cortado-home", "no-existe", 30), /no está publicado/);
  await assert.rejects(() => fijar("", "e1", 30), /Faltan datos/);
});

test("el rol General no puede elegir ni leer, y nadie escribe en la tabla por fuera de la función", async () => {
  await assert.rejects(() => como(db, GEN, (tx) => tx.query(`select ${S}.fijar_meta_encuentro('cortado-home','e1', 30)`)), /solo para el rol Marketing/);
  await assert.rejects(() => como(db, GEN, (tx) => tx.query(`select * from ${S}.metas_encuentros()`)), /solo para el rol Marketing/);
  await assert.rejects(() => como(db, MKT, (tx) => tx.query(`insert into ${S}.encuentro_meta (landing, encuentro_id, dias) values ('a','b',30)`)), /permission denied/);
});
