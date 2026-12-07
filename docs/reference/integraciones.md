# Pestaña Integraciones

Dice **por dónde entran las personas al CRM** y si cada fuente está recibiendo datos. Solo la ve el rol Marketing. No usa migraciones propias: se calcula con lo que ya está en la base.

| Fuente | De dónde se lee | Se considera "sin datos recientes" si… |
|---|---|---|
| Bot de WhatsApp (ManyChat) | último evento de `evento_crudo` | pasaron más de 7 días |
| Portada y suscripción | `respuestas_formularios` (formularios que no son de encuentros) | más de 14 días |
| Encuentros | `respuestas_formularios` con `form_id` que empieza con `enc-` | más de 30 días |
| Listas de miembros | `frescura_miembros` (última carga de lista completa) | más de 5 días (se cargan lunes y jueves) |
| Meta Ads | último día de `meta_ads_metrica` | más de 3 días |
| Encuestas | — | todavía no hay fuente (Etapa 2) |

Estados: **Recibiendo datos**, **Sin datos recientes**, **Sin datos todavía**, **Falta aplicar migración** y **No se pudo leer** (una fuente que falla no tumba a las demás). Los umbrales están en `FUENTES_DIAS` (bloque `INTEGRACIONES` de `public/index.html`).

Las fuentes de **contenido** (Instagram, YouTube) no son datos del CRM: se ven en Norte-KPI → Configuración → Integraciones.

## Formularios y encuentros de la home

La home de Cortado (`cortado-home`) guarda sus formularios y las anotaciones a encuentros con ese nombre interno, distinto del slug del cliente (`cortado-en-jarrito`). La asignación se hace en `landings.config`:

```sql
insert into landings.config (clave, valor) values ('crm_cliente:cortado-home', 'cortado-en-jarrito') on conflict (clave) do nothing;
```

- **db/054** hace que `respuestas_formularios` incluya las landings asignadas a un cliente.
- **La función `landings_enviar_formulario`** (proyecto de las landings, `admin/migraciones/2026-12-08_crm-de-la-home.sql`) usa la misma asignación para copiar cada alta al CRM, con la etiqueta `encuentro` si viene de un encuentro.
