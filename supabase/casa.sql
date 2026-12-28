-- ============================================================
-- Permisos por persona + gastos de la casa
-- Correr en Supabase Dashboard > SQL Editor > New query > Run
-- Es idempotente: se puede correr más de una vez sin romper nada.
-- Requiere los demás archivos de supabase/ ya corridos. OBLIGATORIO antes de
-- desplegar el código que lo usa. Con el código anterior la app sigue andando.
--
-- 1. `personas`: quién puede entrar y con qué permisos. Una cuenta de Supabase
--    Auth sin fila acá, o con `activo` en false, no ve ni toca nada.
-- 2. `transacciones.es_casa`: marca de gasto compartido.
-- 3. `gastos_casa()`: lo único que deja ver filas de otra persona, y sólo las
--    marcadas. Las políticas de `transacciones` NO se abren: las consultas de
--    la app no filtran por usuario (confían en RLS), y con un SELECT compartido
--    los gastos del otro entrarían en tu balance, tu meta y tu CSV.
--
-- Sólo agrega: ninguna fila existente cambia ni se borra. Va todo en una
-- transacción: si algo falla, no queda nada a medias.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. Personas y permisos
-- ------------------------------------------------------------
create table if not exists public.personas (
  usuario_id      uuid primary key references auth.users (id) on delete cascade,
  nombre          text not null check (char_length(trim(nombre)) between 1 and 40),
  es_admin        boolean not null default false,
  activo          boolean not null default false,
  en_casa         boolean not null default false,
  puede_importar  boolean not null default false,
  created_at      timestamptz not null default now(),
  constraint personas_admin_activo check (activo or not es_admin)
);

comment on table public.personas is
  'Quién puede entrar a la app y con qué permisos. Sin fila activa no hay acceso.';

-- El administrador inicial: la única cuenta que tiene movimientos. Va antes de
-- activar la regla de acceso, para que nadie quede afuera de sus datos. Si no
-- hay exactamente una, corta y no cambia nada.
do $$
declare
  cuentas integer;
begin
  if not exists (select 1 from public.personas where es_admin) then
    select count(distinct usuario_id) into cuentas from public.transacciones;
    if cuentas <> 1 then
      raise exception
        'Se esperaba una sola cuenta con movimientos y hay %. No se cambió nada.', cuentas;
    end if;
    insert into public.personas
      (usuario_id, nombre, es_admin, activo, en_casa, puede_importar)
    select distinct usuario_id, 'Administrador', true, true, true, true
      from public.transacciones
    on conflict (usuario_id) do update
      set es_admin = true, activo = true, en_casa = true, puede_importar = true;
  end if;
end;
$$;

-- Las funciones internas van en un esquema que la API no expone.
create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated;

-- ¿La persona de la sesión tiene este permiso? security definer: tiene que
-- poder leer `personas` desde las políticas, también desde la de `personas`.
create or replace function privado.tiene_permiso(permiso text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.personas p
     where p.usuario_id = auth.uid()
       and p.activo
       and case permiso
             when 'entrar'   then true
             when 'admin'    then p.es_admin
             when 'casa'     then p.en_casa
             when 'importar' then p.puede_importar
             else false
           end
  );
$$;

revoke all on function privado.tiene_permiso(text) from public;
grant execute on function privado.tiene_permiso(text) to authenticated;

-- `personas` se lee por la API (cada uno su fila) y se escribe sólo por
-- `guardar_persona`, que no deja tocar `es_admin`.
alter table public.personas enable row level security;
alter table public.personas force row level security;
revoke all on public.personas from anon, authenticated;
grant select on public.personas to authenticated;

drop policy if exists "personas_select_propia" on public.personas;
create policy "personas_select_propia"
  on public.personas
  for select
  to authenticated
  using ((select auth.uid()) = usuario_id);

