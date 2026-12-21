// Función activacion-email: lectura de Mailchimp con un servidor falso. Nunca muestra la clave.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { leerEstado, servidorDe, mensajeDeError } from "../supabase/functions/activacion-email/logica.mjs";

const CLAVE = "claveDePruebaNoReal1234567890-us21"; // inventada, sin formato real
const resp = (d, status = 200) => ({ ok: status < 400, status, json: async () => d });

test("servidor de la clave y mensajes de error legibles", () => {
  assert.equal(servidorDe(CLAVE), "us21");
  assert.equal(servidorDe("corta"), null);
  assert.match(mensajeDeError(401, {}), /no aceptó la clave/);
  assert.match(mensajeDeError(429, {}), /esperar/);
});
test("sin clave o con clave mal formada avisa qué falta", async () => {
  const a = await leerEstado("");
  assert.equal(a.conectado, false);
  assert.equal(a.falta, "MAILCHIMP_API_KEY");
  assert.match((await leerEstado("xyz")).error, /formato/);
});
test("lee cuenta, audiencias (con campo BARRIO) y campañas, solo con GET", async () => {
  const metodos = [];
  const fetchFn = async (url, o) => {
    metodos.push(o.method || "GET");
    assert.ok(url.startsWith("https://us21.api.mailchimp.com/3.0"));
    if (url.includes("/merge-fields")) return resp({ merge_fields: url.includes("/lists/L1/") ? [{ tag: "FNAME" }, { tag: "BARRIO" }] : [{ tag: "FNAME" }] });
    if (url.includes("/lists?")) return resp({ lists: [{ id: "L1", name: "Cortado", stats: { member_count: 120 } }, { id: "L2", name: "Otra", stats: { member_count: 3 } }] });
    if (url.includes("/campaigns?")) return resp({ campaigns: [{ id: "C1", status: "save", create_time: "2026-12-10T10:00:00+00:00", settings: { title: "Edición 1" } }] });
    return resp({ account_name: "Taquion" });
  };
  const r = await leerEstado(CLAVE, fetchFn);
  assert.equal(r.conectado, true);
  assert.equal(r.cuenta, "Taquion");
  assert.deepEqual(r.audiencias.map((a) => [a.id, a.contactos, a.tieneBarrio]), [["L1", 120, true], ["L2", 3, false]]);
  assert.deepEqual(r.campanas[0], { id: "C1", titulo: "Edición 1", estado: "save", creada: "2026-12-10T10:00:00+00:00", enviada: null });
  assert.ok(metodos.every((m) => m === "GET"));
  assert.ok(!JSON.stringify(r).includes(CLAVE));
});
test("clave rechazada por Mailchimp: no conectado, sin filtrar la clave", async () => {
  const r = await leerEstado(CLAVE, async () => resp({ title: "API Key Invalid" }, 401));
  assert.equal(r.conectado, false);
  assert.match(r.error, /no aceptó la clave/);
  assert.ok(!JSON.stringify(r).includes(CLAVE));
});

import { crearCampoBarrio, subirAudiencia } from "../supabase/functions/activacion-email/logica.mjs";

