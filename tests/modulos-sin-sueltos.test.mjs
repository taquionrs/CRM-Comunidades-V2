// Red de seguridad de la modularización: un módulo de public/app/{datos,pestanas,nucleo,util} no puede usar un nombre que SOLO exista en
// main.js (función, constante o variable de nivel superior) sin definirlo o importarlo. Si pasa, el navegador falla recién al abrir esa
// pantalla (ocurrió con LIMITE_RECHAZADOS_FORM, PR #121). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { modulos } from "./helpers/fuente.mjs";

// Se quitan comentarios y textos entre comillas simples; el contenido de las plantillas (`...`) se conserva entero (anidar plantillas rompe cualquier recorte): puede dar falsos positivos, nunca falsos negativos.
const sinTextos = (t) => t.replace(/'(?:[^'\\\n]|\\.)*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "");
const palabras = (t) => new Set([...sinTextos(t).matchAll(/(?<![.\w$-])([A-Za-z_$][\w$]*)(?![\w$-])/g)].map((r) => r[1]));

// Nombres de nivel superior de main.js: funciones, y const/let (incluidas las listas "const A = 1, B = 2;").
const main = modulos.find((m) => m.ruta.endsWith("app/main.js")).texto;
const deMain = new Set();
for (const linea of main.split("\n")) {
  let m = linea.match(/^(?:async )?function ([A-Za-z_$][\w$]*)/); if (m) deMain.add(m[1]);
  m = linea.match(/^(?:const|let) (.*)$/);
  if (m) {
    const cabeza = m[1].startsWith("{") || m[1].startsWith("[") ? "" : m[1];
    const first = cabeza.match(/^([A-Za-z_$][\w$]*)/); if (first) deMain.add(first[1]);
    for (const x of cabeza.matchAll(/,\s*([A-Za-z_$][\w$]*)\s*=/g)) deMain.add(x[1]);
  }
}
const importadoPorMain = new Set([...main.matchAll(/^import \{([^}]*)\}/gm)].flatMap((m) => m[1].split(",").map((x) => x.trim())));
for (const n of importadoPorMain) deMain.delete(n);

test("el chequeo conoce los nombres de nivel superior de main.js (para que no pase en falso)", () => {
  assert.ok(deMain.size > 100, `solo ${deMain.size} nombres`);
  for (const n of ["renderAll", "state"].filter((x) => x !== "state")) assert.ok(deMain.has(n), n);
  assert.ok(deMain.has("kpisDesdeComunidades") && deMain.has("renderOverview"));
});

for (const m of modulos.filter((x) => !x.ruta.endsWith("main.js") && !x.ruta.endsWith("package.json"))) {
  test(`${m.ruta}: no usa nombres que solo existen en main.js`, () => {
    const propios = new Set([
      ...[...m.texto.matchAll(/(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)].map((r) => r[1]),
      ...[...m.texto.matchAll(/,\s*([A-Za-z_$][\w$]*)\s*=/g)].map((r) => r[1]),
      ...[...m.texto.matchAll(/import \{([^}]*)\}/g)].flatMap((r) => r[1].split(",").map((x) => x.trim())),
      ...[...m.texto.matchAll(/(?:\(|,)\s*([A-Za-z_$][\w$]*)\s*(?==>|[,)=])/g)].map((r) => r[1]),   // parámetros
    ]);
    const sueltos = [...palabras(m.texto)].filter((n) => deMain.has(n) && !propios.has(n));
    assert.deepEqual(sueltos, []);
  });
}

// El otro sentido: un nombre que EXPORTA otro módulo y se usa sin importarlo (incluido main.js).
const exportados = new Map();
for (const m of modulos) for (const r of m.texto.matchAll(/^export (?:async function|function|const|let) ([A-Za-z_$][\w$]*)/gm)) exportados.set(r[1], m.ruta);
for (const m of modulos.filter((x) => !x.ruta.endsWith("package.json"))) {
  test(`${m.ruta}: importa todo lo que usa de los otros módulos`, () => {
    const importados = new Set([...m.texto.matchAll(/import \{([^}]*)\}/g)].flatMap((r) => r[1].split(",").map((x) => x.trim().split(/\s+as\s+/).pop())));
    const propios = new Set([...m.texto.matchAll(/(?:function|const|let|var)\s+([A-Za-z_$][\w$]*)/g)].map((r) => r[1]).concat([...m.texto.matchAll(/,\s*([A-Za-z_$][\w$]*)\s*=/g)].map((r) => r[1])));
    const params = new Set([...m.texto.matchAll(/(?:\(|,)\s*([A-Za-z_$][\w$]*)\s*(?==>|[,)=])/g)].map((r) => r[1]));
    const faltan = [...palabras(m.texto)].filter((n) => exportados.has(n) && exportados.get(n) !== m.ruta && !importados.has(n) && !propios.has(n) && !params.has(n));
    assert.deepEqual(faltan, []);
  });
}

