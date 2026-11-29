-- Cierre Sprint 2: expiración de contraseña, edición completa de guías y secuencias.

alter table public.empleados
  add column if not exists password_changed_at timestamptz not null default now();

create sequence if not exists public.seq_guia_salida start 1;
create sequence if not exists public.seq_guia_entrada start 1;

select setval(
  'public.seq_guia_salida',
  coalesce((
    select max((regexp_replace(numero, '[^0-9]', '', 'g'))::bigint)
    from public.guias_salida
  ), 1),
  (select count(*) > 0 from public.guias_salida)
);

select setval(
  'public.seq_guia_entrada',
  coalesce((
    select max((regexp_replace(numero, '[^0-9]', '', 'g'))::bigint)
    from public.guias_entrada
  ), 1),
  (select count(*) > 0 from public.guias_entrada)
);

create or replace function public.next_guide_number(p_tipo text)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_tipo = 'salida' then
    return 'GS-' || lpad(nextval('public.seq_guia_salida')::text, 4, '0');
  elsif p_tipo = 'ventas' then
    return 'GSV-' || lpad(nextval('public.seq_guia_salida')::text, 4, '0');
  elsif p_tipo = 'entrada' then
    return 'GE-' || lpad(nextval('public.seq_guia_entrada')::text, 4, '0');
  else
    raise exception 'Tipo de guía inválido';
  end if;
end;
$$;

revoke all on function public.next_guide_number(text) from public, anon;
grant execute on function public.next_guide_number(text) to authenticated;

create or replace function public.is_password_expired()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case
      when p.password_change_days <= 0 then false
      when e.password_changed_at is null then false
      else e.password_changed_at + make_interval(days => p.password_change_days) < now()
    end
    from public.empleados e
    cross join public.security_policies p
    where e.auth_user_id = auth.uid()
      and p.id = 1
    limit 1
  ), false);
$$;

revoke all on function public.is_password_expired() from public, anon;
grant execute on function public.is_password_expired() to authenticated;

create or replace function public.mark_password_changed()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.empleados
  set password_changed_at = now()
  where auth_user_id = auth.uid();

  perform public.log_audit('PASSWORD_CHANGED', 'Contraseña actualizada por el usuario');
end;
$$;

revoke all on function public.mark_password_changed() from public, anon;
grant execute on function public.mark_password_changed() to authenticated;

create or replace function public.update_exit_guide(
  p_guide_id bigint,
  p_fecha date,
  p_motivo text,
  p_referencia text,
  p_destinatario text,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guide public.guias_salida%rowtype;
  v_item jsonb;
  v_key text;
  v_old jsonb;
  v_new jsonb;
  v_old_qty integer;
  v_new_qty integer;
  v_delta integer;
  v_stock public.inventario%rowtype;
  v_line_id bigint;
  v_employee_id bigint := public.current_employee_id();
begin
  if not (public.has_module('Ventas') or public.has_module('Almacen')) then
    raise exception 'Sin permiso para editar guías';
  end if;
  if p_fecha > current_date then
    raise exception 'La fecha no puede ser futura';
  end if;
  if p_motivo not in ('Venta', 'Traslado', 'Devolución') then
    raise exception 'Motivo inválido';
  end if;
  if p_referencia is null or trim(p_referencia) = '' then
    raise exception 'El documento de referencia es obligatorio';
  end if;
  if not exists (select 1 from public.ventas where comprobante = p_referencia)
     and not exists (select 1 from public.pedidos_compra where numero = p_referencia)
     and not exists (select 1 from public.ordenes_compra where numero = p_referencia) then
    raise exception 'El documento de referencia no existe';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Agrega al menos un producto';
  end if;

  select * into v_guide from public.guias_salida where id = p_guide_id for update;
  if not found then
    raise exception 'Guía no encontrada';
  end if;
  if v_guide.estado <> 'Emitida' then
    raise exception 'Solo se puede editar una guía emitida';
  end if;

  for v_item in select * from jsonb_array_elements(p_lines) loop
    if coalesce((v_item->>'cantidad')::integer, 0) <= 0 then
      raise exception 'Cantidad inválida';
    end if;
  end loop;

  select coalesce(jsonb_object_agg(id_variante::text, cantidad), '{}'::jsonb)
  into v_old
  from (
    select id_variante, sum(cantidad) as cantidad
    from public.guia_salida_detalles
    where id_guia = p_guide_id
    group by id_variante
  ) s;

  select coalesce(jsonb_object_agg(variant_id::text, cantidad), '{}'::jsonb)
  into v_new
  from (
    select (elem->>'variant_id')::bigint as variant_id,
           sum((elem->>'cantidad')::integer) as cantidad
    from jsonb_array_elements(p_lines) elem
    group by 1
  ) s;

  for v_key in select jsonb_object_keys(v_old || v_new) loop
    v_old_qty := coalesce((v_old->>v_key)::integer, 0);
    v_new_qty := coalesce((v_new->>v_key)::integer, 0);
    v_delta := v_new_qty - v_old_qty;

    if v_delta = 0 then
      continue;
    end if;

    select * into v_stock
    from public.inventario
    where id_variante = v_key::bigint
    for update;

    if not found then
      raise exception 'Inventario no encontrado';
    end if;
    if v_delta > 0 and v_stock.stock_actual < v_delta then
      raise exception 'Stock insuficiente para la variante %', v_key;
    end if;

    update public.inventario
    set stock_actual = stock_actual - v_delta
    where id_variante = v_key::bigint;

    insert into public.movimientos_inventario
      (id, id_variante, tipo, cantidad, motivo, referencia, id_empleado)
    values
      (
        public.app_next_id(),
        v_key::bigint,
        case when v_delta > 0 then 'salida' else 'entrada' end,
        abs(v_delta),
        'Edición de guía',
        v_guide.numero,
        v_employee_id
      );
  end loop;

  delete from public.guia_salida_detalles where id_guia = p_guide_id;

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_line_id := public.app_next_id();
    insert into public.guia_salida_detalles (id, id_guia, id_variante, cantidad)
    values
      (v_line_id, p_guide_id, (v_item->>'variant_id')::bigint, (v_item->>'cantidad')::integer);
  end loop;

  update public.guias_salida
  set fecha = p_fecha,
      motivo = p_motivo,
      referencia = p_referencia,
      destinatario = p_destinatario
  where id = p_guide_id;

  return jsonb_build_object('id', p_guide_id, 'numero', v_guide.numero, 'estado', 'Emitida');
end;
$$;

revoke all on function public.update_exit_guide(bigint, date, text, text, text, jsonb) from public, anon;
grant execute on function public.update_exit_guide(bigint, date, text, text, text, jsonb) to authenticated;
