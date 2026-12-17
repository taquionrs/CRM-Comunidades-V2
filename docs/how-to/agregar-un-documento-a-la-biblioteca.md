# Cómo: agregar un documento a la Biblioteca

La Biblioteca (menú lateral, debajo de **Configuración**) lista los PDF de documentación del CRM, ordenados por categoría. Cada documento tiene **una ficha** y cada ficha tiene **un archivo**: lo verifica `tests/biblioteca.test.mjs`.

## Dónde vive cada cosa

- **Archivos**: carpeta `biblioteca/<categoría>/` en la raíz del repo. **No** está en `public/`, así que el sitio no la publica.
- **Fichas**: `public/app/nucleo/biblioteca.js` (lista `DOCUMENTOS`).
- **Ruta con login**: `api/biblioteca.mjs` entrega el PDF solo si la persona tiene sesión del CRM y alta en `usuario_crm` (la misma regla que el resto del panel). Toda persona con acceso ve toda la Biblioteca.

> El repo es **público**: cualquiera puede leer la carpeta `biblioteca/` en GitHub. El login protege el sitio, no el repo. No subir documentos con datos personales, claves ni nada que no pueda ser público.

## Sumar un documento

1. Copiá el PDF en `biblioteca/<categoría>/nombre-en-minusculas-con-guiones.pdf`. Categorías: `como-usar`, `definiciones`, `tracking`, `procedimientos`, `proyectos`.
2. Agregá su ficha en `DOCUMENTOS`: `id` (único, minúsculas y guiones; forma parte del link y no se cambia), `titulo`, `descripcion` (una línea), `categoria`, `serie`, `version`, `fecha` (AAAA-MM-DD), `archivo` (ruta dentro de `biblioteca/`) y `vigente: true`.
3. Corré `npm test`. Si falta la ficha o el archivo, la prueba avisa cuál.

## Reemplazar por una versión nueva

Agregá el PDF nuevo y su ficha con la **misma `serie`** y `vigente: true`, y pasá la ficha anterior a `vigente: false`. La anterior queda en «Versiones anteriores», plegada. Cada serie tiene que tener exactamente una versión vigente.

## Para qué no sirve

No es para la documentación en Markdown (`docs/`), que ya se lee en GitHub, ni para archivos con datos de personas (CSV, planillas): esos no van a la Biblioteca.
