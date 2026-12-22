-- Editar solo con Google y límites en los datos (2026-12-22).

-- Editor = cuenta de fjm_editores cuya sesión se abrió con Google (oauth).
-- Una sesión abierta con contraseña o enlace de correo solo puede ver.
create or replace function public.fjm_es_editor() returns boolean
  language sql stable set search_path = ''
  as $$ select coalesce((select auth.jwt()) -> 'amr', '[]'::jsonb) @> '[{"method":"oauth"}]'::jsonb
    and exists (select 1 from public.fjm_editores e where e.user_id = (select auth.uid())) $$;

create or replace function public.fjm_registrar_lectura_ia() returns text
  language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.fjm_es_editor() then
    return 'no_editor';
  end if;
  perform pg_advisory_xact_lock(hashtext('fjm_uso_ia:' || v_uid::text));
  if (select count(*) from public.fjm_uso_ia u where u.user_id = v_uid and u.creado_en > now() - interval '24 hours') >= 30 then
    return 'limite';
  end if;
  insert into public.fjm_uso_ia (user_id) values (v_uid);
  return 'ok';
end $$;

-- Mismos límites que validarImportacion() en index.html
alter table public.fjm_partidos
  add constraint fjm_partidos_id_ck check (id ~ '^\d{4}-\d{2}-\d{2}$'),
  add constraint fjm_partidos_textos_ck check (length(convocatoria_texto) <= 5000 and length(incidencias) <= 5000),
  add constraint fjm_partidos_goles_ck check (goles_azul between 0 and 99 and goles_rojo between 0 and 99),
  add constraint fjm_partidos_colores_ck check (
    color_azul in ('azul','rojo','blanco','blaugrana','amarillo','verde','naranja','morado','negro') and
    color_rojo in ('azul','rojo','blanco','blaugrana','amarillo','verde','naranja','morado','negro'));
alter table public.fjm_alineaciones
  add constraint fjm_alineaciones_id_ck check (id ~ '^\d{4}-\d{2}-\d{2}-v\d{1,3}$'),
  add constraint fjm_alineaciones_foto_ck check (imagen_url like 'https://fxgjzfpasyxwiegmiwzb.supabase.co/storage/v1/object/public/fjm-alineaciones/%');
alter table public.fjm_jugadores
  add constraint fjm_jugadores_textos_ck check (length(nombre_display) <= 80 and length(alias) <= 80);
alter table public.fjm_jugadores_alineacion
  add constraint fjm_jugadores_alineacion_textos_ck check (length(nombre) <= 80 and length(posicion) <= 20 and length(equipo) <= 20);
alter table public.fjm_cambios
  add constraint fjm_cambios_textos_ck check (length(jugador_baja) <= 80 and length(jugador_entra) <= 80 and length(motivo) <= 500);
alter table public.fjm_estadisticas_partido_jugador
  add constraint fjm_estadisticas_valores_ck check (length(jugador) <= 80 and minutos_jugados between 0 and 200 and goles between 0 and 99);
