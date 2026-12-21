// Biblioteca del CRM: 1 ficha por archivo y 1 archivo por ficha, la lista bien armada, la ruta con login y el menú. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CATEGORIAS, DOCUMENTOS, documentoPorId, revisarDocumentos, seriesDe } from "../public/app/nucleo/biblioteca.js";
import { crearManejador } from "../api/biblioteca.mjs";
import { tabValida, tituloDeTab, TAB_SUB } from "../public/app/nucleo/tabs.js";
import { areaDe } from "../public/app/nucleo/areas.js";

const RAIZ = new URL("../biblioteca/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const archivosDe = (dir, base = "") => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? archivosDe(path.join(dir, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]);

test("una ficha por cada archivo de la carpeta biblioteca/ y un archivo por cada ficha", () => {
  const enCarpeta = archivosDe(RAIZ).sort(), enFichas = DOCUMENTOS.map((d) => d.archivo).sort();
  assert.deepEqual(enCarpeta.filter((f) => !enFichas.includes(f)), [], "archivos sin ficha: sumá la ficha en public/app/nucleo/biblioteca.js");
  assert.deepEqual(enFichas.filter((f) => !enCarpeta.includes(f)), [], "fichas sin archivo: copiá el PDF en biblioteca/");
});
test("la lista está bien armada: ids únicos, una versión vigente por serie, categorías y fechas válidas", () => {
  assert.deepEqual(revisarDocumentos(), []);
  assert.ok(revisarDocumentos([...DOCUMENTOS, DOCUMENTOS[0]]).length > 0, "detecta un id repetido");
  assert.ok(revisarDocumentos(DOCUMENTOS.map((d) => ({ ...d, vigente: false }))).length > 0, "detecta series sin vigente");
});
test("todos los archivos son PDF de verdad y no están en public/", () => {
  for (const d of DOCUMENTOS) assert.equal(fs.readFileSync(path.join(RAIZ, d.archivo)).subarray(0, 4).toString(), "%PDF", d.archivo);
  assert.ok(!fs.existsSync(new URL("../public/biblioteca", import.meta.url)));
});
test("series: la vigente primero, las anteriores aparte; ninguna categoría vacía; búsqueda por id", () => {
  const s = seriesDe("proyectos").find((x) => x.vigente.serie === "propuesta-comunidades-nivel-2");
  assert.equal(s.vigente.version, "V2"); assert.equal(s.anteriores.length, 1);
  for (const c of CATEGORIAS) assert.ok(seriesDe(c.key).length > 0, `categoría vacía: ${c.key}`);
  assert.equal(documentoPorId("../etc/passwd"), undefined);
});
test("Biblioteca está siempre disponible, como Configuración", () => {
  assert.equal(tabValida("biblioteca", []), "biblioteca");
  assert.equal(tituloDeTab("biblioteca", []), "Biblioteca");
  assert.ok(TAB_SUB.biblioteca.length > 10);
  assert.equal(areaDe("biblioteca").key, "datos");
});
test("el menú fijo muestra Biblioteca debajo de Configuración", () => {
  const main = fs.readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  const i = main.indexOf('data-t="configuracion"'), j = main.indexOf('data-t="biblioteca"');
  assert.ok(i > 0 && j > i, "Biblioteca va después de Configuración");
});

// La ruta con login (api/biblioteca.mjs), sin red ni disco.
function pedir(manejador, { id = "guia-rapida-del-crm", auth = "Bearer abc", metodo = "GET" } = {}) {
  const res = { cabeceras: {}, setHeader(k, v) { this.cabeceras[k] = v; }, end(c) { this.cuerpo = c; } };
  return manejador({ method: metodo, url: `/api/biblioteca?id=${id}`, headers: auth ? { authorization: auth } : {} }, res).then(() => res);
}
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon" };
const rpc = (estado, datos) => async () => ({ status: estado, ok: estado < 300, json: async () => datos });
const PDF = Buffer.from("%PDF-1.4 prueba");
const leer = async () => PDF;

test("ruta: sin sesión → 401; sesión vencida → 401; sin alta en el CRM → 403", async () => {
  assert.equal((await pedir(crearManejador({ env, llamar: rpc(200, []), leer }), { auth: "" })).statusCode, 401);
  assert.equal((await pedir(crearManejador({ env, llamar: rpc(401, {}), leer }))).statusCode, 401);
  assert.equal((await pedir(crearManejador({ env, llamar: rpc(200, []), leer }))).statusCode, 403);
});
test("ruta: con acceso devuelve el PDF, solo ids de la lista, y pregunta a la base con el token de la persona", async () => {
  let pedido;
  const llamar = async (url, o) => { pedido = { url, o }; return { status: 200, ok: true, json: async () => [{ email: "a@taquion.com.ar", rol: "general", admin: false }] }; };
  const m = crearManejador({ env, llamar, leer });
  const ok = await pedir(m);
  assert.equal(ok.statusCode, 200); assert.equal(ok.cabeceras["Content-Type"], "application/pdf"); assert.deepEqual(ok.cuerpo, PDF);
  assert.match(ok.cabeceras["Cache-Control"], /no-store/);
  assert.equal(pedido.url, "https://x.supabase.co/rest/v1/rpc/mi_acceso");
  assert.equal(pedido.o.headers.Authorization, "Bearer abc"); assert.equal(pedido.o.headers["Content-Profile"], "crm_comunidades_v2");
  assert.equal((await pedir(m, { id: "../package" })).statusCode, 404);
  assert.equal((await pedir(m, { id: "no-existe" })).statusCode, 404);
  assert.equal((await pedir(m, { metodo: "POST" })).statusCode, 405);
});
test("ruta: no filtra el archivo si la base falla o falta la configuración", async () => {
  assert.equal((await pedir(crearManejador({ env, llamar: async () => { throw new Error("red"); }, leer }))).statusCode, 502);
  assert.equal((await pedir(crearManejador({ env: {}, llamar: rpc(200, []), leer }))).statusCode, 500);
});
test("vercel.json incluye la carpeta biblioteca/ en la función", () => {
  const v = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(v.functions["api/biblioteca.mjs"].includeFiles, "biblioteca/**");
  assert.equal(v.outputDirectory, "public");
});

// Netlify (por si se muda): misma ruta, misma lógica; el panel sigue pidiendo /api/biblioteca.
import { carpetaDeLaBiblioteca, responderConManejador } from "../netlify/functions/biblioteca.mjs";
test("netlify.toml publica public/ con el mismo build y copia biblioteca/ a la función", () => {
  const t = fs.readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
  assert.match(t, /command = "npm run build"/); assert.match(t, /publish = "public"/);
  assert.match(t, /functions = "netlify\/functions"/); assert.match(t, /included_files = \["biblioteca\/\*\*"\]/);
});
test("netlify: la función responde en /api/biblioteca y usa el mismo manejador que Vercel", async () => {
  const f = await import("../netlify/functions/biblioteca.mjs");
  assert.equal(f.config.path, "/api/biblioteca");
  const llamar = async () => ({ status: 200, ok: true, json: async () => [{ email: "a@taquion.com.ar", rol: "general", admin: false }] });
  const m = crearManejador({ env, llamar, leer });
  const pedido = (extra = {}) => new Request("https://crm.example/api/biblioteca?id=guia-rapida-del-crm", { headers: { authorization: "Bearer abc" }, ...extra });
  const ok = await responderConManejador(m, pedido());
  assert.equal(ok.status, 200); assert.equal(ok.headers.get("content-type"), "application/pdf");
  assert.deepEqual(Buffer.from(await ok.arrayBuffer()), PDF);
  assert.equal((await responderConManejador(m, new Request("https://crm.example/api/biblioteca?id=guia-rapida-del-crm"))).status, 401);
  assert.equal((await responderConManejador(m, pedido({ method: "POST" }))).status, 405);
  const head = await responderConManejador(m, pedido({ method: "HEAD" }));
  assert.equal(head.status, 200); assert.equal((await head.arrayBuffer()).byteLength, 0);
});
test("netlify: encuentra la carpeta biblioteca/ en el primer lugar donde existe", () => {
  const existe = (c) => c.replace(/\\/g, "/") === "/var/task/biblioteca";
  assert.equal(carpetaDeLaBiblioteca({ env: { LAMBDA_TASK_ROOT: "/var/task" }, existe, aqui: "/x/netlify/functions/biblioteca.mjs" }).replace(/\\/g, "/"), "/var/task/biblioteca");
  assert.equal(carpetaDeLaBiblioteca({ env: { BIBLIOTECA_RAIZ: "/otra" }, existe: (c) => c.replace(/\\/g, "/") === "/otra" }), "/otra");
});
