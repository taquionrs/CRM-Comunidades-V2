// Pruebas de los segmentos guardados (db/067) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", CLI2 = "00000000-0000-0000-0000-0000000000c2";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Cortado en Jarrito', 'cortado-en-jarrito'), ('${CLI2}', 'Otro', 'otro-cliente');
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

const dentro = (ctx, fn) => como(db, ctx, fn);
const guardar = (tx, nombre, filtros, cli = CLI) => tx.query(`select ${S}.guardar_segmento($1::uuid, $2, $3::jsonb) as id`, [cli, nombre, JSON.stringify(filtros)]).then((r) => r.rows[0].id);
const listar = (tx, cli = CLI) => tx.query(`select * from ${S}.segmentos_guardados($1::uuid)`, [cli]).then((r) => r.rows);

test("guardar, listar con los filtros limpios, reemplazar por el mismo nombre y borrar", async () => {
  await dentro(MKT, async (tx) => {
    const id = await guardar(tx, "  En riesgo del bot  ", { busqueda: " palermo ", origen: "Bot de WhatsApp", etapa: "en_riesgo", soloGrupo: true, otra: "se ignora" });
    let l = await listar(tx);
    assert.equal(l.length, 1);
    assert.equal(l[0].nombre, "En riesgo del bot");
    assert.deepEqual(l[0].filtros, { busqueda: "palermo", origen: "Bot de WhatsApp", etapa: "en_riesgo", soloGrupo: true });
    assert.equal(l[0].creado_por, "mkt@taquion.com.ar");
    const id2 = await guardar(tx, "EN RIESGO DEL BOT", { etapa: "nuevo" });                 // mismo nombre sin distinguir mayúsculas: reemplaza
    assert.equal(id2, id);
    l = await listar(tx);
    assert.equal(l.length, 1);
    assert.deepEqual(l[0].filtros, { busqueda: "", origen: "todos", etapa: "nuevo", soloGrupo: false });
    assert.equal((await tx.query(`select ${S}.borrar_segmento($1::uuid, $2::uuid) as b`, [CLI, id])).rows[0].b, true);
    assert.equal((await tx.query(`select ${S}.borrar_segmento($1::uuid, $2::uuid) as b`, [CLI, id])).rows[0].b, false);   // ya no estaba
    assert.equal((await listar(tx)).length, 0);
  });
});

test("rechaza nombre vacío, origen o etapa inventados, filtros que no son un objeto y más de 30", async () => {
  await dentro(MKT, async (tx) => {
    for (const [n, f, re] of [["", {}, /Poné un nombre/], ["x", { origen: "Telepatía" }, /origen/], ["x", { etapa: "rey" }, /etapa/]]) {
      await tx.query("savepoint s");
      await assert.rejects(() => guardar(tx, n, f), re);
      await tx.query("rollback to savepoint s");
    }
    await tx.query("savepoint s");
    await assert.rejects(() => tx.query(`select ${S}.guardar_segmento($1::uuid, 'x', '[]'::jsonb)`, [CLI]), /no son válidos/);
    await tx.query("rollback to savepoint s");
    for (let i = 0; i < 30; i++) await guardar(tx, "seg " + i, {});
    await tx.query("savepoint s");
    await assert.rejects(() => guardar(tx, "uno más", {}), /30 segmentos/);
    await tx.query("rollback to savepoint s");
    await guardar(tx, "seg 3", { etapa: "nuevo" });                                         // reemplazar uno existente sigue permitido con 30
  });
});

test("cada cliente ve y borra solo lo suyo; General no puede nada y la tabla no se toca por fuera", async () => {
  await dentro(MKT, async (tx) => {
    const id = await guardar(tx, "mio", {});
    await guardar(tx, "mio", {}, CLI2);                                                     // el mismo nombre en otro cliente es otro segmento
    assert.equal((await listar(tx, CLI2)).length, 1);
    assert.equal((await tx.query(`select ${S}.borrar_segmento($1::uuid, $2::uuid) as b`, [CLI2, id])).rows[0].b, false);   // no se borra con el cliente equivocado
    assert.equal((await listar(tx)).length, 1);
  });
  await assert.rejects(() => dentro(GEN, (tx) => listar(tx)), /solo para el rol Marketing/);
  await assert.rejects(() => dentro(GEN, (tx) => guardar(tx, "x", {})), /solo para el rol Marketing/);
  await assert.rejects(() => dentro(MKT, (tx) => tx.query(`select * from ${S}.segmento_guardado`)), /permission denied/);
});
