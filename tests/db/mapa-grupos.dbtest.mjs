// Pruebas del mapa de grupos (db/069) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", CLI2 = "00000000-0000-0000-0000-0000000000c2";
const BOE = "00000000-0000-0000-0000-0000000000a1", PAL = "00000000-0000-0000-0000-0000000000a2", GEN_ = "00000000-0000-0000-0000-0000000000a4", OTRA = "00000000-0000-0000-0000-0000000000b1";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Cortado', 'cortado'), ('${CLI2}', 'Otro', 'otro');
    insert into ${S}.comunidad (id, cliente_id, nombre) values ('${BOE}', '${CLI}', 'Boedo'), ('${PAL}', '${CLI}', 'Palermo'), ('${GEN_}', '${CLI}', 'General'), ('${OTRA}', '${CLI2}', 'Otra');
    update ${S}.comunidad set oculta = true where id = '${GEN_}';
    insert into ${S}.miembro_comunidad (comunidad_id, cliente_id, telefono_id, fecha, salio_en) values
      ('${BOE}', '${CLI}', '5491111111111', current_date - 2, null),
      ('${BOE}', '${CLI}', '5491122222222', current_date - 2, null),
      ('${BOE}', '${CLI}', '5491133333333', current_date - 30, current_date - 5),   -- salió: no cuenta
      ('${PAL}', '${CLI}', '5491111111111', current_date - 2, null),                -- está en Boedo y Palermo
      ('${PAL}', '${CLI}', '5491144444444', current_date - 2, null),
      ('${GEN_}', '${CLI}', '5491155555555', current_date - 2, null),               -- canal oculto: no cuenta
      ('${OTRA}', '${CLI2}', '5491111111111', current_date - 2, null);              -- otro cliente: no se cruza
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

const mapa = (ctx, cli = CLI) => como(db, ctx, (tx) => tx.query(`select ${S}.mapa_grupos($1::uuid) as r`, [cli])).then((r) => r.rows[0].r);

test("por grupo: integrantes actuales, cuántos están también en otro grupo y su reparto por etapa; sin salidas, canal oculto ni otro cliente", async () => {
  const r = await mapa(MKT);
  assert.deepEqual(r.grupos.map((g) => [g.nombre, g.miembros, g.en_otros]), [["Boedo", 2, 1], ["Palermo", 2, 1]]);
  for (const g of r.grupos) {
    assert.equal(Object.values(g.por_etapa).reduce((a, b) => a + b, 0), g.miembros);   // el reparto suma los integrantes
    assert.ok(Object.keys(g.por_etapa).every((e) => ["salio", "embajador", "en_riesgo", "participa", "nuevo", "en_grupo", "contacto"].includes(e)));
  }
  assert.ok(!JSON.stringify(r).includes("5491"));                                       // nunca teléfonos
});

test("otro cliente ve lo suyo, uno inexistente nada, y General no puede", async () => {
  assert.deepEqual((await mapa(MKT, CLI2)).grupos.map((g) => [g.nombre, g.miembros, g.en_otros]), [["Otra", 1, 0]]);
  assert.deepEqual((await mapa(MKT, "00000000-0000-0000-0000-0000000000ff")).grupos, []);
  await assert.rejects(() => mapa(GEN), /solo para el rol Marketing/);
});
