// Armador de emails de Activación (Email): el diseño de cada cliente (tema) y los bloques simples con los que se arma el correo.
// Funciones puras, sin DOM: se prueban con Node (tests/email-armador.test.mjs). El mismo HTML sirve para la vista previa y para el borrador de Mailchimp.
// Reglas de los emails: tablas y estilos en línea (Gmail y Outlook ignoran casi todo lo demás), imágenes PNG/JPG en https (nunca SVG),
// tipografías del sistema con respaldo (las web fonts de las landings no se ven en la mayoría de los clientes de correo).

export const ANCHO_EMAIL = 600;
export const MAX_BLOQUES = 30;

// Tipografías disponibles: cada una trae una pila segura para titulares y otra para el cuerpo.
export const FUENTES = {
  impacto: { nombre: 'Titulares grandes (Impact) + Georgia', titulo: "Impact, 'Arial Black', Arial, sans-serif", texto: "Georgia, 'Times New Roman', serif", mayusculas: true },
  clasica: { nombre: 'Georgia', titulo: "Georgia, 'Times New Roman', serif", texto: "Georgia, 'Times New Roman', serif", mayusculas: false },
  moderna: { nombre: 'Arial', titulo: 'Arial, Helvetica, sans-serif', texto: 'Arial, Helvetica, sans-serif', mayusculas: false },
};

export const TEMA_BASE = {
  nombre: '', fondo: '#f4f4f4', hoja: '#ffffff', texto: '#222222', acento: '#1a73e8', acento2: '#174ea6', botonTexto: '#ffffff',
  fuente: 'moderna', logo: '', logoAncho: 200,
};

