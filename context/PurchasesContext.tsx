import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import {
  CotizacionCompra,
  CotizacionDetalle,
  FacturaCompra,
  FacturaCompraDetalle,
  OrdenCompra,
  OrdenCompraDetalle,
  PedidoCompra,
  PedidoCompraDetalle,
} from '@/types';

interface PurchaseLine {
  variantId: number;
  cantidad: number;
  precioUnitario: number;
}

interface CreateQuoteInput {
  providerId: number;
  lines: PurchaseLine[];
  validUntil?: string;
}

interface UpdateQuoteInput extends CreateQuoteInput {
  quoteId: number;
  fecha?: string;
}

interface CreatePurchaseOrderInput {
  providerId: number;
  lines: PurchaseLine[];
  requiredDate?: string;
}

interface CreateOrderInput {
  quoteId: number;
  numero?: string;
  fecha?: string;
}

export interface InvoiceLineInput {
  variantId: number;
  cantidad: number;
  precioUnitario: number;
}

interface CreateInvoiceInput {
  serie: string;
  numero: string;
  orderId?: number;
  providerId: number;
  emission: string;
  dueDate?: string;
  status: string;
  lines: InvoiceLineInput[];
}

interface UpdateInvoiceInput extends CreateInvoiceInput {
  invoiceId: number;
}

interface PurchaseResult {
  success: boolean;
  error?: string;
  numero?: string;
}

interface PurchasesContextType {
  quotes: CotizacionCompra[];
  quoteDetails: CotizacionDetalle[];
  purchaseOrders: PedidoCompra[];
  purchaseOrderDetails: PedidoCompraDetalle[];
  orders: OrdenCompra[];
  orderDetails: OrdenCompraDetalle[];
  invoices: FacturaCompra[];
  invoiceDetails: FacturaCompraDetalle[];
  isLoading: boolean;
  refresh: () => Promise<void>;
  createQuote: (input: CreateQuoteInput) => Promise<PurchaseResult>;
  updateQuote: (input: UpdateQuoteInput) => Promise<PurchaseResult>;
  deleteQuote: (id: number) => Promise<PurchaseResult>;
  createPurchaseOrder: (input: CreatePurchaseOrderInput) => Promise<PurchaseResult>;
  createOrderFromQuote: (input: CreateOrderInput) => Promise<PurchaseResult>;
  createInvoice: (input: CreateInvoiceInput) => Promise<PurchaseResult>;
  updateInvoice: (input: UpdateInvoiceInput) => Promise<PurchaseResult>;
  updatePurchaseOrderStatus: (id: number, status: string) => Promise<PurchaseResult>;
  updateQuoteStatus: (id: number, status: string) => Promise<PurchaseResult>;
  updateOrderStatus: (id: number, status: string) => Promise<PurchaseResult>;
  updateInvoiceStatus: (id: number, status: string) => Promise<PurchaseResult>;
  notifyProvider: (quoteId: number) => Promise<PurchaseResult>;
}

const PurchasesContext = createContext<PurchasesContextType | undefined>(undefined);

async function getFunctionMessage(error: unknown, fallback: string): Promise<string> {
  const response = (error as { context?: Response } | null)?.context;
  if (response && typeof response.json === 'function') {
    try {
      const body = await response.json();
      if (body && typeof body.error === 'string') return body.error;
    } catch {}
  }
  return error instanceof Error ? error.message : fallback;
}

function mapQuote(row: any): CotizacionCompra {
  return {
    id: Number(row.id),
    numero: row.numero,
    id_proveedor: Number(row.id_proveedor),
    fecha: row.fecha,
    valida_hasta: row.valida_hasta ?? undefined,
    total: Number(row.total),
    estado: row.estado,
  };
}

function mapQuoteDetail(row: any): CotizacionDetalle {
  return {
    id: Number(row.id),
    id_cotizacion: Number(row.id_cotizacion),
    id_variante: Number(row.id_variante),
    cantidad: Number(row.cantidad),
    precio_unitario: Number(row.precio_unitario),
    subtotal: Number(row.subtotal),
  };
}

