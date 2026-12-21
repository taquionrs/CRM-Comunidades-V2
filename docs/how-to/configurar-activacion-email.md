# Configurar Activación (Email)

Pantalla del CRM: **Crecimiento › Activación (Email)**. Muestra el recorrido para mandar una campaña por Mailchimp y cuál es el próximo paso ideal. La función puede leer el estado, crear el campo `BARRIO` y subir a la audiencia a quienes aceptaron recibir emails; nunca envía campañas.

## Qué carga una persona
Secreto de la función `activacion-email` (Supabase → Edge Functions → Secrets): `MAILCHIMP_API_KEY` (formato `xxxxxxxx-us21`; se crea en Mailchimp: perfil → Extras → API keys). Nunca por chat ni en el código.

## Borrador de prueba (etapa 3)
Acción `borrador` de la función (con la clave de servicio o una sesión Marketing): `{ accion, audiencia, emails:[1 a 5], asunto, titulo, texto }`. Crea un segmento solo con esos emails, una campaña **en borrador** con el remitente por defecto de la audiencia, le pone el contenido y devuelve el chequeo de "listo para enviar". **Nunca envía ni programa**: el envío lo hace una persona en Mailchimp.

## Cambiar de proveedor de email
La parte de Mailchimp está aislada en `supabase/functions/activacion-email/proveedor-mailchimp.mjs`; `logica.mjs` define el contrato y elige el proveedor. Para sumar otro (MailerLite, Brevo, MailerSend...): crear `proveedor-<nombre>.mjs` con el mismo contrato, agregarlo a `PROVEEDORES` y cargar el secreto `EMAIL_PROVEEDOR=<nombre>` (sin él se usa Mailchimp). El panel no cambia.

## Desplegar
```
supabase functions deploy activacion-email --use-api --no-verify-jwt
```

## Los pasos
1. Conectar Mailchimp · 2. Tener una audiencia · 3. Campo `BARRIO` en la audiencia · 4. Personas con email en el CRM · 5. Consentimiento (a definir con Legal, etapa 2) · 6. Destacadas aprobadas de esta semana · 7. Borrador de la campaña en Mailchimp (etapa 3, nunca la envía) · 8. Probar y enviar (lo hace una persona desde Mailchimp).

## Consentimiento (db/074)
Solo viaja a Mailchimp quien aceptó: completó un formulario de newsletter, suscripción o boletín de las páginas del cliente (tabla `activacion_config`), o marcó una pregunta de ese tema con respuesta afirmativa. **Regla provisoria: validarla con Legal antes de usarla con listas reales.** Las páginas de Cortado en Jarrito son `cortado-en-jarrito` y `cortado-home`; para cambiarlas:
```sql
update crm_comunidades_v2.activacion_config set landings = array['pagina-1','pagina-2'] where cliente_id = (select id from crm_comunidades_v2.cliente where slug = 'cortado-en-jarrito');
```
Al subir, quien ya está en la audiencia (incluso si se dio de baja) conserva su estado: nunca se re-suscribe a nadie. Etiquetas: `cliente:<slug>` y `barrio:<barrio>`.
