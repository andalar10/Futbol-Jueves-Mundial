-- Fútbol Jueves Mundial en `andalar-projects`. Todo con prefijo fjm_.
-- Ver: cualquiera. Modificar: solo las cuentas de fjm_editores.

create table public.fjm_editores (
  user_id uuid primary key references auth.users(id) on delete cascade,
  creado_en timestamptz not null default now()
);
create table public.fjm_jugadores (
  id uuid primary key default gen_random_uuid(),
  nombre_display text not null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  alias text
);
create table public.fjm_partidos (
  id text primary key,
  fecha date not null unique,
  convocatoria_texto text,
  convocatoria_fecha_mensaje timestamptz,
  es_borrador boolean not null default true,
  created_at timestamptz not null default now(),
  goles_azul integer,
  goles_rojo integer,
  incidencias text,
  color_azul text not null default 'azul',
  color_rojo text not null default 'rojo'
);
create table public.fjm_alineaciones (
  id text primary key,
  partido_id text not null references public.fjm_partidos(id) on delete cascade,
  version integer not null,
  valida boolean not null default true,
  fecha_mensaje timestamptz not null default now(),
  imagen_path text,
  imagen_url text,
  created_at timestamptz not null default now(),
  unique (partido_id, version)
);
create table public.fjm_jugadores_alineacion (
  id bigint generated always as identity primary key,
  alineacion_id text not null references public.fjm_alineaciones(id) on delete cascade,
  nombre text not null,
  posicion text,
  equipo text,
  jugador_id uuid references public.fjm_jugadores(id) on delete set null
);
create table public.fjm_cambios (
  id bigint generated always as identity primary key,
  alineacion_id text not null references public.fjm_alineaciones(id) on delete cascade,
  jugador_baja text not null,
  jugador_entra text,
  motivo text
);
create table public.fjm_estadisticas_partido_jugador (
  id bigint generated always as identity primary key,
  partido_id text not null references public.fjm_partidos(id) on delete cascade,
  jugador text not null,
  minutos_jugados integer not null default 60,
  goles integer not null default 0,
  tarjeta_amarilla boolean not null default false,
  tarjeta_roja boolean not null default false,
  created_at timestamptz not null default now(),
  jugador_id uuid references public.fjm_jugadores(id) on delete set null
);
create table public.fjm_uso_ia (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  creado_en timestamptz not null default now()
);

create unique index fjm_jugadores_nombre_alias_uq on public.fjm_jugadores (lower(trim(nombre_display)), lower(coalesce(trim(alias), '')));
create index fjm_jugadores_alineacion_ali_idx on public.fjm_jugadores_alineacion (alineacion_id);
create index fjm_jugadores_alineacion_jug_idx on public.fjm_jugadores_alineacion (jugador_id);
create index fjm_cambios_ali_idx on public.fjm_cambios (alineacion_id);
create unique index fjm_estadisticas_jugadorid_uq on public.fjm_estadisticas_partido_jugador (partido_id, jugador_id) where jugador_id is not null;
create unique index fjm_estadisticas_nombre_uq on public.fjm_estadisticas_partido_jugador (partido_id, jugador) where jugador_id is null;
create index fjm_estadisticas_jug_idx on public.fjm_estadisticas_partido_jugador (jugador_id);
create index fjm_uso_ia_usuario_idx on public.fjm_uso_ia (user_id, creado_en);

-- Al guardar una alineación vigente, las anteriores del mismo partido dejan de serlo
create function public.fjm_invalidar_version_anterior() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if new.valida then
    update public.fjm_alineaciones set valida = false
     where partido_id = new.partido_id and id <> new.id and valida;
  end if;
  return new;
end $$;
revoke execute on function public.fjm_invalidar_version_anterior() from public, anon, authenticated;
create trigger fjm_trg_invalidar_version_anterior after insert on public.fjm_alineaciones
  for each row execute function public.fjm_invalidar_version_anterior();

create view public.fjm_estadisticas_jugadores with (security_invoker = true) as
select coalesce(max(j.nombre_display || coalesce(' (' || nullif(trim(j.alias), '') || ')', '')), max(ja.nombre)) as nombre,
  count(distinct p.id) as partidos_jugados,
  count(distinct case when (ja.equipo = 'azul' and p.goles_azul > p.goles_rojo) or (ja.equipo = 'rojo' and p.goles_rojo > p.goles_azul) then p.id end) as victorias,
  count(distinct case when p.goles_azul = p.goles_rojo then p.id end) as empates,
  count(distinct case when (ja.equipo = 'azul' and p.goles_azul < p.goles_rojo) or (ja.equipo = 'rojo' and p.goles_rojo < p.goles_azul) then p.id end) as derrotas
