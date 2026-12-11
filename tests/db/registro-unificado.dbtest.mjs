// Pruebas de registro_unificado y usuario_curado.barrio_vive (db/058) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", CLI2 = "00000000-0000-0000-0000-0000000000c2";
const COM = "00000000-0000-0000-0000-0000000000a1", COM2 = "00000000-0000-0000-0000-0000000000a2";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Cortado en Jarrito', 'cortado-en-jarrito'), ('${CLI2}', 'Otro', 'otro-cliente');
    insert into ${S}.comunidad (id, cliente_id, nombre) values ('${COM}', '${CLI}', 'Boedo'), ('${COM2}', '${CLI2}', 'Otra');
    insert into ${S}.evento_crudo (cliente_id, comunidad_id, telefono_id, payload, recibido_en) values
      ('${CLI}', '${COM}', '5491155551234', '{}', timestamptz '2026-12-01 10:00:00-03'),
      ('${CLI}', '${COM}', 'ig:77777', '{}', timestamptz '2026-12-02 10:00:00-03'),
      ('${CLI2}', '${COM2}', '5491100000009', '{}', timestamptz '2026-12-02 11:00:00-03');
    insert into ${S}.miembro_comunidad (comunidad_id, cliente_id, telefono_id, fecha, salio_en) values
      ('${COM}', '${CLI}', '5491155551234', date '2026-12-03', null),
      ('${COM}', '${CLI}', '5491166667777', date '2026-12-04', date '2026-12-06');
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

const reg = (ctx, d = null, h = null, o = null, cli = CLI) =>
  como(db, ctx, (tx) => tx.query(`select * from ${S}.registro_unificado($1::uuid, $2::date, $3::date, $4::text, 500)`, [cli, d, h, o])).then((r) => r.rows);

test("usuario_curado tiene la columna barrio_vive, vacía por defecto", async () => {
  const { rows: [u] } = await db.query(`select barrio_vive from ${S}.usuario_curado where telefono_id = '5491155551234'`);
  assert.equal(u.barrio_vive, null);
});

test("sin el esquema landings trae bot, Instagram y lista de miembros, cada uno con su origen y la clave de persona", async () => {
  const f = await reg(MKT);
  assert.equal(f.length, 4);
  assert.deepEqual(f.map((x) => x.origen).sort(), ["Bot de WhatsApp", "Instagram", "Lista de miembros", "Lista de miembros"]);
  const bot = f.find((x) => x.origen === "Bot de WhatsApp");
  assert.equal(bot.persona_clave, "1155551234");
  assert.equal(bot.comunidad, "Boedo");
  assert.equal(f.find((x) => x.origen === "Instagram").persona_clave, "ig:77777");
  assert.match(f.find((x) => x.detalle.startsWith("Salió")).detalle, /06\/12\/2026/);
});

test("la misma persona en el bot y en la lista comparte la clave aunque el teléfono se escriba distinto", async () => {
  const f = await reg(MKT);
  const claves = f.filter((x) => x.persona_clave === "1155551234").map((x) => x.origen).sort();
  assert.deepEqual(claves, ["Bot de WhatsApp", "Lista de miembros"]);
});

test("va de lo más nuevo a lo más viejo, filtra por origen y por fechas, y no mezcla clientes", async () => {
  const f = await reg(MKT);
  assert.deepEqual(f.map((x) => x.fecha.toISOString()), [...f.map((x) => x.fecha.toISOString())].sort().reverse());
  assert.equal((await reg(MKT, null, null, "Instagram")).length, 1);
  assert.equal((await reg(MKT, "2026-12-03", "2026-12-04")).length, 2);
  const otro = await reg(MKT, null, null, null, CLI2);
  assert.equal(otro.length, 1);
  assert.equal(otro[0].persona_clave, "1100000009");
});

test("con formularios: se suman con su origen, su teléfono limpio, y respetan la asignación de landings", async () => {
  await db.exec(`
    create schema landings;
    create table landings.form_submissions (
      id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), landing text not null, form_id text not null,
      form_name text, answers jsonb not null, visitor_id text, session_id text, utm_source text, utm_medium text, utm_campaign text, utm_content text,
      referrer text, device text, country text, experiment text, variant text, crm text);
    create table landings.config (clave text primary key, valor text);
    insert into landings.config values ('crm_cliente:cortado-home', 'cortado-en-jarrito');
    insert into landings.form_submissions (created_at, landing, form_id, form_name, answers) values
      (timestamptz '2026-12-05 10:00:00-03', 'cortado-en-jarrito', 'f1', 'Alta', '[{"id":"telefono","label":"Tu número","value":"+54 9 11 5555-1234"},{"id":"nombre","label":"Nombre","value":"Ana"}]'),
      (timestamptz '2026-12-05 11:00:00-03', 'cortado-home', 'enc-7', 'Encuentro', '[{"id":"c1","label":"WhatsApp","value":"011 4444-0000"}]'),
      (timestamptz '2026-12-05 12:00:00-03', 'cortado-home', 'f2', 'Sin teléfono', '[{"id":"c1","label":"Email","value":"a@b.com"}]'),
      (timestamptz '2026-12-05 13:00:00-03', 'la-escapada', 'f3', 'Otra landing', '[{"id":"telefono","label":"T","value":"1155551234"}]');
  `);
  const f = await reg(MKT);
  const forms = f.filter((x) => x.origen.startsWith("Formulario"));
  assert.equal(forms.length, 3);                                             // la de la-escapada no es de este cliente
  const alta = forms.find((x) => x.referencia && x.detalle.startsWith("Alta"));
  assert.equal(alta.origen, "Formulario web");
  assert.equal(alta.telefono, "5491155551234");
  assert.equal(alta.persona_clave, "1155551234");                            // misma clave que el bot y la lista
  assert.equal(forms.find((x) => x.origen === "Formulario de encuentro").persona_clave, "1144440000");
  assert.equal(forms.find((x) => x.detalle.startsWith("Sin teléfono")).persona_clave, null);
  assert.equal((await reg(MKT, null, null, "Formulario de encuentro")).length, 1);
});

test("el rol General no puede leerlo (es dato personal)", async () => {
  await assert.rejects(() => reg(GEN), /solo para el rol Marketing/);
});
