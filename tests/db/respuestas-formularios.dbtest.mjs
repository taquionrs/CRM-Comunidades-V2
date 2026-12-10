// Pruebas de las respuestas de formularios de las landings (db/052) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
// El esquema "landings" no está en las migraciones del CRM (vive en el proyecto de las landings): acá se simula solo la tabla que se lee.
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

const llamar = (ctx, args = "$1::uuid") =>
  como(db, ctx, (tx) => tx.query(`select * from ${S}.respuestas_formularios(${args})`, [CLI]));

test("sin el esquema landings devuelve una lista vacía (otro ambiente)", async () => {
  const r = await llamar(MKT);
  assert.equal(r.rows.length, 0);
});

test("crear la tabla de las landings para el resto de las pruebas", async () => {
  await db.exec(`
    create schema landings;
    create table landings.form_submissions (
      id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), landing text not null, form_id text not null,
      form_name text, answers jsonb not null, visitor_id text, session_id text, utm_source text, utm_medium text, utm_campaign text, utm_content text,
      referrer text, device text, country text, experiment text, variant text, crm text);
    insert into landings.form_submissions (created_at, landing, form_id, form_name, answers, utm_source, device, crm) values
      (timestamptz '2026-11-30 22:30:00-03', 'cortado-en-jarrito', 'f_alta', 'Alta en la comunidad', '[{"id":"c_nombre","label":"Nombre","value":"Ana"}]', 'instagram', 'mobile', 'copiada'),
      (timestamptz '2026-12-01 10:00:00-03', 'cortado-en-jarrito', 'f_alta', 'Alta en la comunidad', '[{"id":"c_nombre","label":"Nombre","value":"Beto"}]', null, 'desktop', 'sin teléfono válido'),
      (timestamptz '2026-12-02 09:00:00-03', 'cortado-en-jarrito', 'f_alta', 'Alta en la comunidad', '[{"id":"c_nombre","label":"Nombre","value":"Cata"}]', null, 'desktop', null),
      (timestamptz '2026-12-02 09:30:00-03', 'la-escapada', 'f_x', 'Otra landing', '[{"id":"a","label":"Email","value":"x@y.com"}]', null, null, null),
      (timestamptz '2026-12-02 09:40:00-03', 'otro-cliente', 'f_y', 'Otro cliente', '[{"id":"a","label":"Email","value":"z@y.com"}]', null, null, null);
  `);
});

test("Marketing ve solo las respuestas de la landing de su cliente (slug = landing), de la más nueva a la más vieja", async () => {
  const r = await llamar(MKT);
  assert.deepEqual(r.rows.map((x) => x.answers[0].value), ["Cata", "Beto", "Ana"]);
  assert.ok(r.rows.every((x) => x.landing === "cortado-en-jarrito"));
  assert.equal(r.rows[2].crm, "copiada");
  assert.equal(r.rows[2].utm_source, "instagram");
});

test("el cliente 'otro-cliente' ve solo lo suyo y un cliente sin landing no ve nada", async () => {
  const otro = await como(db, MKT, (tx) => tx.query(`select * from ${S}.respuestas_formularios('${CLI2}'::uuid)`));
  assert.deepEqual(otro.rows.map((x) => x.answers[0].value), ["z@y.com"]);
  await db.exec(`insert into ${S}.cliente (id, nombre, slug) values ('00000000-0000-0000-0000-0000000000c3', 'Sin landing', 'sin-landing')`);
  const nada = await como(db, MKT, (tx) => tx.query(`select * from ${S}.respuestas_formularios('00000000-0000-0000-0000-0000000000c3'::uuid)`));
  assert.equal(nada.rows.length, 0);
});

test("el período se mide en fechas de Argentina (el 30/11 a las 22:30 AR ya es 1/12 en UTC, pero cuenta como 30/11)", async () => {
  const dia = async (d, h) => (await como(db, MKT, (tx) => tx.query(`select * from ${S}.respuestas_formularios($1::uuid, $2::date, $3::date)`, [CLI, d, h]))).rows.map((x) => x.answers[0].value);
  assert.deepEqual(await dia("2026-11-30", "2026-11-30"), ["Ana"]);
  assert.deepEqual(await dia("2026-12-01", "2026-12-02"), ["Cata", "Beto"]);
  assert.deepEqual(await dia("2026-12-03", null), []);
});

test("el rol General no puede verlas: error de permiso", async () => {
  await assert.rejects(llamar(GEN), /solo para el rol Marketing/);
});

test("sin sesión (anónimo) no puede ejecutarla", async () => {
  await assert.rejects(como(db, { rol: "anon" }, (tx) => tx.query(`select * from ${S}.respuestas_formularios('${CLI}'::uuid)`)), /permission denied/);
});

test("la clave de servicio y la conexión directa sí pueden", async () => {
  const svc = await como(db, { rol: "service_role" }, (tx) => tx.query(`select * from ${S}.respuestas_formularios('${CLI}'::uuid)`));
  assert.equal(svc.rows.length, 3);
  const directa = await db.query(`select * from ${S}.respuestas_formularios('${CLI}'::uuid)`);
  assert.equal(directa.rows.length, 3);
});

test("el límite acota la cantidad de filas", async () => {
  const r = await como(db, MKT, (tx) => tx.query(`select * from ${S}.respuestas_formularios($1::uuid, null, null, 2)`, [CLI]));
  assert.deepEqual(r.rows.map((x) => x.answers[0].value), ["Cata", "Beto"]);
});

