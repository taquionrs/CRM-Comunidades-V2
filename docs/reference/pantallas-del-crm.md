# Pantallas del CRM (17/12/2026)

El menú tiene 5 áreas en la barra superior y las pantallas del área elegida en el lateral. La definición vive en `public/app/nucleo/areas.js` y `tabs.js`. Rol: **Marketing** ve todo; **General** ve solo conteos, sin plata ni datos personales.

| Área | Pantalla | Para qué |
|---|---|---|
| Inicio | Vista general (PR #192) | Lo importante del cliente para el daily y el weekly; abre por defecto |
| Inicio | Overview | Totales del cliente y distribución por comunidad |
| Inicio | Resumen | Cómo crece la base de personas |
| Personas | Contactos, Respuestas_Formularios, Cruces, Base_Limpia | Quiénes son y de dónde vienen |
| Comunidades | Control_Comunidades, Mapa, Encuentros | Cómo está cada barrio y cada grupo |
| Crecimiento | Atribución, Ingresos, Destacadas, Activación (Email) | De dónde llega la gente y qué ingresa |
| Datos y ajustes | Data_Cruda, Data_Deduplicada, Integraciones, Usuarios, Configuración | Para quien administra el CRM |

Cada pantalla recuerda la última visitada por persona. Detalle de cada una: ver la [referencia](../index.md#referencia) y las [guías](../index.md#guías-prácticas).