# Clientes, comunidades y campañas de Meta (17/12/2026)

Qué comunidades tiene cada cliente, de qué cuenta de Meta salen sus anuncios y qué campañas cuentan. Es la fuente humana de lo que está en las tablas `cliente.meta_cuenta_id` y `comunidad_meta_origen` (ver el [esquema](esquema-de-base-de-datos.md)).

Cada cliente de comunidad tiene su propia lógica: se parecen, pero no son iguales. No se asume que lo de uno vale para otro.

| Cliente | Comunidades | Cuenta de Meta | Campañas que cuentan | Cómo entra la gente |
|---|---|---|---|---|
| Cortado en Jarrito | una por barrio (Boedo, Palermo, Villa Devoto) y «Cortado en Jarrito (general)» | `1669338306456901` (TQN - Growing 2 - LC) | Solo la de tráfico a WhatsApp y la de leads de Instagram. La de interacción (`TQN_AON_META_CON_INTE_MANUAL_CORTADO_EN_JARRITO`) está **excluida a propósito** desde el 20/10/2026 | ManyChat (WhatsApp e Instagram) |
| Todo un País | una por localidad, con el formato «Todo un País - Localidad»: La Toma, Quines, San Luis Capital, Tilisarao, Buena Esperanza, Potrero de los Funes, El Trapiche, San Francisco del Monte de Oro; y «Todo un País (general)» oculta | `1669338306456901` | `TQN_META_CON_LEADS_MANUAL_COMUNIDADES_TODO_UN_PAÍS` (conjuntos La Toma, Quines, San Luis). Hoy pausada por retraso de implementación; las tres localidades siguen vigentes. Las cinco nuevas todavía no tienen conjuntos | ManyChat (misma lógica que Cortado: una rama por localidad) |
| El Enjambre | una: «El Enjambre» | `1669338306456901` | `TQN_AON_META_INTERACCION_MANUAL_ENJAMBRE` (campaña completa) | Landing y home; **sin ManyChat por ahora** |
| La Comunidad | una: «La Comunidad» | `1669338306456901` | `TQN_AON_META_INTERACCION_RMARCA_MANUAL_LA_COMUNIDAD` (campaña completa) | Landing y home; **sin ManyChat por ahora** |
| La Escapada | una: «La Escapada» | `728417251039075` (La Escapada - Taquion; ya conectada a Windsor) | `TQN_AON_META_CON_INTERACCION_MANUAL_LA_ESCAPADA_ZONAS` y `TQN_AON_META_CON_AWARENESS_MANUAL_ESCAPADA_PAÍS` | Landing y home; **sin ManyChat por ahora** |

## Cómo está cargado

- Una regla por campaña completa (`adset_nombre` nulo) cubre también los conjuntos que se creen adentro. Los clientes con una comunidad por barrio o localidad usan reglas por conjunto.
- El registro de la carga de El Enjambre, La Comunidad y La Escapada: [`db/mantenimiento/2026-12-17_comunidades_enjambre_comunidad_escapada.sql`](../../db/mantenimiento/2026-12-17_comunidades_enjambre_comunidad_escapada.sql) (aplicada el 17/12/2026).
- Si cambia el criterio (por ejemplo, localidades para El Enjambre), se avisa y se agregan comunidades y reglas nuevas.
- Para traer el histórico de Meta de un cliente recién cargado: [traer las métricas por anuncio](../how-to/traer-metricas-por-anuncio.md).
## Embudo de cada cliente y de dónde sale cada número (db/080)
Cada cliente tiene su propio embudo, guardado en `cliente_embudo` y mostrado en la Vista general con la fuente de cada paso.

| Cliente | Pasos |
|---|---|
| Cortado en Jarrito | Visitas a la landing → clics para unirse por WhatsApp → entradas al flow → miembros en los grupos |
| Todo un País | Entradas al flow → miembros en los grupos |
| El Enjambre, La Comunidad, La Escapada | Visitas a la landing → formularios enviados → seguidores nuevos en Instagram |

- **Landing:** eventos de `landings.events` (`pageview`, `form_submit`, `whatsapp_click`). El nombre interno de cada landing se asocia a su cliente en `landing_cliente` (por ejemplo, `cortado-home` es de Cortado en Jarrito).
- **El ingreso real al grupo no se ve desde la landing.** La página solo ve el clic en «unirme» (`whatsapp_click`). El ingreso lo cuentan ManyChat (entradas y clic en el grupo) y las cargas de listas de miembros.
- La tarjeta «entradas al flow» de la Vista general solo aparece para los clientes cuyo embudo usa ManyChat.
- Evento futuro, sin implementar: anotarse a un encuentro presencial.
- El Enjambre (unos 700 seguidores, sin comunidad de WhatsApp prevista): su logro de hoy son los seguidores nuevos y los formularios. Si algún día hay comunidad, se agrega un paso al embudo.