test("main.js pasa `recargar` a cada wire… que lo necesita (si falta, el botón falla recién al tocarlo)", () => {
  for (const f of ["wireFiltrosDatos", "wireBaseLimpia", "wireCrudo", "wireRepetidos", "wireFormularios", "wireEncuentros", "wireUsuarios", "wireFiltrosPeriodo", "wireAcciones"]) {
    const usos = [...main.matchAll(new RegExp("\\b" + f + "\\(([^;]*)\\);", "g"))].map((m) => m[1]);
    assert.ok(usos.length > 0, f + " no se usa en main.js");
    for (const u of usos) assert.match(u, /renderAll\((?:o)?\)|recargar/, f + "(" + u + ") sin la función para volver a dibujar");
  }
});

// El tercer sentido (PR #126, crudoTimer): un nombre que un módulo define PERO NO EXPORTA no se puede usar desde otro archivo sin definirlo.
const privados = new Map();
for (const m of modulos.filter((x) => !x.ruta.endsWith("package.json") && !x.ruta.endsWith("app/main.js"))) {
  for (const linea of m.texto.split("\n")) {
    const r = linea.match(/^(?:async )?(?:function|const|let) ([A-Za-z_$][\w$]*)/);
    if (r && !linea.startsWith("export ")) privados.set(m.ruta + "::" + r[1], r[1]);
  }
}
for (const m of modulos.filter((x) => !x.ruta.endsWith("package.json"))) {
  test(`${m.ruta}: no usa nombres privados de otro módulo`, () => {
    const propios = new Set([...m.texto.matchAll(/(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)].map((r) => r[1])
      .concat([...m.texto.matchAll(/,\s*([A-Za-z_$][\w$]*)\s*=/g)].map((r) => r[1]))
      .concat([...m.texto.matchAll(/import \{([^}]*)\}/g)].flatMap((r) => r[1].split(",").map((x) => x.trim().split(/\s+as\s+/).pop())))
      .concat([...m.texto.matchAll(/(?:\(|,)\s*([A-Za-z_$][\w$]*)\s*(?==>|[,)=])/g)].map((r) => r[1])));
    const usadas = palabras(m.texto);
    const mal = [...privados].filter(([k, n]) => !k.startsWith(m.ruta + "::") && usadas.has(n) && !propios.has(n)).map(([k]) => k);
    assert.deepEqual(mal, []);
  });
}

test("main.js ya no usa crudoTimer (vive dentro de pestanas/crudo.js)", () => {
  assert.ok(!/\bcrudoTimer\b/.test(main));
  assert.match(main, /detenerRefrescoCrudo\(\)/);
});

// Cada nombre que un archivo importa de otro módulo tiene que estar EXPORTADO por ese módulo (si no, el navegador no carga el archivo: SyntaxError).
for (const m of modulos.filter((x) => !x.ruta.endsWith("package.json") && !x.ruta.includes("vendor/"))) {
  test(`${m.ruta}: todo lo que importa existe en el módulo de origen`, () => {
    const dir = m.ruta.split("/").slice(0, -1);
    for (const r of m.texto.matchAll(/^import \{([^}]*)\} from '(\.[^']+)'/gm)) {
      const partes = [...dir]; for (const p of r[2].split("/")) { if (p === "..") partes.pop(); else if (p !== ".") partes.push(p); }
      const destino = modulos.find((x) => x.ruta === partes.join("/"));
      if (!destino) continue;   // por ejemplo vendor/
      const exp = new Set([...destino.texto.matchAll(/^export (?:async function|function|const|let|class) ([A-Za-z_$][\w$]*)/gm)].map((x) => x[1])
        .concat([...destino.texto.matchAll(/^export \{([^}]*)\}/gm)].flatMap((x) => x[1].split(",").map((y) => y.trim().split(/\s+as\s+/).pop()))));
      const faltan = r[1].split(",").map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean).filter((n) => !exp.has(n));
      assert.deepEqual(faltan, [], `${m.ruta} importa de ${r[2]} algo que no exporta`);
    }
  });
}
