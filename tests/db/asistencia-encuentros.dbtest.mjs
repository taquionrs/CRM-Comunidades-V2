// Pruebas de la asistencia a encuentros (db/062) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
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
    insert into landings.content_versions (landing, state) values ('cortado-home', '{"__encuentros":[{"id":"e1","titulo":"Picnic","fecha":"2026-12-12T17:00","cupo":30,"barrio":"Boedo"}]}');
  `);
  const sesion = async (email) => {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    return { rol: "authenticated", claims: { sub: u.id, email, session_id: s.id } };
  };
  MKT = await sesion("mkt@taquion.com.ar");
  GEN = await sesion("gen@taquion.com.ar");
});

const marcar = (ctx, landing, enc, clave, v) => como(db, ctx, (tx) => tx.query(`select ${S}.marcar_asistencia($1, $2, $3, $4::boolean)`, [landing, enc, clave, v]));
const marcarYLeer = (ctx, fn) => como(db, ctx, async (tx) => { await fn(tx); return (await tx.query(`select * from ${S}.asistencia_encuentros()`)).rows; });

test("marcar asistió, cambiarlo y borrar la marca; guarda quién lo marcó", async () => {
  const filas = await marcarYLeer(MKT, async (tx) => {
    await tx.query(`select ${S}.marcar_asistencia('cortado-home','e1','1155551234', true)`);
    await tx.query(`select ${S}.marcar_asistencia('cortado-home','e1','1166667777', false)`);
    await tx.query(`select ${S}.marcar_asistencia('cortado-home','e1','1166667777', true)`);   // cambia de idea
    await tx.query(`select ${S}.marcar_asistencia('cortado-home','e1','1155551234', null)`);   // borra la marca
  });
  assert.equal(filas.length, 1);
  assert.equal(filas[0].persona_clave, "1166667777");
  assert.equal(filas[0].asistio, true);
  assert.equal(filas[0].marcado_por, "mkt@taquion.com.ar");
});

test("no deja marcar un encuentro que no está publicado, ni datos incompletos o claves inválidas", async () => {
  await assert.rejects(() => marcar(MKT, "cortado-home", "no-existe", "1155551234", true), /no está publicado/);
  await assert.rejects(() => marcar(MKT, "otra-pagina", "e1", "1155551234", true), /no está publicado/);
  await assert.rejects(() => marcar(MKT, "cortado-home", "e1", "123", true), /Faltan datos/);
  await assert.rejects(() => marcar(MKT, "", "e1", "1155551234", true), /Faltan datos/);
});

test("el rol General no puede marcar ni leer, y nadie escribe en la tabla por fuera de las funciones", async () => {
  await assert.rejects(() => marcar(GEN, "cortado-home", "e1", "1155551234", true), /solo para el rol Marketing/);
  await assert.rejects(() => como(db, GEN, (tx) => tx.query(`select * from ${S}.asistencia_encuentros()`)), /solo para el rol Marketing/);
  await assert.rejects(() => como(db, MKT, (tx) => tx.query(`insert into ${S}.encuentro_asistencia (landing, encuentro_id, persona_clave, asistio) values ('a','b','1155551234',true)`)), /permission denied|row-level security/);
  await assert.rejects(() => como(db, MKT, (tx) => tx.query(`select * from ${S}.encuentro_asistencia`)), /permission denied/);
});
