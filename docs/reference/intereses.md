# Intereses de las personas

Lo que a cada persona le gusta hacer (música, gastronomía, plazas y paseos…), **declarado por ella misma** en un formulario con el campo estándar «Intereses». Es opcional y **hoy ningún formulario lo pide**: se agrega a mano desde el editor de formularios de Norte-KPI cuando se quiera.

## Dónde se guarda
- `usuario_curado.intereses` (lista de textos, vacía por defecto; `db/070`). Las altas de las landings **suman** los intereses nuevos a los que ya había, nunca los pisan ni los borran.

## Dónde se ve (solo Marketing)
- **Resumen → Intereses:** cuántas personas declararon cada interés y cuántas declararon alguno (función `resumen_intereses`).
- **Contactos → columna Intereses** (aparece cuando alguien los declaró), se puede buscar por interés y sale en el CSV (función `intereses_personas`).

## La lista cerrada
`Música, Gastronomía, Plazas y paseos, Deporte, Libros, Arte, Mascotas, Cine y series, Juegos de mesa, Bienestar, Emprendimientos y oficios`. La misma lista vive en el editor de formularios (`admin/lib/blocks.ts` de Landing-taquion) y en `public/app/pestanas/intereses.js` (como referencia). Para cambiarla, se cambia en los dos lugares.
