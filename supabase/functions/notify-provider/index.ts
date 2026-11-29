import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'No autorizado' }, 401);

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json({ error: 'Configuración incompleta del servidor' }, 500);
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: canNotify, error: permissionError } = await callerClient.rpc('has_module', {
      p_module: 'Compras',
    });
    if (permissionError || canNotify !== true) {
      return json({ error: 'No tienes permiso para notificar proveedores' }, 403);
    }

    const body = await req.json();
    const quoteId = Number(body.quote_id);
    if (!quoteId) return json({ error: 'Falta quote_id' }, 400);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: quote, error: quoteError } = await adminClient
      .from('cotizaciones_compra')
      .select('id, numero, id_proveedor, fecha, valida_hasta, total')
      .eq('id', quoteId)
      .single();

    if (quoteError || !quote) return json({ error: 'Cotización no encontrada' }, 404);

    const { data: provider, error: providerError } = await adminClient
      .from('proveedores')
      .select('razon_social, email, contacto, estado')
      .eq('id', quote.id_proveedor)
      .single();

    if (providerError || !provider) return json({ error: 'Proveedor no encontrado' }, 404);
    if (provider.estado === false) return json({ error: 'El proveedor está inactivo' }, 400);

    const providerEmail = String(provider.email ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(providerEmail)) {
      return json({ error: 'El proveedor no tiene un correo válido' }, 400);
    }

    const { data: details } = await adminClient
      .from('cotizacion_detalles')
      .select('id_variante, cantidad, precio_unitario, subtotal')
      .eq('id_cotizacion', quoteId);

    const variantIds = [...new Set((details ?? []).map(detail => detail.id_variante))];
    const { data: variants } = variantIds.length
      ? await adminClient
          .from('producto_variantes')
          .select('id, id_producto, id_talla')
          .in('id', variantIds)
      : { data: [] as { id: number; id_producto: number; id_talla: number }[] };

    const productIds = [...new Set((variants ?? []).map(variant => variant.id_producto))];
    const { data: products } = productIds.length
      ? await adminClient.from('productos').select('id, nombre').in('id', productIds)
      : { data: [] as { id: number; nombre: string }[] };

    const { data: sizes } = await adminClient.from('tallas').select('id, numero_talla');

    const rows = (details ?? [])
      .map(detail => {
        const variant = variants?.find(item => item.id === detail.id_variante);
        const product = products?.find(item => item.id === variant?.id_producto);
        const size = sizes?.find(item => item.id === variant?.id_talla);
        return `<tr>
          <td>${escapeHtml(product?.nombre ?? 'Producto')}</td>
          <td style="text-align:center">${escapeHtml(size?.numero_talla ?? '—')}</td>
          <td style="text-align:center">${detail.cantidad}</td>
          <td style="text-align:right">S/ ${Number(detail.precio_unitario).toFixed(2)}</td>
          <td style="text-align:right">S/ ${Number(detail.subtotal).toFixed(2)}</td>
        </tr>`;
      })
      .join('');

    const resendKey = Deno.env.get('RESEND_API_KEY');
    const from = Deno.env.get('RESEND_FROM') ?? 'soporte@ruisu.tech';
    if (!resendKey) {
      return json(
        {
          error:
            'Falta configurar RESEND_API_KEY en los secretos de Supabase para enviar correos.',
        },
        500,
      );
    }

    const html = `<!DOCTYPE html>
      <html>
        <head><meta charset="utf-8" /></head>
        <body style="font-family: Helvetica, Arial, sans-serif; color:#0B2545; padding:24px;">
          <h1 style="margin:0 0 4px;font-size:22px;">FIMAZA</h1>
          <p style="color:#64748b;margin:0 0 16px;">Solicitud de cotización</p>
          <p>Estimado(a) ${escapeHtml(provider.contacto ?? provider.razon_social)},</p>
          <p>Adjuntamos la cotización <strong>${escapeHtml(quote.numero)}</strong> para su revisión.</p>
          <p>
            Fecha: ${escapeHtml(String(quote.fecha ?? ''))}<br />
            Válida hasta: ${escapeHtml(String(quote.valida_hasta ?? '—'))}
          </p>
          <table style="width:100%;border-collapse:collapse;margin-top:12px;">
            <thead>
              <tr>
                <th style="text-align:left;padding:8px;border-bottom:1px solid #D5DCE6;">Producto</th>
                <th style="text-align:center;padding:8px;border-bottom:1px solid #D5DCE6;">Talla</th>
                <th style="text-align:center;padding:8px;border-bottom:1px solid #D5DCE6;">Cant.</th>
                <th style="text-align:right;padding:8px;border-bottom:1px solid #D5DCE6;">Precio</th>
                <th style="text-align:right;padding:8px;border-bottom:1px solid #D5DCE6;">Subtotal</th>
              </tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="5">Sin líneas registradas.</td></tr>'}</tbody>
          </table>
          <p style="text-align:right;font-size:18px;margin-top:16px;">
            <strong>Total: S/ ${Number(quote.total).toFixed(2)}</strong>
          </p>
          <p style="color:#64748b;font-size:12px;">Fimaza Multiplataforma · soporte@ruisu.tech</p>
        </body>
      </html>`;

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [providerEmail],
        subject: `Cotización ${quote.numero} · FIMAZA`,
        html,
      }),
    });

    const resendBody = await resendResponse.json().catch(() => null);
    if (!resendResponse.ok) {
      return json(
        { error: resendBody?.message ?? 'No se pudo enviar el correo al proveedor' },
        502,
      );
    }

    return json({ success: true, id: resendBody?.id ?? null });
  } catch (_error) {
    return json({ error: 'Error interno al notificar al proveedor' }, 500);
  }
});
