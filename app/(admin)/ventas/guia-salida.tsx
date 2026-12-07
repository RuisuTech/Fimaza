import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import DataTable, { DataTableColumn } from '@/components/admin/DataTable';
import StatusBadge, { BadgeTone } from '@/components/admin/StatusBadge';
import AlertModal from '@/components/AlertModal';
import { ventasTabs } from '@/constants/adminTabs';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useAuth } from '@/context/AuthContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useClients } from '@/context/ClientsContext';
import { useProducts } from '@/context/ProductsContext';
import { useWarehouse } from '@/context/WarehouseContext';
import { clientDisplayName } from '@/lib/clients';
import { exportPdf, escapeHtml } from '@/lib/export';
import { GuiaSalida } from '@/types';

const STATUS_TONES: Record<string, BadgeTone> = {
  Emitida: 'info',
  Anulada: 'danger',
};

interface GuideLine {
  id: string;
  variantId: number;
  producto: string;
  codigo: string;
  talla: string;
  cantidad: number;
}

const today = () => new Date().toISOString().slice(0, 10);

export default function VentasGuiaSalidaScreen() {
  const router = useRouter();
  const { isDesktop } = useAdminLayout();
  const { alert, showAlert, closeAlert } = useAdminAlert();
  const { user } = useAuth();
  const { clients } = useClients();
  const { products, variants, inventory } = useProducts();
  const { tallas } = useCatalogs();
  const {
    exitGuides,
    exitDetails,
    createSalesExitGuide,
    updateExitGuide,
    nextGuideNumber,
    cancelExitGuide,
    isLoading,
    refresh,
  } = useWarehouse();

  const [guideNumber, setGuideNumber] = useState('');
  const [date, setDate] = useState(today());
  const [motivo, setMotivo] = useState('Venta');
  const [reference, setReference] = useState('');
  const [clientId, setClientId] = useState('');
  const [destinatario, setDestinatario] = useState('');
  const [productId, setProductId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [qty, setQty] = useState('1');
  const [lines, setLines] = useState<GuideLine[]>([]);
  const [editingGuideId, setEditingGuideId] = useState<number | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<GuiaSalida | null>(null);

  const loadNextGuide = useCallback(async () => {
    const next = await nextGuideNumber('ventas');
    if (next) setGuideNumber(next);
  }, [nextGuideNumber]);

  useEffect(() => {
    void loadNextGuide();
  }, [loadNextGuide]);

  const selectedProduct = products.find(product => String(product.id) === productId);
  const productVariants = variants.filter(variant => variant.id_producto === selectedProduct?.id);
  const selectedVariant = variants.find(variant => String(variant.id) === variantId);
  const selectedInventory = inventory.find(item => item.id_variante === selectedVariant?.id);

  const clientOptions = clients
    .filter(client => client.estado)
    .map(client => ({
      label: clientDisplayName(client),
      value: String(client.id),
    }));

  const productOptions = products.map(product => ({
    label: product.nombre,
    value: String(product.id),
  }));
  const sizeOptions = productVariants.map(variant => ({
    label: tallas.find(talla => talla.id === variant.id_talla)?.numero_talla ?? '—',
    value: String(variant.id),
  }));

  const totalPairs = useMemo(
    () => lines.reduce((sum, line) => sum + line.cantidad, 0),
    [lines],
  );

  const addLine = () => {
    const quantity = Number(qty);
    if (!selectedProduct || !selectedVariant || !Number.isInteger(quantity) || quantity <= 0) {
      showAlert('warning', 'Datos incompletos', 'Selecciona producto, talla y cantidad.');
      return;
    }

    const existing = lines.find(line => line.variantId === selectedVariant.id);
    const available = selectedInventory?.stock_actual ?? 0;
    const maxAdd = editingGuideId ? available : available - (existing?.cantidad ?? 0);
    if (!selectedInventory || quantity > maxAdd) {
      showAlert(
        'warning',
        'Stock insuficiente',
        `Disponible para agregar: ${Math.max(maxAdd, 0)}.`,
      );
      return;
    }

    Haptics.selectionAsync();
    setLines(previous => [
      ...previous,
      {
        id: `gsl-${Date.now()}`,
        variantId: selectedVariant.id,
        producto: selectedProduct.nombre,
        codigo: selectedVariant.codigo_barras ?? '—',
        talla: tallas.find(talla => talla.id === selectedVariant.id_talla)?.numero_talla ?? '—',
        cantidad: quantity,
      },
    ]);
    setQty('1');
  };

  const handleClear = () => {
    setEditingGuideId(null);
    setGuideNumber('');
    setDate(today());
    setMotivo('Venta');
    setReference('');
    setClientId('');
    setDestinatario('');
    setProductId('');
    setVariantId('');
    setQty('1');
    setLines([]);
    void loadNextGuide();
  };

  const handleSave = async () => {
    if (date > today()) {
      showAlert('error', 'Fecha inválida', 'La fecha no puede ser futura.');
      return;
    }
    if (!reference.trim()) {
      showAlert('warning', 'Referencia requerida', 'Ingresa el N° de pedido o documento.');
      return;
    }
    if (!destinatario.trim()) {
      showAlert('warning', 'Destinatario requerido', 'Ingresa el cliente o destinatario.');
      return;
    }

    if (editingGuideId) {
      if (lines.length === 0) {
        showAlert('warning', 'Guía vacía', 'Agrega al menos un producto.');
        return;
      }

      const result = await updateExitGuide(editingGuideId, {
        fecha: date,
        motivo,
        referencia: reference.trim(),
        destinatario: destinatario.trim(),
        lines: lines.map(line => ({
          variantId: line.variantId,
          cantidad: line.cantidad,
        })),
      });
      if (!result.success) {
        showAlert('error', 'No se pudo actualizar', result.error ?? 'Error al guardar.');
        return;
      }
      const number = result.numero ?? guideNumber;
      handleClear();
      showAlert('success', 'Guía actualizada', `${number} · ${totalPairs} pares.`);
      return;
    }

    if (lines.length === 0) {
      showAlert('warning', 'Guía vacía', 'Agrega al menos un producto.');
      return;
    }

    const result = await createSalesExitGuide({
      numero: guideNumber,
      fecha: date,
      motivo,
      referencia: reference.trim(),
      destinatario: destinatario.trim(),
      lines: lines.map(line => ({
        variantId: line.variantId,
        cantidad: line.cantidad,
      })),
    });

    if (!result.success) {
      showAlert('error', 'No se pudo emitir', result.error ?? 'Error al guardar.');
      return;
    }

    showAlert(
      'success',
      'Guía emitida',
      `${result.numero ?? guideNumber} · ${totalPairs} pares.`,
    );
    handleClear();
  };

  const handleEdit = (guide: GuiaSalida) => {
    if (guide.estado !== 'Emitida') {
      showAlert('warning', 'No editable', 'Solo se puede editar una guía emitida.');
      return;
    }
    setEditingGuideId(guide.id);
    setGuideNumber(guide.numero);
    setDate(guide.fecha);
    setMotivo(guide.motivo);
    setReference(guide.referencia ?? '');
    setDestinatario(guide.destinatario ?? '');

    const detailLines = exitDetails
      .filter(detail => detail.id_guia === guide.id)
      .map(detail => {
        const variant = variants.find(item => item.id === detail.id_variante);
        const product = products.find(item => item.id === variant?.id_producto);
        return {
          id: `edit-${detail.id}`,
          variantId: detail.id_variante,
          producto: product?.nombre ?? 'Producto',
          codigo: variant?.codigo_barras ?? '—',
          talla:
            tallas.find(talla => talla.id === variant?.id_talla)?.numero_talla ?? '—',
          cantidad: detail.cantidad,
        };
      });
    setLines(detailLines);
  };

  const handlePrint = async (guide: GuiaSalida) => {
    const details = exitDetails
      .filter(detail => detail.id_guia === guide.id)
      .map(detail => {
        const variant = variants.find(item => item.id === detail.id_variante);
        const product = products.find(item => item.id === variant?.id_producto);
        return {
          producto: product?.nombre ?? 'Producto',
          codigo: variant?.codigo_barras ?? '—',
          talla: tallas.find(talla => talla.id === variant?.id_talla)?.numero_talla ?? '—',
          cantidad: detail.cantidad,
        };
      });

    const rows = details
      .map(
        detail => `<tr>
          <td>${escapeHtml(detail.codigo)}</td>
          <td>${escapeHtml(detail.producto)}</td>
          <td style="text-align:center">${escapeHtml(detail.talla)}</td>
          <td style="text-align:center">${detail.cantidad}</td>
        </tr>`,
      )
      .join('');

    const html = `<!DOCTYPE html>
      <html>
        <head><meta charset="utf-8" /></head>
        <body style="font-family: Helvetica, Arial, sans-serif; color:#0B2545; padding:32px;">
          <div style="border-bottom:2px solid #255bb3;padding-bottom:12px;margin-bottom:20px;">
            <h1 style="margin:0;font-size:24px;">FIMAZA</h1>
            <div style="color:#64748b;font-size:12px;">Guía de salida</div>
          </div>
          <p>
            <strong>${escapeHtml(guide.numero)}</strong><br />
            Fecha: ${escapeHtml(guide.fecha)}<br />
            Motivo: ${escapeHtml(guide.motivo)}<br />
            Referencia: ${escapeHtml(guide.referencia ?? '—')}<br />
            Destinatario: ${escapeHtml(guide.destinatario ?? '—')}<br />
            Estado: ${escapeHtml(guide.estado)}
          </p>
          <table style="width:100%;border-collapse:collapse;margin-top:12px;">
            <thead>
              <tr>
                <th style="text-align:left;padding:8px;border-bottom:1px solid #D5DCE6;">Código</th>
                <th style="text-align:left;padding:8px;border-bottom:1px solid #D5DCE6;">Producto</th>
                <th style="text-align:center;padding:8px;border-bottom:1px solid #D5DCE6;">Talla</th>
                <th style="text-align:center;padding:8px;border-bottom:1px solid #D5DCE6;">Cantidad</th>
              </tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="4">Sin líneas.</td></tr>'}</tbody>
          </table>
        </body>
      </html>`;

    try {
      await exportPdf(html);
      showAlert('success', 'PDF generado', 'La guía se abrió para imprimir o guardar.');
    } catch (error) {
      showAlert(
        'error',
        'No se pudo generar el PDF',
        error instanceof Error ? error.message : 'Error al generar el PDF.',
      );
    }
  };

  const handleCancelGuide = async () => {
    if (!confirmCancel) return;
    const guide = confirmCancel;
    setConfirmCancel(null);

    const result = await cancelExitGuide(guide.id);
    if (!result.success) {
      showAlert('error', 'No se pudo anular', result.error ?? 'Error al anular.');
      return;
    }
    showAlert('success', 'Guía anulada', `${guide.numero} fue anulada y el stock se restauró.`);
  };

  const columns: DataTableColumn<GuideLine>[] = [
    {
      key: 'codigo',
      label: 'Código',
      flex: 1,
      render: line => <Text style={S.text}>{line.codigo}</Text>,
    },
    {
      key: 'producto',
      label: 'Descripción',
      flex: 2,
      render: line => <Text style={S.textBold}>{line.producto}</Text>,
    },
    {
      key: 'talla',
      label: 'Talla',
      flex: 0.6,
      align: 'center',
      render: line => <Text style={S.text}>{line.talla}</Text>,
    },
    {
      key: 'cantidad',
      label: 'Cantidad',
      flex: 0.7,
      align: 'center',
      render: line => <Text style={S.text}>{line.cantidad}</Text>,
    },
    {
      key: 'action',
      label: 'Acción',
      flex: 0.7,
      align: 'center',
      render: line => (
        <TouchableOpacity
          onPress={() => setLines(previous => previous.filter(item => item.id !== line.id))}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Eliminar ${line.producto}`}
          hitSlop={6}
        >
          <Text style={S.linkDanger}>Eliminar</Text>
        </TouchableOpacity>
      ),
    },
  ];

  const historyColumns: DataTableColumn<GuiaSalida>[] = [
    {
      key: 'numero',
      label: 'Guía',
      flex: 1,
      render: row => <Text style={S.textBold}>{row.numero}</Text>,
    },
    {
      key: 'fecha',
      label: 'Fecha',
      flex: 0.9,
      render: row => <Text style={S.textMuted}>{row.fecha}</Text>,
    },
    {
      key: 'motivo',
      label: 'Motivo',
      flex: 1,
      render: row => <Text style={S.text}>{row.motivo}</Text>,
    },
    {
      key: 'referencia',
      label: 'Referencia',
      flex: 1.3,
      render: row => <Text style={S.text}>{row.referencia ?? '—'}</Text>,
    },
    {
      key: 'destinatario',
      label: 'Destinatario',
      flex: 1.5,
      render: row => <Text style={S.text}>{row.destinatario ?? '—'}</Text>,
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
      flex: 2.2,
      align: 'center',
      render: row => (
        <View style={styles.actions}>
          <AdminButton
            label="Imprimir"
            variant="secondary"
            size="sm"
            onPress={() => handlePrint(row)}
          />
          {row.estado === 'Emitida' ? (
            <AdminButton
              label="Editar"
              variant="secondary"
              size="sm"
              onPress={() => handleEdit(row)}
            />
          ) : null}
          {row.estado === 'Emitida' ? (
            <AdminButton
              label="Anular"
              variant="danger"
              size="sm"
              onPress={() => setConfirmCancel(row)}
            />
          ) : null}
        </View>
      ),
    },
  ];

  return (
    <AdminPage
      active="Ventas"
      title="Guías de salida"
      subtitle="Registra la salida de productos con su documento de referencia."
      tabs={ventasTabs('guia-salida')}
    >
      <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
        <View style={[S.col70, styles.stack]}>
          <AdminCard title={editingGuideId ? 'Editar guía de salida' : 'Nueva guía de salida'}>
            <View style={S.row}>
              <TextField
                label="N° de guía"
                value={guideNumber}
                onChangeText={setGuideNumber}
                editable={!editingGuideId}
                style={S.field}
              />
              <TextField
                label="Fecha de emisión"
                value={date}
                onChangeText={setDate}
                style={S.field}
              />
              <SelectField
                label="Motivo"
                value={motivo}
                options={[
                  { label: 'Venta', value: 'Venta' },
                  { label: 'Traslado', value: 'Traslado' },
                  { label: 'Devolución', value: 'Devolución' },
                ]}
                onChange={setMotivo}
                style={S.field}
              />
            </View>
            <TextField
              label="N° de pedido / documento de referencia"
              value={reference}
              onChangeText={setReference}
              placeholder="B001-00000001, PC-0001 u OC-0001"
            />
            <View style={S.row}>
              <SelectField
                label="Cliente"
                value={clientId}
                options={clientOptions}
                onChange={value => {
                  setClientId(value);
                  const client = clients.find(item => String(item.id) === value);
                  if (client) setDestinatario(clientDisplayName(client));
                }}
                placeholder="Selecciona cliente"
                style={S.fieldWide}
              />
              <TextField
                label="Destinatario"
                value={destinatario}
                onChangeText={setDestinatario}
                placeholder="Cliente o destinatario"
                style={S.field}
              />
              <TextField
                label="Responsable"
                value={user?.name ?? '—'}
                editable={false}
                style={S.field}
              />
            </View>
          </AdminCard>

          <AdminCard title={editingGuideId ? 'Editar productos' : 'Productos que salen'}>
            <View style={S.row}>
              <SelectField
                label="Producto"
                value={productId}
                options={productOptions}
                onChange={value => {
                  setProductId(value);
                  setVariantId('');
                }}
                placeholder="Producto"
                style={S.fieldWide}
              />
              <SelectField
                label="Talla"
                value={variantId}
                options={sizeOptions}
                onChange={setVariantId}
                placeholder="Talla"
                style={S.fieldSmall}
              />
              <TextField
                label="Cantidad"
                value={qty}
                onChangeText={setQty}
                keyboardType="number-pad"
                style={S.fieldSmall}
              />
              <AdminButton
                label="+ Agregar producto"
                icon="add"
                onPress={addLine}
                style={styles.addButton}
              />
            </View>
            <Text style={S.helpText}>
              {selectedVariant
                ? `Stock disponible: ${selectedInventory?.stock_actual ?? 0}.`
                : 'Selecciona un producto y talla para ver el stock.'}
              {editingGuideId
                ? ' Al guardar, las cantidades ajustan el inventario automáticamente.'
                : ''}
            </Text>
            <DataTable
              columns={columns}
              rows={lines}
              keyExtractor={line => line.id}
              minWidth={640}
              emptyText="Aún no hay productos en la guía."
            />
          </AdminCard>
        </View>

        <View style={S.col30}>
          <AdminCard title="Resumen">
            <View style={S.summaryRow}>
              <Text style={S.summaryLabel}>Líneas</Text>
              <Text style={S.summaryValue}>{lines.length}</Text>
            </View>
            <View style={S.summaryRow}>
              <Text style={S.summaryLabel}>Pares</Text>
              <Text style={S.summaryValue}>{totalPairs}</Text>
            </View>
            <View style={S.divider} />
            <AdminButton
              label={editingGuideId ? 'Guardar cambios' : 'Guardar guía de salida'}
              fullWidth
              onPress={handleSave}
            />
            <AdminButton
              label="Nuevo"
              variant="secondary"
              fullWidth
              onPress={handleClear}
            />
            <AdminButton label="Actualizar" variant="secondary" fullWidth onPress={() => void refresh()} />
            <AdminButton
              label="Volver"
              variant="secondary"
              fullWidth
              onPress={() => router.replace('/(admin)/ventas/carrito' as any)}
            />
          </AdminCard>
        </View>
      </View>

      <AdminCard title="Guías registradas">
        <DataTable
          columns={historyColumns}
          rows={exitGuides}
          loading={isLoading}
          keyExtractor={row => row.numero}
          minWidth={1000}
        />
      </AdminCard>

      <AlertModal
        visible={alert.visible}
        type={alert.type}
        title={alert.title}
        message={alert.message}
        onClose={closeAlert}
      />

      <AlertModal
        visible={confirmCancel !== null}
        type="warning"
        title="Anular guía"
        message={`Se anulará ${confirmCancel?.numero ?? ''} y se restaurará el stock.`}
        showCancel
        confirmText="Anular"
        onConfirm={handleCancelGuide}
        onClose={() => setConfirmCancel(null)}
      />
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 20,
  },
  addButton: {
    minWidth: 160,
    height: 44,
  },
  actions: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
});
