-- Desafío del día y duelos con resultado validado en el servidor.
--
-- Solo AGREGA cosas nuevas: no cambia ninguna tabla, regla ni función que
-- ya existía. Sigue el mismo estilo que iniciar_ronda / finalizar_ronda:
-- el servidor reparte el tablero, mide el tiempo y repite las jugadas para
-- comprobar que el tablero quedó ordenado. Las jugadas se mandan como en
-- finalizar_ronda: el número de cada ficha que se movió, en orden.
--
-- Para deshacerlo todo: supabase/deshacer_desafio_y_duelos.sql

-- ── Ayudas internas (no se pueden llamar desde el juego) ─────────────

create schema if not exists juego_interno;
revoke all on schema juego_interno from public, anon, authenticated;

-- Mezcla un tablero moviendo el hueco al azar desde el resuelto, igual que
-- iniciar_ronda (así siempre tiene solución), y exige un mínimo de desorden.
create or replace function juego_interno.mezclar(p_tamano integer)
returns integer[]
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_resuelto integer[];
  v_tablero integer[];
  v_vacio integer;
  v_anterior integer;
  v_opciones integer[];
  v_elegida integer;
  v_temporal integer;
  v_distancia integer := 0;
  v_valor integer;
  v_pasos integer;
  v_minima integer;
begin
  if p_tamano is null or p_tamano not between 3 and 5 then
    raise exception 'Tamano invalido';
  end if;

  v_pasos := case p_tamano when 3 then 30 when 4 then 60 else 120 end;
  v_minima := case p_tamano when 3 then 8 when 4 then 12 else 20 end;
  v_resuelto := array(select generate_series(1, p_tamano * p_tamano - 1)) || array[0];

  for v_intento in 1..100 loop
    v_tablero := v_resuelto;
    v_vacio := p_tamano * p_tamano;
    v_anterior := 0;

    for i in 1..v_pasos loop
      v_opciones := array[]::integer[];

      if v_vacio > p_tamano and v_vacio - p_tamano <> v_anterior then
        v_opciones := array_append(v_opciones, v_vacio - p_tamano);
      end if;

      if v_vacio <= p_tamano * (p_tamano - 1) and v_vacio + p_tamano <> v_anterior then
        v_opciones := array_append(v_opciones, v_vacio + p_tamano);
      end if;

      if mod(v_vacio - 1, p_tamano) > 0 and v_vacio - 1 <> v_anterior then
        v_opciones := array_append(v_opciones, v_vacio - 1);
      end if;

      if mod(v_vacio, p_tamano) <> 0 and v_vacio + 1 <> v_anterior then
        v_opciones := array_append(v_opciones, v_vacio + 1);
      end if;

      v_elegida := v_opciones[floor(random() * array_length(v_opciones, 1))::integer + 1];
      v_temporal := v_tablero[v_vacio];
      v_tablero[v_vacio] := v_tablero[v_elegida];
      v_tablero[v_elegida] := v_temporal;
      v_anterior := v_vacio;
      v_vacio := v_elegida;
    end loop;

    v_distancia := 0;

    for j in 1..p_tamano * p_tamano loop
      v_valor := v_tablero[j];

      if v_valor <> 0 then
        v_distancia := v_distancia
          + abs((j - 1) / p_tamano - (v_valor - 1) / p_tamano)
          + abs(mod(j - 1, p_tamano) - mod(v_valor - 1, p_tamano));
      end if;
    end loop;

    exit when v_distancia >= v_minima and v_tablero <> v_resuelto;
  end loop;

  if v_distancia < v_minima or v_tablero = v_resuelto then
    raise exception 'No se pudo generar el tablero';
  end if;

  return v_tablero;
end;
$$;

-- Repite las jugadas (números de ficha) sobre el tablero inicial y dice
-- si queda ordenado. Una jugada imposible da falso.
create or replace function juego_interno.resuelve(
  p_tablero integer[],
  p_tamano integer,
  p_movimientos integer[]
)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_tablero integer[] := p_tablero;
  v_numero integer;
  v_indice integer;
  v_vacio integer;
