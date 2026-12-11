# Etapas y puntaje de participación

Cada persona de **Contactos** tiene una **etapa** y un **puntaje**. Se calculan **al leer** con la función `personas_etapa` (db/064), a partir de Contactos (db/059), el registro unificado (db/058) y la asistencia a encuentros (db/062). No se guardan, no tocan ningún camino de carga y no cambian la atribución ni las métricas. Reglas decididas por Juan el 11/12/2026. Solo las ve el rol Marketing.

## Etapas
Se evalúan **en este orden** y gana la primera que se cumple:

| Etapa | Cuándo |
|---|---|
| Salió | Alguna vez estuvo en una lista de miembros y hoy ya no figura en ningún grupo |
| Embajador | Asistió a 2 o más encuentros |
| En riesgo | Sigue en un grupo pero hace 60 días o más que no tiene ninguna actividad |
| Participa | Se anotó a un encuentro, completó un formulario web o asistió a un encuentro |
| Nuevo | Su primera actividad fue hace menos de 14 días |
| En el grupo | Figura en algún grupo |
| Contacto | El resto: habló con el bot o con Instagram y todavía no entró a un grupo ni participó |

«Contacto» no estaba en la propuesta original: se agregó para las personas que no encajan en ninguna de las otras seis.

## Puntaje
Suma de lo que la persona hizo: **alta 1** · **figurar en un grupo 2** (una vez) · **cada formulario web completado 2** · **cada anotación a un encuentro 3** · **cada asistencia 5**.

## Dónde se ve
- **Contactos:** columnas Etapa y Puntaje, botones para filtrar por etapa y el texto «¿Cómo se calculan?». El CSV las incluye.
- **Ficha de la persona:** sección «Etapa y puntaje» con la suma detallada.

## Resumen y centro de acciones
- **Resumen:** la tarjeta «Personas por etapa» muestra cuántas personas hay hoy en cada etapa (no depende del período).
- **Para completar** (db/065, función `acciones_personas`, aparte de `acciones_pendientes`): tres avisos nuevos, con botón que abre Contactos ya filtrado y con «Posponer» como los demás:
  - **En riesgo** (prioridad 2): personas que siguen en un grupo y llevan 60 días o más sin actividad.
  - **Posibles embajadores** (prioridad 3): personas con exactamente 1 asistencia (a una de ser embajadoras).
  - **Nuevos sin grupo** (prioridad 3): personas con alta de menos de 14 días que todavía no figuran en ningún grupo.
  El aviso por correo de n8n no cambia: sigue usando solo `acciones_pendientes`.

## Retención por mes de alta
En **Resumen**, la tabla «Retención por mes de alta» (db/066, función `retencion_por_alta`) agrupa a las personas por el mes de su primera actividad. De cada mes muestra las altas, cuántas **entraron a un grupo** (figuraron alguna vez en una lista de miembros), cuántas **siguen en un grupo** hoy, la **retención** (siguen ÷ entraron) y cuántas tuvieron **actividad en los últimos 30 días**. Es la versión por personas del CRR, que sigue calculándose por comunidad con las cargas de lista. Los meses recientes tienen poco recorrido.

## Segmentos guardados
En **Contactos**, una combinación de filtros (etapa, origen, «solo quienes siguen en un grupo» y búsqueda) se puede guardar con un nombre («Guardar estos filtros», db/067). Queda como un botón con la cantidad de personas que cumplen ese filtro hoy; al tocarlo se aplican los filtros. Se guardan por cliente, los ve todo el equipo de Marketing, hay hasta 30 y guardar otro con el mismo nombre reemplaza los filtros. Borrar un segmento solo borra el atajo. Tablas y funciones: `segmento_guardado`, `guardar_segmento`, `segmentos_guardados`, `borrar_segmento`.

## Cambiar las reglas
Los plazos (14 y 60 días) y los puntos están en `db/064_etapas_y_puntaje.sql` y, con las mismas palabras, en `public/app/pestanas/etapas.js`. Se cambian en los dos lugares y en este documento, con una migración nueva que reemplace la función.
