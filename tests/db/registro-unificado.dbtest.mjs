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

// ---- db/059: contactos_unificados (una fila por persona) ----
const cont = (ctx, d = null, h = null, cli = CLI) =>
  como(db, ctx, (tx) => tx.query(`select * from ${S}.contactos_unificados($1::uuid, $2::date, $3::date, 500)`, [cli, d, h])).then((r) => r.rows);

test("contactos: una fila por persona, con todos los orígenes, el primero y la comunidad atribuida", async () => {
  await db.exec(`update ${S}.usuario_curado set nombre = 'Ana Pérez', email = 'ana@mail.com', barrio_vive = 'Boedo' where cliente_id = '${CLI}' and telefono_id = '5491155551234'`);
  const c = await cont(MKT);
  const ana = c.find((x) => x.persona_clave === "1155551234");
  assert.deepEqual(ana.origenes, ["Bot de WhatsApp", "Formulario web", "Lista de miembros"]);
  assert.equal(ana.primer_origen, "Bot de WhatsApp");
  assert.equal(ana.registros, 3);
  assert.equal(ana.comunidad_atribuida, "Boedo");
  assert.deepEqual(ana.en_grupo, ["Boedo"]);
  assert.equal(ana.nombre, "Ana Pérez");
  assert.equal(ana.email, "ana@mail.com");
  assert.equal(ana.barrio_vive, "Boedo");
});

test("contactos: Instagram queda con su ig:<id>, quien salió del grupo no figura en en_grupo, y el formulario sin teléfono no aparece", async () => {
  const c = await cont(MKT);
  assert.ok(c.find((x) => x.persona_clave === "ig:77777"));
  const salio = c.find((x) => x.persona_clave === "5491166667777".slice(-10));
  assert.deepEqual(salio.en_grupo, []);
  assert.ok(!c.some((x) => x.persona_clave === null));
  assert.equal(new Set(c.map((x) => x.persona_clave)).size, c.length);
});

test("contactos: el período filtra por actividad pero cada fila conserva toda su historia; otro cliente no se mezcla; General no puede", async () => {
  const c = await cont(MKT, "2026-12-06", "2026-12-06");     // solo la salida de la lista del 06/12 no cuenta (el ingreso fue el 04/12): nadie tuvo registros ese día
  assert.equal(c.length, 0);
  const d = await cont(MKT, "2026-12-05", "2026-12-05");     // el día de los formularios
  assert.equal(d.length, 2);                                  // 1155551234 y 1144440000
  assert.equal(d.find((x) => x.persona_clave === "1155551234").registros, 3);
  assert.equal((await cont(MKT, null, null, CLI2)).length, 1);
  await assert.rejects(() => cont(GEN), /solo para el rol Marketing/);
});

// ---- db/060: ficha_persona ----
const ficha = (ctx, clave, cli = CLI) =>
  como(db, ctx, (tx) => tx.query(`select ${S}.ficha_persona($1::uuid, $2::text) as f`, [cli, clave])).then((r) => r.rows[0].f);

test("ficha: datos de la persona, línea de tiempo de todas sus fuentes (nueva primero) y estado", async () => {
  const f = await ficha(MKT, "1155551234");
  assert.equal(f.persona.nombre, "Ana Pérez");
  assert.equal(f.persona.barrio_vive, "Boedo");
  assert.deepEqual(f.linea_de_tiempo.map((x) => x.origen), ["Formulario web", "Lista de miembros", "Bot de WhatsApp"]);
  assert.equal(f.estado.actual, "clic_en_grupo");
  assert.ok(Array.isArray(f.estado.etiquetas) && Array.isArray(f.estado.historial));
});