begin
  if p_movimientos is null
     or coalesce(array_length(p_movimientos, 1), 0) not between 1 and 5000 then
    return false;
  end if;

  foreach v_numero in array p_movimientos loop
    if v_numero is null or v_numero < 1 or v_numero >= p_tamano * p_tamano then
      return false;
    end if;

    v_indice := array_position(v_tablero, v_numero);
    v_vacio := array_position(v_tablero, 0);

    if not (
      (abs(v_indice - v_vacio) = 1 and (v_indice - 1) / p_tamano = (v_vacio - 1) / p_tamano)
      or abs(v_indice - v_vacio) = p_tamano
    ) then
      return false;
    end if;

    v_tablero[v_vacio] := v_numero;
    v_tablero[v_indice] := 0;
  end loop;

  return v_tablero = (array(select generate_series(1, p_tamano * p_tamano - 1)) || array[0]);
end;
$$;

-- El día del desafío se cuenta en la hora de Bolivia
create or replace function juego_interno.hoy()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/La_Paz')::date;
$$;

-- Suma monedas al saldo que ya usa la tienda (monedas_jugador)
create or replace function juego_interno.dar_monedas(p_user_id uuid, p_cantidad integer)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_saldo integer;
begin
  insert into public.monedas_jugador (user_id, saldo, actualizado_en)
  values (p_user_id, greatest(p_cantidad, 0), now())
  on conflict (user_id) do update
    set saldo = public.monedas_jugador.saldo + greatest(excluded.saldo, 0),
        actualizado_en = now()
  returning saldo into v_saldo;

  return v_saldo;
end;
$$;

-- ── Desafío del día ──────────────────────────────────────────────────

create table public.desafios_diarios (
  fecha date primary key,
  tamano integer not null check (tamano between 3 and 5),
  tablero_inicial integer[] not null,
  creado_en timestamptz not null default now()
);

-- Cuándo empezó cada jugador el desafío del día (un intento por día:
-- si recarga la página, el tiempo sigue contando desde la primera vez)
create table public.rondas_desafio (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  fecha date not null references public.desafios_diarios (fecha) on delete cascade,
  iniciado_en timestamptz not null default now(),
  unique (user_id, fecha)
);

create table public.resultados_desafio (
  user_id uuid not null references auth.users (id) on delete cascade,
  fecha date not null references public.desafios_diarios (fecha) on delete cascade,
  movimientos integer not null check (movimientos between 1 and 10000),
  segundos integer not null check (segundos between 0 and 86400),
  monedas integer not null default 0 check (monedas >= 0),
  creado_en timestamptz not null default now(),
  primary key (user_id, fecha)
);

create index resultados_desafio_fecha_idx
  on public.resultados_desafio (fecha, segundos, movimientos);

-- El tablero del día: lo crea el primero que lo pide.
-- El tamaño depende del día de la semana, igual que en puzzles.json
-- (domingo = 0): 3, 4, 3, 4, 3, 4, 5.
create or replace function juego_interno.desafio_de(p_fecha date)
returns public.desafios_diarios
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_desafio public.desafios_diarios;
  v_tamano integer;
begin
  select * into v_desafio from public.desafios_diarios where fecha = p_fecha;
  if found then
    return v_desafio;
  end if;

  v_tamano := (array[3, 4, 3, 4, 3, 4, 5])[extract(dow from p_fecha)::integer + 1];

  insert into public.desafios_diarios (fecha, tamano, tablero_inicial)
  values (p_fecha, v_tamano, juego_interno.mezclar(v_tamano))
  on conflict (fecha) do nothing;

  select * into v_desafio from public.desafios_diarios where fecha = p_fecha;
  return v_desafio;
end;
$$;

-- Para todos, también invitados: así todos juegan el mismo tablero
create or replace function public.tablero_del_dia()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_desafio public.desafios_diarios;
begin
  v_desafio := juego_interno.desafio_de(juego_interno.hoy());

  return jsonb_build_object(
    'fecha', v_desafio.fecha,
    'tamano', v_desafio.tamano,
    'tablero', to_jsonb(v_desafio.tablero_inicial)
  );
end;
$$;

-- Con cuenta: empieza (o sigue) el intento de hoy
create or replace function public.iniciar_desafio()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_desafio public.desafios_diarios;
  v_ronda public.rondas_desafio;
  v_resultado public.resultados_desafio;
