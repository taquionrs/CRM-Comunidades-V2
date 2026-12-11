-- ============================================================================
-- PR — Retención por mes de alta (Fase 3, parte 3a)
-- ============================================================================
-- retencion_por_alta(cliente, hoy) agrupa a las personas por el MES en que aparecieron por primera vez (su «alta», la misma de Resumen) y cuenta,
-- de cada grupo de altas: cuántas son, cuántas llegaron a entrar a un grupo, cuántas SIGUEN en un grupo hoy, cuántas salieron y cuántas
-- tuvieron actividad en los últimos 30 días. Extiende la idea del CRR (que mira las listas de miembros de cada comunidad) a las PERSONAS.
-- Se calcula al leer sobre personas_etapa (db/064). SOLO LEE: no cambia el CRR ni ninguna métrica existente.
-- Solo Marketing (o la clave de servicio). Aplicar después de 065. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.retencion_por_alta(p_cliente uuid, p_hoy date default null)
returns table (mes date, personas int, entraron_grupo int, siguen_en_grupo int, salieron int, activos_30 int)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_hoy date := coalesce(p_hoy, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'La retención por mes de alta es solo para el rol Marketing' using errcode = '42501';
  end if;

  return query
  select date_trunc('month', v_hoy - e.dias_desde_alta)::date as mes,
         count(*)::int,
         (count(*) filter (where e.tuvo_grupo or e.en_grupo))::int,
         (count(*) filter (where e.en_grupo))::int,
         (count(*) filter (where e.tuvo_grupo and not e.en_grupo))::int,
         (count(*) filter (where e.dias_sin_actividad <= 29))::int
    from crm_comunidades_v2.personas_etapa(p_cliente, v_hoy) e
   group by 1
   order by 1;
end;
$f$;

revoke all on function crm_comunidades_v2.retencion_por_alta(uuid, date) from public, anon;
grant execute on function crm_comunidades_v2.retencion_por_alta(uuid, date) to authenticated, service_role;
comment on function crm_comunidades_v2.retencion_por_alta(uuid, date) is
  'Por mes de alta de las personas: cuántas son, cuántas entraron a un grupo, cuántas siguen, cuántas salieron y cuántas tuvieron actividad en los últimos 30 días. Solo Marketing. Solo lee.';
