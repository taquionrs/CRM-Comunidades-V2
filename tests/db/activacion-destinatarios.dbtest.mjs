// Pruebas de Activación (Email) (db/074): quién aceptó recibir emails. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const C = "00000000-0000-0000-0000-0000000000e1";
const OTRO = "00000000-0000-0000-0000-0000000000e2";
let db, MKT, GEN;
const resp = (...p) => JSON.stringify(p.map(([label, value]) => ({ id: label, label, value })));

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.usuario_crm (email, rol, admin) values ('mkt@taquion.com.ar', 'marketing', false), ('gen@taquion.com.ar', 'general', false);
    insert into ${S}.cliente (id, nombre, slug) values ('${C}', 'Cliente', 'cli-e'), ('${OTRO}', 'Otro', 'otro-e');
    insert into ${S}.activacion_config (cliente_id, landings) values ('${C}', array['cli-home', 'cli-lp']);
    create schema landings;
    create table landings.form_submissions (id uuid primary key default gen_random_uuid(), created_at timestamptz default now(), landing text, form_id text, form_name text, answers jsonb);
  `);
  const ins = (landing, form_id, form_name, answers, dias) => db.query(
    `insert into landings.form_submissions (landing, form_id, form_name, answers, created_at) values ($1,$2,$3,$4::jsonb, now() - ($5 || ' days')::interval)`, [landing, form_id, form_name, answers, String(dias)]);
  await ins("cli-home", "suscripcion", "Suscripción", resp(["Nombre", "Ana"], ["Email", "Ana@Mail.com "], ["Barrio", "Boedo"]), 10);   // acepta (formulario de suscripción)
  await ins("cli-home", "suscripcion", "Suscripción", resp(["Nombre", "Ana B"], ["Email", "ana@mail.com"]), 2);                       // misma persona, más nueva
  await ins("cli-lp", "alta", "Alta de miembro", resp(["Email", "beto@mail.com"], ["Quiero recibir la newsletter", "Sí"]), 5);          // acepta (pregunta afirmativa)
  await ins("cli-lp", "alta", "Alta de miembro", resp(["Email", "caro@mail.com"], ["Quiero recibir la newsletter", "No"]), 5);         // dijo que no
  await ins("cli-lp", "alta", "Alta de miembro", resp(["Email", "dani@mail.com"]), 5);                                                 // dio email pero no aceptó
  await ins("cli-home", "suscripcion", "Suscripción", resp(["Email", "no-es-un-mail"]), 1);                                           // email inválido
  await ins("otra-pagina", "suscripcion", "Suscripción", resp(["Email", "ajeno@mail.com"]), 1);                                      // página que no es del cliente
  const sesion = async (email) => {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    return { rol: "authenticated", claims: { sub: u.id, email, session_id: s.id } };
  };
  MKT = await sesion("mkt@taquion.com.ar");
  GEN = await sesion("gen@taquion.com.ar");
});

const dest = (ctx, cli = C) => como(db, ctx, (tx) => tx.query(`select * from ${S}.activacion_destinatarios($1) order by email`, [cli]).then((r) => r.rows));

test("solo quienes aceptaron, con email válido, de las páginas del cliente, sin repetir", async () => {
  const filas = await dest(MKT);
  assert.deepEqual(filas.map((f) => f.email), ["ana@mail.com", "beto@mail.com"]);
});
test("de una misma persona queda el dato más nuevo y la primera aceptación", async () => {
  const ana = (await dest(MKT)).find((f) => f.email === "ana@mail.com");
  assert.equal(ana.nombre, "Ana B");
  assert.equal(ana.barrio, null, "el dato más nuevo no traía barrio");
  assert.ok(new Date(ana.consentido_en) < new Date(Date.now() - 9 * 86400000), "la primera aceptación fue hace 10 días");
});
test("un cliente sin configuración no devuelve nada; General no puede leer", async () => {
  assert.deepEqual(await dest(MKT, OTRO), []);
  await assert.rejects(dest(GEN), /solo para el rol Marketing/);
});
test("la clave de servicio (la función del servidor) puede leer", async () => {
  const filas = await como(db, { rol: "service_role", claims: { role: "service_role" } }, (tx) => tx.query(`select * from ${S}.activacion_destinatarios($1)`, [C]).then((r) => r.rows));
  assert.equal(filas.length, 2);
});