begin
  if v_usuario is null then
    raise exception 'Debes iniciar sesion';
  end if;

  v_desafio := juego_interno.desafio_de(juego_interno.hoy());

  select * into v_resultado
  from public.resultados_desafio
  where user_id = v_usuario and fecha = v_desafio.fecha;

  if found then
    return jsonb_build_object(
      'ya_jugado', true,
      'fecha', v_desafio.fecha,
      'tamano', v_desafio.tamano,
      'tablero', to_jsonb(v_desafio.tablero_inicial),
      'movimientos', v_resultado.movimientos,
      'segundos', v_resultado.segundos
    );
  end if;

  insert into public.rondas_desafio (user_id, fecha)
  values (v_usuario, v_desafio.fecha)
  on conflict (user_id, fecha) do nothing;

  select * into v_ronda
  from public.rondas_desafio
  where user_id = v_usuario and fecha = v_desafio.fecha;

  return jsonb_build_object(
    'ya_jugado', false,
    'ronda_id', v_ronda.id,
    'fecha', v_desafio.fecha,
    'tamano', v_desafio.tamano,
    'tablero', to_jsonb(v_desafio.tablero_inicial),
    'iniciado_en', v_ronda.iniciado_en
  );
end;
$$;

-- Con cuenta: guarda el resultado del día (solo el primero cuenta)
-- y da 25 monedas una vez por día
create or replace function public.finalizar_desafio(p_ronda_id uuid, p_movimientos integer[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_ronda public.rondas_desafio;
  v_desafio public.desafios_diarios;
  v_resultado public.resultados_desafio;
  v_segundos integer;
  v_movimientos integer;
  v_monedas integer := 25;
  v_saldo integer;
  v_puesto bigint;
begin
  if v_usuario is null then
    raise exception 'Debes iniciar sesion';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_usuario::text)::bigint);

  select * into v_ronda
  from public.rondas_desafio
  where id = p_ronda_id and user_id = v_usuario;

  if not found then
    raise exception 'Ronda no encontrada';
  end if;

  select * into v_resultado
  from public.resultados_desafio
  where user_id = v_usuario and fecha = v_ronda.fecha;

  if found then
    return jsonb_build_object(
      'nuevo', false,
      'fecha', v_resultado.fecha,
      'movimientos', v_resultado.movimientos,
      'segundos', v_resultado.segundos,
      'monedas_ganadas', 0
    );
  end if;

  select * into v_desafio from public.desafios_diarios where fecha = v_ronda.fecha;

  if not juego_interno.resuelve(v_desafio.tablero_inicial, v_desafio.tamano, p_movimientos) then
    raise exception 'El rompecabezas no esta resuelto';
  end if;

  v_movimientos := array_length(p_movimientos, 1);
  v_segundos := least(
    86400,
    greatest(1, floor(extract(epoch from clock_timestamp() - v_ronda.iniciado_en)))
  )::integer;

  insert into public.resultados_desafio (user_id, fecha, movimientos, segundos, monedas)
  values (v_usuario, v_ronda.fecha, v_movimientos, v_segundos, v_monedas);

  v_saldo := juego_interno.dar_monedas(v_usuario, v_monedas);

  select count(*) + 1 into v_puesto
  from public.resultados_desafio r
  where r.fecha = v_ronda.fecha
    and (r.segundos < v_segundos or (r.segundos = v_segundos and r.movimientos < v_movimientos));

  return jsonb_build_object(
    'nuevo', true,
    'fecha', v_ronda.fecha,
    'movimientos', v_movimientos,
    'segundos', v_segundos,
    'monedas_ganadas', v_monedas,
    'saldo', v_saldo,
    'puesto', v_puesto
  );
end;
$$;

