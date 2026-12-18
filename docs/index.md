# Documentación — CRM de Comunidades V2

**Todo lo del CRM se documenta acá, en el repositorio `taquionrs/CRM-Comunidades-V2`.** Última revisión completa: 17/12/2026. Si cambiás algo del CRM, actualizá el documento que corresponda en la misma PR (ver [cómo mantener la documentación](#cómo-mantener-la-documentación)).

Organizada según [Diátaxis](https://diataxis.fr/): agrupa por lo que necesitás en el momento en que lo buscás, no por tema.

| Si necesitás... | Mirá en... |
|---|---|
| Levantar el proyecto por primera vez | [`tutorials/`](tutorials/) |
| Resolver una tarea concreta (deployar, configurar Windsor.ai/ManyChat) | [`how-to/`](how-to/) |
| El dato exacto — una columna, el contrato JSON, una variable de entorno | [`reference/`](reference/) |
| Entender **por qué** algo está hecho así | [`explanation/`](explanation/) |
| Qué decidimos y en qué estado está cada proyecto | [`specs/`](../specs/) |

## Empezá por acá

- [Pantallas del CRM](reference/pantallas-del-crm.md): qué hay en cada área del menú
- [Clientes, comunidades y campañas de Meta](reference/clientes-y-campanas-de-meta.md): qué comunidades tiene cada cliente y qué campañas cuentan
- [Vista general y reportes](explanation/vista-general-y-reportes.md): el plan de la primera pantalla y de los 10 modelos de reporte

## Tutoriales

- [Primer arranque en local](tutorials/primer-arranque-local.md)

## Guías prácticas

**Puesta en marcha y operación**
- [Desplegar](how-to/desplegar.md)
- [Configurar el login con SSO (Cloudflare) y los usuarios](how-to/configurar-sso-cloudflare.md)
- [Configurar el menú lateral](how-to/configurar-el-menu.md)
- [Agregar un documento a la Biblioteca](how-to/agregar-un-documento-a-la-biblioteca.md): los PDF viven en `biblioteca/` y se ven en el CRM, debajo de Configuración
- [Agregar un cliente](how-to/agregar-un-cliente.md)
- [Actualizar supabase-js](how-to/actualizar-supabase-js.md)
- [Agregar una novedad al CRM](how-to/agregar-una-novedad.md)
- [SOP-001: alta de un cliente en el CRM (PDF)](../biblioteca/procedimientos/sop-001-alta-de-cliente.pdf), con la prueba final en Data_Cruda

**ManyChat**
- [Configurar el webhook y la nominación de ManyChat](how-to/configurar-webhook-manychat.md)
- [Probar el ID de anuncio en ManyChat](how-to/probar-id-de-anuncio-en-manychat.md)
- [Código por anuncio (Palermo)](how-to/codigo-por-anuncio-palermo.md)
- [Instructivo del trigger de ManyChat de Cortado (PDF)](../biblioteca/procedimientos/instructivo-trigger-manychat-cortado.pdf)

**Meta y Windsor**
- [Configurar Windsor.ai](how-to/configurar-windsor-ai.md)
- [Conectar Windsor a Supabase](how-to/conectar-windsor-a-supabase.md)
- [Agregar clics en el enlace a Windsor](how-to/agregar-clics-en-el-enlace-a-windsor.md)
- [Traer las métricas por anuncio](how-to/traer-metricas-por-anuncio.md)
- [Meta en vivo](how-to/meta-en-vivo.md)

**Miembros, retención y acciones**
- [Cargar miembros de un grupo](how-to/cargar-miembros-de-un-grupo.md)
- [Conteo y carga semanal de miembros](how-to/conteo-y-carga-semanal-de-miembros.md)
- [CRR y churn](how-to/crr-y-churn.md)
- [Contactos repetidos](how-to/contactos-repetidos.md)
- [Centro de acciones («Para completar»)](how-to/centro-de-acciones.md)
- [Configurar la retención de ManyChat en Pulso](how-to/configurar-pulso-retencion-manychat.md)

**Contenido y email**
- [Configurar Destacadas](how-to/configurar-destacadas.md)
- [Configurar Activación (Email)](how-to/configurar-activacion-email.md)
- [Configurar pulso-lectura (Vista general de Pulso)](how-to/configurar-pulso-lectura.md)

**Automatizaciones en n8n** (los flujos exportados están en [`n8n/`](n8n/))
- [Contactos de WhatsApp a una planilla](how-to/configurar-n8n-contactos-wsp.md)
- [Embudo mensual de la comunidad](how-to/configurar-n8n-embudo-comunidad.md)
- [Reporte semanal](how-to/configurar-n8n-reporte-semanal.md)

## Referencia

- [Esquema de base de datos](reference/esquema-de-base-de-datos.md) (migraciones `db/001` a `db/078`)
- [Contrato JSON de panel-data](reference/contrato-json-panel-data.md)
- [Contrato JSON de pulso-lectura](reference/contrato-json-pulso-lectura.md)
- [Variables de entorno](reference/variables-de-entorno.md)
- [Integraciones](reference/integraciones.md)
- [Clientes, comunidades y campañas de Meta](reference/clientes-y-campanas-de-meta.md)
- [Pantallas del CRM](reference/pantallas-del-crm.md)
- [Respuestas_Formularios: formularios de las landings](reference/respuestas-de-formularios.md): de dónde salen, quién las ve, la columna En el CRM y sus límites
- [Etapas y puntaje de participación](reference/etapas-y-puntaje.md): las reglas de cada etapa y cómo se suma el puntaje
- [Intereses de las personas](reference/intereses.md)
- [Encuentros: anotados y recordatorio](reference/encuentros.md): de dónde salen, qué se ve y qué no se puede hacer desde el CRM
- [Ingresos y sponsors](reference/ingresos-sponsors.md)
- [Auditoría de métricas (26/10/2026)](reference/auditoria-de-metricas.md): qué dice cada métrica, de dónde sale y qué límite tiene
- [Definiciones y líneas de base (v0, PDF)](../biblioteca/definiciones/definiciones-y-lineas-de-base-v0.pdf)
- [Informe: contactos sin registro en el CRM (4 al 11/11/2026)](reference/informe-contactos-sin-registro-2026-11.md): qué se reportó, qué se verificó, causas, qué se descartó y qué quedó abierto

## Explicación

- [Arquitectura](explanation/arquitectura.md)
- [Modularización del panel](explanation/modularizacion-del-panel.md)
- [Modelo First-Contact Attribution](explanation/modelo-first-contact.md)
- [Flujo de información: de la campaña al panel](explanation/flujo-de-informacion.md)
- [Vista general y reportes (plan y estado)](explanation/vista-general-y-reportes.md)

## Biblioteca de PDF (carpeta `biblioteca/`, también visible en el CRM debajo de Configuración)

- Guías de uso, definiciones, procedimientos y proyectos: carpeta [`biblioteca/`](../biblioteca/) ([cómo agregar uno](how-to/agregar-un-documento-a-la-biblioteca.md))
- [Documentación de Base_Limpia, Data_Deduplicada y Data_Cruda](../biblioteca/definiciones/base-limpia-dedup-y-cruda.pdf)
- [Guía de CRR y churn](../biblioteca/definiciones/guia-de-crr-y-churn.pdf)
- [Revisión de columnas de métricas por comunidad (11/11/2026)](../biblioteca/definiciones/revision-de-columnas-y-metricas-por-comunidad.pdf)

## Especificaciones y decisiones

La spec fundacional (por qué existe este repo, decisiones de arquitectura) vive en [`specs/2026-09-25-v2-desde-cero.md`](../specs/2026-09-25-v2-desde-cero.md). Otras decisiones: [SSO y roles](../specs/2026-10-21-sso-cloudflare-y-roles.md), [embudo de comunidad](../specs/2026-10-16-embudo-de-comunidad.md), [funciones de IA](../specs/2026-10-19-funciones-de-ia.md), [orden del embudo y desfasaje](../specs/2026-11-11-orden-del-embudo-y-desfasaje.md), [rendimiento por anuncio](../specs/2026-11-13-centro-de-rendimiento-por-anuncio.md), [plan global de reportes y métricas](../specs/2026-11-16-plan-global-reportes-y-metricas.md). El documento original de Jaz que originó este proyecto no vive en este repo.

## Cómo mantener la documentación

1. Un cambio que se ve en el CRM, en la base o en una automatización actualiza su documento **en la misma PR**.
2. Una migración nueva suma sus filas al [esquema](reference/esquema-de-base-de-datos.md). Una carga de datos a mano queda en `db/mantenimiento/`.
3. Un documento nuevo se agrega a este índice.
4. Una novedad para el equipo va en la lista de novedades del CRM ([cómo](how-to/agregar-una-novedad.md)).
5. Los secretos nunca van en la documentación: se nombran por su variable.