test("db/054: con landings.config, el cliente ve también las landings asignadas a su slug (la home) y los demás clientes no", async () => {
  await db.exec(`
    create table landings.config (clave text primary key, valor text not null);
    insert into landings.config (clave, valor) values ('crm_cliente:cortado-home', 'cortado-en-jarrito'), ('secreto_landings', 'no-se-muestra');
    insert into landings.form_submissions (created_at, landing, form_id, form_name, answers, crm) values
      (timestamptz '2026-12-04 10:00:00-03', 'cortado-home', 'enc-abc123', 'Encuentro: Café de vecinos', '[{"id":"nombre","label":"Nombre","value":"Dani"}]', 'copiada'),
      (timestamptz '2026-12-04 11:00:00-03', 'cortado-home', 'f_news', 'Newsletter', '[{"id":"nombre","label":"Nombre","value":"Eli"}]', null);
  `);
  const mia = await como(db, MKT, (tx) => tx.query(`select * from ${S}.respuestas_formularios('${CLI}'::uuid)`));
  assert.deepEqual(mia.rows.map((x) => x.answers[0].value), ["Eli", "Dani", "Cata", "Beto", "Ana"]);
  assert.ok(mia.rows.some((x) => x.landing === "cortado-home" && x.form_id === "enc-abc123"));
  const otro = await como(db, MKT, (tx) => tx.query(`select * from ${S}.respuestas_formularios('${CLI2}'::uuid)`));
  assert.deepEqual(otro.rows.map((x) => x.answers[0].value), ["z@y.com"]);
  // El secreto de las landings nunca sale por esta función: no devuelve filas de landings.config.
  assert.ok(!JSON.stringify(mia.rows).includes("no-se-muestra"));
});

test("db/055: Marketing ve las respuestas de TODAS las páginas, de la más nueva a la más vieja, y el período usa fechas de Argentina", async () => {
  const r = await como(db, MKT, (tx) => tx.query(`select * from ${S}.respuestas_formularios_todas()`));
  const total = (await db.query(`select count(*)::int as n from landings.form_submissions`)).rows[0].n;
  assert.equal(r.rows.length, total);
  assert.ok(["otro-cliente", "la-escapada", "cortado-en-jarrito", "cortado-home"].every((l) => r.rows.some((x) => x.landing === l)));
  assert.deepEqual(r.rows.map((x) => x.creado_en.getTime()), [...r.rows.map((x) => x.creado_en.getTime())].sort((a, b) => b - a));
  const dia = await como(db, MKT, (tx) => tx.query(`select * from ${S}.respuestas_formularios_todas($1::date, $2::date)`, ["2026-11-30", "2026-11-30"]));
  assert.deepEqual(dia.rows.map((x) => x.answers[0].value), ["Ana"]);
});

test("db/055: un usuario que no es Marketing no ve ni borra respuestas", async () => {
  await assert.rejects(como(db, GEN, (tx) => tx.query(`select * from ${S}.respuestas_formularios_todas()`)), /solo para el rol Marketing/);
  const { rows: [x] } = await db.query(`select id from landings.form_submissions where landing = 'la-escapada'`);
  await assert.rejects(como(db, GEN, (tx) => tx.query(`select ${S}.borrar_respuesta_formulario($1::uuid)`, [x.id])), /solo es para el rol Marketing|solo para el rol Marketing/);
  const sigue = await db.query(`select count(*)::int as n from landings.form_submissions where id = $1`, [x.id]);
  assert.equal(sigue.rows[0].n, 1);
});

test("db/055: Marketing borra UNA respuesta (no las demás); borrar otra vez devuelve 0", async () => {
  const { rows: [x] } = await db.query(`select id from landings.form_submissions where landing = 'la-escapada'`);
  // "como" corre todo en una sola transacción: se cuenta dentro de ella.
  const r = await como(db, MKT, async (tx) => {
    const antes = (await tx.query(`select count(*)::int as n from ${S}.respuestas_formularios_todas()`)).rows[0].n;
    const uno = (await tx.query(`select ${S}.borrar_respuesta_formulario($1::uuid) as n`, [x.id])).rows[0].n;
    const despues = (await tx.query(`select count(*)::int as n from ${S}.respuestas_formularios_todas()`)).rows[0].n;
    const otra = (await tx.query(`select ${S}.borrar_respuesta_formulario($1::uuid) as n`, [x.id])).rows[0].n;
    const sin = (await tx.query(`select ${S}.borrar_respuesta_formulario(null) as n`)).rows[0].n;
    return { antes, uno, despues, otra, sin };
  });
  assert.equal(r.uno, 1);
  assert.equal(r.despues, r.antes - 1);
  assert.equal(r.otra, 0);
  assert.equal(r.sin, 0);
});

test("db/056: encuentros_publicados devuelve los encuentros de la ÚLTIMA versión de cada página, solo a Marketing", async () => {
  await db.exec(`
    create table landings.content_versions (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), landing text not null, state jsonb not null default '{}');
    insert into landings.content_versions (created_at, landing, state) values
      (timestamptz '2026-12-01 10:00:00-03', 'cortado-home', '{"__encuentros":[{"id":"viejo","titulo":"Viejo"}]}'),
      (timestamptz '2026-12-05 10:00:00-03', 'cortado-home', '{"__encuentros":[{"id":"e1","titulo":"Café"},{"id":"e2","titulo":"Ronda"}]}'),
      (timestamptz '2026-12-02 10:00:00-03', 'la-escapada', '{"otra":"cosa"}'),
      (timestamptz '2026-12-03 10:00:00-03', 'el-enjambre', '{"__encuentros":[]}');
  `);
  const r = await como(db, MKT, (tx) => tx.query(`select * from ${S}.encuentros_publicados()`));
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].landing, "cortado-home");
  assert.deepEqual(r.rows[0].encuentros.map((e) => e.id), ["e1", "e2"]);
  await assert.rejects(como(db, GEN, (tx) => tx.query(`select * from ${S}.encuentros_publicados()`)), /solo para el rol Marketing/);
});