test("campo BARRIO: lo crea si falta y no hace nada si ya está", async () => {
  const llamadas = [];
  const sin = async (url, o) => { llamadas.push([o.method, url.split("/3.0")[1]]); return o.method === "GET" ? resp({ merge_fields: [{ tag: "FNAME" }] }) : resp({}); };
  assert.deepEqual(await crearCampoBarrio({ clave: CLAVE, audiencia: "abc123", fetchFn: sin }), { ok: true, yaExistia: false });
  assert.equal(llamadas.at(-1)[0], "POST");
  const con = async () => resp({ merge_fields: [{ tag: "BARRIO" }] });
  assert.deepEqual(await crearCampoBarrio({ clave: CLAVE, audiencia: "abc123", fetchFn: con }), { ok: true, yaExistia: true });
  assert.equal((await crearCampoBarrio({ clave: CLAVE, audiencia: "../x", fetchFn: con })).ok, false);
});
test("subir: nunca re-suscribe (status_if_new), etiqueta por cliente y barrio, en tandas y sin devolver emails", async () => {
  const cuerpos = [];
  const fetchFn = async (url, o) => {
    if (o.method === "GET") return resp({ merge_fields: [{ tag: "BARRIO" }] });
    const b = JSON.parse(o.body); cuerpos.push(b);
    return resp({ total_created: b.members.length - 1, total_updated: 1, error_count: 0 });
  };
  const dest = Array.from({ length: 501 }, (_, i) => ({ email: `P${i}@Mail.com`, nombre: i === 0 ? "Ana María Pérez" : "", barrio: i === 0 ? "Parque Patricios" : "" }));
  dest.push({ email: "invalido" });
  const r = await subirAudiencia({ clave: CLAVE, audiencia: "abc123", destinatarios: dest, clienteSlug: "cortado-en-jarrito", fetchFn });
  assert.equal(cuerpos.length, 2, "501 personas = 2 tandas de hasta 500");
  assert.ok(cuerpos.every((b) => b.update_existing === true && b.members.every((m) => m.status_if_new === "subscribed" && !("status" in m))));
  const ana = cuerpos[0].members[0];
  assert.equal(ana.email_address, "p0@mail.com");
  assert.deepEqual(ana.merge_fields, { FNAME: "Ana", LNAME: "María Pérez", BARRIO: "Parque Patricios" });
  assert.deepEqual(ana.tags, ["cliente:cortado-en-jarrito", "barrio:parque-patricios"]);
  assert.deepEqual(r, { ok: true, nuevos: 499, actualizados: 2, errores: 0, enviados: 501 });
  assert.ok(!JSON.stringify(r).includes("@"));
});
test("subir: pide el campo BARRIO, rechaza listas vacías y errores de Mailchimp sin filtrar la clave", async () => {
  const sinCampo = async () => resp({ merge_fields: [] });
  assert.match((await subirAudiencia({ clave: CLAVE, audiencia: "abc123", destinatarios: [{ email: "a@b.com" }], fetchFn: sinCampo })).error, /campo BARRIO/);
  assert.match((await subirAudiencia({ clave: CLAVE, audiencia: "abc123", destinatarios: [], fetchFn: sinCampo })).error, /No hay personas/);
  const falla = async (u, o) => (o.method === "GET" ? resp({ merge_fields: [{ tag: "BARRIO" }] }) : resp({ title: "API Key Invalid" }, 401));
  const r = await subirAudiencia({ clave: CLAVE, audiencia: "abc123", destinatarios: [{ email: "a@b.com" }], fetchFn: falla });
  assert.equal(r.ok, false);
  assert.ok(!JSON.stringify(r).includes(CLAVE));
});

import { proveedorDe, PROVEEDORES } from "../supabase/functions/activacion-email/logica.mjs";
test("proveedor de email: por omisión Mailchimp, se elige por nombre y un nombre desconocido no existe", () => {
  assert.equal(proveedorDe(undefined), PROVEEDORES.mailchimp);
  assert.equal(proveedorDe("  Mailchimp "), PROVEEDORES.mailchimp);
  assert.equal(proveedorDe("otro"), null);
  assert.equal(proveedorDe("constructor"), null);
});
test("todo proveedor cumple el contrato: nombre del secreto y las tres operaciones", () => {
  for (const [nombre, p] of Object.entries(PROVEEDORES)) {
    assert.match(p.VARIABLE_CLAVE, /^[A-Z_]+$/, nombre);
    for (const f of ["leerEstado", "crearCampoBarrio", "subirAudiencia"]) assert.equal(typeof p[f], "function", `${nombre}.${f}`);
  }
});

