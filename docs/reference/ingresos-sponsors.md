# Ingresos: sponsors por barrio

Pestaña **Ingresos** del CRM (solo rol Marketing). Cada grupo es un barrio y puede tener **un sponsor a la vez**.

## Qué se carga
Marca, barrio, **precio por mes** (en USD o en ARS; no se convierten ni se suman entre sí), desde y hasta cuándo rige (el «hasta» es opcional), qué incluye el espacio (portada de la landing, newsletter, grupo de WhatsApp) y una nota corta.

## Qué se ve
- Sponsors activos hoy, barrios con sponsor («2 de 3») y el total por mes de los activos, por moneda.
- Tabla **Espacios por barrio**: cada barrio con su sponsor activo (o «Libre»), lo que paga, la vigencia y lo que incluye; si hay uno futuro, aparece como «Próximo».
- **Próximos y anteriores:** los sponsors que todavía no empezaron o ya vencieron.

## Reglas
- Un barrio no puede tener dos sponsors con fechas que se pisan (el último día cuenta: si uno termina el 31, el siguiente empieza el 1).
- **No hay ningún sponsor ni precio cargado de antemano:** lo carga el equipo.
- Tabla `sponsor` (db/071, solo se toca con las funciones `guardar_sponsor`, `borrar_sponsor` y `sponsors_cliente`). No toca ninguna otra tabla.

## Lo que viene después
Clics medidos por sponsor (un link con UTMs del generador de Pulso) y reporte mensual descargable: no están en este primer corte.
