-- Bloque D: guías de salida/entrada, destinatario y acciones de anulación.

alter table public.guias_salida add column if not exists destinatario text;

create or replace function public.create_exit_guide(
  p_numero text,
  p_fecha date,
  p_motivo text,
  p_referencia text,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee_id bigint := public.current_employee_id();
  v_guide_id bigint;
  v_item jsonb;
  v_line record;
  v_stock public.inventario%rowtype;
  v_qty integer;
  v_line_id bigint;
  v_movement_id bigint;
begin
  if v_employee_id is null or not public.has_module('Almacen') then
    raise exception 'Sin permiso para el módulo de almacén';
  end if;
  if p_fecha > current_date then
    raise exception 'La fecha no puede ser futura';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Agrega al menos un producto';
  end if;

  for v_line in
    select (elem->>'variant_id')::bigint as variant_id,
           sum((elem->>'cantidad')::integer) as cantidad
    from jsonb_array_elements(p_lines) elem
    group by 1
  loop
    select * into v_stock
    from public.inventario
    where id_variante = v_line.variant_id
    for update;

    if not found then
      raise exception 'Inventario no encontrado';
    end if;
    if v_stock.stock_actual < v_line.cantidad then
      raise exception 'Stock insuficiente para la variante %', v_line.variant_id;
    end if;
  end loop;

  v_guide_id := public.app_next_id();
  insert into public.guias_salida
    (id, numero, fecha, motivo, referencia, id_empleado, estado)
  values
    (v_guide_id, p_numero, p_fecha, p_motivo, p_referencia, v_employee_id, 'Emitida');

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_item->>'cantidad')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida';
    end if;

    v_line_id := public.app_next_id();
    v_movement_id := public.app_next_id();

    insert into public.guia_salida_detalles
      (id, id_guia, id_variante, cantidad)
    values
      (v_line_id, v_guide_id, (v_item->>'variant_id')::bigint, v_qty);

    update public.inventario
    set stock_actual = stock_actual - v_qty
    where id_variante = (v_item->>'variant_id')::bigint;

    insert into public.movimientos_inventario
      (id, id_variante, tipo, cantidad, motivo, referencia, id_empleado)
    values
      (v_movement_id, (v_item->>'variant_id')::bigint, 'salida', v_qty, p_motivo, p_numero, v_employee_id);
  end loop;

  return jsonb_build_object('id', v_guide_id, 'numero', p_numero, 'estado', 'Emitida');
end;
$$;

revoke all on function public.create_exit_guide(text, date, text, text, jsonb) from public, anon;
grant execute on function public.create_exit_guide(text, date, text, text, jsonb) to authenticated;

create or replace function public.create_sales_exit_guide(
  p_numero text,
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
  v_employee_id bigint := public.current_employee_id();
  v_guide_id bigint;
  v_item jsonb;
  v_line record;
  v_stock public.inventario%rowtype;
  v_qty integer;
  v_line_id bigint;
  v_movement_id bigint;
begin
  if v_employee_id is null or not public.has_module('Ventas') then
    raise exception 'Sin permiso para el módulo de ventas';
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

  for v_line in
    select (elem->>'variant_id')::bigint as variant_id,
           sum((elem->>'cantidad')::integer) as cantidad
    from jsonb_array_elements(p_lines) elem
    group by 1
  loop
    select * into v_stock
    from public.inventario
    where id_variante = v_line.variant_id
    for update;

    if not found then
      raise exception 'Inventario no encontrado';
    end if;
    if v_stock.stock_actual < v_line.cantidad then
      raise exception 'Stock insuficiente para la variante %', v_line.variant_id;
    end if;
  end loop;

  v_guide_id := public.app_next_id();
  insert into public.guias_salida
    (id, numero, fecha, motivo, referencia, destinatario, id_empleado, estado)
  values
    (v_guide_id, p_numero, p_fecha, p_motivo, p_referencia, p_destinatario, v_employee_id, 'Emitida');

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_item->>'cantidad')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida';
    end if;

    v_line_id := public.app_next_id();
    v_movement_id := public.app_next_id();

    insert into public.guia_salida_detalles
      (id, id_guia, id_variante, cantidad)
    values
      (v_line_id, v_guide_id, (v_item->>'variant_id')::bigint, v_qty);

    update public.inventario
    set stock_actual = stock_actual - v_qty
    where id_variante = (v_item->>'variant_id')::bigint;

    insert into public.movimientos_inventario
      (id, id_variante, tipo, cantidad, motivo, referencia, id_empleado)
    values
      (v_movement_id, (v_item->>'variant_id')::bigint, 'salida', v_qty, p_motivo, p_numero, v_employee_id);
  end loop;

  return jsonb_build_object('id', v_guide_id, 'numero', p_numero, 'estado', 'Emitida');
end;
$$;

revoke all on function public.create_sales_exit_guide(text, date, text, text, text, jsonb) from public, anon;
grant execute on function public.create_sales_exit_guide(text, date, text, text, text, jsonb) to authenticated;

