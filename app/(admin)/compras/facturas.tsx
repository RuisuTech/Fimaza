import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import DataTable, { DataTableColumn } from '@/components/admin/DataTable';
import StatusBadge, { BadgeTone } from '@/components/admin/StatusBadge';
import AlertModal from '@/components/AlertModal';
import { comprasTabs } from '@/constants/adminTabs';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight } from '@/constants/theme';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useAuth } from '@/context/AuthContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useProducts } from '@/context/ProductsContext';
import { usePurchases } from '@/context/PurchasesContext';
import { useSuppliers } from '@/context/SuppliersContext';
import { FacturaCompra } from '@/types';
import { formatIsoDate, parseDateInput } from '@/lib/dates';

const STATUS_TONES: Record<string, BadgeTone> = {
  Pendiente: 'warning',
  Pagada: 'success',
  Vencida: 'danger',
};

interface InvoiceLine {
  variantId: number;
  cantidad: number;
  precioUnitario: number;
}

const todayIso = () => formatIsoDate(new Date());
const inThirtyDaysIso = () => {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return formatIsoDate(date);
};

export default function FacturasCompraScreen() {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const { alert, showAlert, showConfirm, closeAlert, confirmAlert } = useAdminAlert();
  const {
    orders,
    orderDetails,
    invoices,
    invoiceDetails,
    isLoading,
    createInvoice,
    updateInvoice,
    updateInvoiceStatus,
    refresh,
  } = usePurchases();
  const { suppliers } = useSuppliers();
  const { products, variants } = useProducts();
  const { tallas } = useCatalogs();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [serie, setSerie] = useState('F001');
  const [number, setNumber] = useState('');
  const [orderId, setOrderId] = useState('');
  const [providerId, setProviderId] = useState('');
  const [emission, setEmission] = useState(todayIso());
  const [dueDate, setDueDate] = useState(inThirtyDaysIso());
  const [paymentStatus, setPaymentStatus] = useState('Pendiente');
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [lineVariantId, setLineVariantId] = useState('');
  const [lineQty, setLineQty] = useState('1');
  const [linePrice, setLinePrice] = useState('');
  const [saving, setSaving] = useState(false);

  const orderOptions = useMemo(
    () =>
      orders.map(order => ({
        label: `${order.numero} · ${
          suppliers.find(item => item.id === order.id_proveedor)?.razon_social ?? 'Proveedor'
        } · S/ ${order.total.toFixed(2)}`,
        value: String(order.id),
      })),
    [orders, suppliers],
  );

  const variantOptions = useMemo(
    () =>
      variants
        .map(variant => {
          const product = products.find(item => item.id === variant.id_producto);
          if (!product) return null;
          const size = tallas.find(item => item.id === variant.id_talla)?.numero_talla ?? '—';
          return {
            label: `${variant.codigo_barras ?? `VAR-${variant.id}`} · ${product.nombre} · Talla ${size} · S/ ${variant.precio_compra.toFixed(2)}`,
            value: String(variant.id),
          };
        })
        .filter((item): item is { label: string; value: string } => item !== null),
    [variants, products, tallas],
  );

  const selectedOrder = orders.find(order => String(order.id) === orderId);
  const provider = suppliers.find(
    item => item.id === (selectedOrder?.id_proveedor ?? Number(providerId)),
  );

  const nextNumber = useMemo(() => {
    const numbers = invoices
      .filter(invoice => invoice.serie === serie && invoice.id !== editingId)
      .map(invoice => Number(invoice.numero))
      .filter(Number.isFinite);
    const next = numbers.length > 0 ? Math.max(...numbers) + 1 : 1;
    return String(next).padStart(6, '0');
  }, [invoices, serie, editingId]);

  useEffect(() => {
    if (!editingId) {
      setNumber(nextNumber);
    }
  }, [nextNumber, editingId]);

  useEffect(() => {
    if (selectedOrder) {
      setProviderId(String(selectedOrder.id_proveedor));
    }
  }, [selectedOrder]);

  const base = lines.reduce((sum, line) => sum + line.cantidad * line.precioUnitario, 0);
  const igv = base * 0.18;
  const total = base + igv;

  const lineRows = lines.map(line => {
    const variant = variants.find(item => item.id === line.variantId);
    const product = products.find(item => item.id === variant?.id_producto);
    return {
      ...line,
      codigo: variant?.codigo_barras ?? `VAR-${line.variantId}`,
      producto: product?.nombre ?? 'Producto',
      talla: tallas.find(item => item.id === variant?.id_talla)?.numero_talla ?? '—',
      subtotal: line.cantidad * line.precioUnitario,
    };
  });

  const resetForm = () => {
    setEditingId(null);
    setSerie('F001');
    setOrderId('');
    setProviderId('');
    setEmission(todayIso());
    setDueDate(inThirtyDaysIso());
    setPaymentStatus('Pendiente');
    setLines([]);
    setLineVariantId('');
    setLineQty('1');
    setLinePrice('');
  };

  const addLine = () => {
    const variantId = Number(lineVariantId);
    const cantidad = Number(lineQty);
    const precioUnitario = Number(linePrice.replace(',', '.'));

    if (!variantId) {
      showAlert('warning', 'Producto requerido', 'Selecciona un producto para la factura.');
      return;
    }
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      showAlert('warning', 'Cantidad inválida', 'La cantidad debe ser mayor que cero.');
      return;
    }
    if (!Number.isFinite(precioUnitario) || precioUnitario <= 0) {
      showAlert('warning', 'Precio inválido', 'El precio unitario debe ser mayor que cero.');
      return;
    }
    if (lines.some(line => line.variantId === variantId)) {
      showAlert(
        'info',
        'Producto ya agregado',
        'Ese producto ya está en la factura. Elimínalo para cambiar la cantidad.',
      );
      return;
    }
    setLines(previous => [...previous, { variantId, cantidad, precioUnitario }]);
    setLineVariantId('');
    setLineQty('1');
    setLinePrice('');
  };

  const loadOrder = () => {
    if (!selectedOrder) {
      showAlert('warning', 'Sin orden', 'Selecciona una orden de compra para cargar su detalle.');
      return;
    }
    const details = orderDetails.filter(detail => detail.id_orden === selectedOrder.id);
    if (details.length === 0) {
      showAlert('info', 'Orden sin detalle', 'La orden seleccionada no tiene líneas registradas.');
      return;
    }
    setProviderId(String(selectedOrder.id_proveedor));
    setEmission(selectedOrder.fecha);
    setLines(
      details.map(detail => ({
        variantId: detail.id_variante,
        cantidad: detail.cantidad,
        precioUnitario: Number(detail.precio_unitario),
      })),
    );
    showAlert(
      'success',
      'Orden cargada',
      `Se cargaron ${details.length} línea(s) de ${selectedOrder.numero}. Revisa cantidades y precios antes de grabar.`,
    );
  };

  const editInvoice = (invoice: FacturaCompra) => {
    setEditingId(invoice.id);
    setSerie(invoice.serie);
    setNumber(invoice.numero);
    setOrderId(invoice.id_orden_compra ? String(invoice.id_orden_compra) : '');
    setProviderId(String(invoice.id_proveedor));
    setEmission(invoice.fecha_emision);
    setDueDate(invoice.fecha_vencimiento ?? '');
    setPaymentStatus(invoice.estado);
    const details = invoiceDetails
      .filter(detail => detail.id_factura === invoice.id)
      .map(detail => ({
        variantId: detail.id_variante,
        cantidad: detail.cantidad,
        precioUnitario: Number(detail.precio_unitario),
      }));
    setLines(details);
    showAlert(
      'info',
      'Factura en edición',
      `${invoice.serie}-${invoice.numero} cargada. Modifica los datos y presiona Grabar.`,
    );
  };

  const saveInvoice = async () => {
    if (!serie.trim() || !number.trim()) {
      showAlert('warning', 'Datos incompletos', 'Completa la serie y el número de factura.');
      return;
    }
    if (!provider) {
      showAlert('warning', 'Proveedor requerido', 'Selecciona una orden de compra con proveedor.');
      return;
    }
    if (lines.length === 0) {
      showAlert('warning', 'Sin productos', 'Agrega al menos un producto a la factura.');
      return;
    }
    const emissionDate = parseDateInput(emission);
    if (!emissionDate) {
      showAlert('warning', 'Fecha inválida', 'La fecha de emisión debe usar el formato AAAA-MM-DD.');
      return;
    }
    const dueDateValue = dueDate.trim() ? parseDateInput(dueDate) : null;
    if (dueDate.trim() && !dueDateValue) {
      showAlert('warning', 'Fecha inválida', 'La fecha de vencimiento debe usar el formato AAAA-MM-DD.');
      return;
    }
    if (dueDateValue && dueDateValue < emissionDate) {
      showAlert('warning', 'Fechas inválidas', 'El vencimiento no puede ser anterior a la emisión.');
      return;
    }
    const duplicated = invoices.some(
      invoice =>
        invoice.id !== editingId &&
        invoice.id_proveedor === provider.id &&
        invoice.serie.toLowerCase() === serie.trim().toLowerCase() &&
        invoice.numero.toLowerCase() === number.trim().toLowerCase(),
    );
    if (duplicated) {
      showAlert(
        'warning',
        'Factura duplicada',
        'El número de factura ya está registrado para este proveedor.',
      );
      return;
    }

    const payload = {
      serie: serie.trim(),
      numero: number.trim(),
      orderId: selectedOrder?.id,
      providerId: provider.id,
      emission: formatIsoDate(emissionDate),
      dueDate: dueDateValue ? formatIsoDate(dueDateValue) : undefined,
      status: paymentStatus,
      lines,
    };

    setSaving(true);
    try {
      const result = editingId
        ? await updateInvoice({ invoiceId: editingId, ...payload })
        : await createInvoice(payload);
      if (!result.success) {
        showAlert('error', 'No se pudo guardar', result.error ?? 'Error al guardar la factura.');
        return;
      }
      showAlert(
        'success',
        editingId ? 'Factura actualizada' : 'Factura registrada',
        `${serie.trim()}-${number.trim()} guardada correctamente. Base S/ ${base.toFixed(
          2,
        )} · IGV S/ ${igv.toFixed(2)} · Total S/ ${total.toFixed(2)}.`,
      );
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const lineColumns: DataTableColumn<(typeof lineRows)[number]>[] = [
    {
      key: 'codigo',
      label: 'Código',
      flex: 1.1,
      render: row => <Text style={S.text}>{row.codigo}</Text>,
    },
    {
      key: 'producto',
      label: 'Producto',
      flex: 1.8,
      render: row => <Text style={S.textBold}>{row.producto}</Text>,
    },
    {
      key: 'talla',
      label: 'Talla',
      flex: 0.6,
      align: 'center',
      render: row => <Text style={S.text}>{row.talla}</Text>,
    },
    {
      key: 'cantidad',
      label: 'Cantidad',
      flex: 0.7,
      align: 'center',
      render: row => <Text style={S.text}>{row.cantidad}</Text>,
    },
    {
      key: 'precio',
      label: 'Precio unit.',
      flex: 0.9,
      align: 'right',
      render: row => <Text style={S.text}>S/ {row.precioUnitario.toFixed(2)}</Text>,
    },
    {
      key: 'subtotal',
      label: 'Subtotal',
      flex: 0.9,
      align: 'right',
      render: row => <Text style={S.textBold}>S/ {row.subtotal.toFixed(2)}</Text>,
    },
    {
      key: 'acciones',
      label: 'Acciones',
      flex: 0.7,
      align: 'center',
      render: row => (
        <AdminButton
          label="Quitar"
          size="sm"
          variant="danger"
          onPress={() =>
            setLines(previous => previous.filter(line => line.variantId !== row.variantId))
          }
        />
      ),
    },
  ];

  const invoiceColumns: DataTableColumn<FacturaCompra>[] = [
    {
      key: 'codigo',
      label: 'Código',
      flex: 0.8,
      render: row => <Text style={S.textMuted}>{row.id}</Text>,
    },
    {
      key: 'factura',
      label: 'Factura',
      flex: 1,
      render: row => <Text style={S.textBold}>{`${row.serie}-${row.numero}`}</Text>,
    },
    {
      key: 'proveedor',
      label: 'Proveedor',
      flex: 1.8,
      render: row => (
        <Text style={S.text}>
          {suppliers.find(item => item.id === row.id_proveedor)?.razon_social ?? '—'}
        </Text>
      ),
    },
    {
      key: 'orden',
      label: 'Orden',
      flex: 0.9,
      align: 'center',
      render: row => (
        <Text style={S.textMuted}>
          {orders.find(order => order.id === row.id_orden_compra)?.numero ?? '—'}
        </Text>
      ),
    },
    {
      key: 'emision',
      label: 'Emisión',
      flex: 1,
      render: row => <Text style={S.text}>{row.fecha_emision}</Text>,
    },
    {
      key: 'base',
      label: 'Base',
      flex: 0.9,
      align: 'right',
      render: row => <Text style={S.text}>S/ {row.base_imponible.toFixed(2)}</Text>,
    },
    {
      key: 'igv',
      label: 'IGV',
      flex: 0.8,
      align: 'right',
      render: row => <Text style={S.text}>S/ {row.igv.toFixed(2)}</Text>,
    },
    {
      key: 'monto',
      label: 'Total',
      flex: 0.9,
      align: 'right',
      render: row => <Text style={S.textBold}>S/ {row.monto.toFixed(2)}</Text>,
    },
    {
      key: 'estado',
      label: 'Estado',
      flex: 0.9,
      align: 'center',
      render: row => (
        <StatusBadge
          label={row.estado}
          tone={STATUS_TONES[row.estado] ?? 'muted'}
          align="center"
        />
      ),
    },
    {
      key: 'acciones',
      label: 'Acciones',
      flex: 1.2,
      align: 'center',
      render: row => (
        <View style={styles.actions}>
          <AdminButton
            label="Editar"
            size="sm"
            variant="secondary"
            onPress={() => editInvoice(row)}
          />
          {row.estado !== 'Pagada' ? (
            <AdminButton
              label="Pagar"
              size="sm"
              onPress={() =>
                showConfirm({
                  title: 'Pagar factura',
                  message: `Se marcará ${row.serie}-${row.numero} como pagada por S/ ${row.monto.toFixed(
                    2,
                  )}.`,
                  confirmText: 'Pagar',
                  onConfirm: async () => {
                    const result = await updateInvoiceStatus(row.id, 'Pagada');
                    if (!result.success) {
                      showAlert('error', 'No se pudo pagar', result.error ?? 'Error al guardar.');
                      return;
                    }
                    showAlert(
                      'success',
                      'Factura pagada',
                      `${row.serie}-${row.numero} quedó pagada.`,
                    );
                  },
                })
              }
            />
          ) : null}
        </View>
      ),
    },
  ];

  return (
    <AdminPage
      active="Compras"
      title="Facturas de Compra"
      subtitle="Registra facturas con detalle de productos, IGV y estado de pago."
      tabs={comprasTabs('facturas', { isAdmin })}
    >
      <View style={S.stack}>
        <AdminCard title={editingId ? 'Editar factura' : 'Nueva factura'}>
            <View style={S.row}>
              <TextField
                label="Código de factura"
                value={editingId ? String(editingId) : 'Automático'}
                editable={false}
                style={S.field}
              />
              <TextField
                label="Serie"
                value={serie}
                onChangeText={setSerie}
                style={S.field}
                maxLength={4}
              />
              <TextField
                label="Número de factura"
                value={number}
                onChangeText={setNumber}
                style={S.field}
                maxLength={8}
              />
              <SelectField
                label="Estado"
                value={paymentStatus}
                options={[
                  { label: 'Pendiente', value: 'Pendiente' },
                  { label: 'Pagada', value: 'Pagada' },
                  { label: 'Vencida', value: 'Vencida' },
                ]}
                onChange={setPaymentStatus}
                style={S.field}
              />
            </View>

            <View style={S.row}>
              <SelectField
                label="Orden de compra"
                value={orderId}
                options={orderOptions}
                onChange={value => {
                  setOrderId(value);
                  const order = orders.find(item => String(item.id) === String(value));
                  if (order) setProviderId(String(order.id_proveedor));
                }}
                placeholder="Selecciona una orden"
                style={S.fieldWide}
              />
              <TextField
                label="Proveedor"
                value={provider?.razon_social ?? 'Sin proveedor'}
                editable={false}
                style={S.fieldWide}
              />
              <AdminButton
                label="Buscar Orden de Compra"
                variant="secondary"
                icon="search-outline"
                onPress={loadOrder}
              />
            </View>

            <View style={S.row}>
              <TextField
                label="Fecha de emisión"
                value={emission}
                onChangeText={setEmission}
                placeholder="AAAA-MM-DD"
                style={S.field}
              />
              <TextField
                label="Fecha de vencimiento"
                value={dueDate}
                onChangeText={setDueDate}
                placeholder="AAAA-MM-DD"
                style={S.field}
              />
              <TextField
                label="Base imponible"
                value={`S/ ${base.toFixed(2)}`}
                editable={false}
                style={S.field}
              />
              <TextField
                label="IGV (18%)"
                value={`S/ ${igv.toFixed(2)}`}
                editable={false}
                style={S.field}
              />
              <TextField
                label="Importe total"
                value={`S/ ${total.toFixed(2)}`}
                editable={false}
                style={S.field}
              />
            </View>

            <View style={styles.divider} />
            <Text style={styles.sectionTitle}>Detalle de la factura</Text>
            <View style={S.row}>
              <SelectField
                label="Producto"
                value={lineVariantId}
                options={variantOptions}
                onChange={value => {
                  setLineVariantId(value);
                  const variant = variants.find(item => String(item.id) === String(value));
                  if (variant) setLinePrice(String(variant.precio_compra));
                }}
                placeholder="Selecciona producto"
                style={S.fieldWide}
              />
              <TextField
                label="Cantidad"
                value={lineQty}
                onChangeText={setLineQty}
                keyboardType="number-pad"
                style={S.fieldSmall}
              />
              <TextField
                label="Precio unitario"
                value={linePrice}
                onChangeText={setLinePrice}
                keyboardType="decimal-pad"
                prefix="S/"
                style={S.field}
              />
              <AdminButton
                label="Agregar Producto"
                variant="secondary"
                icon="add-outline"
                onPress={addLine}
              />
            </View>

            <View style={styles.lineTable}>
              <DataTable
                columns={lineColumns}
                rows={lineRows}
                keyExtractor={(row, index) => `${row.variantId}-${index}`}
                minWidth={760}
                emptyText="Aún no hay productos en la factura"
                emptyHint="Selecciona un producto, indica cantidad y precio, y presiona Agregar Producto."
              />
            </View>

            <View style={styles.totals}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Base imponible</Text>
                <Text style={styles.totalValue}>S/ {base.toFixed(2)}</Text>
              </View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>IGV 18%</Text>
                <Text style={styles.totalValue}>S/ {igv.toFixed(2)}</Text>
              </View>
              <View style={[styles.totalRow, styles.grandTotal]}>
                <Text style={styles.grandTotalLabel}>Importe total</Text>
                <Text style={styles.grandTotalValue}>S/ {total.toFixed(2)}</Text>
              </View>
            </View>

            <View style={S.actionsRow}>
              <AdminButton
                label="Nuevo"
                variant="secondary"
                icon="add-circle-outline"
                onPress={resetForm}
              />
              <AdminButton
                label={saving ? 'Guardando…' : editingId ? 'Grabar cambios' : 'Grabar'}
                icon="save-outline"
                disabled={saving}
                onPress={saveInvoice}
              />
              <AdminButton
                label="Editar"
                variant="secondary"
                icon="create-outline"
                disabled={!editingId}
                onPress={() => {
                  if (!editingId) {
                    showAlert('info', 'Sin selección', 'Usa Editar en una fila del listado.');
                  }
                }}
              />
              <AdminButton
                label="Listar"
                variant="secondary"
                icon="list-outline"
                onPress={async () => {
                  await refresh();
                  showAlert('success', 'Listado actualizado', 'Se recargaron las facturas registradas.');
                }}
              />
              <AdminButton
                label="Retornar"
                variant="secondary"
                icon="arrow-back-outline"
                onPress={() => router.replace('/(admin)/compras/pedidos' as any)}
              />
            </View>
        </AdminCard>

        <AdminCard title="Facturas registradas">
            <DataTable
              columns={invoiceColumns}
              rows={invoices}
              loading={isLoading}
              keyExtractor={row => String(row.id)}
              minWidth={1100}
              emptyText="Sin facturas registradas"
              emptyHint="Registra la primera factura desde el formulario."
            />
        </AdminCard>
      </View>

      <AlertModal
        visible={alert.visible}
        type={alert.type}
        title={alert.title}
        message={alert.message}
        showCancel={alert.showCancel}
        confirmText={alert.confirmText}
        onConfirm={confirmAlert}
        onClose={closeAlert}
      />
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: ADMIN.rowBorder,
    marginVertical: 14,
  },
  sectionTitle: {
    color: ADMIN.heading,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    marginBottom: 10,
  },
  lineTable: {
    marginTop: 8,
  },
  totals: {
    alignSelf: 'flex-end',
    width: 280,
    marginTop: 18,
    gap: 4,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  totalLabel: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
  },
  totalValue: {
    color: ADMIN.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  grandTotal: {
    borderTopWidth: 2,
    borderTopColor: ADMIN.border,
    marginTop: 6,
    paddingTop: 10,
  },
  grandTotalLabel: {
    color: ADMIN.heading,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
  grandTotalValue: {
    color: ADMIN.heading,
    fontSize: FontSize.xl,
    fontWeight: FontWeight.extrabold,
  },
});