test("ficha: una persona de Instagram, una clave que no existe y otro cliente dan lo esperado", async () => {
  const ig = await ficha(MKT, "ig:77777");
  assert.equal(ig.linea_de_tiempo.length, 1);
  assert.equal(await ficha(MKT, "0000000000"), null);
  assert.equal(await ficha(MKT, ""), null);
  assert.equal(await ficha(MKT, "1155551234", CLI2), null);   // no se mezcla con otro cliente
});

test("ficha: el cambio de estado queda en el historial, y el rol General no puede leerla", async () => {
  await db.exec(`update ${S}.usuario_curado set estado = 'en_grupo' where cliente_id = '${CLI}' and telefono_id = '5491155551234'`);
  const f = await ficha(MKT, "1155551234");
  assert.equal(f.estado.actual, "en_grupo");
  assert.ok(f.estado.historial.some((h) => h.a === "en_grupo"));
  await assert.rejects(() => ficha(GEN, "1155551234"), /solo para el rol Marketing/);
});

// ---- db/061: resumen_crm ----
const resumen = (ctx, d = null, h = null, cli = CLI) =>
  como(db, ctx, (tx) => tx.query(`select ${S}.resumen_crm($1::uuid, $2::date, $3::date) as r`, [cli, d, h])).then((r) => r.rows[0].r);

test("resumen: sin período cuenta todas las altas, por primer origen, con acumulado y calidad", async () => {
  const r = await resumen(MKT, null, "2026-12-31");
  const total = (await cont(MKT)).length;
  assert.equal(r.contactos, total);
  assert.equal(r.altas, total);                  // sin "desde" = desde la primera alta
  assert.equal(r.altas_anterior, null);          // y no hay período anterior para comparar
  assert.equal(r.por_origen.reduce((n, x) => n + x.n, 0), total);
  assert.equal(r.acumulado[r.acumulado.length - 1].total, total);
  assert.equal(r.calidad.personas, total);
  assert.equal(r.calidad.con_email, 1);          // solo Ana tiene email en los datos de prueba
  assert.equal(r.calidad.con_barrio, 1);
  assert.ok(r.calidad.con_telefono < total);     // la de Instagram no tiene teléfono
  const sem = r.semanal.reduce((n, x) => n + x.n, 0);
  assert.equal(sem, total);                      // lo semanal suma lo mismo
});

test("resumen: con período compara contra el anterior de igual largo y cuenta activos en 30 días", async () => {
  const r = await resumen(MKT, "2026-12-03", "2026-12-05");      // 3 días: 03, 04 y 05/12 (el anterior es 30/11 a 02/12)
  assert.equal(r.dias, 3);
  assert.ok(r.altas_anterior !== null);
  const antes = await resumen(MKT, "2026-11-30", "2026-12-02");
  assert.equal(r.altas_anterior, antes.altas);
  assert.ok(r.activos_30 >= 1);
  assert.ok(r.contactos >= r.altas);
});

test("resumen: otro cliente no se mezcla y el rol General no puede", async () => {
  const r = await resumen(MKT, null, null, CLI2);
  assert.equal(r.contactos, 1);
  await assert.rejects(() => resumen(GEN), /solo para el rol Marketing/);
});

