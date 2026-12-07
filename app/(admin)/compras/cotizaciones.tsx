import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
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
import { BorderRadius, FontSize, FontWeight } from '@/constants/theme';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useCatalogs } from '@/context/CatalogsContext';
import { useProducts } from '@/context/ProductsContext';
import { usePurchases } from '@/context/PurchasesContext';
import { useSuppliers } from '@/context/SuppliersContext';
import { useAuth } from '@/context/AuthContext';
import { CotizacionCompra } from '@/types';

const STATUS_TONES: Record<string, BadgeTone> = {
  Aceptada: 'success',
  Pendiente: 'warning',
  Rechazada: 'danger',
};

interface QuoteLine {
  id: string;
  variantId: number;
  producto: string;
  talla: string;
  cantidad: number;
  precio: number;
  subtotal: number;
}

const defaultValidUntil = () =>
  new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

export default function CotizacionesScreen() {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const { isDesktop } = useAdminLayout();
  const { alert, showAlert, showConfirm, closeAlert, confirmAlert } = useAdminAlert();
  const { suppliers } = useSuppliers();
  const { products, variants } = useProducts();
  const { tallas } = useCatalogs();
  const {
    quotes,
    quoteDetails,
    orders,
    isLoading,
    createQuote,
    updateQuote,
    deleteQuote,
    createOrderFromQuote,
    updateQuoteStatus,
    notifyProvider,
    refresh,
  } = usePurchases();

  const [provider, setProvider] = useState('');
  const [productId, setProductId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState('0.00');
  const [validUntil, setValidUntil] = useState(defaultValidUntil());
  const [lines, setLines] = useState<QuoteLine[]>([]);
  const [editingQuoteId, setEditingQuoteId] = useState<number | null>(null);
  const [editingQuoteDate, setEditingQuoteDate] = useState<string | undefined>();
  const [confirmDelete, setConfirmDelete] = useState<CotizacionCompra | null>(null);

  const providerOptions = suppliers
    .filter(item => item.estado)
    .map(item => ({
      label: item.razon_social,
      value: String(item.id),
    }));
  const productOptions = products.map(product => ({
    label: product.nombre,
    value: String(product.id),
  }));
  const selectedProduct = products.find(product => String(product.id) === productId);
  const productVariants = variants.filter(variant => variant.id_producto === selectedProduct?.id);
  const sizeOptions = productVariants.map(variant => ({
    label: tallas.find(talla => talla.id === variant.id_talla)?.numero_talla ?? '—',
    value: String(variant.id),
  }));

  const linesTotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.subtotal, 0),
    [lines],
  );

  const handleClear = () => {
    setEditingQuoteId(null);
    setEditingQuoteDate(undefined);
    setProvider('');
    setProductId('');
    setVariantId('');
    setQty('1');
    setUnitPrice('0.00');
    setValidUntil(defaultValidUntil());
    setLines([]);
  };

  const addLine = () => {
    const variant = variants.find(item => String(item.id) === variantId);
    const quantity = Number(qty);
    const price = Number(unitPrice.replace(',', '.'));

    if (
      !selectedProduct ||
      !variant ||
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      showAlert(
        'warning',
        'Datos incompletos',
        'Selecciona producto, talla y una cantidad/precio mayores a cero.',
      );
      return;
    }

    setLines(previous => [
      ...previous,
      {
        id: `ql-${Date.now()}`,
        variantId: variant.id,
        producto: selectedProduct.nombre,
        talla: tallas.find(talla => talla.id === variant.id_talla)?.numero_talla ?? '—',
        cantidad: quantity,
        precio: price,
        subtotal: quantity * price,
      },
    ]);
    setQty('1');
    setUnitPrice('0.00');
  };

  const handleSave = async () => {
    if (!provider) {
      showAlert('warning', 'Proveedor requerido', 'Selecciona un proveedor.');
      return;
    }
    if (lines.length === 0) {
      showAlert('warning', 'Sin productos', 'Agrega al menos un producto a la cotización.');
      return;
    }

    const payload = {
      providerId: Number(provider),
      validUntil,
      lines: lines.map(line => ({
        variantId: line.variantId,
        cantidad: line.cantidad,
        precioUnitario: line.precio,
      })),
    };

    const result = editingQuoteId
      ? await updateQuote({
          ...payload,
          quoteId: editingQuoteId,
          fecha: editingQuoteDate,
        })
      : await createQuote(payload);

    if (!result.success) {
      showAlert('error', 'No se pudo guardar', result.error ?? 'Error al guardar.');
      return;
    }

    showAlert(
      'success',
      editingQuoteId ? 'Cotización actualizada' : 'Cotización guardada',
      'La cotización quedó pendiente.',
    );
    handleClear();
  };

  const handleEdit = (quote: CotizacionCompra) => {
    if (quote.estado !== 'Pendiente') {
      showAlert('warning', 'No editable', 'Solo se puede editar una cotización pendiente.');
      return;
    }

    const details = quoteDetails.filter(detail => detail.id_cotizacion === quote.id);
    const mapped: QuoteLine[] = details.map(detail => {
      const variant = variants.find(item => item.id === detail.id_variante);
      const product = products.find(item => item.id === variant?.id_producto);
      return {
        id: `ql-${detail.id}`,
        variantId: detail.id_variante,
        producto: product?.nombre ?? 'Producto',
        talla: tallas.find(talla => talla.id === variant?.id_talla)?.numero_talla ?? '—',
        cantidad: detail.cantidad,
        precio: detail.precio_unitario,
        subtotal: detail.subtotal,
      };
    });

    setEditingQuoteId(quote.id);
    setEditingQuoteDate(quote.fecha);
    setProvider(String(quote.id_proveedor));
    setValidUntil(quote.valida_hasta ?? defaultValidUntil());
    setLines(mapped);
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    const quote = confirmDelete;
    setConfirmDelete(null);

    const result = await deleteQuote(quote.id);
    if (!result.success) {
      showAlert('error', 'No se pudo eliminar', result.error ?? 'Error al eliminar.');
      return;
    }
    if (editingQuoteId === quote.id) handleClear();
    showAlert('success', 'Cotización eliminada', `${quote.numero} fue eliminada.`);
  };

  const handleNotify = async (quote: CotizacionCompra) => {
    const supplier = suppliers.find(item => item.id === quote.id_proveedor);
    if (!supplier?.email) {
      showAlert(
        'warning',
        'Sin correo',
        'El proveedor no tiene correo registrado. Actualízalo antes de notificar.',
      );
      return;
    }

    const result = await notifyProvider(quote.id);
    if (!result.success) {
      showAlert('error', 'No se pudo notificar', result.error ?? 'Error al enviar.');
      return;
    }
    showAlert('success', 'Proveedor notificado', `Se envió ${quote.numero} a ${supplier.email}.`);
  };

  const columns: DataTableColumn<CotizacionCompra>[] = [
    {
      key: 'numero',
      label: 'Cotización',
      flex: 1,
      render: row => <Text style={S.textBold}>{row.numero}</Text>,
    },
    {
      key: 'proveedor',
      label: 'Proveedor',
      flex: 2.2,
      render: row => (
        <Text style={S.text}>
          {suppliers.find(item => item.id === row.id_proveedor)?.razon_social ?? '—'}
        </Text>
      ),
    },
    {
      key: 'total',
      label: 'Total',
      flex: 0.9,
      align: 'right',
      render: row => <Text style={S.textBold}>S/ {row.total.toFixed(2)}</Text>,
    },
    {
      key: 'valida',
      label: 'Válida hasta',
      flex: 0.9,
      align: 'center',
      render: row => <Text style={S.textMuted}>{row.valida_hasta ?? '—'}</Text>,
    },
    {
      key: 'estado',
      label: 'Estado',
      flex: 1,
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
      flex: 3,
      align: 'center',
      render: row => {
        const details = quoteDetails.filter(detail => detail.id_cotizacion === row.id);
        const hasOrder = orders.some(order => order.id_cotizacion === row.id);
        const providerName =
          suppliers.find(item => item.id === row.id_proveedor)?.razon_social ?? '—';
        const detailText = details
          .map(detail => {
            const variant = variants.find(item => item.id === detail.id_variante);
            const product = products.find(item => item.id === variant?.id_producto);
            const size = tallas.find(talla => talla.id === variant?.id_talla)?.numero_talla;
            return `• ${product?.nombre ?? 'Producto'} · T${size ?? '—'} · ${detail.cantidad} un. · S/ ${detail.precio_unitario.toFixed(2)}`;
          })
          .join('\n');

        return (
          <View style={styles.actions}>
            <AdminButton
              label="Ver"
              variant="secondary"
              size="sm"
              onPress={() =>
                showAlert(
                  'info',
                  `Cotización ${row.numero}`,
                  `${providerName}\nVálida hasta: ${row.valida_hasta ?? '—'}\nEstado: ${row.estado}\nTotal: S/ ${row.total.toFixed(2)}\n\n${detailText || 'Sin líneas registradas.'}`,
                )
              }
            />
            {row.estado === 'Pendiente' ? (
              <AdminButton
                label="Editar"
                variant="secondary"
                size="sm"
                onPress={() => handleEdit(row)}
              />
            ) : null}
            {row.estado === 'Pendiente' ? (
              <AdminButton
                label="Aceptar"
                variant="dark"
                size="sm"
                onPress={() =>
                  showConfirm({
                    title: 'Aceptar cotización',
                    message: `Se aceptará ${row.numero} por S/ ${row.total.toFixed(2)}.`,
                    confirmText: 'Aceptar',
                    onConfirm: async () => {
                      const result = await updateQuoteStatus(row.id, 'Aceptada');
                      if (!result.success) {
                        showAlert(
                          'error',
                          'No se pudo aceptar',
                          result.error ?? 'Error al guardar.',
                        );
                        return;
                      }
                      showAlert('success', 'Cotización aceptada', `${row.numero} fue aceptada.`);
                    },
                  })
                }
              />
            ) : null}
            {row.estado === 'Aceptada' && !hasOrder ? (
              <AdminButton
                label="Generar orden"
                variant="dark"
                size="sm"
                onPress={async () => {
                  const result = await createOrderFromQuote({ quoteId: row.id });
                  if (!result.success) {
                    showAlert('error', 'No se pudo generar', result.error ?? 'Error al guardar.');
                    return;
                  }
                  showAlert(
                    'success',
                    'Orden generada',
                    `Se generó una orden desde ${row.numero}.`,
                  );
                }}
              />
            ) : null}
            {hasOrder ? <Text style={S.textMuted}>Orden creada</Text> : null}
            {row.estado === 'Pendiente' ? (
              <AdminButton
                label="Rechazar"
                variant="danger"
                size="sm"
                onPress={() =>
                  showConfirm({
                    title: 'Rechazar cotización',
                    message: `Se rechazará ${row.numero}. Podrás eliminarla después.`,
                    confirmText: 'Rechazar',
                    onConfirm: async () => {
                      const result = await updateQuoteStatus(row.id, 'Rechazada');
                      if (!result.success) {
                        showAlert(
                          'error',
                          'No se pudo rechazar',
                          result.error ?? 'Error al guardar.',
                        );
                        return;
                      }
                      showAlert('success', 'Cotización rechazada', `${row.numero} fue rechazada.`);
                    },
                  })
                }
              />
            ) : null}
            {row.estado === 'Pendiente' || row.estado === 'Rechazada' ? (
              <AdminButton
                label="Eliminar"
                variant="danger"
                size="sm"
                onPress={() => setConfirmDelete(row)}
              />
            ) : null}
            <AdminButton
              label="Notificar"
              variant="secondary"
              size="sm"
              onPress={() => handleNotify(row)}
            />
          </View>
        );
      },
    },
  ];

  return (
    <AdminPage
      active="Compras"
      title="Cotizaciones de compra"
      subtitle="Registra cotizaciones con varias líneas, acéptalas y conviértelas en orden."
      tabs={comprasTabs('cotizaciones', { isAdmin })}
    >
      <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
        <View style={S.col40}>
          <AdminCard title={editingQuoteId ? 'Editar cotización' : 'Nueva cotización'}>
            <SelectField
              label="Proveedor"
              value={provider}
              options={providerOptions}
              onChange={setProvider}
              placeholder="Selecciona proveedor"
            />
            <TextField
              label="Fecha"
              value={editingQuoteDate ?? new Date().toISOString().slice(0, 10)}
              editable={false}
            />
            <SelectField
              label="Producto"
              value={productId}
              options={productOptions}
              onChange={value => {
                setProductId(value);
                setVariantId('');
              }}
              placeholder="Selecciona producto"
            />
            <SelectField
              label="Talla"
              value={variantId}
              options={sizeOptions}
              onChange={setVariantId}
              placeholder="Selecciona talla"
            />
            <View style={S.row}>
              <TextField
                label="Cantidad"
                value={qty}
                onChangeText={setQty}
                keyboardType="number-pad"
                style={S.field}
              />
              <TextField
                label="Precio unitario"
                value={unitPrice}
                onChangeText={setUnitPrice}
                keyboardType="decimal-pad"
                prefix="S/"
                style={S.field}
              />
            </View>
            <AdminButton
              label="+ Agregar línea"
              variant="secondary"
              fullWidth
              onPress={addLine}
            />

            {lines.length > 0 ? (
              <View style={styles.lines}>
                <Text style={styles.linesTitle}>Líneas ({lines.length})</Text>
                {lines.map(line => (
                  <View key={line.id} style={styles.lineRow}>
                    <Text style={S.text}>
                      {line.producto} · T{line.talla} · {line.cantidad} × S/{' '}
                      {line.precio.toFixed(2)}
                    </Text>
                    <Text style={S.textBold}>S/ {line.subtotal.toFixed(2)}</Text>
                    <TouchableOpacity
                      onPress={() =>
                        setLines(previous => previous.filter(item => item.id !== line.id))
                      }
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel={`Quitar ${line.producto}`}
                    >
                      <Text style={S.linkDanger}>Quitar</Text>
                    </TouchableOpacity>
                  </View>
                ))}
                <View style={S.summaryRow}>
                  <Text style={S.summaryLabel}>Total</Text>
                  <Text style={S.summaryValue}>S/ {linesTotal.toFixed(2)}</Text>
                </View>
              </View>
            ) : null}

            <TextField label="Válida hasta" value={validUntil} onChangeText={setValidUntil} />
            <View style={S.actionsRow}>
              <AdminButton
                label={editingQuoteId ? 'Guardar cambios' : 'Guardar cotización'}
                style={S.actionFlex}
                onPress={handleSave}
              />
              <AdminButton label="Nuevo" variant="secondary" onPress={handleClear} />
              <AdminButton label="Actualizar" variant="secondary" onPress={() => void refresh()} />
              <AdminButton
                label="Volver"
                variant="secondary"
                onPress={() => router.replace('/(admin)/compras/pedidos' as any)}
              />
            </View>
          </AdminCard>
        </View>

        <View style={S.col60}>
          <AdminCard title="Cotizaciones registradas">
            <DataTable
              columns={columns}
              rows={quotes}
              loading={isLoading}
              keyExtractor={row => row.numero}
              minWidth={1040}
            />
          </AdminCard>
        </View>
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

      <AlertModal
        visible={confirmDelete !== null}
        type="warning"
        title="Eliminar cotización"
        message={`Se eliminará ${confirmDelete?.numero ?? ''} y su detalle.`}
        showCancel
        confirmText="Eliminar"
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(null)}
      />
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  lines: {
    backgroundColor: ADMIN.graySoft,
    borderRadius: BorderRadius.sm,
    padding: 12,
    gap: 6,
  },
  linesTitle: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
});
