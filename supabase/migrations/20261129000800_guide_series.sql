create sequence if not exists public.seq_guia_ventas start 1;

select setval(
  'public.seq_guia_ventas',
  coalesce((
    select max((regexp_replace(numero, '[^0-9]', '', 'g'))::bigint)
    from public.guias_salida
    where numero like 'GSV-%'
  ), 1),
  (select count(*) > 0 from public.guias_salida where numero like 'GSV-%')
);

select setval(
  'public.seq_guia_salida',
  coalesce((
    select max((regexp_replace(numero, '[^0-9]', '', 'g'))::bigint)
    from public.guias_salida
    where numero like 'GS-%'
  ), 1),
  (select count(*) > 0 from public.guias_salida where numero like 'GS-%')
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
    return 'GSV-' || lpad(nextval('public.seq_guia_ventas')::text, 4, '0');
  elsif p_tipo = 'entrada' then
    return 'GE-' || lpad(nextval('public.seq_guia_entrada')::text, 4, '0');
  else
    raise exception 'Tipo de guía inválido';
  end if;
end;
$$;

revoke all on function public.next_guide_number(text) from public, anon;
grant execute on function public.next_guide_number(text) to authenticated;