-- Todas las cuentas, tengan permisos o no. Sólo para el administrador.
create or replace function public.listar_personas()
returns table (
  usuario_id uuid, email text, nombre text, es_admin boolean,
  activo boolean, en_casa boolean, puede_importar boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.email::text, coalesce(p.nombre, ''), coalesce(p.es_admin, false),
         coalesce(p.activo, false), coalesce(p.en_casa, false),
         coalesce(p.puede_importar, false)
    from auth.users u
    left join public.personas p on p.usuario_id = u.id
   where privado.tiene_permiso('admin')
   order by coalesce(p.es_admin, false) desc, u.created_at, u.id;
$$;

create or replace function public.guardar_persona(
  p_usuario_id uuid, p_nombre text, p_activo boolean,
  p_en_casa boolean, p_puede_importar boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not privado.tiene_permiso('admin') then
    raise exception 'Sólo el administrador puede cambiar permisos.' using errcode = '42501';
  end if;
  -- Al administrador no se le puede quitar el acceso: lo frena además el CHECK.
  insert into public.personas (usuario_id, nombre, activo, en_casa, puede_importar)
  values (p_usuario_id, trim(p_nombre), p_activo, p_en_casa, p_puede_importar)
  on conflict (usuario_id) do update
    set nombre = excluded.nombre, activo = excluded.activo,
        en_casa = excluded.en_casa, puede_importar = excluded.puede_importar;
end;
$$;

-- Regla de acceso: se suma (restrictive = AND) a las políticas de cada tabla.
do $$
declare
  tabla text;
begin
  foreach tabla in array array[
    'transacciones', 'categorias', 'presupuestos', 'metas_ahorro',
    'reglas_categoria', 'comercios_fijos', 'importaciones', 'resumenes_importados'
  ] loop
    execute format('drop policy if exists "acceso_activo" on public.%I', tabla);
    execute format(
      'create policy "acceso_activo" on public.%I as restrictive for all to authenticated
         using ((select privado.tiene_permiso(''entrar'')))
         with check ((select privado.tiene_permiso(''entrar'')))', tabla);
  end loop;
end;
$$;

-- Importar gasta en la API de Claude: sin permiso no se registra el intento.
drop policy if exists "importaciones_con_permiso" on public.importaciones;
create policy "importaciones_con_permiso"
  on public.importaciones
  as restrictive
  for insert
  to authenticated
  with check ((select privado.tiene_permiso('importar')));

-- ------------------------------------------------------------
-- 2. La marca en transacciones
-- ------------------------------------------------------------
alter table public.transacciones
  add column if not exists es_casa boolean not null default false;

comment on column public.transacciones.es_casa is
  'Gasto de la casa: lo ven quienes viven en la casa (gastos_casa). No cambia totales personales.';

-- Misma regla que `admiteCasa` en la app.
alter table public.transacciones
  drop constraint if exists transacciones_casa_solo_gasto;
alter table public.transacciones
  add constraint transacciones_casa_solo_gasto
    check (
      not es_casa
      or (tipo = 'egreso' and categoria is distinct from 'Ajustes tarjeta')
    );

create index if not exists transacciones_casa_fecha_idx
  on public.transacciones (fecha desc) where es_casa;

-- ------------------------------------------------------------
-- 3. Lo que se comparte
-- security definer: saltea RLS a propósito, así que el filtro va acá adentro.
-- No devuelve `cuenta`, `origen` ni `es_fijo`: no hacen falta para la casa.
-- ------------------------------------------------------------
create or replace function public.gastos_casa(desde date, hasta date)
returns table (
  id uuid, fecha date, descripcion text, monto numeric, categoria text, usuario_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.fecha, t.descripcion, t.monto, t.categoria, t.usuario_id
    from public.transacciones t
    join public.personas p on p.usuario_id = t.usuario_id
   where t.es_casa
     and p.activo and p.en_casa
     and privado.tiene_permiso('casa')
     and t.fecha >= desde and t.fecha < hasta
   order by t.fecha desc, t.created_at desc, t.id desc;
$$;

-- Quiénes viven en la casa: también los que todavía no pusieron nada.
create or replace function public.personas_casa()
returns table (usuario_id uuid, nombre text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.usuario_id, p.nombre
    from public.personas p
   where p.activo and p.en_casa and privado.tiene_permiso('casa')
   order by p.created_at, p.usuario_id;
$$;

revoke all on function public.listar_personas() from public, anon;
revoke all on function public.guardar_persona(uuid, text, boolean, boolean, boolean) from public, anon;
revoke all on function public.gastos_casa(date, date) from public, anon;
revoke all on function public.personas_casa() from public, anon;
grant execute on function public.listar_personas() to authenticated;
grant execute on function public.guardar_persona(uuid, text, boolean, boolean, boolean) to authenticated;
grant execute on function public.gastos_casa(date, date) to authenticated;
grant execute on function public.personas_casa() to authenticated;

commit;

-- Que la API vea la columna y las funciones nuevas sin esperar.
notify pgrst, 'reload schema';