import { destinatariosDePrueba } from "../supabase/functions/activacion-email/logica.mjs";
test("modo prueba: solo los emails indicados, sin repetidos, máximo 5 y válidos", () => {
  const ok = destinatariosDePrueba([" Juan@Taquion.com ", "juan@taquion.com", "b@x.com"]);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.destinatarios.map((d) => d.email), ["juan@taquion.com", "b@x.com"]);
  assert.equal(ok.destinatarios[0].barrio, "Prueba");
  assert.equal(destinatariosDePrueba([]).ok, false);
  assert.equal(destinatariosDePrueba(undefined).ok, false);
  assert.equal(destinatariosDePrueba(["a@x.com", "b@x.com", "c@x.com", "d@x.com", "e@x.com", "f@x.com"]).ok, false);
  assert.equal(destinatariosDePrueba(["no-es-un-email"]).ok, false);
});
test("modo prueba: la función lo usa antes de leer a las personas del CRM", () => {
  const ts = fs.readFileSync(new URL("../supabase/functions/activacion-email/index.ts", import.meta.url), "utf8");
  assert.ok(ts.indexOf("destinatariosDePrueba(c.emails)") > 0);
  assert.ok(ts.indexOf("destinatariosDePrueba(c.emails)") < ts.indexOf(".rpc(\"activacion_destinatarios\""), "la prueba va antes de leer al CRM");
});