// ---- db/063: asistencia a encuentros en la ficha y en el resumen ----
test("la ficha trae los encuentros con asistencia marcada y el resumen cuenta las marcas de las personas del cliente", async () => {
  await db.exec(`
    create table if not exists landings.content_versions (landing text, created_at timestamptz default now(), state jsonb);
    insert into landings.content_versions (landing, state) values ('cortado-home', '{"__encuentros":[{"id":"e1","titulo":"Picnic","fecha":"2026-12-12T17:00","barrio":"Boedo"},{"id":"e2","titulo":"Ronda","fecha":"2026-11-20T19:30","barrio":"Palermo"}]}');
  `);
  await db.exec(`
    select ${S}.marcar_asistencia('cortado-home','e1','1155551234', true);
    select ${S}.marcar_asistencia('cortado-home','e2','1155551234', false);
    select ${S}.marcar_asistencia('cortado-home','e1','1144440000', true);
    select ${S}.marcar_asistencia('cortado-home','e1','1100999999', true);`);   // la última es de alguien que no es de este cliente
  const f = await ficha(MKT, "1155551234");
  assert.deepEqual(f.encuentros.map((e) => [e.titulo, e.asistio]), [["Picnic", true], ["Ronda", false]]);   // el más nuevo primero
  assert.equal(f.encuentros[0].barrio, "Boedo");
  assert.ok(f.persona && Array.isArray(f.linea_de_tiempo) && f.estado);                                   // lo anterior sigue igual
  const sin = await ficha(MKT, "1144440000");
  assert.equal(sin.encuentros.length, 1);
  const r = await resumen(MKT, null, "2026-12-31");
  assert.deepEqual([r.asistencia.marcas, r.asistencia.asistieron, r.asistencia.personas, r.asistencia.encuentros], [3, 2, 2, 2]);   // la de otro cliente no cuenta
  assert.equal(r.contactos, (await cont(MKT)).length);
});

// ---- db/064: etapas y puntaje ----
const etapas = (ctx, hoy, clave = null, cli = CLI) =>
  como(db, ctx, (tx) => tx.query(`select * from ${S}.personas_etapa($1::uuid, $2::date, $3::text)`, [cli, hoy, clave])).then((r) => Object.fromEntries(r.rows.map((x) => [x.persona_clave, x])));

test("etapas y puntaje: cada persona cae en su etapa con las reglas acordadas", async () => {
  const e = await etapas(MKT, "2026-12-10");
  assert.equal(e["1155551234"].etapa, "participa");            // está en un grupo, completó un formulario y asistió a un encuentro
  assert.equal(e["1155551234"].puntaje, 1 + 2 + 2 + 5);        // alta + grupo + 1 formulario + 1 asistencia (marcada en la prueba de db/063)
  assert.equal(e["1166667777"].etapa, "salio");                // estuvo en una lista y ya no figura
  assert.equal(e["1166667777"].puntaje, 1);
  assert.equal(e["ig:77777"].etapa, "nuevo");                  // alta del 02/12: menos de 14 días
  assert.equal(e["1144440000"].etapa, "participa");            // se anotó a un encuentro y asistió a uno (marcado en la prueba de db/063)
  assert.equal(e["1144440000"].puntaje, 1 + 3 + 5);
  assert.equal(Object.keys(e).length, (await cont(MKT)).length);
  assert.equal(Object.keys(await etapas(MKT, "2026-12-10", "1144440000")).length, 1);   // p_clave limita a una persona
});

test("etapas: con el paso del tiempo pasa a contacto y a en riesgo; dos asistencias hacen embajador y suman 5 cada una", async () => {
  const tarde = await etapas(MKT, "2027-03-01");
  assert.equal(tarde["ig:77777"].etapa, "contacto");           // más de 14 días, sin grupo ni participación
  assert.equal(tarde["1155551234"].etapa, "en_riesgo");        // sigue en el grupo pero sin actividad hace más de 60 días
  await db.exec(`select ${S}.marcar_asistencia('cortado-home','e2','1144440000', true);`);          // ya tenía la de e1 (db/063)
  const emb = await etapas(MKT, "2026-12-10", "1144440000");
  assert.equal(emb["1144440000"].etapa, "embajador");
  assert.equal(emb["1144440000"].asistencias, 2);
  assert.equal(emb["1144440000"].puntaje, 1 + 3 + 5 * 2);
});

test("etapas: otro cliente no se mezcla y General no puede", async () => {
  assert.equal(Object.keys(await etapas(MKT, null, null, CLI2)).length, 1);
  await assert.rejects(() => etapas(GEN, null), /solo para el rol Marketing/);
});

