# Referencia: Respuestas_Formularios (formularios de las landings)

Pestaña del panel que muestra lo que la gente completó en los **formularios de la landing del cliente**. Es la misma información que la pantalla “Respuestas de formularios” de Brújula (repositorio `taquionrs/Landing-taquion`). Migración: `db/052_respuestas_de_formularios_de_landing.sql` (PR #102).

## De dónde salen los datos
Los formularios se arman y publican en **Brújula → Editor de landings**. Cada envío lo guarda la landing en `landings.form_submissions` (el mismo proyecto de Supabase). El CRM no copia esos datos: **los lee** con la función `respuestas_formularios`, así Brújula y el CRM muestran siempre lo mismo.

| Qué | Cómo |
|---|---|
| Qué respuestas ve cada cliente | Las de la landing cuyo nombre interno (`landings.form_submissions.landing`) es **igual al `slug` del cliente** (`crm_comunidades_v2.cliente.slug`). Hoy: `cortado-en-jarrito` |
| Quién las ve | Solo el rol **Marketing** (llevan nombres, teléfonos y emails, como Base_Limpia y Data_Cruda). El rol General no ve la pestaña y, si llamara a la función, recibe un error de permiso |
| Si falta el esquema `landings` | La función devuelve una lista vacía (otro ambiente) |

## Función `respuestas_formularios(p_cliente, p_desde, p_hasta, p_limite)`
| Parámetro | Para qué |
|---|---|
| `p_cliente` | Cliente elegido |
| `p_desde`, `p_hasta` | Período en **fechas de Argentina**, día “hasta” incluido. Nulos = todo el histórico |
| `p_limite` | Máximo de filas (por omisión 1000; tope 20.000) |

Devuelve `id`, `creado_en`, `landing`, `form_id`, `form_name`, `answers` (`[{ id, label, value }]`), `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `referrer`, `device`, `country` y `crm`, de la más nueva a la más vieja. Solo lee: no modifica nada.

## Qué se ve en la pestaña
| Elemento | Qué muestra |
|---|---|
| Filtros | Período (Desde / Hasta / Todo el histórico). Si hay más de un formulario, botones para filtrar por formulario |
| Resumen | Respuestas, últimos 7 días, copiadas a la ficha del CRM y con problema al copiar |
| Tabla | Fecha, formulario, respuestas (pregunta y respuesta), origen (UTMs, dispositivo y país) y **En el CRM** |
| Descargar CSV | Una columna por pregunta, más fechas (Argentina y UTC), UTMs, dispositivo, país y “En el CRM”. Separador `;` y tildes para Excel en español. Hasta 20.000 filas, con el período y el formulario elegidos. Las celdas que empiezan con `=`, `+`, `-` o `@` llevan una comilla delante para que Excel no las ejecute |

## Vista Personas (arriba de las respuestas)
Con el modelo de registro por formularios de la landing, la pestaña suma una **vista por persona**: una fila por persona (no por envío). Se arma en el navegador con las mismas respuestas de arriba (no necesita nada nuevo en la base) y respeta el filtro de período y de formulario.

| Elemento | Qué muestra |
|---|---|
| Agrupación | Por teléfono (aunque lo escriban con otro formato) o, si no hay, por email. Un envío sin ninguno de los dos queda como una persona suelta |
| Columnas | Nombre, Barrio, Entró por (hoy siempre **Web**), Newsletter, WhatsApp y Última actividad |
| Newsletter | “Suscripta/o” si algún envío viene de un formulario de newsletter/suscripción, o tiene una pregunta de ese tipo respondida |
| WhatsApp | “Sí” si dejó un teléfono válido en algún formulario |
| Resumen | Personas, suscriptas a la newsletter, dejaron su WhatsApp, nuevas esta semana |
| Ficha | Al tocar una persona: nombre, barrio, mail y teléfono **parcialmente ocultos**, etiquetas y línea de tiempo con cada envío |
| Filtros | Por barrio y buscador por nombre o mail |
| Descargar CSV de personas | Una fila por persona con los datos completos (solo rol Marketing, que ya ve los datos personales en esta pestaña) |

**Qué detecta por el texto de la pregunta:** “nombre”, “barrio”, “teléfono / whatsapp / celu”, “mail / correo”. Si un formulario usa otras palabras, esa columna queda vacía: conviene nombrar así las preguntas.

**Lo que todavía no hay:** “Entró por” el bot, un evento, una encuesta o una base anterior. Esas fuentes no existen todavía como datos en el CRM; cuando existan se suman como filtros.

## Columna “En el CRM”
Dice qué pasó al copiar la alta a la ficha de personas del CRM (`usuario_curado`). La copia la hace la base de las landings cuando el formulario tiene activada la opción “Copiar cada alta al CRM” (hoy, Cortado en Jarrito).

| Valor | Significa |
|---|---|
| `copiada` | La persona quedó en la ficha del cliente con la etiqueta `lead_formulario` |
| `ya estaba (completada)` | Ya existía en el CRM: solo se completaron nombre y email si estaban vacíos |
| `sin teléfono válido` | El teléfono no se pudo convertir al formato del CRM; la respuesta se guardó igual |
| `sin cliente en el CRM` / `error: …` | No se pudo copiar; la respuesta se guardó igual |
| — | Ese formulario no copia al CRM |

## Sección “Envíos rechazados” (db/053, PR #103)
Debajo de las respuestas, la pestaña lista los intentos de enviar el formulario que **no se guardaron**. Sirve para encontrar por qué una persona real no quedó registrada, igual que el filtro “Rechazados” de Data_Cruda. Los escribe la landing en `landings.events` y la función `envios_rechazados_formularios(p_cliente, p_desde, p_hasta, p_limite)` los trae (solo Marketing, solo lectura, mismo cliente por `slug`).

| Tipo | Significa | Motivos que se ven |
|---|---|---|
| **Descartado** (`form_descartado`) | El sistema creyó que era un robot. **La persona igual vio “gracias”**, pero no se guardó | `sin_interaccion`: se envió sin ningún clic, toque ni tecla en la página · `demasiado_rapido_Nms`: se envió menos de 0,8 s después de mostrarse el formulario · `campo_trampa_completo`: del primer sistema (un campo oculto que algunos navegadores llenaban) |
| **Con error** (`form_error`) | Falló una validación y la persona **vio el aviso** | No tildó la aceptación, teléfono o email inválido, muchos envíos seguidos, formulario ya no disponible… (con el código) |

Si una persona dice que se registró y no está en las respuestas, buscá en esta sección a esa hora: un **Descartado** de un celular o computadora real es un falso positivo y hay que avisar al equipo de desarrollo.

## Límites
- **Se puede borrar una respuesta** (botón Borrar, con confirmación; solo Marketing; no se puede deshacer y la ficha del CRM no se toca). Editar no se puede. Desde el 10/12/2026 el borrado vive acá y ya no en Norte-KPI.
- **Aparecer acá no hace que la persona cuente en el panel del CRM.** Overview, Control_Comunidades y las métricas se arman con los eventos de ManyChat; una persona que solo llenó el formulario queda en su ficha, pero entra a esas métricas recién cuando también interactúe por WhatsApp. Para contarlas hace falta definir un tipo de evento “alta por formulario” (decisión de métricas, no de esta pestaña).
- **Son datos personales.** Cada formulario guarda, como una pregunta más, el texto exacto de la aceptación que la persona tildó.

## Todas las páginas (db/055, 10/12/2026)
Arriba de las respuestas hay un selector **«Solo este cliente / Todas las páginas»**. «Todas las páginas» suma las de las páginas que no son clientes del CRM (La Escapada, El Enjambre, La Comunidad) y agrega la columna **Página**; el CSV también la incluye. Es lo que reemplaza a las pantallas Respuestas y Personas de Norte-KPI (migración, fase 2).

| Función | Qué hace | Quién |
|---|---|---|
| `respuestas_formularios_todas(desde, hasta, limite)` | Lee las respuestas de todas las páginas, de la más nueva a la más vieja, con el período en fechas de Argentina | Solo Marketing o clave de servicio |
| `borrar_respuesta_formulario(id)` | Borra UNA respuesta de `landings.form_submissions`; devuelve 0 o 1 | Solo Marketing o clave de servicio |

Sin el esquema `landings` (otro ambiente), ambas devuelven vacío / 0. La vista Personas se arma con las filas que se estén viendo.

## Cómo se ordena y se mapea cada campo (15/12/2026)
**Nada se pierde:** la landing guarda **todas** las respuestas de un envío como una lista `{ id, label, value }` en `landings.form_submissions.answers`, y el CRM las muestra todas tal cual (tabla y CSV). Lo que cambia entre formularios es solo el **nombre de la pregunta**.

| Dato | Cómo se reconoce | Dónde se ve |
|---|---|---|
| Nombre | La pregunta es «Nombre» o «Nombre y apellido» | Columna **Nombre** del CSV, Personas |
| Email | «Mail», «Email», «E-mail» o «Correo» | Columna **Email** del CSV, Personas (agrupa por mail si no hay teléfono) |
| Teléfono | «Teléfono», «Teléfono (WhatsApp)», «WhatsApp» o «Celular» | Columna **Teléfono** del CSV, Personas (agrupa por teléfono y marca «Dejó WhatsApp») |
| Barrio | «Barrio» o «Localidad» | Personas (columna y filtro) |
| Cargo y Organización | «Cargo» y «Organización» (o «Empresa») | Ficha de la persona y CSV de personas |
| Todo lo demás (temas, lugar de la IA, «no sé», LinkedIn, fogatas…) | Por el texto de la pregunta | Tabla de respuestas, CSV (una columna por pregunta) y ficha de la persona, debajo de cada envío |

**Por página:** en «Todas las páginas», los botones **Página** filtran por comunidad y, sin filtro, la tabla y el CSV salen ordenados por página (A→Z) y, dentro de cada una, de lo más nuevo a lo más viejo. «Solo este cliente» sigue mostrando las de la página asignada al cliente elegido.

**Para que un dato nuevo se reconozca:** nombrar la pregunta con alguna de esas palabras en el editor de Brújula. Una pregunta con otro texto igual se guarda y se ve; solo que no entra en las columnas de contacto.