import { crearBorrador } from "../supabase/functions/activacion-email/logica.mjs";
import { htmlDeBorrador } from "../supabase/functions/activacion-email/proveedor-mailchimp.mjs";
test("borrador: crea segmento solo con los emails, campaña con remitente de la audiencia, contenido y chequeo; nunca envía", async () => {
  const llamadas = [];
  const fetchFn = async (url, o = {}) => {
    llamadas.push([o.method ?? "GET", url.replace(/^https:\/\/[a-z0-9]+\.api\.mailchimp\.com\/3\.0/, ""), o.body ? JSON.parse(o.body) : null]);
    const r = (d) => ({ ok: true, status: 200, json: async () => d });
    if (url.includes("/segments")) return r({ id: 77 });
    if (url.includes("/send-checklist")) return r({ is_ready: false, items: [{ type: "success", details: "ok" }, { type: "error", details: "Falta algo" }] });
    if (url.includes("/content")) return r({});
    if (url.endsWith("/campaigns")) return r({ id: "c1", web_id: 99, status: "save" });
    return r({ campaign_defaults: { from_name: "Taquion", from_email: "hola@taquion.com.ar" } });
  };
  const r = await crearBorrador({ clave: "a".repeat(32) + "-us2", audiencia: "5e9693b5d5", emails: ["A@x.com", "a@x.com"], asunto: "Hola", titulo: "Prueba", texto: "Línea 1\n\nLínea <2>", fetchFn });
  assert.equal(r.ok, true); assert.equal(r.campana, "c1"); assert.equal(r.destinatarios, 1); assert.equal(r.listo, false);
  assert.deepEqual(r.problemas, [{ tipo: "error", detalle: "Falta algo" }]);
  assert.match(r.enlace, /us2\.admin\.mailchimp\.com\/campaigns\/edit\?id=99/);
  const seg = llamadas.find((l) => l[1].includes("/segments"));
  assert.deepEqual(seg[2].static_segment, ["a@x.com"]);
  const camp = llamadas.find((l) => l[0] === "POST" && l[1] === "/campaigns");
  assert.equal(camp[2].recipients.segment_opts.saved_segment_id, 77);
  assert.equal(camp[2].settings.reply_to, "hola@taquion.com.ar");
  assert.ok(!llamadas.some((l) => /actions\/(send|schedule)/.test(l[1])), "no envía ni programa");
});
test("borrador: valida emails y textos, escapa el HTML y lleva baja y dirección", async () => {
  const k = "a".repeat(32) + "-us2";
  assert.equal((await crearBorrador({ clave: k, audiencia: "5e9693b5d5", emails: [], asunto: "a", titulo: "b" })).ok, false);
  assert.equal((await crearBorrador({ clave: k, audiencia: "5e9693b5d5", emails: ["x@y.com"], asunto: "", titulo: "b" })).ok, false);
  const h = htmlDeBorrador({ titulo: "T<b>", texto: "a & b" });
  assert.ok(h.includes("T&lt;b&gt;") && h.includes("a &amp; b") && h.includes("*|UNSUB|*") && h.includes("*|LIST:ADDRESS|*"));
});
test("el código de Mailchimp no contiene ninguna llamada para enviar ni programar campañas", () => {
  const src = fs.readFileSync(new URL("../supabase/functions/activacion-email/proveedor-mailchimp.mjs", import.meta.url), "utf8");
  const codigo = src.replace(/\/\/.*$/gm, "");
  assert.ok(!/["'`/]actions\/(send|schedule)/.test(codigo), "ni send, ni schedule");
  assert.equal([...codigo.matchAll(/actions\/([a-z]+)/g)].map((m) => m[1]).join(","), "test", "lo único con 'actions' es el email de prueba");
});

import { enviarPrueba, problemaDeHtml } from "../supabase/functions/activacion-email/logica.mjs";
import { construirEmail } from "../public/app/nucleo/email.js";
const BLOQUES = [{ tipo: "encabezado" }, { tipo: "titulo", texto: "Hola" }, { tipo: "boton", texto: "Ir", url: "https://x.com" }];
const CLAVE_OK = "a".repeat(32) + "-us2";
test("borrador con email armado: usa ese HTML tal cual y no exige el título", async () => {
  const html = construirEmail({ nombre: "Cortado" }, BLOQUES);
  assert.equal(problemaDeHtml(html), null, "lo que genera el armador pasa la validación");
  const llamadas = [];
  const fetchFn = async (url, o = {}) => {
    llamadas.push([o.method ?? "GET", url, o.body ? JSON.parse(o.body) : null]);
    const r = (d) => ({ ok: true, status: 200, json: async () => d });
    if (url.includes("/segments")) return r({ id: 5 });
    if (url.includes("/send-checklist")) return r({ is_ready: true, items: [] });
    if (url.includes("/content")) return r({});
    if (url.endsWith("/campaigns")) return r({ id: "c9", web_id: 1 });
    return r({ campaign_defaults: { from_name: "T", from_email: "t@x.com" } });
  };
  const r = await crearBorrador({ clave: CLAVE_OK, audiencia: "5e9693b5d5", emails: ["a@x.com"], asunto: "Asunto", html, fetchFn });
  assert.equal(r.ok, true); assert.equal(r.listo, true);
  assert.equal(llamadas.find((l) => l[1].endsWith("/content"))[2].html, html);
  assert.equal(llamadas.find((l) => l[0] === "POST" && l[1].endsWith("/campaigns"))[2].settings.title, "Asunto");
});
test("borrador con email armado: rechaza HTML vacío, enorme, con scripts o sin baja y dirección", async () => {
  for (const [html, re] of [["", /vac/], ["x".repeat(200001), /grande/], ["<p>*|UNSUB|* *|LIST:ADDRESS|*</p><script>1</script>", /scripts/], ["<p onclick=\"x()\">*|UNSUB|* *|LIST:ADDRESS|*</p>", /scripts/], ["<p>hola</p>", /baja/]]) {
    const r = await crearBorrador({ clave: CLAVE_OK, audiencia: "5e9693b5d5", emails: ["a@x.com"], asunto: "A", html, fetchFn: async () => { throw new Error("no debe llamar"); } });
    assert.equal(r.ok, false); assert.match(r.error, re);
  }
});
test("enviar prueba: manda un email de prueba del borrador a los emails indicados y nada más", async () => {
  const llamadas = [];
  const fetchFn = async (url, o = {}) => { llamadas.push([o.method, url, JSON.parse(o.body)]); return { ok: true, status: 204, json: async () => ({}) }; };
  const r = await enviarPrueba({ clave: CLAVE_OK, campana: "abc123def", emails: ["A@x.com", "a@x.com", "b@x.com"], fetchFn });
  assert.deepEqual(r, { ok: true, enviados: 2 });
  assert.equal(llamadas.length, 1);
  assert.match(llamadas[0][1], /\/campaigns\/abc123def\/actions\/test$/);
  assert.deepEqual(llamadas[0][2], { test_emails: ["a@x.com", "b@x.com"], send_type: "html" });
});
test("enviar prueba: valida campaña y emails antes de llamar a Mailchimp", async () => {
  const nada = async () => { throw new Error("no debe llamar"); };
  for (const [campana, emails] of [["../x", ["a@x.com"]], ["abc123def", []], ["abc123def", ["no-email"]], ["abc123def", ["a@x.com", "b@x.com", "c@x.com", "d@x.com", "e@x.com", "f@x.com"]]]) {
    assert.equal((await enviarPrueba({ clave: CLAVE_OK, campana, emails, fetchFn: nada })).ok, false);
  }
  const ts = fs.readFileSync(new URL("../supabase/functions/activacion-email/index.ts", import.meta.url), "utf8");
  assert.match(ts, /accion === "enviar_prueba"[\s\S]*P\.enviarPrueba/);
});

// ---------- Etapa 2: envío real ----------
import { segmentoDeCliente, crearCampanaDeCliente, datosDeCampana, enviarCampana } from "../supabase/functions/activacion-email/logica.mjs";
const HTML_OK = "<p>Hola</p>*|UNSUB|* *|LIST:ADDRESS|*";
const mailchimpFalso = (extra = {}) => {
  const llamadas = [];
  const fetchFn = async (url, o = {}) => {
    const ruta = url.replace(/^https:\/\/[a-z0-9]+\.api\.mailchimp\.com\/3\.0/, "");
    llamadas.push([o.method ?? "GET", ruta, o.body ? JSON.parse(o.body) : null]);
    const r = (d, status = 200) => ({ ok: status < 400, status, json: async () => d });
    if (extra[ruta]) return extra[ruta](o);
    if (ruta.includes("/segments")) return r({ segments: [{ id: 11, name: "barrio:boedo", member_count: 3 }, { id: 22, name: "cliente:cortado-en-jarrito", member_count: 40 }] });
    if (ruta.includes("/send-checklist")) return r({ is_ready: true, items: [] });
    if (ruta.includes("/content")) return r({});
    if (ruta === "/campaigns") return r({ id: "camp123", web_id: 7 });
    if (ruta.startsWith("/campaigns/camp123?")) return r({ status: "save", settings: { subject_line: "Hola" }, recipients: { list_id: "5e9693b5d5", segment_opts: { saved_segment_id: 22 }, recipient_count: 38 } });
    if (ruta.endsWith("/actions/send")) return r({}, 204);
    return r({ campaign_defaults: { from_name: "Taquion", from_email: "hola@taquion.com.ar" } });
  };
  return { llamadas, fetchFn };
};
test("envío real: encuentra el segmento del cliente por su etiqueta y avisa si no hay contactos", async () => {
  const { fetchFn } = mailchimpFalso();
  const s = await segmentoDeCliente({ clave: CLAVE_OK, audiencia: "5e9693b5d5", clienteSlug: "Cortado en Jarrito", fetchFn });
  assert.deepEqual([s.ok, s.id, s.etiqueta, s.miembros], [true, 22, "cliente:cortado-en-jarrito", 40]);
  const n = await segmentoDeCliente({ clave: CLAVE_OK, audiencia: "5e9693b5d5", clienteSlug: "otro-cliente", fetchFn });
  assert.equal(n.ok, false); assert.match(n.error, /Subí primero/);
  assert.equal((await segmentoDeCliente({ clave: CLAVE_OK, audiencia: "../x", clienteSlug: "a", fetchFn })).ok, false);
});
test("envío real: la campaña queda en borrador dirigida a TODO el segmento del cliente y dice a cuántas personas iría", async () => {
  const { llamadas, fetchFn } = mailchimpFalso();
  const r = await crearCampanaDeCliente({ clave: CLAVE_OK, audiencia: "5e9693b5d5", clienteSlug: "cortado-en-jarrito", asunto: "Hola", html: HTML_OK, fetchFn });
  assert.equal(r.ok, true); assert.equal(r.campana, "camp123"); assert.equal(r.destinatarios, 38); assert.equal(r.segmento, "cliente:cortado-en-jarrito"); assert.equal(r.listo, true);
  const camp = llamadas.find((l) => l[0] === "POST" && l[1] === "/campaigns");
  assert.equal(camp[2].recipients.segment_opts.saved_segment_id, 22);
  assert.ok(!llamadas.some((l) => /actions\/(send|schedule)/.test(l[1])), "preparar no envía");
});
test("envío real: rechaza asunto vacío o HTML sin baja/dirección antes de llamar a Mailchimp", async () => {
  const nada = async () => { throw new Error("no debe llamar"); };
  assert.equal((await crearCampanaDeCliente({ clave: CLAVE_OK, audiencia: "5e9693b5d5", clienteSlug: "a", asunto: " ", html: HTML_OK, fetchFn: nada })).ok, false);
  assert.equal((await crearCampanaDeCliente({ clave: CLAVE_OK, audiencia: "5e9693b5d5", clienteSlug: "a", asunto: "x", html: "<p>sin baja</p>", fetchFn: nada })).ok, false);
});
test("envío real: lee el estado de la campaña y manda con una sola llamada, sin programar", async () => {
  const { llamadas, fetchFn } = mailchimpFalso();
  const d = await datosDeCampana({ clave: CLAVE_OK, campana: "camp123", fetchFn });
  assert.deepEqual([d.estado, d.destinatarios, d.segmentoId, d.audiencia, d.asunto], ["save", 38, 22, "5e9693b5d5", "Hola"]);
  assert.deepEqual(await enviarCampana({ clave: CLAVE_OK, campana: "camp123", fetchFn }), { ok: true });
  assert.equal(llamadas.filter((l) => l[1].endsWith("/actions/send")).length, 1);
  assert.equal((await enviarCampana({ clave: CLAVE_OK, campana: "../x", fetchFn: async () => { throw new Error("no"); } })).ok, false);
  const { fetchFn: malo } = mailchimpFalso({ "/campaigns/camp123/actions/send": async () => ({ ok: false, status: 400, json: async () => ({ detail: "límite del plan" }) }) });
  assert.equal((await enviarCampana({ clave: CLAVE_OK, campana: "camp123", fetchFn: malo })).ok, false);
});
test("envío real: la llamada para enviar existe en un solo lugar y nunca se programa nada", () => {
  const dir = new URL("../supabase/functions/activacion-email/", import.meta.url);
  const quitar = (s) => s.replace(/\/\/.*$/gm, "");
  const archivos = fs.readdirSync(dir).filter((f) => /\.(mjs|ts)$/.test(f));
  const conSend = archivos.filter((f) => /actions\/send/.test(quitar(fs.readFileSync(new URL(f, dir), "utf8"))));
  assert.deepEqual(conSend, ["proveedor-mailchimp-envio.mjs"]);
  assert.equal((quitar(fs.readFileSync(new URL("proveedor-mailchimp-envio.mjs", dir), "utf8")).match(/actions\/send/g) || []).length, 1);
  for (const f of archivos) assert.ok(!/actions\/schedule|schedule/i.test(quitar(fs.readFileSync(new URL(f, dir), "utf8"))), f + " no programa envíos");
});
test("envío real: index.ts pide todas las condiciones, en orden, antes de enviar", () => {
  const ts = fs.readFileSync(new URL("../supabase/functions/activacion-email/index.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const bloque = ts.slice(ts.indexOf('// enviar_campana'), ts.indexOf('if (c.accion === "estado")'));
  const orden = ["!usuario", "habilitado(c.cliente!)", 'dc.estado !== "save"', "dc.segmentoId !== seg.id", "confirmar !== dc.destinatarios", '.eq("tipo", "prueba")', "P.enviarCampana", '"envio"'];
  let desde = -1;
  for (const marca of orden) { const i = ts.indexOf(marca, desde + 1); assert.ok(i > desde, `falta o está fuera de orden: ${marca}`); desde = i; }
  assert.ok(bloque.includes("P.enviarCampana"), "enviar_campana es el único que envía");
  assert.equal((ts.match(/P\.enviarCampana/g) || []).length, 1);
  // La clave de servicio (sin usuario) no puede enviar: el email sale de la sesión.
  assert.match(ts, /const usuario: string \| null = acceso\.acceso\?\.email \?\? null/);
  // Subir contactos reales también exige el interruptor, y la prueba lo registra.
  assert.match(ts, /habilitado\(c\.cliente!\)\)\) return json\(\{ error: "El envío real no está habilitado para este cliente: no se suben/);
  assert.match(ts, /registrar\(c\.cliente!, "prueba"/);
});
