-- 093 — Registro de entradas y salidas de cada comunidad, para el CRR semanal por persona.
--
-- miembro_comunidad guarda el estado actual: si alguien sale y vuelve, se pisan su fecha de ingreso y la de salida. Desde acá cada
-- cambio queda además en miembro_movimiento, lo escriba quien lo escriba (carga a mano o conteo automático), con un disparador.
--   entrada   alta en la comunidad, o vuelta de alguien que había salido
--   salida    se le pone fecha de salida (si esa fecha se corrige, se corrige el movimiento)
-- Si se borra a la persona de miembro_comunidad (pedido de baja de datos), se borran también sus movimientos.
-- Arranca con lo que hay hoy: una entrada por miembro y una salida por cada quien ya figura afuera. Las vueltas anteriores no se
-- pueden reconstruir. No cambia ninguna pantalla. Aplicar después de 092. Idempotente.
set search_path = crm_comunidades_v2, public;

create table if not exists crm_comunidades_v2.miembro_movimiento (
  id             bigint generated always as identity primary key,
  comunidad_id   uuid not null,
  cliente_id     uuid not null,
  telefono_id    text not null,
  tipo           text not null check (tipo in ('entrada', 'salida')),
  fecha          date not null,
  registrado_en  timestamptz not null default clock_timestamp(),
  foreign key (comunidad_id, cliente_id) references crm_comunidades_v2.comunidad (id, cliente_id) on delete cascade
);
create index if not exists idx_miembro_movimiento_persona on crm_comunidades_v2.miembro_movimiento (comunidad_id, telefono_id, id);
alter table crm_comunidades_v2.miembro_movimiento enable row level security;
revoke all on crm_comunidades_v2.miembro_movimiento from anon, authenticated;
grant select on crm_comunidades_v2.miembro_movimiento to service_role;
comment on table crm_comunidades_v2.miembro_movimiento is
  'Cada entrada y salida de una persona en una comunidad. La escribe un disparador sobre miembro_comunidad. Sin acceso desde el panel.';

create or replace function crm_comunidades_v2._anotar_movimiento()
returns trigger language plpgsql security definer set search_path = crm_comunidades_v2, public as $f$
begin
  if tg_op = 'DELETE' then
    delete from crm_comunidades_v2.miembro_movimiento m where m.comunidad_id = old.comunidad_id and m.telefono_id = old.telefono_id;
    return old;
  end if;
  if tg_op = 'INSERT' then
    insert into crm_comunidades_v2.miembro_movimiento (comunidad_id, cliente_id, telefono_id, tipo, fecha)
    values (new.comunidad_id, new.cliente_id, new.telefono_id, 'entrada', new.fecha);
    if new.salio_en is not null then
      insert into crm_comunidades_v2.miembro_movimiento (comunidad_id, cliente_id, telefono_id, tipo, fecha)
      values (new.comunidad_id, new.cliente_id, new.telefono_id, 'salida', new.salio_en);
    end if;
  elsif old.salio_en is null and new.salio_en is not null then
    insert into crm_comunidades_v2.miembro_movimiento (comunidad_id, cliente_id, telefono_id, tipo, fecha)
    values (new.comunidad_id, new.cliente_id, new.telefono_id, 'salida', new.salio_en);
  elsif old.salio_en is not null and new.salio_en is null then
    insert into crm_comunidades_v2.miembro_movimiento (comunidad_id, cliente_id, telefono_id, tipo, fecha)
    values (new.comunidad_id, new.cliente_id, new.telefono_id, 'entrada', new.fecha);
  elsif old.salio_en is distinct from new.salio_en then
    update crm_comunidades_v2.miembro_movimiento m set fecha = new.salio_en
     where m.id = (select max(u.id) from crm_comunidades_v2.miembro_movimiento u
                    where u.comunidad_id = new.comunidad_id and u.telefono_id = new.telefono_id and u.tipo = 'salida');
  end if;
  return new;
end;
$f$;
revoke all on function crm_comunidades_v2._anotar_movimiento() from public, anon, authenticated;

drop trigger if exists trg_miembro_movimiento on crm_comunidades_v2.miembro_comunidad;
create trigger trg_miembro_movimiento
  after insert or update of salio_en or delete on crm_comunidades_v2.miembro_comunidad
  for each row execute function crm_comunidades_v2._anotar_movimiento();

-- Punto de partida: solo para quien todavía no tiene ningún movimiento (correrlo de nuevo no duplica).
with sin_historia as (
  select mc.* from crm_comunidades_v2.miembro_comunidad mc
   where not exists (select 1 from crm_comunidades_v2.miembro_movimiento m
                      where m.comunidad_id = mc.comunidad_id and m.telefono_id = mc.telefono_id)
)
insert into crm_comunidades_v2.miembro_movimiento (comunidad_id, cliente_id, telefono_id, tipo, fecha)
select comunidad_id, cliente_id, telefono_id, tipo, f
  from (select comunidad_id, cliente_id, telefono_id, 'entrada' as tipo, fecha as f, 1 as orden from sin_historia
        union all
        select comunidad_id, cliente_id, telefono_id, 'salida', salio_en, 2 from sin_historia where salio_en is not null) x
 order by comunidad_id, telefono_id, orden;
