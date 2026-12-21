// Sirve los documentos de la Biblioteca del CRM (carpeta biblioteca/, que NO está en public/ y por eso no se publica en el sitio).
// Exige la sesión del CRM: la misma que usa el panel. Se pregunta a la base con el token de la persona (mi_acceso, db/030): si no
// tiene alta, o la sesión venció (24 h) o se cortó con «Salir», no devuelve nada. Ver docs/how-to/agregar-un-documento-a-la-biblioteca.md.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { documentoPorId } from '../public/app/nucleo/biblioteca.js';

const RAIZ_POR_DEFECTO = path.resolve(process.cwd(), 'biblioteca');

function responder(res, estado, cuerpo, tipo = 'application/json; charset=utf-8', extra = {}){
  res.statusCode = estado;
  res.setHeader('Content-Type', tipo);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  res.end(cuerpo);
}
const error = (res, estado, mensaje) => responder(res, estado, JSON.stringify({ error: mensaje }));

// Dependencias inyectables: así se prueba sin red ni disco.
// raiz: carpeta de los PDF. Vercel usa la de por defecto; la función de Netlify (netlify/functions/biblioteca.mjs) pasa la suya.
export function crearManejador({ env = process.env, llamar = fetch, leer = (ruta) => readFile(ruta), raiz = RAIZ_POR_DEFECTO } = {}){
  const RAIZ = path.resolve(raiz);
  return async function manejador(req, res){
    if (req.method !== 'GET' && req.method !== 'HEAD') return error(res, 405, 'Método no permitido');
    const url = new URL(req.url || '/', 'http://localhost');
    const id = url.searchParams.get('id') || '';
    const auth = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
    const token = /^Bearer\s+(\S+)$/i.exec(auth);
    if (!token) return error(res, 401, 'Falta la sesión');
    const base = (env.SUPABASE_URL || '').replace(/\/+$/, ''), anon = env.SUPABASE_ANON_KEY || '';
    if (!base || !anon) return error(res, 500, 'El CRM no está configurado');

    let acceso;
    try {
      const r = await llamar(`${base}/rest/v1/rpc/mi_acceso`, {
        method: 'POST',
        headers: { apikey: anon, Authorization: `Bearer ${token[1]}`, 'Content-Type': 'application/json', 'Content-Profile': 'crm_comunidades_v2', 'Accept-Profile': 'crm_comunidades_v2' },
        body: '{}',
      });
      if (r.status === 401) return error(res, 401, 'La sesión venció');
      if (!r.ok) return error(res, 502, 'No se pudo verificar la sesión');
      const datos = await r.json();
      acceso = Array.isArray(datos) ? datos[0] : datos;
    } catch (_) {
      return error(res, 502, 'No se pudo verificar la sesión');
    }
    if (!acceso || !acceso.email) return error(res, 403, 'Tu usuario no tiene acceso al CRM');

    const doc = documentoPorId(id);
    if (!doc) return error(res, 404, 'Ese documento no existe');
    const ruta = path.resolve(RAIZ, doc.archivo);
    if (!ruta.startsWith(RAIZ + path.sep)) return error(res, 404, 'Ese documento no existe');
    let bytes;
    try { bytes = await leer(ruta); } catch (_) { return error(res, 404, 'El archivo no está disponible'); }
    const nombre = path.basename(doc.archivo).replace(/[^A-Za-z0-9._-]/g, '_');
    return responder(res, 200, req.method === 'HEAD' ? undefined : bytes, 'application/pdf', { 'Content-Disposition': `inline; filename="${nombre}"`, 'Content-Length': String(bytes.length) });
  };
}

export default crearManejador();
