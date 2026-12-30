# Vista general y reportes (plan y estado, 17/12/2026)

Por qué existe la Vista general, qué trae y qué viene. Complementa el [plan global de reportes y métricas](../../specs/2026-11-16-plan-global-reportes-y-metricas.md).

## Para qué
Una pantalla que en 15 minutos muestre lo importante de cada cliente para el **daily** y el **weekly**, y que de ahí salgan reportes (PPTX) en el diseño de cada plataforma. Los wireframes están en el lienzo de diseño del equipo.

## Estado
| Entrega | Qué es | Estado |
|---|---|---|
| A | Métricas de video y perfil por anuncio (db/077, función `meta-anuncios`) | hecha (PR #188) |
| B | Vista general: primera pantalla del CRM, con período anterior, «qué cambió», acciones, comunidades y notas | PR #192 |
| B2 | Hook y Hold por anuncio y semáforo de todos los clientes (necesita migración que las exponga) | pendiente |
| C | «Generar reporte»: selector de tipo y modelo, PPTX del modelo 1 (réplica de los reportes quincenales) | pendiente |
| D | Modelos 2 a 10 y reportes para cliente | pendiente |
| E | Copia en Pulso con aviso de que es copia del CRM | pendiente |

## Los 10 modelos
1 Quincenal de crecimiento TOFU · 2 Mensual de pauta con dos campañas · 3 Daily · 4 Weekly · 5 Mensual para cliente · 6 Comunidad del cliente · 7 Embudo y atribución · 8 Creativos: qué editar · 9 Presupuesto y ritmo (Pulso) · 10 Encuentros y sponsors.

Reglas de los reportes **para cliente**: sin costos por unidad, sin etiquetas de crítica («A revisar», «A pausar»), titulares positivos y números de alcance. El interno usa el diseño de la plataforma desde donde se genera; el de cliente permite elegir entre ese diseño y la marca del cliente.

## Hook y Hold
- **Hook rate** = reproducciones de 3 s ÷ impresiones.
- **Hold rate** = ThruPlays ÷ reproducciones de 3 s.
- La métrica personalizada «Hold rate» creada en Meta está mal armada (suma ThruPlays + reproducciones de 3 s en lugar de dividir). El CRM no la usa: calcula desde los datos crudos. Conviene corregirla en Meta.
- El alcance no es aditivo entre días: no se suma.
## TRG en la Vista general (30/12/2026)
La Vista general muestra el **TRG (retención del grupo)** en dos lugares: una tarjeta en «Lo importante» (total del cliente, junto a la tasa de fuga) y una columna en la tabla «Comunidad» (un valor por comunidad). Es 100 − la tasa de fuga: miembros que siguen ÷ (siguen + bajas). Si una comunidad todavía no tiene bajas medidas dice «No calculable». Respeta el período y la comunidad elegidos. Más detalle en [CRR y churn](../how-to/crr-y-churn.md).
