// Eventos de las landings y embudo por cliente (db/080). Correr: npm run test:db.
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", CLI2 = "00000000-0000-0000-0000-0000000000c2";
const PAL = "00000000-0000-0000-0000-0000000000a1";
let db;
const U = {};

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    create schema if not exists landings;
    create table landings.events (id bigserial primary key, created_at timestamptz not null default now(), client text not null, event text not null, target text, visitor_id text,
      session_id text, device text, country text, utm_source text, utm_medium text, utm_campaign text, referrer text);
    insert into landings.events (client, event, target, visitor_id) values
      ('cortado-en-jarrito', 'pageview', null, 'v1'), ('cortado-en-jarrito', 'pageview', null, 'v1'), ('cortado-home', 'pageview', null, 'v2'),
      ('cortado-en-jarrito', 'whatsapp_click', 'boedo', 'v1'), ('cortado-en-jarrito', 'form_submit', 'f_alta', 'v2'),
      ('otro', 'pageview', null, 'v9');
    set search_path = crm_comunidades_v2, public;
    insert into cliente (id, nombre, slug) values ('${CLI}', 'Cortado', 'cortado-en-jarrito'), ('${CLI2}', 'Otro', 'otro');
    insert into comunidad (id, cliente_id, nombre, miembros_finales) values ('${PAL}', '${CLI}', 'Palermo', 120);
    insert into landing_cliente (landing, cliente_id) values ('cortado-en-jarrito', '${CLI}'), ('cortado-home', '${CLI}'), ('otro', '${CLI2}');
    insert into cliente_embudo (cliente_id, orden, etiqueta, fuente) values
      ('${CLI}', 1, 'Visitas', 'landing_visitas'), ('${CLI}', 2, 'Clics WhatsApp', 'landing_whatsapp'), ('${CLI}', 3, 'Formularios', 'landing_formularios'),
      ('${CLI}', 4, 'Miembros', 'miembros_finales'), ('${CLI}', 5, 'Seguidores', 'meta_seguidores');
    insert into usuario_crm (email, rol, admin) values ('mkt@taquion.com.ar', 'marketing', false), ('general@taquion.com.ar', 'general', false);
  `);
  for (const email of ["mkt@taquion.com.ar", "general@taquion.com.ar"]) {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    U[email.split("@")[0]] = { id: u.id, email, sesion: s.id };
  }
});
const sesion = (k) => ({ rol: "authenticated", claims: { sub: U[k].id, email: U[k].email, session_id: U[k].sesion } });
const q = (k, sql) => como(db, sesion(k), (tx) => tx.query(sql));

test("la home de Cortado cuenta para Cortado, y no se mezcla con otro cliente", async () => {
  const r = (await q("mkt", `select * from ${S}.eventos_landing_cliente('${CLI}')`)).rows;
  assert.deepEqual([...new Set(r.map((x) => x.landing))].sort(), ["cortado-en-jarrito", "cortado-home"]);
  assert.equal(r.some((x) => x.landing === "otro"), false);
  const pv = r.find((x) => x.landing === "cortado-en-jarrito" && x.evento === "pageview");
  assert.equal(Number(pv.eventos), 2);
  assert.equal(Number(pv.visitantes), 1);
});
test("embudo: cada paso con su valor y su fuente; sin dato queda null", async () => {
  const r = (await q("mkt", `select * from ${S}.embudo_cliente('${CLI}')`)).rows;
  assert.deepEqual(r.map((x) => x.orden), [1, 2, 3, 4, 5]);
  assert.equal(Number(r[0].valor), 2, "visitantes distintos de las dos landings (v1 y v2)");
  assert.equal(r[0].origen, "Landing (landings.events)");
  assert.equal(Number(r[1].valor), 1);
  assert.equal(Number(r[2].valor), 1);
  assert.equal(Number(r[3].valor), 120);
  assert.equal(r[3].origen, "Cargas de listas de miembros");
  assert.equal(r[4].valor, null);
});
test("las visitas que parecen robots no cuentan; una persona con origen o sin identificar sí (db/092)", async () => {
  await db.exec(`insert into landings.events (client, event, visitor_id, device, country, referrer) values
    ('cortado-en-jarrito', 'pageview', 'robot', 'desktop', 'US', null), ('cortado-home', 'pageview', 'robot', 'desktop', 'US', ''),
    ('cortado-en-jarrito', 'pageview', 'persona-eeuu', 'desktop', 'US', 'https://instagram.com/'),
    ('cortado-en-jarrito', 'whatsapp_click', null, 'desktop', 'US', null)`);
  const r = (await q("mkt", `select * from ${S}.embudo_cliente('${CLI}')`)).rows;
  assert.equal(Number(r[0].valor), 3, "v1, v2 y la persona de EE. UU. con origen; el robot no");
  assert.equal(Number(r[1].valor), 2, "el clic sin persona identificada se cuenta");
  const ev = (await q("mkt", `select * from ${S}.eventos_landing_cliente('${CLI}')`)).rows;
  assert.equal(ev.filter((x) => x.evento === "pageview").reduce((n, x) => n + Number(x.eventos), 0), 4);
  await assert.rejects(q("mkt", `select * from ${S}._eventos_sin_robots('${CLI}', null, null)`), /permission denied/);
});
test("el rol General no ve los eventos ni el embudo", async () => {
  await assert.rejects(q("general", `select * from ${S}.embudo_cliente('${CLI}')`), /solo para el rol Marketing/);
  await assert.rejects(q("general", `select * from ${S}.eventos_landing_cliente('${CLI}')`), /solo para el rol Marketing/);
});