// ---- db/065: acciones de personas ----
const accP = (ctx, hoy, cli = CLI) => como(db, ctx, (tx) => tx.query(`select * from ${S}.acciones_personas($1::uuid, $2::date)`, [cli, hoy])).then((r) => Object.fromEntries(r.rows.map((x) => [x.codigo, x])));

test("acciones de personas: nuevos sin grupo, en riesgo y posibles embajadores, con mensaje, prioridad y destino", async () => {
  const a = await accP(MKT, "2026-12-10");
  assert.equal(a.nuevos_sin_grupo.dato, "1");                          // ig:77777: alta del 02/12, sin grupo
  assert.equal(a.nuevos_sin_grupo.destino, "contactos_nuevo");
  assert.match(a.nuevos_sin_grupo.mensaje, /1 persona nueva/);
  assert.equal(a.posibles_embajadores.dato, "1");                       // Ana asistió a 1 encuentro; la otra persona ya tiene 2 y es embajadora
  assert.match(a.posibles_embajadores.mensaje, /pasa a ser embajadora/);
  assert.equal(a.personas_en_riesgo, undefined);                         // el 10/12 nadie lleva 60 días sin actividad
  const tarde = await accP(MKT, "2027-03-01");
  assert.equal(tarde.personas_en_riesgo.prioridad, 2);
  assert.equal(tarde.personas_en_riesgo.dato, "1");                      // Ana: sigue en el grupo y no hay actividad hace más de 60 días
  assert.equal(tarde.nuevos_sin_grupo, undefined);                       // ya pasaron los 14 días
});

test("acciones de personas: se pueden posponer, otro cliente no las ve y General no recibe nada", async () => {
  await db.exec(`select ${S}.posponer_accion('${CLI}', 'posibles_embajadores', 7, 'prueba')`);
  assert.equal((await accP(MKT, "2026-12-10")).posibles_embajadores, undefined);
  assert.ok((await accP(MKT, "2026-12-10")).nuevos_sin_grupo);           // las otras siguen
  assert.deepEqual(Object.keys(await accP(MKT, "2026-12-10", CLI2)), ["nuevos_sin_grupo"]);   // el otro cliente tiene su propia persona nueva, nada de este cliente
  assert.deepEqual(Object.keys(await accP(GEN, "2026-12-10")), []);
  await assert.rejects(() => db.exec(`select ${S}.posponer_accion('${CLI}', 'no_existe', 7)`), /no existe/);
});

// ---- db/066: retención por mes de alta ----
const ret = (ctx, hoy, cli = CLI) => como(db, ctx, (tx) => tx.query(`select * from ${S}.retencion_por_alta($1::uuid, $2::date)`, [cli, hoy])).then((r) => r.rows);

test("retención por mes de alta: cuenta altas, quienes entraron a un grupo, siguen, salieron y están activos", async () => {
  const r = await ret(MKT, "2026-12-10");
  assert.equal(r.length, 1);                                          // todos dieron su primer paso en diciembre
  assert.equal(String(r[0].mes.toISOString?.().slice(0, 10) ?? r[0].mes).slice(0, 10), "2026-12-01");
  assert.equal(r[0].personas, (await cont(MKT)).length);
  assert.equal(r[0].entraron_grupo, 2);                               // Ana (sigue) y la persona que salió el 06/12
  assert.equal(r[0].siguen_en_grupo, 1);
  assert.equal(r[0].salieron, 1);
  assert.equal(r[0].activos_30, r[0].personas);                       // el 10/12 todos tuvieron actividad en los últimos 30 días
  const tarde = await ret(MKT, "2027-03-01");
  assert.equal(tarde[0].activos_30, 0);                               // tres meses después, nadie
});

test("retención por mes de alta: otro cliente no se mezcla y General no puede", async () => {
  assert.equal((await ret(MKT, "2026-12-10", CLI2))[0].personas, 1);
  await assert.rejects(() => ret(GEN, "2026-12-10"), /solo para el rol Marketing/);
});