-- Los 10 mejores del día (por defecto, hoy)
create or replace function public.ranking_desafio(p_fecha date default null)
returns table (
  puesto bigint,
  user_id uuid,
  nombre_jugador text,
  movimientos integer,
  segundos integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    row_number() over (order by r.segundos, r.movimientos, r.creado_en, r.user_id),
    r.user_id,
    pr.nombre_jugador,
    r.movimientos,
    r.segundos
  from public.resultados_desafio r
  join public.profiles pr on pr.id = r.user_id
  where r.fecha = coalesce(p_fecha, juego_interno.hoy())
  order by r.segundos, r.movimientos, r.creado_en, r.user_id
  limit 10;
$$;

-- ── Duelos que cuentan (los dos con cuenta) ──────────────────────────

create table public.duelos (
  id uuid primary key default gen_random_uuid(),
  tamano integer not null check (tamano between 3 and 5),
  tablero_inicial integer[] not null,
  anfitrion uuid not null references auth.users (id) on delete cascade,
  invitado uuid references auth.users (id) on delete cascade,
  empieza_en timestamptz not null,
  ganador uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  check (invitado is null or invitado <> anfitrion)
);

create index duelos_anfitrion_idx on public.duelos (anfitrion, creado_en);

create table public.resultados_duelo (
  duelo_id uuid not null references public.duelos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  movimientos integer not null check (movimientos between 1 and 10000),
  tiempo_ms integer not null check (tiempo_ms between 0 and 86400000),
  gano boolean not null,
  monedas integer not null default 0 check (monedas >= 0),
  creado_en timestamptz not null default now(),
  primary key (duelo_id, user_id)
);

create index resultados_duelo_usuario_idx on public.resultados_duelo (user_id, creado_en);

-- El anfitrión pide el tablero. La carrera empieza en 3 segundos (la
-- cuenta regresiva) y el tiempo de los dos se mide desde ese momento.
create or replace function public.crear_duelo(p_tamano integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_creados integer;
  v_tablero integer[];
  v_empieza timestamptz;
  v_id uuid;
begin
  if v_usuario is null then
    raise exception 'Debes iniciar sesion';
  end if;

  if p_tamano is null or p_tamano not between 3 and 5 then
    raise exception 'Tamano invalido';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_usuario::text)::bigint);

  select count(*) into v_creados
  from public.duelos
  where anfitrion = v_usuario and creado_en >= now() - interval '1 hour';

  if v_creados >= 30 then
    raise exception 'Has alcanzado el limite de 30 duelos por hora';
  end if;

  v_tablero := juego_interno.mezclar(p_tamano);
  v_empieza := clock_timestamp() + interval '3 seconds';

  insert into public.duelos (tamano, tablero_inicial, anfitrion, empieza_en)
  values (p_tamano, v_tablero, v_usuario, v_empieza)
  returning id into v_id;

  return jsonb_build_object(
    'duelo_id', v_id,
    'tamano', p_tamano,
    'tablero', to_jsonb(v_tablero),
    'empieza_en', v_empieza
  );
end;
$$;

