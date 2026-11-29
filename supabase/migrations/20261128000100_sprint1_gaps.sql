-- Sprint 1: cierre de brechas de criterios de aceptación.
-- Proveedores (contacto/estado), productos (vencimiento), inventario (stock máximo),
-- clientes (campos del AC), bloqueo de login y ajuste de inventario con movimiento.

-- ==========================================================
-- Proveedores
-- ==========================================================
alter table public.proveedores add column if not exists contacto text;
alter table public.proveedores add column if not exists estado boolean not null default true;

-- ==========================================================
-- Productos e inventario
-- ==========================================================
alter table public.productos add column if not exists fecha_vencimiento date;
alter table public.inventario add column if not exists stock_maximo integer not null default 0;

alter table public.inventario drop constraint if exists inventario_stock_maximo_check;
alter table public.inventario
  add constraint inventario_stock_maximo_check check (stock_maximo >= 0);

-- ==========================================================
-- Clientes: campos del AC (aditivo, conserva columnas legado)
-- ==========================================================
alter table public.clientes add column if not exists codigo text;
alter table public.clientes add column if not exists nombres text;
alter table public.clientes add column if not exists apellidos text;
alter table public.clientes add column if not exists direccion text;
alter table public.clientes add column if not exists ruc text;
alter table public.clientes add column if not exists dni text;
alter table public.clientes add column if not exists tipo_cliente text;
alter table public.clientes add column if not exists estado boolean not null default true;

update public.clientes set
  nombres = coalesce(
    nullif(split_part(trim(nombres_razon_social), ' ', 1), ''),
    nombres_razon_social
  ),
  apellidos = coalesce(
    nullif(
      trim(substr(trim(nombres_razon_social), length(split_part(trim(nombres_razon_social), ' ', 1)) + 1)),
      ''
    ),
    ''
  ),
  dni = case when tipo_documento = 'DNI' then numero_documento end,
  ruc = case when tipo_documento = 'RUC' then numero_documento end,
  tipo_cliente = case when tipo_documento = 'RUC' then 'Empresa' else 'Persona' end
where codigo is null;

create unique index if not exists clientes_codigo_unique on public.clientes(codigo);
create unique index if not exists clientes_dni_unique on public.clientes(dni) where dni is not null;
create unique index if not exists clientes_ruc_unique on public.clientes(ruc) where ruc is not null;

-- ==========================================================
-- Bloqueo de login tras 3 intentos fallidos
-- ==========================================================
create table if not exists public.login_attempts (
  identifier text primary key,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from public, anon, authenticated;

create or replace function public.pre_login_check(p_identifier text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_estado boolean;
  v_attempts integer;
  v_locked_until timestamptz;
begin
  select e.email, e.estado
  into v_email, v_estado
  from public.empleados e
  where e.auth_user_id is not null
    and (
      lower(e.usuario) = lower(p_identifier)
      or lower(e.email) = lower(p_identifier)
      or e.documento_identidad = p_identifier
    )
  limit 1;

  select failed_attempts, locked_until
  into v_attempts, v_locked_until
  from public.login_attempts
  where identifier = lower(coalesce(p_identifier, ''));

  return jsonb_build_object(
    'email', v_email,
    'estado', coalesce(v_estado, false),
    'failed_attempts', coalesce(v_attempts, 0),
    'locked_until', v_locked_until
  );
end;
$$;

create or replace function public.register_failed_login(p_identifier text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempts integer;
  v_locked_until timestamptz;
begin
  insert into public.login_attempts (identifier, failed_attempts)
  values (lower(coalesce(p_identifier, '')), 1)
  on conflict (identifier) do update
    set failed_attempts = login_attempts.failed_attempts + 1,
        updated_at = now()
  returning failed_attempts into v_attempts;

  if v_attempts >= 3 then
    update public.login_attempts
    set locked_until = now() + interval '15 minutes',
        updated_at = now()
    where identifier = lower(coalesce(p_identifier, ''))
    returning locked_until into v_locked_until;
  end if;

  return jsonb_build_object(
    'failed_attempts', v_attempts,
    'locked_until', v_locked_until
  );
end;
$$;

create or replace function public.reset_login_attempts(p_identifier text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.login_attempts
  where identifier = lower(coalesce(p_identifier, ''));
$$;

revoke all on function public.pre_login_check(text) from public;
revoke all on function public.register_failed_login(text) from public;
revoke all on function public.reset_login_attempts(text) from public;
grant execute on function public.pre_login_check(text) to anon, authenticated;
grant execute on function public.register_failed_login(text) to anon, authenticated;
grant execute on function public.reset_login_attempts(text) to anon, authenticated;

-- ==========================================================
-- Ajuste de inventario que registra movimiento (auditoría)
-- ==========================================================
create or replace function public.adjust_inventory(
  p_variant_id bigint,
  p_stock_actual integer,
  p_stock_minimo integer,
  p_stock_maximo integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee_id bigint := public.current_employee_id();
  v_existing public.inventario%rowtype;
  v_delta integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede ajustar inventario';
  end if;
  if p_stock_actual is null or p_stock_actual < 0
     or p_stock_minimo is null or p_stock_minimo < 0
     or coalesce(p_stock_maximo, 0) < 0 then
    raise exception 'Valores de stock inválidos';
  end if;
  if coalesce(p_stock_maximo, 0) > 0 and p_stock_actual > p_stock_maximo then
    raise exception 'El stock actual no puede superar el stock máximo';
  end if;

  select *
  into v_existing
  from public.inventario
  where id_variante = p_variant_id
  for update;

  if found then
    v_delta := p_stock_actual - v_existing.stock_actual;
    update public.inventario
    set stock_actual = p_stock_actual,
        stock_minimo = p_stock_minimo,
        stock_maximo = coalesce(p_stock_maximo, 0)
    where id_variante = p_variant_id;
  else
    v_delta := p_stock_actual;
    insert into public.inventario (id, id_variante, stock_actual, stock_minimo, stock_maximo)
    values (public.app_next_id(), p_variant_id, p_stock_actual, p_stock_minimo, coalesce(p_stock_maximo, 0));
  end if;

  if v_delta <> 0 then
    insert into public.movimientos_inventario
      (id, id_variante, tipo, cantidad, motivo, referencia, id_empleado)
    values
      (public.app_next_id(), p_variant_id, 'ajuste', abs(v_delta), 'Ajuste de inventario', 'Ajuste', v_employee_id);
  end if;

  return jsonb_build_object(
    'id_variante', p_variant_id,
    'stock_actual', p_stock_actual,
    'stock_minimo', p_stock_minimo,
    'stock_maximo', coalesce(p_stock_maximo, 0)
  );
end;
$$;

revoke all on function public.adjust_inventory(bigint, integer, integer, integer) from public, anon;
grant execute on function public.adjust_inventory(bigint, integer, integer, integer) to authenticated;
