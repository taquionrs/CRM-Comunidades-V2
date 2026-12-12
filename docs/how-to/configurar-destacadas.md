# Configurar Destacadas (lectura de Instagram y YouTube, y redacción con IA)

La función `destacadas` lee las publicaciones de la semana y propone el texto de cada banner. No guarda nada: aprobar y publicar lo hace la base (`aprobar_destacadas`, migración 073) con la sesión de quien aprueba.

## Secretos que carga una persona (Supabase → Edge Functions → Secrets)
| Secreto | Para qué |
|---|---|
| `IG_ACCESS_TOKEN__CORTADO_EN_JARRITO` | Token de Instagram de la página (el slug en mayúsculas con `_`) |
| `IG_USER_ID__CORTADO_EN_JARRITO` | ID de la cuenta profesional (con él el token de página no vence) |
| `YOUTUBE_API_KEY` | Clave de la API de datos de YouTube (solo lectura) |
| `OPENROUTER_API_KEY` | Clave de OpenRouter para «Redactar con IA» (opcional `OPENROUTER_MODEL`) |

Si falta alguno, esa parte avisa qué falta y el resto sigue funcionando. Los valores nunca se escriben en el código ni en el chat.

## Canal de YouTube
Se guarda por cliente en `destacadas_config.youtube_canal` (el identificador del canal, empieza con `UC`):
```sql
update crm_comunidades_v2.destacadas_config set youtube_canal = 'UC...' where cliente_id = (select id from crm_comunidades_v2.cliente where slug = 'cortado-en-jarrito');
```

## Desplegar
```
supabase functions deploy destacadas --use-api --no-verify-jwt
```
