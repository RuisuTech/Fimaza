-- Normalización de clientes: elimina las columnas legado y consolida el modelo.
-- Ejecutar después de desplegar el frontend que usa el modelo nuevo.

update public.clientes
set codigo = id::text
where codigo is null;

update public.clientes
set apellidos = null
where apellidos = '';

update public.clientes
set nombres = trim(coalesce(nombres, '') || ' ' || coalesce(apellidos, '')),
    apellidos = null
where tipo_cliente = 'Empresa';

update public.clientes
set tipo_cliente = 'Persona'
where tipo_cliente is null;

alter table public.clientes alter column nombres set not null;
alter table public.clientes alter column tipo_cliente set not null;

alter table public.clientes drop column if exists nombres_razon_social;
alter table public.clientes drop column if exists tipo_documento;
alter table public.clientes drop column if exists numero_documento;

alter table public.clientes drop constraint if exists clientes_tipo_cliente_check;
alter table public.clientes
  add constraint clientes_tipo_cliente_check check (tipo_cliente in ('Persona', 'Empresa'));

alter table public.clientes drop constraint if exists clientes_documento_check;
alter table public.clientes
  add constraint clientes_documento_check check (
    (tipo_cliente = 'Persona' and dni is not null) or
    (tipo_cliente = 'Empresa' and ruc is not null)
  );
