// Pruebas de los cruces entre grupos (db/068) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", CLI2 = "00000000-0000-0000-0000-0000000000c2";
const BOE = "00000000-0000-0000-0000-0000000000a1", PAL = "00000000-0000-0000-0000-0000000000a2", DEV = "00000000-0000-0000-0000-0000000000a3",
  GEN_ = "00000000-0000-0000-0000-0000000000a4", OTRA = "00000000-0000-0000-0000-0000000000b1";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Cortado', 'cortado'), ('${CLI2}', 'Otro', 'otro');
    insert into ${S}.comunidad (id, cliente_id, nombre) values ('${BOE}', '${CLI}', 'Boedo'), ('${PAL}', '${CLI}', 'Palermo'), ('${DEV}', '${CLI}', 'Villa Devoto'),
                                                              ('${GEN_}', '${CLI}', 'General'), ('${OTRA}', '${CLI2}', 'Otra');
    update ${S}.comunidad set oculta = true where id = '${GEN_}';
    insert into ${S}.miembro_comunidad (comunidad_id, cliente_id, telefono_id, fecha, salio_en) values
      ('${BOE}', '${CLI}', '5491111111111', date '2026-11-01', null),
      ('${BOE}', '${CLI}', '5491122222222', date '2026-11-01', null),
      ('${BOE}', '${CLI}', '5491133333333', date '2026-11-01', date '2026-11-20'),   -- salió: no cuenta
      ('${PAL}', '${CLI}', '5491111111111', date '2026-11-02', null),                -- está en Boedo y Palermo
      ('${PAL}', '${CLI}', '5491144444444', date '2026-11-02', null),
      ('${DEV}', '${CLI}', '5491111111111', date '2026-11-03', null),                -- en los tres
      ('${DEV}', '${CLI}', '5491122222222', date '2026-11-03', null),                -- Boedo y Devoto
      ('${GEN_}', '${CLI}', '5491155555555', date '2026-11-03', null),               -- canal oculto: no cuenta
      ('${OTRA}', '${CLI2}', '5491111111111', date '2026-11-03', null);              -- mismo número en OTRO cliente: no se cruza
    insert into ${S}.usuario_crm (email, rol, admin) values ('mkt@taquion.com.ar', 'marketing', false), ('gen@taquion.com.ar', 'general', false);
  `);
  const sesion = async (email) => {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    return { rol: "authenticated", claims: { sub: u.id, email, session_id: s.id } };
  };
  MKT = await sesion("mkt@taquion.com.ar");
  GEN = await sesion("gen@taquion.com.ar");
});

const cruces = (ctx, cli = CLI) => como(db, ctx, (tx) => tx.query(`select ${S}.cruces_grupos($1::uuid) as r`, [cli])).then((r) => r.rows[0].r);

test("cuenta integrantes actuales por grupo, personas en cada par, únicas y en varios; sin salidas, sin canal oculto y sin otro cliente", async () => {
  const r = await cruces(MKT);
  assert.deepEqual(r.grupos.map((g) => [g.nombre, g.miembros]), [["Boedo", 2], ["Palermo", 2], ["Villa Devoto", 2]]);
  const par = (a, b) => (r.cruces.find((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)) || {}).personas;
  assert.equal(par(BOE, PAL), 1);
  assert.equal(par(BOE, DEV), 2);
  assert.equal(par(PAL, DEV), 1);
  assert.equal(r.unicas, 3);        // 1111, 2222 y 4444
  assert.equal(r.en_varios, 2);     // 1111 (en los tres) y 2222 (Boedo y Devoto)
});

test("otro cliente tiene lo suyo, sin grupos de este; General no puede", async () => {
  const o = await cruces(MKT, CLI2);
  assert.deepEqual(o.grupos.map((g) => g.nombre), ["Otra"]);
  assert.equal(o.en_varios, 0);
  assert.deepEqual((await cruces(MKT, "00000000-0000-0000-0000-0000000000ff")).grupos, []);
  await assert.rejects(() => cruces(GEN), /solo para el rol Marketing/);
});
