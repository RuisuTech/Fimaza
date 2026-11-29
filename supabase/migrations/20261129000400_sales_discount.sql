-- Bloque B: descuento en ventas y precio vigente validado en servidor.

alter table public.ventas add column if not exists descuento numeric(12,2) not null default 0;

alter table public.ventas drop constraint if exists ventas_descuento_check;
alter table public.ventas
  add constraint ventas_descuento_check check (descuento >= 0);

drop function if exists public.create_sale(bigint, jsonb, text);

create or replace function public.create_sale(
  p_client_id bigint,
  p_items jsonb,
  p_metodo_pago text default 'efectivo',
  p_descuento numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_employee_id bigint := public.current_employee_id();
  v_item jsonb;
  v_line record;
  v_stock public.inventario%rowtype;
  v_subtotal numeric(12,2) := 0;
  v_descuento numeric(12,2);
  v_igv numeric(12,2);
  v_total numeric(12,2);
  v_sale_id bigint;
  v_comprobante text;
  v_qty integer;
  v_price numeric(12,2);
  v_detail_id bigint;
  v_movement_id bigint;
begin
  if v_employee_id is null or not public.has_module('Ventas') then
    raise exception 'Sin permiso para el módulo de ventas';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío';
  end if;

  -- Valida stock acumulado por variante (incluye líneas repetidas) y bloquea inventario.
  for v_line in
    select (elem->>'variant_id')::bigint as variant_id,
           sum((elem->>'cantidad')::integer) as cantidad
    from jsonb_array_elements(p_items) elem
    group by 1
  loop
    select * into v_stock
    from public.inventario
    where id_variante = v_line.variant_id
    for update;

    if not found then
      raise exception 'Inventario no encontrado para la variante %', v_line.variant_id;
    end if;
    if v_stock.stock_actual < v_line.cantidad then
      raise exception 'Stock insuficiente para la variante %', v_line.variant_id;
    end if;
  end loop;

  -- El precio se toma de la base de datos, no del cliente.
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'cantidad')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida';
    end if;

    select precio_venta into v_price
    from public.producto_variantes
    where id = (v_item->>'variant_id')::bigint;

    if not found then
      raise exception 'Producto no encontrado para la variante %', v_item->>'variant_id';
    end if;

    v_subtotal := v_subtotal + (v_qty * v_price);
  end loop;

  v_descuento := coalesce(p_descuento, 0);
  if v_descuento < 0 then
    raise exception 'Descuento inválido';
  end if;
  if v_descuento > v_subtotal then
    raise exception 'El descuento no puede superar el subtotal';
  end if;

  v_igv := round((v_subtotal - v_descuento) * 0.18, 2);
  v_total := (v_subtotal - v_descuento) + v_igv;
  v_sale_id := public.app_next_id();
  v_comprobante := 'B001-' || lpad(nextval('public.seq_comprobante')::text, 8, '0');

  insert into public.ventas
    (id, id_cliente, id_empleado, fecha, subtotal, descuento, igv, total, metodo_pago, estado, comprobante)
  values
    (v_sale_id, p_client_id, v_employee_id, now(), v_subtotal, v_descuento, v_igv, v_total, p_metodo_pago, 'Completada', v_comprobante);

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'cantidad')::integer;

    select precio_venta into v_price
    from public.producto_variantes
    where id = (v_item->>'variant_id')::bigint;

    v_detail_id := public.app_next_id();
    v_movement_id := public.app_next_id();

    insert into public.venta_detalles
      (id, id_venta, id_variante, cantidad, precio_unitario, subtotal)
    values
      (v_detail_id, v_sale_id, (v_item->>'variant_id')::bigint, v_qty, v_price, v_qty * v_price);

    update public.inventario
    set stock_actual = stock_actual - v_qty
    where id_variante = (v_item->>'variant_id')::bigint;

    insert into public.movimientos_inventario
      (id, id_variante, tipo, cantidad, motivo, referencia, id_empleado)
    values
      (v_movement_id, (v_item->>'variant_id')::bigint, 'salida', v_qty, 'Venta', v_comprobante, v_employee_id);
  end loop;

  return jsonb_build_object(
    'id', v_sale_id,
    'id_cliente', p_client_id,
    'id_empleado', v_employee_id,
    'fecha', now(),
    'subtotal', v_subtotal,
    'descuento', v_descuento,
    'igv', v_igv,
    'total', v_total,
    'metodo_pago', p_metodo_pago,
    'estado', 'Completada',
    'comprobante', v_comprobante
  );
end;
$$;

revoke all on function public.create_sale(bigint, jsonb, text, numeric) from public, anon;
grant execute on function public.create_sale(bigint, jsonb, text, numeric) to authenticated;