-- El rival entra al duelo con el id que le mandó el anfitrión
create or replace function public.unirse_duelo(p_duelo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_duelo public.duelos;
begin
  if v_usuario is null then
    raise exception 'Debes iniciar sesion';
  end if;

  select * into v_duelo from public.duelos where id = p_duelo_id for update;

  if not found then
    raise exception 'Duelo no encontrado';
  end if;

  if v_duelo.anfitrion = v_usuario then
    raise exception 'No puedes jugar contra ti mismo';
  end if;

  if v_duelo.invitado is null then
    if clock_timestamp() > v_duelo.empieza_en + interval '1 minute' then
      raise exception 'El duelo ya empezo';
    end if;

    update public.duelos set invitado = v_usuario where id = v_duelo.id;
  elsif v_duelo.invitado <> v_usuario then
    raise exception 'El duelo ya tiene dos jugadores';
  end if;

  return jsonb_build_object(
    'duelo_id', v_duelo.id,
    'tamano', v_duelo.tamano,
    'tablero', to_jsonb(v_duelo.tablero_inicial),
    'empieza_en', v_duelo.empieza_en
  );
end;
$$;

-- Cada uno manda sus jugadas al terminar. Gana el primero que llega con
-- el tablero de verdad ordenado. El ganador recibe monedas según el
-- tamaño (15, 30 o 50), con un máximo de 100 por día ganadas en duelos.
create or replace function public.finalizar_duelo(p_duelo_id uuid, p_movimientos integer[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_duelo public.duelos;
  v_previo public.resultados_duelo;
  v_ms integer;
  v_movimientos integer;
  v_gano boolean;
  v_monedas integer := 0;
  v_hoy integer;
  v_saldo integer;
begin
  if v_usuario is null then
    raise exception 'Debes iniciar sesion';
  end if;

  select * into v_duelo from public.duelos where id = p_duelo_id for update;

  if not found then
    raise exception 'Duelo no encontrado';
  end if;

  if v_duelo.invitado is null or v_usuario not in (v_duelo.anfitrion, v_duelo.invitado) then
    raise exception 'No juegas en este duelo';
  end if;

  select * into v_previo
  from public.resultados_duelo
  where duelo_id = v_duelo.id and user_id = v_usuario;

  if found then
    return jsonb_build_object(
      'gano', v_previo.gano,
      'tiempo_ms', v_previo.tiempo_ms,
      'movimientos', v_previo.movimientos,
      'monedas_ganadas', v_previo.monedas
    );
  end if;

  if not juego_interno.resuelve(v_duelo.tablero_inicial, v_duelo.tamano, p_movimientos) then
    raise exception 'El rompecabezas no esta resuelto';
  end if;

  v_ms := least(
    86400000,
    floor(extract(epoch from clock_timestamp() - v_duelo.empieza_en) * 1000)
  )::integer;

  if v_ms <= 0 then
    raise exception 'El duelo todavia no empezaba';
  end if;

  v_movimientos := array_length(p_movimientos, 1);
  v_gano := v_duelo.ganador is null;

  if v_gano then
    update public.duelos set ganador = v_usuario where id = v_duelo.id;

    select coalesce(sum(monedas), 0) into v_hoy
    from public.resultados_duelo
    where user_id = v_usuario and creado_en >= now() - interval '24 hours';

    v_monedas := greatest(
      0,
      least(case v_duelo.tamano when 3 then 15 when 4 then 30 else 50 end, 100 - v_hoy)
    );
  end if;

  insert into public.resultados_duelo (duelo_id, user_id, movimientos, tiempo_ms, gano, monedas)
  values (v_duelo.id, v_usuario, v_movimientos, v_ms, v_gano, v_monedas);

  v_saldo := juego_interno.dar_monedas(v_usuario, v_monedas);

  return jsonb_build_object(
    'gano', v_gano,
    'tiempo_ms', v_ms,
    'movimientos', v_movimientos,
    'monedas_ganadas', v_monedas,
    'saldo', v_saldo
  );
end;
$$;

-- Los 10 con más victorias en duelos
create or replace function public.ranking_duelos()
returns table (
  puesto bigint,
  user_id uuid,
  nombre_jugador text,
  victorias bigint,
  duelos bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with totales as (
    select
      r.user_id,
      count(*) filter (where r.gano) as victorias,
      count(*) as duelos,
      min(r.creado_en) filter (where r.gano) as primera
    from public.resultados_duelo r
    group by r.user_id
  )
  select
    row_number() over (order by t.victorias desc, t.duelos, t.primera, t.user_id),
    t.user_id,
    pr.nombre_jugador,
    t.victorias,
    t.duelos
  from totales t
  join public.profiles pr on pr.id = t.user_id
  where t.victorias > 0
  order by t.victorias desc, t.duelos, t.primera, t.user_id
  limit 10;
$$;

-- ── Permisos ──────────────────────────────────────────────────────────
-- Las tablas nuevas no se leen ni se escriben directo: todo pasa por las
-- funciones de arriba (como config_recompensas en la base original).

alter table public.desafios_diarios enable row level security;
alter table public.rondas_desafio enable row level security;
alter table public.resultados_desafio enable row level security;
alter table public.duelos enable row level security;
alter table public.resultados_duelo enable row level security;

revoke all on table
  public.desafios_diarios,
  public.rondas_desafio,
  public.resultados_desafio,
  public.duelos,
  public.resultados_duelo
from anon, authenticated;

revoke execute on all functions in schema juego_interno from public, anon, authenticated;

revoke execute on function
  public.tablero_del_dia(),
  public.iniciar_desafio(),
  public.finalizar_desafio(uuid, integer[]),
  public.ranking_desafio(date),
  public.crear_duelo(integer),
  public.unirse_duelo(uuid),
  public.finalizar_duelo(uuid, integer[]),
  public.ranking_duelos()
from public, anon, authenticated;

-- Cualquiera (también invitados) puede ver el tablero del día y los rankings
grant execute on function
  public.tablero_del_dia(),
  public.ranking_desafio(date),
  public.ranking_duelos()
to anon, authenticated;

-- Jugar y guardar resultados, solo con cuenta
grant execute on function
  public.iniciar_desafio(),
  public.finalizar_desafio(uuid, integer[]),
  public.crear_duelo(integer),
  public.unirse_duelo(uuid),
  public.finalizar_duelo(uuid, integer[])
to authenticated;
