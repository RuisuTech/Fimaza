-- Bloque A: gestión de cuentas y políticas de seguridad.

alter table public.empleados add column if not exists created_at timestamptz not null default now();
alter table public.empleados
  add column if not exists modulos text[] not null default '{}'::text[];

insert into public.cargos (id, nombre_cargo, descripcion, estado)
values (4, 'Jefe de Ventas', 'Supervisión de ventas, cotizaciones y reportes', true)
on conflict (id) do nothing;

update public.empleados
set modulos = case
  when id_cargo = 1 then array['Ventas', 'Compras', 'Almacen']::text[]
  when id_cargo = 2 then array['Ventas']::text[]
  when id_cargo = 3 then array['Almacen']::text[]
  when id_cargo = 4 then array['Ventas', 'Compras']::text[]
  else '{}'::text[]
end
where coalesce(array_length(modulos, 1), 0) = 0;

-- Políticas de seguridad configurables
create table if not exists public.security_policies (
  id integer primary key default 1 check (id = 1),
  max_failed_attempts integer not null default 3 check (max_failed_attempts between 1 and 20),
  lockout_minutes integer not null default 15 check (lockout_minutes between 1 and 1440),
  password_change_days integer not null default 90 check (password_change_days between 0 and 3650),
  updated_at timestamptz not null default now(),
  updated_by bigint references public.empleados(id)
);

insert into public.security_policies (id) values (1) on conflict (id) do nothing;

alter table public.security_policies enable row level security;
grant select on public.security_policies to authenticated;

drop policy if exists security_policies_admin on public.security_policies;
create policy security_policies_admin
on public.security_policies
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Auditoría de operaciones de cuenta y seguridad
create or replace function public.log_audit(p_tipo_accion text, p_detalle text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee_id bigint := public.current_employee_id();
begin
  if v_employee_id is null then
    return;
  end if;

  insert into public.auditoria_sesion (id, id_empleado, tipo_accion, detalle, fecha)
  values (
    public.app_next_id(),
    v_employee_id,
    left(coalesce(p_tipo_accion, 'ACCION'), 60),
    left(coalesce(p_detalle, ''), 1000),
    now()
  );
end;
$$;

revoke all on function public.log_audit(text, text) from public, anon;
grant execute on function public.log_audit(text, text) to authenticated;

create or replace function public.audit_employee_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee_id bigint := public.current_employee_id();
  v_row jsonb;
begin
  if v_employee_id is null then
    return coalesce(new, old);
  end if;

  v_row := to_jsonb(coalesce(new, old));

  insert into public.auditoria_sesion (id, id_empleado, tipo_accion, detalle, fecha)
  values (
    public.app_next_id(),
    v_employee_id,
    'EMPLEADO_' || TG_OP,
    left(v_row::text, 1000),
    now()
  );

  return coalesce(new, old);
end;
$$;

revoke all on function public.audit_employee_change() from public, anon, authenticated;
drop trigger if exists audit_empleados on public.empleados;
create trigger audit_empleados
after insert or update or delete on public.empleados
for each row execute function public.audit_employee_change();

-- Permisos del usuario autenticado
create or replace function public.get_my_permisos()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(e.modulos, '{}'::text[])
  from public.empleados e
  where e.auth_user_id = auth.uid()
  limit 1;
$$;

revoke all on function public.get_my_permisos() from public, anon;
grant execute on function public.get_my_permisos() to authenticated;

-- Actualización de políticas (solo administrador) con auditoría
create or replace function public.update_security_policies(
  p_max_failed_attempts integer,
  p_lockout_minutes integer,
  p_password_change_days integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede cambiar las políticas de seguridad';
  end if;

  update public.security_policies
  set max_failed_attempts = p_max_failed_attempts,
      lockout_minutes = p_lockout_minutes,
      password_change_days = p_password_change_days,
      updated_at = now(),
      updated_by = public.current_employee_id()
  where id = 1;

  perform public.log_audit(
    'POLICY_UPDATED',
    format(
      'Intentos máximos=%s, bloqueo=%s min, cambio de contraseña=%s días',
      p_max_failed_attempts,
      p_lockout_minutes,
      p_password_change_days
    )
  );

  return (select to_jsonb(p) from public.security_policies p where p.id = 1);
end;
$$;

revoke all on function public.update_security_policies(integer, integer, integer) from public, anon;
grant execute on function public.update_security_policies(integer, integer, integer) to authenticated;

-- El bloqueo de login usa la política configurada
create or replace function public.register_failed_login(p_identifier text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempts integer;
  v_locked_until timestamptz;
  v_max_attempts integer;
  v_lockout_minutes integer;
begin
  select max_failed_attempts, lockout_minutes
  into v_max_attempts, v_lockout_minutes
  from public.security_policies
  where id = 1;

  v_max_attempts := coalesce(v_max_attempts, 3);
  v_lockout_minutes := coalesce(v_lockout_minutes, 15);

  insert into public.login_attempts (identifier, failed_attempts)
  values (lower(coalesce(p_identifier, '')), 1)
  on conflict (identifier) do update
    set failed_attempts = login_attempts.failed_attempts + 1,
        updated_at = now()
  returning failed_attempts into v_attempts;

  if v_attempts >= v_max_attempts then
    update public.login_attempts
    set locked_until = now() + make_interval(mins => v_lockout_minutes),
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

revoke all on function public.register_failed_login(text) from public;
grant execute on function public.register_failed_login(text) to anon, authenticated;
