// Fuente del CRM para las pruebas: index.html + todos los módulos de public/app (sin retornos de carro).
// Las pruebas recortan bloques con marcas (/* X:INICIO */ … /* X:FIN */) sin importar en qué archivo vivan.
// Cuando se separen módulos de verdad, cada prueba podrá importarlos directo; este archivo hace de puente.
import fs from "node:fs";

const sinCR = (t) => t.split(String.fromCharCode(13)).join("");
const raiz = new URL("../../public/", import.meta.url);

function listarJs(dir) {
  const res = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const ruta = new URL(e.name + (e.isDirectory() ? "/" : ""), dir);
    if (e.isDirectory()) res.push(...listarJs(ruta));
    else if (e.name.endsWith(".js")) res.push(ruta);
  }
  return res.sort((a, b) => a.href.localeCompare(b.href));
}

export const indexHtml = sinCR(fs.readFileSync(new URL("index.html", raiz), "utf8"));
export const modulos = listarJs(new URL("app/", raiz)).map((u) => ({ ruta: u.pathname.split("/public/")[1], texto: sinCR(fs.readFileSync(u, "utf8")) }));
// Los `export` se quitan: así un bloque recortado se puede evaluar con new Function sin ser módulo.
const sinExport = (t) => t.replace(/^export (async function|function|const|let) /gm, "$1 ");
export const html = [indexHtml, ...modulos.map((m) => sinExport(m.texto))].join("\n");
