-- Sprint 3: detalle de facturas de compra y respaldos lógicos administrables.

-- ==========================================================
-- Facturas de compra con detalle
-- ==========================================================

alter table public.facturas_compra
  add column if not exists base_imponible numeric(12, 2) not null default 0;
alter table public.facturas_compra
  add column if not exists igv numeric(12, 2) not null default 0;

update public.facturas_compra
set base_imponible = round(monto / 1.18, 2),
    igv = monto - round(monto / 1.18, 2)
where base_imponible = 0
  and igv = 0
  and monto > 0;

alter table public.facturas_compra drop constraint if exists facturas_compra_numero_unique;
alter table public.facturas_compra
  drop constraint if exists facturas_compra_proveedor_numero_unique;
alter table public.facturas_compra
  add constraint facturas_compra_proveedor_numero_unique
  unique (id_proveedor, serie, numero);

create table if not exists public.factura_compra_detalles (
  id bigint primary key,
  id_factura bigint not null references public.facturas_compra(id) on delete cascade,
  id_variante bigint not null references public.producto_variantes(id),
  cantidad integer not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null check (precio_unitario >= 0),
  subtotal numeric(12, 2) not null
);

create index if not exists idx_factura_detalles_factura
  on public.factura_compra_detalles(id_factura);

alter table public.factura_compra_detalles enable row level security;
revoke all on public.factura_compra_detalles from public, anon;
grant select, insert, update, delete on public.factura_compra_detalles to authenticated;

drop policy if exists admin_all_factura_compra_detalles on public.factura_compra_detalles;
create policy admin_all_factura_compra_detalles
on public.factura_compra_detalles
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists module_write_factura_compra_detalles on public.factura_compra_detalles;
create policy module_write_factura_compra_detalles
on public.factura_compra_detalles
for all
to authenticated
using (public.has_module('Compras'))
with check (public.has_module('Compras'));

