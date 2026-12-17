// Vista general (db/079): video por anuncio (Hook y Hold) y semáforo de clientes. Correr: npm run test:db.
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", CLI2 = "00000000-0000-0000-0000-0000000000c2";
const PAL = "00000000-0000-0000-0000-0000000000a1", OTRA = "00000000-0000-0000-0000-0000000000a3";
let db;
const U = {};

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    set search_path = crm_comunidades_v2, public;
    insert into cliente (id, nombre, slug, meta_cuenta_id) values ('${CLI}', 'Cortado', 'cortado', '111'), ('${CLI2}', 'Otro', 'otro', null);
    insert into comunidad (id, cliente_id, nombre) values ('${PAL}', '${CLI}', 'Palermo'), ('${OTRA}', '${CLI2}', 'Otra');
    insert into usuario_crm (email, rol, admin) values ('mkt@taquion.com.ar', 'marketing', false), ('general@taquion.com.ar', 'general', false);
    insert into meta_ads_anuncio_metrica (cliente_id, comunidad_id, fecha, ad_id, ad_nombre, inversion, impresiones, reproducciones_3s, thruplays, visitas_perfil, seguidores_ig) values
      ('${CLI}', '${PAL}', '2020-10-01', 'A1', 'Anuncio 1', 10, 1000, 400, 100, 20, 3),
      ('${CLI}', '${PAL}', '2020-10-02', 'A1', 'Anuncio 1', 10, 1000, null, null, null, null),
      ('${CLI}', '${PAL}', '2020-10-01', 'A2', 'Anuncio 2', 5, 500, 100, 10, 5, 0);
  `);
  for (const email of ["mkt@taquion.com.ar", "general@taquion.com.ar"]) {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    U[email.split("@")[0]] = { id: u.id, email, sesion: s.id };
  }
});
const sesion = (k) => ({ rol: "authenticated", claims: { sub: U[k].id, email: U[k].email, session_id: U[k].sesion } });

test("video por anuncio: suma, y las impresiones de días sin video no bajan el Hook", async () => {
  const r = await como(db, sesion("mkt"), (tx) => tx.query(`select * from ${S}.video_por_anuncio('${CLI}')`));
  const a1 = r.rows.find((x) => x.ad_id === "A1");
  assert.equal(Number(a1.impresiones), 2000);
  assert.equal(Number(a1.imp_con_video), 1000);
  assert.equal(Number(a1.reproducciones_3s), 400);
  assert.equal(Number(a1.thruplays), 100);
  assert.equal(Number(a1.seguidores_ig), 3);
  assert.equal(r.rows[0].ad_id, "A1", "ordenado por inversión");
});
test("video por anuncio: un anuncio sin ningún dato de video devuelve null, no 0", async () => {
  await db.exec(`insert into ${S}.meta_ads_anuncio_metrica (cliente_id, comunidad_id, fecha, ad_id, inversion, impresiones) values ('${CLI}', '${PAL}', '2020-10-01', 'A3', 1, 50)`);
  const r = await como(db, sesion("mkt"), (tx) => tx.query(`select * from ${S}.video_por_anuncio('${CLI}')`));
  const a3 = r.rows.find((x) => x.ad_id === "A3");
  assert.equal(a3.reproducciones_3s, null);
  assert.equal(Number(a3.imp_con_video), 0);
});
test("el rol General no ve video por anuncio ni el semáforo; otro cliente no se mezcla", async () => {
  assert.equal((await como(db, sesion("general"), (tx) => tx.query(`select * from ${S}.video_por_anuncio('${CLI}')`))).rows.length, 0);
  assert.equal((await como(db, sesion("general"), (tx) => tx.query(`select * from ${S}.semaforo_clientes()`))).rows.length, 0);
  assert.equal((await como(db, sesion("mkt"), (tx) => tx.query(`select * from ${S}.video_por_anuncio('${CLI2}')`))).rows.length, 0);
});
test("semáforo: una fila por cliente activo con sus conteos", async () => {
  const r = await como(db, sesion("mkt"), (tx) => tx.query(`select * from ${S}.semaforo_clientes()`));
  assert.deepEqual(r.rows.map((x) => x.slug).sort(), ["cortado", "otro"]);
  for (const x of r.rows) assert.ok(x.rojas >= 0 && x.amarillas >= 0 && x.otras >= 0);
  assert.equal(String(r.rows.find((x) => x.slug === "cortado").ultimo_dia_meta).slice(0, 10) !== "", true);
});