from public.fjm_jugadores_alineacion ja
  join public.fjm_alineaciones a on a.id = ja.alineacion_id and a.valida
  join public.fjm_partidos p on p.id = a.partido_id
  left join public.fjm_jugadores j on j.id = ja.jugador_id
group by coalesce(ja.jugador_id::text, ja.nombre);

create view public.fjm_estadisticas_goles_tarjetas with (security_invoker = true) as
select coalesce(max(j.nombre_display || coalesce(' (' || nullif(trim(j.alias), '') || ')', '')), max(e.jugador)) as jugador,
  sum(e.goles) as goles_totales,
  sum(case when e.tarjeta_amarilla then 1 else 0 end) as amarillas,
  sum(case when e.tarjeta_roja then 1 else 0 end) as rojas,
  sum(e.minutos_jugados) as minutos_totales,
  count(*) as partidos_con_datos
from public.fjm_estadisticas_partido_jugador e
  left join public.fjm_jugadores j on j.id = e.jugador_id
group by coalesce(e.jugador_id::text, e.jugador);

-- Permisos -------------------------------------------------------------------
alter table public.fjm_editores enable row level security;
revoke all on public.fjm_editores from anon, authenticated;
grant select on public.fjm_editores to authenticated;
create policy fjm_editores_yo on public.fjm_editores for select to authenticated using (user_id = (select auth.uid()));

create function public.fjm_es_editor() returns boolean
  language sql stable set search_path = ''
  as $$ select exists (select 1 from public.fjm_editores e where e.user_id = (select auth.uid())) $$;
revoke execute on function public.fjm_es_editor() from public, anon;
grant execute on function public.fjm_es_editor() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['fjm_partidos','fjm_alineaciones','fjm_jugadores_alineacion','fjm_cambios',
                           'fjm_estadisticas_partido_jugador','fjm_jugadores'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy fjm_leer on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy fjm_insertar on public.%I for insert to authenticated with check ((select public.fjm_es_editor()))', t);
    execute format('create policy fjm_modificar on public.%I for update to authenticated using ((select public.fjm_es_editor())) with check ((select public.fjm_es_editor()))', t);
    execute format('create policy fjm_borrar on public.%I for delete to authenticated using ((select public.fjm_es_editor()))', t);
  end loop;
end $$;
revoke all on public.fjm_estadisticas_jugadores, public.fjm_estadisticas_goles_tarjetas from anon, authenticated;
grant select on public.fjm_estadisticas_jugadores, public.fjm_estadisticas_goles_tarjetas to anon, authenticated;

-- Fotos: visibles por su enlace; listar, subir y borrar, solo editores ---------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fjm-alineaciones', 'fjm-alineaciones', true, 5242880, array['image/jpeg']);
create policy fjm_fotos_editor on storage.objects for all to authenticated
  using (bucket_id = 'fjm-alineaciones' and (select public.fjm_es_editor()))
  with check (bucket_id = 'fjm-alineaciones' and (select public.fjm_es_editor()));

-- Lecturas con IA: 30 al día por editor. Devuelve 'ok', 'no_editor' o 'limite' --
alter table public.fjm_uso_ia enable row level security;
revoke all on public.fjm_uso_ia from anon, authenticated;
create function public.fjm_registrar_lectura_ia() returns text
  language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not exists (select 1 from public.fjm_editores e where e.user_id = v_uid) then
    return 'no_editor';
  end if;
  perform pg_advisory_xact_lock(hashtext('fjm_uso_ia:' || v_uid::text));
  if (select count(*) from public.fjm_uso_ia u where u.user_id = v_uid and u.creado_en > now() - interval '24 hours') >= 30 then
    return 'limite';
  end if;
  insert into public.fjm_uso_ia (user_id) values (v_uid);
  return 'ok';
end $$;
revoke execute on function public.fjm_registrar_lectura_ia() from public, anon;
grant execute on function public.fjm_registrar_lectura_ia() to authenticated;

-- Primer editor
do $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = 'andalar.soft@gmail.com';
  if v_id is null then raise exception 'No existe la cuenta del editor: no se ha creado nada'; end if;
  insert into public.fjm_editores (user_id) values (v_id);
end $$;
