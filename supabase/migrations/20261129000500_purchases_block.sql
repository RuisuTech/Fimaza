-- Bloque C: endurecimiento de compras, cotizaciones multilínea y estado Anulada.

alter table public.ordenes_compra drop constraint if exists ordenes_compra_estado_check;
alter table public.ordenes_compra
  add constraint ordenes_compra_estado_check
  check (estado in ('Emitida', 'Recibida', 'Pagada', 'Anulada'));

create or replace function public.create_quote(
  p_provider_id bigint,
  p_fecha date,
  p_valid_until date,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quote_id bigint;
  v_item jsonb;
  v_qty integer;
  v_price numeric(12,2);
  v_total numeric(12,2) := 0;
  v_line_id bigint;
  v_numero text;
begin
  if not public.has_module('Compras') then
    raise exception 'Sin permiso para el módulo de compras';
  end if;
  if p_fecha > current_date then
    raise exception 'La fecha no puede ser futura';
  end if;
  if not exists (select 1 from public.proveedores where id = p_provider_id and estado = true) then
    raise exception 'Proveedor inactivo o inexistente';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Agrega al menos una línea';
  end if;

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_item->>'cantidad')::integer;
    v_price := (v_item->>'precio_unitario')::numeric;
    if v_qty is null or v_qty <= 0 or v_price is null or v_price <= 0 then
      raise exception 'Cantidad o precio inválido';
    end if;
    v_total := v_total + (v_qty * v_price);
  end loop;

  v_quote_id := public.app_next_id();
  v_numero := 'COT-' || lpad(nextval('public.seq_cotizacion')::text, 4, '0');
  insert into public.cotizaciones_compra
    (id, numero, id_proveedor, fecha, valida_hasta, total, estado)
  values
    (v_quote_id, v_numero, p_provider_id, p_fecha, p_valid_until, v_total, 'Pendiente');

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_item->>'cantidad')::integer;
    v_price := (v_item->>'precio_unitario')::numeric;
    v_line_id := public.app_next_id();
    insert into public.cotizacion_detalles
      (id, id_cotizacion, id_variante, cantidad, precio_unitario, subtotal)
    values
      (v_line_id, v_quote_id, (v_item->>'variant_id')::bigint, v_qty, v_price, v_qty * v_price);
  end loop;

  return jsonb_build_object('id', v_quote_id, 'numero', v_numero, 'total', v_total);
end;
$$;

revoke all on function public.create_quote(bigint, date, date, jsonb) from public, anon;
grant execute on function public.create_quote(bigint, date, date, jsonb) to authenticated;

create or replace function public.update_quote(
  p_quote_id bigint,
  p_provider_id bigint,
  p_fecha date,
  p_valid_until date,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quote public.cotizaciones_compra%rowtype;
  v_item jsonb;
  v_qty integer;
  v_price numeric(12,2);
  v_total numeric(12,2) := 0;
  v_line_id bigint;
begin
  if not public.has_module('Compras') then
    raise exception 'Sin permiso para el módulo de compras';
  end if;
  if p_fecha > current_date then
    raise exception 'La fecha no puede ser futura';
  end if;
  if not exists (select 1 from public.proveedores where id = p_provider_id and estado = true) then
    raise exception 'Proveedor inactivo o inexistente';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Agrega al menos una línea';
  end if;

  select * into v_quote from public.cotizaciones_compra where id = p_quote_id;
  if not found then
    raise exception 'Cotización no encontrada';
  end if;
  if v_quote.estado <> 'Pendiente' then
    raise exception 'Solo se puede editar una cotización pendiente';
  end if;

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_item->>'cantidad')::integer;
    v_price := (v_item->>'precio_unitario')::numeric;
    if v_qty is null or v_qty <= 0 or v_price is null or v_price <= 0 then
      raise exception 'Cantidad o precio inválido';
    end if;
    v_total := v_total + (v_qty * v_price);
  end loop;

  update public.cotizaciones_compra
  set id_proveedor = p_provider_id,
      fecha = p_fecha,
      valida_hasta = p_valid_until,
      total = v_total
  where id = p_quote_id;

  delete from public.cotizacion_detalles where id_cotizacion = p_quote_id;

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_item->>'cantidad')::integer;
    v_price := (v_item->>'precio_unitario')::numeric;
    v_line_id := public.app_next_id();
    insert into public.cotizacion_detalles
      (id, id_cotizacion, id_variante, cantidad, precio_unitario, subtotal)
    values
      (v_line_id, p_quote_id, (v_item->>'variant_id')::bigint, v_qty, v_price, v_qty * v_price);
  end loop;

  return jsonb_build_object('id', p_quote_id, 'total', v_total, 'estado', 'Pendiente');
end;
$$;

revoke all on function public.update_quote(bigint, bigint, date, date, jsonb) from public, anon;
grant execute on function public.update_quote(bigint, bigint, date, date, jsonb) to authenticated;

