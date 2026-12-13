# Configurar Activación (Email)

Pantalla del CRM: **Crecimiento › Activación (Email)**. Etapa 1: muestra el recorrido para mandar una campaña por Mailchimp y cuál es el próximo paso ideal. Solo lee: no escribe en Mailchimp ni envía nada.

## Qué carga una persona
Secreto de la función `activacion-email` (Supabase → Edge Functions → Secrets): `MAILCHIMP_API_KEY` (formato `xxxxxxxx-us21`; se crea en Mailchimp: perfil → Extras → API keys). Nunca por chat ni en el código.

## Desplegar
```
supabase functions deploy activacion-email --use-api --no-verify-jwt
```

## Los pasos
1. Conectar Mailchimp · 2. Tener una audiencia · 3. Campo `BARRIO` en la audiencia · 4. Personas con email en el CRM · 5. Consentimiento (a definir con Legal, etapa 2) · 6. Destacadas aprobadas de esta semana · 7. Borrador de la campaña en Mailchimp (etapa 3, nunca la envía) · 8. Probar y enviar (lo hace una persona desde Mailchimp).