function mapPurchaseOrder(row: any): PedidoCompra {
  return {
    id: Number(row.id),
    numero: row.numero,
    id_proveedor: Number(row.id_proveedor),
    fecha: row.fecha,
    fecha_requerida: row.fecha_requerida ?? undefined,
    total: Number(row.total),
    estado: row.estado,
  };
}

function mapPurchaseDetail(row: any): PedidoCompraDetalle {
  return {
    id: Number(row.id),
    id_pedido: Number(row.id_pedido),
    id_variante: Number(row.id_variante),
    cantidad: Number(row.cantidad),
    precio_unitario: Number(row.precio_unitario),
    subtotal: Number(row.subtotal),
  };
}

function mapOrder(row: any): OrdenCompra {
  return {
    id: Number(row.id),
    numero: row.numero,
    id_cotizacion: row.id_cotizacion ? Number(row.id_cotizacion) : undefined,
    id_proveedor: Number(row.id_proveedor),
    fecha: row.fecha,
    subtotal: Number(row.subtotal),
    igv: Number(row.igv),
    total: Number(row.total),
    estado: row.estado,
  };
}

function mapOrderDetail(row: any): OrdenCompraDetalle {
  return {
    id: Number(row.id),
    id_orden: Number(row.id_orden),
    id_variante: Number(row.id_variante),
    cantidad: Number(row.cantidad),
    precio_unitario: Number(row.precio_unitario),
    subtotal: Number(row.subtotal),
  };
}

function mapInvoice(row: any): FacturaCompra {
  return {
    id: Number(row.id),
    serie: row.serie,
    numero: row.numero,
    id_orden_compra: row.id_orden_compra ? Number(row.id_orden_compra) : undefined,
    id_proveedor: Number(row.id_proveedor),
    fecha_emision: row.fecha_emision,
    fecha_vencimiento: row.fecha_vencimiento ?? undefined,
    base_imponible: Number(row.base_imponible ?? 0),
    igv: Number(row.igv ?? 0),
    monto: Number(row.monto),
    estado: row.estado,
  };
}

function mapInvoiceDetail(row: any): FacturaCompraDetalle {
  return {
    id: Number(row.id),
    id_factura: Number(row.id_factura),
    id_variante: Number(row.id_variante),
    cantidad: Number(row.cantidad),
    precio_unitario: Number(row.precio_unitario),
    subtotal: Number(row.subtotal),
  };
}