create or replace function public.create_purchase_order(
  p_provider_id bigint,
  p_fecha date,
  p_required_date date,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id bigint;
  v_item jsonb;
  v_qty integer;
  v_price numeric(12,2);
  v_total numeric(12,2) := 0;
  v_line_id bigint;
  v_numero text;
begin
  if not (public.has_module('Compras') or public.has_module('Almacen')) then
    raise exception 'Sin permiso para el módulo de compras';
  end if;
  if not exists (select 1 from public.proveedores where id = p_provider_id and estado = true) then
    raise exception 'Proveedor inactivo o inexistente';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Agrega al menos una línea';
  end if;

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_item->>'cantidad')::integer;
    v_price := (v_item->>'precio_unitario')::numeric;
    if v_qty is null or v_qty <= 0 or v_price is null or v_price < 0 then
      raise exception 'Cantidad o precio inválido';
    end if;
    v_total := v_total + (v_qty * v_price);
  end loop;

  v_order_id := public.app_next_id();
  v_numero := 'PC-' || lpad(nextval('public.seq_pedido')::text, 4, '0');
  insert into public.pedidos_compra
    (id, numero, id_proveedor, fecha, fecha_requerida, total, estado)
  values
    (v_order_id, v_numero, p_provider_id, p_fecha, p_required_date, v_total, 'Borrador');

  for v_item in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_item->>'cantidad')::integer;
    v_price := (v_item->>'precio_unitario')::numeric;
    v_line_id := public.app_next_id();
    insert into public.pedido_compra_detalles
      (id, id_pedido, id_variante, cantidad, precio_unitario, subtotal)
    values
      (v_line_id, v_order_id, (v_item->>'variant_id')::bigint, v_qty, v_price, v_qty * v_price);
  end loop;

  return jsonb_build_object('id', v_order_id, 'numero', v_numero, 'total', v_total);
end;
$$;

revoke all on function public.create_purchase_order(bigint, date, date, jsonb) from public, anon;
grant execute on function public.create_purchase_order(bigint, date, date, jsonb) to authenticated;

create or replace function public.create_order_from_quote(
  p_quote_id bigint,
  p_numero text default null,
  p_fecha date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quote public.cotizaciones_compra%rowtype;
  v_detail public.cotizacion_detalles%rowtype;
  v_order_id bigint;
  v_numero text;
  v_subtotal numeric(12,2) := 0;
  v_igv numeric(12,2);
  v_total numeric(12,2);
  v_line_id bigint;
begin
  if not public.has_module('Compras') then
    raise exception 'Sin permiso para el módulo de compras';
  end if;

  select * into v_quote from public.cotizaciones_compra where id = p_quote_id;
  if not found then
    raise exception 'Cotización no encontrada';
  end if;
  if v_quote.estado <> 'Aceptada' then
    raise exception 'La cotización debe estar aceptada';
  end if;
  if not exists (select 1 from public.proveedores where id = v_quote.id_proveedor and estado = true) then
    raise exception 'Proveedor inactivo o inexistente';
  end if;

  select coalesce(sum(subtotal), 0)
  into v_subtotal
  from public.cotizacion_detalles
  where id_cotizacion = p_quote_id;

  if v_subtotal = 0 then
    raise exception 'La cotización no tiene líneas';
  end if;

  v_igv := round(v_subtotal * 0.18, 2);
  v_total := v_subtotal + v_igv;
  v_order_id := public.app_next_id();
  v_numero := coalesce(p_numero, 'OC-' || lpad(nextval('public.seq_orden')::text, 4, '0'));

  insert into public.ordenes_compra
    (id, numero, id_cotizacion, id_proveedor, fecha, subtotal, igv, total, estado)
  values
    (v_order_id, v_numero, p_quote_id, v_quote.id_proveedor, p_fecha, v_subtotal, v_igv, v_total, 'Emitida');

  for v_detail in
    select * from public.cotizacion_detalles where id_cotizacion = p_quote_id
  loop
    v_line_id := public.app_next_id();
    insert into public.orden_compra_detalles
      (id, id_orden, id_variante, cantidad, precio_unitario, subtotal)
    values
      (v_line_id, v_order_id, v_detail.id_variante, v_detail.cantidad, v_detail.precio_unitario, v_detail.subtotal);
  end loop;

  return jsonb_build_object('id', v_order_id, 'numero', v_numero, 'subtotal', v_subtotal, 'igv', v_igv, 'total', v_total);
end;
$$;

revoke all on function public.create_order_from_quote(bigint, text, date) from public, anon;
grant execute on function public.create_order_from_quote(bigint, text, date) to authenticated;

create or replace function public.create_invoice(
  p_serie text,
  p_numero text,
  p_order_id bigint,
  p_provider_id bigint,
  p_emission date,
  p_due_date date,
  p_amount numeric,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice_id bigint;
begin
  if not public.has_module('Compras') then
    raise exception 'Sin permiso para el módulo de compras';
  end if;
  if not exists (select 1 from public.proveedores where id = p_provider_id and estado = true) then
    raise exception 'Proveedor inactivo o inexistente';
  end if;

  v_invoice_id := public.app_next_id();
  insert into public.facturas_compra
    (id, serie, numero, id_orden_compra, id_proveedor, fecha_emision, fecha_vencimiento, monto, estado)
  values
    (v_invoice_id, p_serie, p_numero, p_order_id, p_provider_id, p_emission, p_due_date, p_amount, p_status);

  return jsonb_build_object('id', v_invoice_id, 'serie', p_serie, 'numero', p_numero, 'monto', p_amount, 'estado', p_status);
end;
$$;

revoke all on function public.create_invoice(text, text, bigint, bigint, date, date, numeric, text) from public, anon;
grant execute on function public.create_invoice(text, text, bigint, bigint, date, date, numeric, text) to authenticated;

-- Escritura de documentos de compra para usuarios con el módulo Compras.
do $$
declare
  t text;
begin
  foreach t in array array[
    'pedidos_compra', 'pedido_compra_detalles',
    'cotizaciones_compra', 'cotizacion_detalles',
    'ordenes_compra', 'orden_compra_detalles',
    'facturas_compra'
  ] loop
    execute format('drop policy if exists %I on public.%I', 'module_write_' || t, t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.has_module(%L)) with check (public.has_module(%L))',
      'module_write_' || t, t, 'Compras', 'Compras'
    );
  end loop;
end $$;