const COLORES = ['fondo', 'hoja', 'texto', 'acento', 'acento2', 'botonTexto'];
const esColor = (c) => /^#[0-9a-fA-F]{6}$/.test(String(c ?? ''));
/** Solo https (sin espacios ni comillas): evita enlaces de otro tipo, como javascript:. */
export const urlSegura = (u) => /^https:\/\/[^\s"'<>]+$/i.test(String(u ?? '').trim()) ? String(u).trim() : null;

export function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** El tema completo y válido: lo que falta o viene mal se completa con TEMA_BASE (nunca se rompe el armado por un dato malo). */
export function normalizarTema(t) {
  const o = t && typeof t === 'object' ? t : {};
  const r = { ...TEMA_BASE };
  for (const k of COLORES) if (esColor(o[k])) r[k] = String(o[k]).toLowerCase();
  r.nombre = String(o.nombre ?? '').slice(0, 80);
  r.fuente = FUENTES[o.fuente] ? o.fuente : TEMA_BASE.fuente;
  r.logo = urlSegura(o.logo) && /\.(png|jpe?g|gif)(\?[^\s]*)?$/i.test(String(o.logo)) ? String(o.logo).trim() : '';
  const w = Math.round(Number(o.logoAncho));
  r.logoAncho = Number.isFinite(w) ? Math.min(400, Math.max(60, w)) : TEMA_BASE.logoAncho;
  return r;
}

export const TIPOS_BLOQUE = {
  encabezado: { nombre: 'Logo / encabezado', campos: [] },
  titulo: { nombre: 'Título', campos: ['texto'] },
  texto: { nombre: 'Texto', campos: ['texto'] },
  imagen: { nombre: 'Imagen', campos: ['url', 'alt', 'enlace'] },
  boton: { nombre: 'Botón', campos: ['texto', 'url'] },
  separador: { nombre: 'Separador', campos: [] },
  pie: { nombre: 'Nota al pie', campos: ['texto'] },
};

export const bloqueNuevo = (tipo) => ({
  encabezado: { tipo }, separador: { tipo },
  titulo: { tipo, texto: 'Título del email' },
  texto: { tipo, texto: 'Escribí acá el texto. Separá los párrafos con una línea en blanco.' },
  imagen: { tipo, url: '', alt: '', enlace: '' },
  boton: { tipo, texto: 'Ver más', url: '' },
  pie: { tipo, texto: '' },
}[tipo] || null);

export const bloquesIniciales = () => ['encabezado', 'titulo', 'texto', 'boton'].map(bloqueNuevo);

/** Deja solo bloques conocidos, con sus campos como texto y un máximo de bloques. */
export function limpiarBloques(bloques) {
  const lista = Array.isArray(bloques) ? bloques : [];
  return lista.filter((b) => b && TIPOS_BLOQUE[b.tipo]).slice(0, MAX_BLOQUES).map((b) => {
    const r = { tipo: b.tipo };
    for (const c of TIPOS_BLOQUE[b.tipo].campos) r[c] = String(b[c] ?? '').slice(0, c === 'texto' ? 5000 : 500);
    return r;
  });
}

/** Problemas a resolver antes de crear el borrador (lista de textos; vacía = listo). */
export function revisarBloques(bloques) {
  const l = limpiarBloques(bloques);
  const p = [];
  if (!l.length) p.push('El email no tiene bloques.');
  l.forEach((b, i) => {
    const n = `Bloque ${i + 1} (${TIPOS_BLOQUE[b.tipo].nombre})`;
    if (b.tipo === 'imagen' && !urlSegura(b.url)) p.push(`${n}: falta la dirección de la imagen (https).`);
    if (b.tipo === 'imagen' && b.url && /\.svg(\?|$)/i.test(b.url)) p.push(`${n}: las imágenes SVG no se ven en Gmail ni Outlook; usá PNG o JPG.`);
    if (b.tipo === 'imagen' && b.enlace && !urlSegura(b.enlace)) p.push(`${n}: el enlace tiene que empezar con https://.`);
    if (b.tipo === 'boton' && !b.texto.trim()) p.push(`${n}: falta el texto del botón.`);
    if (b.tipo === 'boton' && !urlSegura(b.url)) p.push(`${n}: falta el enlace del botón (https://).`);
    if ((b.tipo === 'titulo' || b.tipo === 'texto') && !b.texto.trim()) p.push(`${n}: está vacío.`);
  });
  return p;
}

const parrafos = (texto, estilo) => String(texto ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
  .map((p) => `<p style="${estilo}">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

function htmlBloque(b, t, f) {
  const celda = (contenido, extra = '') => `<tr><td style="padding:0 32px 16px 32px;${extra}">${contenido}</td></tr>`;
  switch (b.tipo) {
    case 'encabezado': {
      const interior = t.logo
        ? `<img src="${esc(t.logo)}" width="${t.logoAncho}" alt="${esc(t.nombre || 'Logo')}" style="display:block;border:0;outline:none;text-decoration:none;width:${t.logoAncho}px;max-width:100%;height:auto;margin:0 auto">`
        : `<div style="font-family:${f.titulo};font-size:26px;color:${t.acento};text-align:center">${esc(t.nombre || '')}</div>`;
      return `<tr><td align="center" style="padding:28px 32px 20px 32px">${interior}</td></tr>`;
    }
    case 'titulo':
      return celda(`<h1 style="margin:0;font-family:${f.titulo};font-size:30px;line-height:1.15;font-weight:${f.mayusculas ? '400' : '700'};color:${t.acento};${f.mayusculas ? 'text-transform:uppercase;' : ''}">${esc(b.texto)}</h1>`, 'padding-top:8px;');
    case 'texto':
      return celda(parrafos(b.texto, `margin:0 0 14px 0;font-family:${f.texto};font-size:17px;line-height:1.55;color:${t.texto}`));
    case 'imagen': {
      const img = `<img src="${esc(urlSegura(b.url) || '')}" alt="${esc(b.alt)}" width="536" style="display:block;border:0;outline:none;text-decoration:none;width:100%;max-width:536px;height:auto">`;
      const enlace = urlSegura(b.enlace);
      return celda(enlace ? `<a href="${esc(enlace)}" target="_blank" style="text-decoration:none">${img}</a>` : img);
    }
    case 'boton': {
      const url = urlSegura(b.url) || '#';
      return `<tr><td align="center" style="padding:6px 32px 24px 32px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center" bgcolor="${t.acento}" style="background-color:${t.acento};border-radius:6px"><a href="${esc(url)}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:${f.titulo};font-size:${f.mayusculas ? '18' : '16'}px;font-weight:${f.mayusculas ? '400' : '700'};${f.mayusculas ? 'text-transform:uppercase;letter-spacing:1px;' : ''}color:${t.botonTexto};text-decoration:none">${esc(b.texto)}</a></td></tr></table></td></tr>`;
    }
    case 'separador':
      return `<tr><td style="padding:8px 32px 20px 32px"><div style="height:2px;line-height:2px;font-size:2px;background-color:${t.acento2}">&nbsp;</div></td></tr>`;
    case 'pie':
      return celda(parrafos(b.texto, `margin:0 0 8px 0;font-family:${f.texto};font-size:13px;line-height:1.5;color:#666666`));
    default:
      return '';
  }
}

/**
 * El email completo en HTML. Con { vista: true } los datos que Mailchimp completa al enviar (enlace de baja y dirección de la audiencia)
 * se reemplazan por textos de ejemplo, para la vista previa. Sin eso, el HTML lleva *|UNSUB|* y *|LIST:ADDRESS|*, que Mailchimp exige.
 */
export function construirEmail(tema, bloques, { vista = false } = {}) {
  const t = normalizarTema(tema), f = FUENTES[t.fuente];
  const filas = limpiarBloques(bloques).map((b) => htmlBloque(b, t, f)).join('');
  const direccion = vista ? '[Dirección de la organización]' : '*|LIST:ADDRESS|*';
  const baja = vista ? '#' : '*|UNSUB|*';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(t.nombre || 'Email')}</title></head>`
    + `<body style="margin:0;padding:0;background-color:${t.fondo}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${t.fondo}" style="background-color:${t.fondo}"><tr><td align="center" style="padding:24px 12px">`
    + `<table role="presentation" width="${ANCHO_EMAIL}" cellpadding="0" cellspacing="0" border="0" bgcolor="${t.hoja}" style="width:${ANCHO_EMAIL}px;max-width:100%;background-color:${t.hoja};border-radius:8px">${filas}<tr><td style="font-size:1px;line-height:12px">&nbsp;</td></tr></table>`
    + `<table role="presentation" width="${ANCHO_EMAIL}" cellpadding="0" cellspacing="0" border="0" style="width:${ANCHO_EMAIL}px;max-width:100%"><tr><td align="center" style="padding:16px 12px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#777777">${direccion}<br><a href="${baja}" style="color:#777777;text-decoration:underline">Cancelar suscripción</a></td></tr></table>`
    + `</td></tr></table></body></html>`;
}