export function PurchasesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [quotes, setQuotes] = useState<CotizacionCompra[]>([]);
  const [quoteDetails, setQuoteDetails] = useState<CotizacionDetalle[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PedidoCompra[]>([]);
  const [purchaseOrderDetails, setPurchaseOrderDetails] = useState<PedidoCompraDetalle[]>([]);
  const [orders, setOrders] = useState<OrdenCompra[]>([]);
  const [orderDetails, setOrderDetails] = useState<OrdenCompraDetalle[]>([]);
  const [invoices, setInvoices] = useState<FacturaCompra[]>([]);
  const [invoiceDetails, setInvoiceDetails] = useState<FacturaCompraDetalle[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setQuotes([]);
      setQuoteDetails([]);
      setPurchaseOrders([]);
      setPurchaseOrderDetails([]);
      setOrders([]);
      setOrderDetails([]);
      setInvoices([]);
      setInvoiceDetails([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    refresh();
  }, [user]);

  const refresh = async () => {
    try {
      const [
        quotesResult,
        quoteDetailsResult,
        purchaseResult,
        purchaseDetailsResult,
        ordersResult,
        orderDetailsResult,
        invoicesResult,
        invoiceDetailsResult,
      ] = await Promise.all([
        supabase.from('cotizaciones_compra').select('*').order('id', { ascending: false }),
        supabase.from('cotizacion_detalles').select('*'),
        supabase.from('pedidos_compra').select('*').order('id', { ascending: false }),
        supabase.from('pedido_compra_detalles').select('*'),
        supabase.from('ordenes_compra').select('*').order('id', { ascending: false }),
        supabase.from('orden_compra_detalles').select('*'),
        supabase.from('facturas_compra').select('*').order('id', { ascending: false }),
        supabase.from('factura_compra_detalles').select('*'),
      ]);

      if (quotesResult.error) throw quotesResult.error;
      if (quoteDetailsResult.error) throw quoteDetailsResult.error;
      if (purchaseResult.error) throw purchaseResult.error;
      if (purchaseDetailsResult.error) throw purchaseDetailsResult.error;
      if (ordersResult.error) throw ordersResult.error;
      if (orderDetailsResult.error) throw orderDetailsResult.error;
      if (invoicesResult.error) throw invoicesResult.error;

      setQuotes((quotesResult.data ?? []).map(mapQuote));
      setQuoteDetails((quoteDetailsResult.data ?? []).map(mapQuoteDetail));
      setPurchaseOrders((purchaseResult.data ?? []).map(mapPurchaseOrder));
      setPurchaseOrderDetails((purchaseDetailsResult.data ?? []).map(mapPurchaseDetail));
      setOrders((ordersResult.data ?? []).map(mapOrder));
      setOrderDetails((orderDetailsResult.data ?? []).map(mapOrderDetail));
      setInvoices((invoicesResult.data ?? []).map(mapInvoice));
      setInvoiceDetails(
        invoiceDetailsResult.error
          ? []
          : (invoiceDetailsResult.data ?? []).map(mapInvoiceDetail),
      );
    } catch (error) {
      console.error('Error cargando compras:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const createQuote = async (input: CreateQuoteInput): Promise<PurchaseResult> => {
    if (input.lines.length === 0) {
      return { success: false, error: 'Agrega al menos una línea.' };
    }

    const { error } = await supabase.rpc('create_quote', {
      p_provider_id: input.providerId,
      p_fecha: new Date().toISOString().slice(0, 10),
      p_valid_until: input.validUntil ?? null,
      p_lines: input.lines.map(line => ({
        variant_id: line.variantId,
        cantidad: line.cantidad,
        precio_unitario: line.precioUnitario,
      })),
    });

    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const updateQuote = async (input: UpdateQuoteInput): Promise<PurchaseResult> => {
    if (input.lines.length === 0) {
      return { success: false, error: 'Agrega al menos una línea.' };
    }

    const { error } = await supabase.rpc('update_quote', {
      p_quote_id: input.quoteId,
      p_provider_id: input.providerId,
      p_fecha: input.fecha ?? new Date().toISOString().slice(0, 10),
      p_valid_until: input.validUntil ?? null,
      p_lines: input.lines.map(line => ({
        variant_id: line.variantId,
        cantidad: line.cantidad,
        precio_unitario: line.precioUnitario,
      })),
    });

    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const deleteQuote = async (id: number): Promise<PurchaseResult> => {
    const { error } = await supabase.from('cotizaciones_compra').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const createPurchaseOrder = async (
    input: CreatePurchaseOrderInput,
  ): Promise<PurchaseResult> => {
    if (input.lines.length === 0) {
      return { success: false, error: 'Agrega al menos una línea.' };
    }

    const { data, error } = await supabase.rpc('create_purchase_order', {
      p_provider_id: input.providerId,
      p_fecha: new Date().toISOString().slice(0, 10),
      p_required_date: input.requiredDate ?? null,
      p_lines: input.lines.map(line => ({
        variant_id: line.variantId,
        cantidad: line.cantidad,
        precio_unitario: line.precioUnitario,
      })),
    });

    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true, numero: (data as { numero?: string } | null)?.numero };
  };

  const createOrderFromQuote = async (input: CreateOrderInput): Promise<PurchaseResult> => {
    const { error } = await supabase.rpc('create_order_from_quote', {
      p_quote_id: input.quoteId,
      p_numero: input.numero ?? null,
      p_fecha: input.fecha ?? new Date().toISOString().slice(0, 10),
    });

    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const invoiceLinesPayload = (lines: InvoiceLineInput[]) =>
    lines.map(line => ({
      variant_id: line.variantId,
      cantidad: line.cantidad,
      precio_unitario: line.precioUnitario,
    }));

  const createInvoice = async (input: CreateInvoiceInput): Promise<PurchaseResult> => {
    if (input.lines.length === 0) {
      return { success: false, error: 'Agrega al menos un producto a la factura.' };
    }

    const { error } = await supabase.rpc('create_purchase_invoice', {
      p_serie: input.serie,
      p_numero: input.numero,
      p_order_id: input.orderId ?? null,
      p_provider_id: input.providerId,
      p_emission: input.emission,
      p_due_date: input.dueDate ?? null,
      p_status: input.status,
      p_lines: invoiceLinesPayload(input.lines),
    });

    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const updateInvoice = async (input: UpdateInvoiceInput): Promise<PurchaseResult> => {
    if (input.lines.length === 0) {
      return { success: false, error: 'Agrega al menos un producto a la factura.' };
    }

    const { error } = await supabase.rpc('update_purchase_invoice', {
      p_invoice_id: input.invoiceId,
      p_serie: input.serie,
      p_numero: input.numero,
      p_order_id: input.orderId ?? null,
      p_provider_id: input.providerId,
      p_emission: input.emission,
      p_due_date: input.dueDate ?? null,
      p_status: input.status,
      p_lines: invoiceLinesPayload(input.lines),
    });

    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const updatePurchaseOrderStatus = async (
    id: number,
    status: string,
  ): Promise<PurchaseResult> => {
    const { error } = await supabase.from('pedidos_compra').update({ estado: status }).eq('id', id);
    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const updateQuoteStatus = async (id: number, status: string): Promise<PurchaseResult> => {
    const { error } = await supabase
      .from('cotizaciones_compra')
      .update({ estado: status })
      .eq('id', id);
    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const updateInvoiceStatus = async (id: number, status: string): Promise<PurchaseResult> => {
    const { error } = await supabase
      .from('facturas_compra')
      .update({ estado: status })
      .eq('id', id);
    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const updateOrderStatus = async (id: number, status: string): Promise<PurchaseResult> => {
    const { error } = await supabase
      .from('ordenes_compra')
      .update({ estado: status })
      .eq('id', id);
    if (error) return { success: false, error: error.message };
    await refresh();
    return { success: true };
  };

  const notifyProvider = async (quoteId: number): Promise<PurchaseResult> => {
    const { error } = await supabase.functions.invoke('notify-provider', {
      body: { quote_id: quoteId },
    });
    if (error) {
      return {
        success: false,
        error: await getFunctionMessage(error, 'No se pudo notificar al proveedor'),
      };
    }
    return { success: true };
  };

  return (
    <PurchasesContext.Provider
      value={{
        quotes,
        quoteDetails,
        purchaseOrders,
        purchaseOrderDetails,
        orders,
        orderDetails,
        invoices,
        invoiceDetails,
        isLoading,
        refresh,
        createQuote,
        updateQuote,
        deleteQuote,
        createPurchaseOrder,
        createOrderFromQuote,
        createInvoice,
        updateInvoice,
        updatePurchaseOrderStatus,
        updateQuoteStatus,
        updateOrderStatus,
        updateInvoiceStatus,
        notifyProvider,
      }}
    >
      {children}
    </PurchasesContext.Provider>
  );
}

export function usePurchases() {
  const context = useContext(PurchasesContext);
  if (!context) throw new Error('usePurchases must be used within PurchasesProvider');
  return context;
}
