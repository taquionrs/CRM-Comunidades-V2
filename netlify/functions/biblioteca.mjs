// Biblioteca del CRM en Netlify: misma regla que api/biblioteca.mjs (Vercel), que es la que decide quién ve qué.
// Acá solo se traduce el pedido de Netlify (Request/Response) al formato que ya usa ese manejador, para no tener dos lógicas.
// Se publica en /api/biblioteca (ver `config.path` abajo y netlify.toml), igual que en Vercel: el panel no cambia.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearManejador } from '../../api/biblioteca.mjs';

// Dónde quedan los PDF en el servidor de Netlify (se copian con `included_files` de netlify.toml): se prueba cada lugar posible.
export function carpetaDeLaBiblioteca({ env = process.env, existe = fs.existsSync, aqui = fileURLToPath(import.meta.url) } = {}){
  const candidatas = [
    env.BIBLIOTECA_RAIZ,
    env.LAMBDA_TASK_ROOT && path.join(env.LAMBDA_TASK_ROOT, 'biblioteca'),
    path.join(process.cwd(), 'biblioteca'),
    path.resolve(path.dirname(aqui), '..', '..', 'biblioteca'),
  ].filter(Boolean);
  return candidatas.find((c) => existe(c)) || candidatas[candidatas.length - 1];
}

// Convierte un Request de Netlify en lo que espera el manejador y arma el Response con lo que éste responde.
export async function responderConManejador(manejador, request){
  const headers = {};
  request.headers.forEach((v, k) => { headers[k] = v; });
  const res = { statusCode: 200, cabeceras: {}, cuerpo: undefined, setHeader(k, v){ this.cabeceras[k] = v; }, end(c){ this.cuerpo = c; } };
  const u = new URL(request.url);
  await manejador({ method: request.method, url: u.pathname + u.search, headers }, res);
  return new Response(res.cuerpo === undefined ? null : res.cuerpo, { status: res.statusCode, headers: res.cabeceras });
}

export default async (request) => {
  const manejador = crearManejador({ env: process.env, raiz: carpetaDeLaBiblioteca() });
  return responderConManejador(manejador, request);
};

export const config = { path: '/api/biblioteca' };