create or replace function public.create_purchase_invoice(
  p_serie text,
  p_numero text,
  p_order_id bigint,
  p_provider_id bigint,
  p_emission date,
  p_due_date date,
  p_status text,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice_id bigint;
  v_line jsonb;
  v_qty integer;
  v_price numeric(12, 2);
  v_base numeric(12, 2) := 0;
  v_igv numeric(12, 2);
  v_total numeric(12, 2);
  v_line_id bigint;
begin
  if not public.has_module('Compras') then
    raise exception 'Sin permiso para el módulo de compras';
  end if;
  if p_serie is null or trim(p_serie) = '' or p_numero is null or trim(p_numero) = '' then
    raise exception 'Completa la serie y el número de factura';
  end if;
  if p_emission is null then
    raise exception 'La fecha de emisión es obligatoria';
  end if;
  if p_due_date is not null and p_due_date < p_emission then
    raise exception 'El vencimiento no puede ser anterior a la emisión';
  end if;
  if p_status is null or p_status not in ('Pendiente', 'Pagada', 'Vencida') then
    raise exception 'Estado de factura inválido';
  end if;
  if not exists (
    select 1 from public.proveedores where id = p_provider_id and estado = true
  ) then
    raise exception 'Proveedor inactivo o inexistente';
  end if;
  if p_order_id is not null and not exists (
    select 1 from public.ordenes_compra
    where id = p_order_id and id_proveedor = p_provider_id
  ) then
    raise exception 'La orden de compra no pertenece al proveedor seleccionado';
  end if;
  if exists (
    select 1 from public.facturas_compra
    where id_proveedor = p_provider_id
      and lower(serie) = lower(trim(p_serie))
      and lower(numero) = lower(trim(p_numero))
  ) then
    raise exception 'El número de factura ya está registrado para este proveedor';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Agrega al menos un producto a la factura';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_qty := (v_line->>'cantidad')::integer;
    v_price := (v_line->>'precio_unitario')::numeric;
    if v_qty is null or v_qty <= 0 or v_price is null or v_price <= 0 then
      raise exception 'Cantidades y precios unitarios deben ser mayores que cero';
    end if;
    v_base := v_base + (v_qty * v_price);
  end loop;

  v_base := round(v_base, 2);
  v_igv := round(v_base * 0.18, 2);
  v_total := v_base + v_igv;
  v_invoice_id := public.app_next_id();

  insert into public.facturas_compra
    (id, serie, numero, id_orden_compra, id_proveedor, fecha_emision, fecha_vencimiento,
     base_imponible, igv, monto, estado)
  values
    (v_invoice_id, trim(p_serie), trim(p_numero), p_order_id, p_provider_id, p_emission,
     p_due_date, v_base, v_igv, v_total, p_status);

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_qty := (v_line->>'cantidad')::integer;
    v_price := (v_line->>'precio_unitario')::numeric;
    v_line_id := public.app_next_id();

    insert into public.factura_compra_detalles
      (id, id_factura, id_variante, cantidad, precio_unitario, subtotal)
    values
      (v_line_id, v_invoice_id, (v_line->>'variant_id')::bigint, v_qty, v_price,
       round(v_qty * v_price, 2));
  end loop;

  return jsonb_build_object(
    'id', v_invoice_id,
    'serie', trim(p_serie),
    'numero', trim(p_numero),
    'base_imponible', v_base,
    'igv', v_igv,
    'monto', v_total,
    'estado', p_status
  );
end;
$$;

revoke all on function public.create_purchase_invoice(text, text, bigint, bigint, date, date, text, jsonb)
  from public, anon;
grant execute on function public.create_purchase_invoice(text, text, bigint, bigint, date, date, text, jsonb)
  to authenticated;

create or replace function public.update_purchase_invoice(
  p_invoice_id bigint,
  p_serie text,
  p_numero text,
  p_order_id bigint,
  p_provider_id bigint,
  p_emission date,
  p_due_date date,
  p_status text,
  p_lines jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line jsonb;
  v_qty integer;
  v_price numeric(12, 2);
  v_base numeric(12, 2) := 0;
  v_igv numeric(12, 2);
  v_total numeric(12, 2);
  v_line_id bigint;
begin
  if not public.has_module('Compras') then
    raise exception 'Sin permiso para el módulo de compras';
  end if;
  if not exists (select 1 from public.facturas_compra where id = p_invoice_id) then
    raise exception 'Factura no encontrada';
  end if;
  if p_serie is null or trim(p_serie) = '' or p_numero is null or trim(p_numero) = '' then
    raise exception 'Completa la serie y el número de factura';
  end if;
  if p_emission is null then
    raise exception 'La fecha de emisión es obligatoria';
  end if;
  if p_due_date is not null and p_due_date < p_emission then
    raise exception 'El vencimiento no puede ser anterior a la emisión';
  end if;
  if p_status is null or p_status not in ('Pendiente', 'Pagada', 'Vencida') then
    raise exception 'Estado de factura inválido';
  end if;
  if not exists (
    select 1 from public.proveedores where id = p_provider_id and estado = true
  ) then
    raise exception 'Proveedor inactivo o inexistente';
  end if;
  if p_order_id is not null and not exists (
    select 1 from public.ordenes_compra
    where id = p_order_id and id_proveedor = p_provider_id
  ) then
    raise exception 'La orden de compra no pertenece al proveedor seleccionado';
  end if;
  if exists (
    select 1 from public.facturas_compra
    where id_proveedor = p_provider_id
      and id <> p_invoice_id
      and lower(serie) = lower(trim(p_serie))
      and lower(numero) = lower(trim(p_numero))
  ) then
    raise exception 'El número de factura ya está registrado para este proveedor';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'Agrega al menos un producto a la factura';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_qty := (v_line->>'cantidad')::integer;
    v_price := (v_line->>'precio_unitario')::numeric;
    if v_qty is null or v_qty <= 0 or v_price is null or v_price <= 0 then
      raise exception 'Cantidades y precios unitarios deben ser mayores que cero';
    end if;
    v_base := v_base + (v_qty * v_price);
  end loop;

  v_base := round(v_base, 2);
  v_igv := round(v_base * 0.18, 2);
  v_total := v_base + v_igv;

  update public.facturas_compra
  set serie = trim(p_serie),
      numero = trim(p_numero),
      id_orden_compra = p_order_id,
      id_proveedor = p_provider_id,
      fecha_emision = p_emission,
      fecha_vencimiento = p_due_date,
      base_imponible = v_base,
      igv = v_igv,
      monto = v_total,
      estado = p_status
  where id = p_invoice_id;

  delete from public.factura_compra_detalles where id_factura = p_invoice_id;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_qty := (v_line->>'cantidad')::integer;
    v_price := (v_line->>'precio_unitario')::numeric;
    v_line_id := public.app_next_id();

    insert into public.factura_compra_detalles
      (id, id_factura, id_variante, cantidad, precio_unitario, subtotal)
    values
      (v_line_id, p_invoice_id, (v_line->>'variant_id')::bigint, v_qty, v_price,
       round(v_qty * v_price, 2));
  end loop;

  return jsonb_build_object(
    'id', p_invoice_id,
    'serie', trim(p_serie),
    'numero', trim(p_numero),
    'base_imponible', v_base,
    'igv', v_igv,
    'monto', v_total,
    'estado', p_status
  );
end;
$$;

revoke all on function public.update_purchase_invoice(bigint, text, text, bigint, bigint, date, date, text, jsonb)
  from public, anon;
grant execute on function public.update_purchase_invoice(bigint, text, text, bigint, bigint, date, date, text, jsonb)
  to authenticated;

create or replace function public.adjust_inventory_with_reason(
  p_variant_id bigint,
  p_stock_actual integer,
  p_stock_minimo integer,
  p_stock_maximo integer,
  p_motivo text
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
  v_motivo text := coalesce(nullif(trim(p_motivo), ''), 'Ajuste de inventario');
begin
  if not (
    public.has_module('Ventas')
    or public.has_module('Compras')
    or public.has_module('Almacen')
  ) then
    raise exception 'Sin permiso para ajustar inventario';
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
      (public.app_next_id(), p_variant_id, 'ajuste', abs(v_delta), v_motivo, 'Ajuste', v_employee_id);
  end if;

  perform public.log_audit(
    'INVENTORY_ADJUSTED',
    format(
      'Variante %s: stock %s, mínimo %s, máximo %s. Motivo: %s',
      p_variant_id, p_stock_actual, p_stock_minimo, coalesce(p_stock_maximo, 0), v_motivo
    )
  );

  return jsonb_build_object(
    'id_variante', p_variant_id,
    'stock_actual', p_stock_actual,
    'stock_minimo', p_stock_minimo,
    'stock_maximo', coalesce(p_stock_maximo, 0),
    'motivo', v_motivo
  );
end;
$$;

revoke all on function public.adjust_inventory_with_reason(bigint, integer, integer, integer, text)
  from public, anon;
grant execute on function public.adjust_inventory_with_reason(bigint, integer, integer, integer, text)
  to authenticated;

create or replace function public.get_employee_directory()
returns table (id bigint, nombres text, apellidos text)
language sql
stable
security definer
set search_path = public
as $$
  select e.id, e.nombres, e.apellidos
  from public.empleados e
  where e.estado = true
  order by e.nombres, e.apellidos;
$$;

revoke all on function public.get_employee_directory() from public, anon;
grant execute on function public.get_employee_directory() to authenticated;

-- ==========================================================
-- Respaldos lógicos y política de respaldo
-- ==========================================================

create sequence if not exists public.seq_backup start 1;

create table if not exists public.backups (
  id bigint primary key,
  codigo text not null unique,
  nombre_archivo text not null,
  fecha_creacion timestamptz not null default now(),
  tamano_bytes bigint not null default 0,
  ubicacion text not null default 'Supabase · PostgreSQL (respaldo lógico)',
  estado text not null default 'Válido'
    check (estado in ('Válido', 'Inválido', 'Restaurado', 'Error')),
  tipo text not null default 'Manual'
    check (tipo in ('Manual', 'Automático', 'Importado')),
  checksum text,
  payload jsonb not null,
  created_by bigint references public.empleados(id),
  restored_at timestamptz,
  restored_by bigint references public.empleados(id),
  restore_detail text
);

create index if not exists idx_backups_fecha on public.backups(fecha_creacion desc);

alter table public.backups enable row level security;
revoke all on public.backups from public, anon;
grant select, delete on public.backups to authenticated;

drop policy if exists backups_admin_select on public.backups;
create policy backups_admin_select
on public.backups
for select
to authenticated
using (public.is_admin());

drop policy if exists backups_admin_delete on public.backups;
create policy backups_admin_delete
on public.backups
for delete
to authenticated
using (public.is_admin());

create table if not exists public.backup_policies (
  id integer primary key default 1 check (id = 1),
  frecuencia_horas integer not null default 24 check (frecuencia_horas between 1 and 168),
  retencion_dias integer not null default 30 check (retencion_dias between 1 and 3650),
  activo boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by bigint references public.empleados(id)
);

insert into public.backup_policies (id) values (1) on conflict (id) do nothing;

alter table public.backup_policies enable row level security;
grant select on public.backup_policies to authenticated;

drop policy if exists backup_policies_admin on public.backup_policies;
create policy backup_policies_admin
on public.backup_policies
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create or replace function public.backup_table_json(p_table text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  execute format(
    'select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t',
    p_table
  )
  into v_result;
  return v_result;
end;
$$;

revoke all on function public.backup_table_json(text) from public, anon, authenticated;

create or replace function public.create_logical_backup(p_tipo text default 'Manual')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tables text[] := array[
    'cargos', 'marcas', 'categorias', 'generos', 'tallas', 'colores',
    'clientes', 'proveedores', 'empleados',
    'productos', 'producto_variantes', 'inventario',
    'ventas', 'venta_detalles', 'movimientos_inventario',
    'guias_salida', 'guia_salida_detalles',
    'guias_entrada', 'guia_entrada_detalles',
    'pedidos_compra', 'pedido_compra_detalles',
    'cotizaciones_compra', 'cotizacion_detalles',
    'ordenes_compra', 'orden_compra_detalles',
    'facturas_compra', 'factura_compra_detalles'
  ];
  v_table text;
  v_tables_json jsonb := '{}'::jsonb;
  v_payload jsonb;
  v_checksum text;
  v_size bigint;
  v_id bigint := public.app_next_id();
  v_codigo text;
  v_filename text;
  v_tipo text := coalesce(nullif(trim(p_tipo), ''), 'Manual');
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede generar respaldos';
  end if;
  if v_tipo not in ('Manual', 'Automático', 'Importado') then
    v_tipo := 'Manual';
  end if;

  foreach v_table in array v_tables
  loop
    v_tables_json := v_tables_json
      || jsonb_build_object(v_table, public.backup_table_json(v_table));
  end loop;

  v_payload := jsonb_build_object(
    'version', 1,
    'app', 'Fimaza Multiplataforma',
    'created_at', now(),
    'tables', v_tables_json
  );
  v_checksum := md5(v_payload::text);
  v_size := octet_length(v_payload::text);
  v_codigo := 'BK-' || to_char(now(), 'YYYYMMDD-HH24MISS') || '-'
    || lpad(nextval('public.seq_backup')::text, 4, '0');
  v_filename := 'fimaza-backup-' || to_char(now(), 'YYYYMMDD-HH24MISS') || '.json';

  insert into public.backups
    (id, codigo, nombre_archivo, tamano_bytes, ubicacion, estado, tipo, checksum,
     payload, created_by)
  values
    (v_id, v_codigo, v_filename, v_size, 'Supabase · PostgreSQL (respaldo lógico)',
     'Válido', v_tipo, v_checksum, v_payload, public.current_employee_id());

  return jsonb_build_object(
    'id', v_id,
    'codigo', v_codigo,
    'nombre_archivo', v_filename,
    'fecha_creacion', now(),
    'tamano_bytes', v_size,
    'ubicacion', 'Supabase · PostgreSQL (respaldo lógico)',
    'estado', 'Válido',
    'tipo', v_tipo,
    'checksum', v_checksum
  );
end;
$$;

revoke all on function public.create_logical_backup(text) from public, anon;
grant execute on function public.create_logical_backup(text) to authenticated;

create or replace function public.validate_logical_backup(p_payload jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_required text[] := array[
    'cargos', 'clientes', 'proveedores', 'empleados', 'productos',
    'producto_variantes', 'inventario', 'ventas', 'venta_detalles',
    'facturas_compra'
  ];
  v_missing text[];
  v_table text;
  v_rows bigint := 0;
  v_count integer := 0;
  v_entry record;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    return jsonb_build_object('valid', false, 'error', 'El archivo no contiene un objeto JSON válido.');
  end if;
  if coalesce((p_payload->>'version')::integer, 0) <> 1 then
    return jsonb_build_object('valid', false, 'error', 'La versión del respaldo no es compatible.');
  end if;
  if jsonb_typeof(p_payload->'tables') <> 'object' then
    return jsonb_build_object('valid', false, 'error', 'El respaldo no contiene la sección de tablas.');
  end if;

  foreach v_table in array v_required
  loop
    if jsonb_typeof(p_payload->'tables'->v_table) <> 'array' then
      v_missing := array_append(v_missing, v_table);
    end if;
  end loop;

  if coalesce(array_length(v_missing, 1), 0) > 0 then
    return jsonb_build_object(
      'valid', false,
      'error', 'Faltan tablas obligatorias en el respaldo.',
      'missing_tables', to_jsonb(v_missing)
    );
  end if;

  for v_entry in
    select key, value from jsonb_each(p_payload->'tables')
  loop
    if jsonb_typeof(v_entry.value) = 'array' then
      v_count := v_count + 1;
      v_rows := v_rows + jsonb_array_length(v_entry.value);
    end if;
  end loop;

  return jsonb_build_object(
    'valid', true,
    'version', 1,
    'created_at', p_payload->>'created_at',
    'tables', v_count,
    'rows', v_rows,
    'checksum', md5(p_payload::text)
  );
end;
$$;

revoke all on function public.validate_logical_backup(jsonb) from public, anon;
grant execute on function public.validate_logical_backup(jsonb) to authenticated;

create or replace function public.import_logical_backup(
  p_nombre_archivo text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_validation jsonb;
  v_id bigint := public.app_next_id();
  v_codigo text;
  v_filename text;
  v_checksum text;
  v_size bigint;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede importar respaldos';
  end if;

  v_validation := public.validate_logical_backup(p_payload);
  if not coalesce((v_validation->>'valid')::boolean, false) then
    raise exception 'Respaldo inválido: %', coalesce(v_validation->>'error', 'estructura no reconocida');
  end if;

  v_filename := coalesce(nullif(trim(p_nombre_archivo), ''), 'respaldo-importado.json');
  v_checksum := md5(p_payload::text);
  v_size := octet_length(p_payload::text);
  v_codigo := 'IMP-' || to_char(now(), 'YYYYMMDD-HH24MISS') || '-'
    || lpad(nextval('public.seq_backup')::text, 4, '0');

  insert into public.backups
    (id, codigo, nombre_archivo, tamano_bytes, ubicacion, estado, tipo, checksum,
     payload, created_by)
  values
    (v_id, v_codigo, v_filename, v_size, 'Archivo importado por el administrador',
     'Válido', 'Importado', v_checksum, p_payload, public.current_employee_id());

  return jsonb_build_object(
    'id', v_id,
    'codigo', v_codigo,
    'nombre_archivo', v_filename,
    'fecha_creacion', now(),
    'tamano_bytes', v_size,
    'ubicacion', 'Archivo importado por el administrador',
    'estado', 'Válido',
    'tipo', 'Importado',
    'checksum', v_checksum
  );
end;
$$;

revoke all on function public.import_logical_backup(text, jsonb) from public, anon;
grant execute on function public.import_logical_backup(text, jsonb) to authenticated;

create or replace function public.restore_logical_backup(p_backup_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_backup public.backups%rowtype;
  v_payload jsonb;
  v_validation jsonb;
  v_tables jsonb;
  v_restored integer := 0;
  v_max_id bigint;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede restaurar la base de datos';
  end if;

  select * into v_backup from public.backups where id = p_backup_id;
  if not found then
    raise exception 'Respaldo no encontrado';
  end if;

  v_payload := v_backup.payload;
  v_validation := public.validate_logical_backup(v_payload);
  if not coalesce((v_validation->>'valid')::boolean, false) then
    update public.backups
    set estado = 'Inválido',
        restore_detail = coalesce(v_validation->>'error', 'Respaldo inválido')
    where id = p_backup_id;
    raise exception 'Respaldo inválido: %', coalesce(v_validation->>'error', 'estructura no reconocida');
  end if;

  v_tables := v_payload->'tables';

  delete from public.factura_compra_detalles;
  delete from public.facturas_compra;
  delete from public.orden_compra_detalles;
  delete from public.ordenes_compra;
  delete from public.cotizacion_detalles;
  delete from public.cotizaciones_compra;
  delete from public.pedido_compra_detalles;
  delete from public.pedidos_compra;
  delete from public.guia_entrada_detalles;
  delete from public.guias_entrada;
  delete from public.guia_salida_detalles;
  delete from public.guias_salida;
  delete from public.movimientos_inventario;
  delete from public.venta_detalles;
  delete from public.ventas;
  delete from public.inventario;
  delete from public.producto_variantes;
  delete from public.productos;
  delete from public.clientes;
  delete from public.proveedores;
  delete from public.marcas;
  delete from public.categorias;
  delete from public.generos;
  delete from public.tallas;
  delete from public.colores;

  insert into public.cargos (id, nombre_cargo, descripcion, estado)
  select id, nombre_cargo, descripcion, coalesce(estado, true)
  from jsonb_to_recordset(coalesce(v_tables->'cargos', '[]'::jsonb)) as x(
    id bigint, nombre_cargo text, descripcion text, estado boolean
  )
  on conflict (id) do update set
    nombre_cargo = excluded.nombre_cargo,
    descripcion = excluded.descripcion,
    estado = excluded.estado;

  insert into public.marcas (id, nombre_marca, estado)
  select * from jsonb_populate_recordset(null::public.marcas, coalesce(v_tables->'marcas', '[]'::jsonb));

  insert into public.categorias (id, nombre_categoria, descripcion)
  select * from jsonb_populate_recordset(null::public.categorias, coalesce(v_tables->'categorias', '[]'::jsonb));

  insert into public.generos (id, nombre_genero, estado)
  select * from jsonb_populate_recordset(null::public.generos, coalesce(v_tables->'generos', '[]'::jsonb));

  insert into public.tallas (id, numero_talla)
  select * from jsonb_populate_recordset(null::public.tallas, coalesce(v_tables->'tallas', '[]'::jsonb));

  insert into public.colores (id, nombre_color)
  select * from jsonb_populate_recordset(null::public.colores, coalesce(v_tables->'colores', '[]'::jsonb));

  insert into public.empleados
    (id, id_cargo, nombres, apellidos, documento_identidad, usuario, email, estado,
     created_at, modulos, password_changed_at)
  select id, id_cargo, nombres, apellidos, documento_identidad, usuario, email,
         coalesce(estado, true), coalesce(created_at, now()),
         coalesce(modulos, '{}'::text[]), coalesce(password_changed_at, now())
  from jsonb_to_recordset(coalesce(v_tables->'empleados', '[]'::jsonb)) as x(
    id bigint, id_cargo bigint, nombres text, apellidos text,
    documento_identidad text, usuario text, email text, estado boolean,
    created_at timestamptz, modulos text[], password_changed_at timestamptz
  )
  on conflict (id) do update set
    id_cargo = excluded.id_cargo,
    nombres = excluded.nombres,
    apellidos = excluded.apellidos,
    documento_identidad = excluded.documento_identidad,
    usuario = excluded.usuario,
    email = excluded.email,
    estado = excluded.estado,
    created_at = excluded.created_at,
    modulos = excluded.modulos,
    password_changed_at = excluded.password_changed_at;

  insert into public.clientes
  select * from jsonb_populate_recordset(null::public.clientes, coalesce(v_tables->'clientes', '[]'::jsonb));

  insert into public.proveedores
  select * from jsonb_populate_recordset(null::public.proveedores, coalesce(v_tables->'proveedores', '[]'::jsonb));

  insert into public.productos
  select * from jsonb_populate_recordset(null::public.productos, coalesce(v_tables->'productos', '[]'::jsonb));

  insert into public.producto_variantes
  select * from jsonb_populate_recordset(null::public.producto_variantes, coalesce(v_tables->'producto_variantes', '[]'::jsonb));

  insert into public.inventario
  select * from jsonb_populate_recordset(null::public.inventario, coalesce(v_tables->'inventario', '[]'::jsonb));

  insert into public.ventas
  select * from jsonb_populate_recordset(null::public.ventas, coalesce(v_tables->'ventas', '[]'::jsonb));

  insert into public.venta_detalles
  select * from jsonb_populate_recordset(null::public.venta_detalles, coalesce(v_tables->'venta_detalles', '[]'::jsonb));

  insert into public.movimientos_inventario
  select * from jsonb_populate_recordset(null::public.movimientos_inventario, coalesce(v_tables->'movimientos_inventario', '[]'::jsonb));

  insert into public.guias_salida
  select * from jsonb_populate_recordset(null::public.guias_salida, coalesce(v_tables->'guias_salida', '[]'::jsonb));

  insert into public.guia_salida_detalles
  select * from jsonb_populate_recordset(null::public.guia_salida_detalles, coalesce(v_tables->'guia_salida_detalles', '[]'::jsonb));

  insert into public.guias_entrada
  select * from jsonb_populate_recordset(null::public.guias_entrada, coalesce(v_tables->'guias_entrada', '[]'::jsonb));

  insert into public.guia_entrada_detalles
  select * from jsonb_populate_recordset(null::public.guia_entrada_detalles, coalesce(v_tables->'guia_entrada_detalles', '[]'::jsonb));

  insert into public.pedidos_compra
  select * from jsonb_populate_recordset(null::public.pedidos_compra, coalesce(v_tables->'pedidos_compra', '[]'::jsonb));

  insert into public.pedido_compra_detalles
  select * from jsonb_populate_recordset(null::public.pedido_compra_detalles, coalesce(v_tables->'pedido_compra_detalles', '[]'::jsonb));

  insert into public.cotizaciones_compra
  select * from jsonb_populate_recordset(null::public.cotizaciones_compra, coalesce(v_tables->'cotizaciones_compra', '[]'::jsonb));

  insert into public.cotizacion_detalles
  select * from jsonb_populate_recordset(null::public.cotizacion_detalles, coalesce(v_tables->'cotizacion_detalles', '[]'::jsonb));

  insert into public.ordenes_compra
  select * from jsonb_populate_recordset(null::public.ordenes_compra, coalesce(v_tables->'ordenes_compra', '[]'::jsonb));

  insert into public.orden_compra_detalles
  select * from jsonb_populate_recordset(null::public.orden_compra_detalles, coalesce(v_tables->'orden_compra_detalles', '[]'::jsonb));

  insert into public.facturas_compra
  select * from jsonb_populate_recordset(null::public.facturas_compra, coalesce(v_tables->'facturas_compra', '[]'::jsonb));

  insert into public.factura_compra_detalles
  select * from jsonb_populate_recordset(null::public.factura_compra_detalles, coalesce(v_tables->'factura_compra_detalles', '[]'::jsonb));

  -- Reajusta secuencias de documentos para evitar números repetidos.
  if to_regclass('public.seq_comprobante') is not null then
    perform setval(
      'public.seq_comprobante',
      greatest(4, coalesce((
        select max(substring(comprobante from '[0-9]+$')::bigint)
        from public.ventas
        where comprobante ~ '[0-9]+$'
      ), 0) + 1),
      false
    );
  end if;
  if to_regclass('public.seq_cotizacion') is not null then
    perform setval(
      'public.seq_cotizacion',
      greatest(4, coalesce((
        select max(substring(numero from '[0-9]+$')::bigint)
        from public.cotizaciones_compra
        where numero ~ '[0-9]+$'
      ), 0) + 1),
      false
    );
  end if;
  if to_regclass('public.seq_pedido') is not null then
    perform setval(
      'public.seq_pedido',
      greatest(6, coalesce((
        select max(substring(numero from '[0-9]+$')::bigint)
        from public.pedidos_compra
        where numero ~ '[0-9]+$'
      ), 0) + 1),
      false
    );
  end if;
  if to_regclass('public.seq_orden') is not null then
    perform setval(
      'public.seq_orden',
      greatest(4, coalesce((
        select max(substring(numero from '[0-9]+$')::bigint)
        from public.ordenes_compra
        where numero ~ '[0-9]+$'
      ), 0) + 1),
      false
    );
  end if;
  if to_regclass('public.seq_guia_salida') is not null then
    perform setval(
      'public.seq_guia_salida',
      greatest(1, coalesce((
        select max((regexp_replace(numero, '[^0-9]', '', 'g'))::bigint)
        from public.guias_salida
        where numero like 'GS-%'
      ), 0) + 1),
      false
    );
  end if;
  if to_regclass('public.seq_guia_ventas') is not null then
    perform setval(
      'public.seq_guia_ventas',
      greatest(1, coalesce((
        select max((regexp_replace(numero, '[^0-9]', '', 'g'))::bigint)
        from public.guias_salida
        where numero like 'GSV-%'
      ), 0) + 1),
      false
    );
  end if;
  if to_regclass('public.seq_guia_entrada') is not null then
    perform setval(
      'public.seq_guia_entrada',
      greatest(1, coalesce((
        select max((regexp_replace(numero, '[^0-9]', '', 'g'))::bigint)
        from public.guias_entrada
      ), 0) + 1),
      false
    );
  end if;

  if to_regclass('public.app_id_seq') is not null then
    select max(id) into v_max_id
    from (
      select id from public.ventas
      union all select id from public.venta_detalles
      union all select id from public.movimientos_inventario
      union all select id from public.guias_salida
      union all select id from public.guia_salida_detalles
      union all select id from public.guias_entrada
      union all select id from public.guia_entrada_detalles
      union all select id from public.pedidos_compra
      union all select id from public.pedido_compra_detalles
      union all select id from public.cotizaciones_compra
      union all select id from public.cotizacion_detalles
      union all select id from public.ordenes_compra
      union all select id from public.orden_compra_detalles
      union all select id from public.facturas_compra
      union all select id from public.factura_compra_detalles
      union all select id from public.auditoria_sesion
      union all select id from public.backups
    ) ids;
    if coalesce(v_max_id, 0) > 0 then
      perform setval('public.app_id_seq', v_max_id + 1, false);
    end if;
  end if;

  update public.backups
  set estado = 'Restaurado',
      restored_at = now(),
      restored_by = public.current_employee_id(),
      restore_detail = format('Restauración correcta: %s tablas y %s filas validadas.',
        coalesce((v_validation->>'tables')::integer, 0),
        coalesce((v_validation->>'rows')::bigint, 0))
  where id = p_backup_id;

  perform public.log_audit(
    'BACKUP_RESTORED',
    format('Respaldo %s restaurado por el administrador', v_backup.codigo)
  );

  return jsonb_build_object(
    'success', true,
    'backup_id', p_backup_id,
    'codigo', v_backup.codigo,
    'tables', coalesce((v_validation->>'tables')::integer, 0),
    'rows', coalesce((v_validation->>'rows')::bigint, 0),
    'restored_at', now()
  );
end;
$$;

revoke all on function public.restore_logical_backup(bigint) from public, anon;
grant execute on function public.restore_logical_backup(bigint) to authenticated;

create or replace function public.delete_logical_backup(p_backup_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codigo text;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede eliminar respaldos';
  end if;
  select codigo into v_codigo from public.backups where id = p_backup_id;
  if not found then
    raise exception 'Respaldo no encontrado';
  end if;
  delete from public.backups where id = p_backup_id;
  perform public.log_audit('BACKUP_DELETED', format('Respaldo %s eliminado', v_codigo));
end;
$$;

revoke all on function public.delete_logical_backup(bigint) from public, anon;
grant execute on function public.delete_logical_backup(bigint) to authenticated;

create or replace function public.update_backup_policy(
  p_frecuencia_horas integer,
  p_retencion_dias integer,
  p_activo boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede cambiar la política de respaldo';
  end if;
  update public.backup_policies
  set frecuencia_horas = p_frecuencia_horas,
      retencion_dias = p_retencion_dias,
      activo = p_activo,
      updated_at = now(),
      updated_by = public.current_employee_id()
  where id = 1;

  perform public.log_audit(
    'BACKUP_POLICY_UPDATED',
    format('Frecuencia=%s h, retención=%s días, activo=%s',
      p_frecuencia_horas, p_retencion_dias, p_activo)
  );

  return (select to_jsonb(p) from public.backup_policies p where p.id = 1);
end;
$$;

revoke all on function public.update_backup_policy(integer, integer, boolean) from public, anon;
grant execute on function public.update_backup_policy(integer, integer, boolean) to authenticated;

alter function public.app_next_id() set search_path = public;

notify pgrst, 'reload schema';