create or replace function public.update_exit_guide_header(
  p_guide_id bigint,
  p_fecha date,
  p_motivo text,
  p_referencia text,
  p_destinatario text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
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

  update public.guias_salida
  set fecha = p_fecha,
      motivo = p_motivo,
      referencia = p_referencia,
      destinatario = p_destinatario
  where id = p_guide_id
    and estado = 'Emitida';

  if not found then
    raise exception 'Guía no encontrada o anulada';
  end if;

  return jsonb_build_object('id', p_guide_id, 'estado', 'Emitida');
end;
$$;

revoke all on function public.update_exit_guide_header(bigint, date, text, text, text) from public, anon;
grant execute on function public.update_exit_guide_header(bigint, date, text, text, text) to authenticated;

create or replace function public.cancel_exit_guide(p_guide_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guide public.guias_salida%rowtype;
  v_detail public.guia_salida_detalles%rowtype;
  v_employee_id bigint := public.current_employee_id();
begin
  if not (public.has_module('Ventas') or public.has_module('Almacen')) then
    raise exception 'Sin permiso para anular guías';
  end if;

  select * into v_guide from public.guias_salida where id = p_guide_id for update;
  if not found then
    raise exception 'Guía no encontrada';
  end if;
  if v_guide.estado <> 'Emitida' then
    raise exception 'Solo se puede anular una guía emitida';
  end if;

  for v_detail in
    select * from public.guia_salida_detalles where id_guia = p_guide_id
  loop
    update public.inventario
    set stock_actual = stock_actual + v_detail.cantidad
    where id_variante = v_detail.id_variante;

    insert into public.movimientos_inventario
      (id, id_variante, tipo, cantidad, motivo, referencia, id_empleado)
    values
      (public.app_next_id(), v_detail.id_variante, 'entrada', v_detail.cantidad, 'Anulación de guía', v_guide.numero, v_employee_id);
  end loop;

  update public.guias_salida set estado = 'Anulada' where id = p_guide_id;

  return jsonb_build_object('id', p_guide_id, 'estado', 'Anulada');
end;
$$;

revoke all on function public.cancel_exit_guide(bigint) from public, anon;
grant execute on function public.cancel_exit_guide(bigint) to authenticated;

create or replace function public.create_entry_guide(
  p_numero text,
  p_fecha date,
  p_order_id bigint,
  p_provider_id bigint,
  p_observaciones text,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee_id bigint := public.current_employee_id();
  v_guide_id bigint;
  v_item jsonb;
  v_stock public.inventario%rowtype;
  v_expected integer;
  v_received integer;
  v_received_total integer := 0;
  v_line_id bigint;
  v_movement_id bigint;
begin
  if not public.has_module('Almacen') then
    raise exception 'Sin permiso para el módulo de almacén';
  end if;
  if p_fecha > current_date then
    raise exception 'La fecha no puede ser futura';
  end if;
  if not exists (select 1 from public.proveedores where id = p_provider_id and estado = true) then
    raise exception 'Proveedor inactivo o inexistente';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'No hay mercadería para registrar';
  end if;

  v_guide_id := public.app_next_id();
  insert into public.guias_entrada
    (id, numero, fecha, id_orden_compra, id_proveedor, observaciones, estado)
  values
    (v_guide_id, p_numero, p_fecha, p_order_id, p_provider_id, p_observaciones, 'Registrada');

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_expected := coalesce((v_item->>'cantidad_esperada')::integer, 0);
    v_received := coalesce((v_item->>'cantidad_recibida')::integer, 0);
    if v_expected < 0 or v_received < 0 then
      raise exception 'Cantidades inválidas';
    end if;

    if p_order_id is not null
       and not exists (
         select 1
         from public.orden_compra_detalles
         where id_orden = p_order_id
           and id_variante = (v_item->>'variant_id')::bigint
       ) then
      raise exception 'El producto no pertenece a la orden de compra';
    end if;

    v_line_id := public.app_next_id();
    insert into public.guia_entrada_detalles
      (id, id_guia, id_variante, cantidad_esperada, cantidad_recibida)
    values
      (v_line_id, v_guide_id, (v_item->>'variant_id')::bigint, v_expected, v_received);

    if v_received > 0 then
      v_received_total := v_received_total + v_received;

      select * into v_stock
      from public.inventario
      where id_variante = (v_item->>'variant_id')::bigint
      for update;

      if not found then
        insert into public.inventario
          (id, id_variante, stock_actual, stock_minimo)
        values
          (public.app_next_id(), (v_item->>'variant_id')::bigint, v_received, 0);
      else
        update public.inventario
        set stock_actual = stock_actual + v_received
        where id_variante = (v_item->>'variant_id')::bigint;
      end if;

      v_movement_id := public.app_next_id();
      insert into public.movimientos_inventario
        (id, id_variante, tipo, cantidad, motivo, referencia, id_empleado)
      values
        (v_movement_id, (v_item->>'variant_id')::bigint, 'entrada', v_received, 'Recepción', p_numero, v_employee_id);
    end if;
  end loop;

  if v_received_total = 0 then
    raise exception 'Debes recibir al menos un producto';
  end if;

  return jsonb_build_object('id', v_guide_id, 'numero', p_numero, 'estado', 'Registrada');
end;
$$;

revoke all on function public.create_entry_guide(text, date, bigint, bigint, text, jsonb) from public, anon;
grant execute on function public.create_entry_guide(text, date, bigint, bigint, text, jsonb) to authenticated;

-- El módulo Ventas también puede leer las guías de salida.
do $$
declare
  t text;
begin
  foreach t in array array['guias_salida', 'guia_salida_detalles'] loop
    execute format('drop policy if exists %I on public.%I', 'module_select_ventas_' || t, t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.has_module(%L))',
      'module_select_ventas_' || t, t, 'Ventas'
    );
  end loop;
end $$;
