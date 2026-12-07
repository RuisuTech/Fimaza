import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import DataTable, { DataTableColumn } from '@/components/admin/DataTable';
import StatusBadge from '@/components/admin/StatusBadge';
import AlertModal from '@/components/AlertModal';
import { almacenTabs } from '@/constants/adminTabs';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useAuth } from '@/context/AuthContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useProducts } from '@/context/ProductsContext';
import { usePurchases } from '@/context/PurchasesContext';
import { useSuppliers } from '@/context/SuppliersContext';
import { useWarehouse } from '@/context/WarehouseContext';

interface EntryLine {
  id: string;
  variantId: number;
  producto: string;
  talla: string;
  esperado: number;
  recibido: number;
}

const today = () => new Date().toISOString().slice(0, 10);

export default function GuiaEntradaScreen() {
  const router = useRouter();
  const { isDesktop } = useAdminLayout();
  const { alert, showAlert, closeAlert } = useAdminAlert();
  const { user } = useAuth();
  const { orders, orderDetails } = usePurchases();
  const { createEntryGuide, nextGuideNumber, refresh } = useWarehouse();
  const { products, variants } = useProducts();
  const { tallas } = useCatalogs();
  const { suppliers } = useSuppliers();

  const [guide, setGuide] = useState('');
  const [date, setDate] = useState(today());
  const [orderQuery, setOrderQuery] = useState('');
  const [orderId, setOrderId] = useState('');
  const [entryVariantId, setEntryVariantId] = useState('');
  const [observations, setObservations] = useState('');
  const [lines, setLines] = useState<EntryLine[]>([]);

  const loadNextGuide = useCallback(async () => {
    const next = await nextGuideNumber('entrada');
    if (next) setGuide(next);
  }, [nextGuideNumber]);

  useEffect(() => {
    void loadNextGuide();
  }, [loadNextGuide]);

  const selectedOrder =
    orders.find(order => String(order.id) === orderId) ??
    orders.find(order => orderDetails.some(detail => detail.id_orden === order.id)) ??
    orders[0];
  const provider = suppliers.find(item => item.id === selectedOrder?.id_proveedor);
  const selectedOrderDetails = orderDetails.filter(
    detail => detail.id_orden === selectedOrder?.id,
  );

  const orderOptions = orders
    .filter(order => {
      const query = orderQuery.trim().toLowerCase();
      if (!query) return true;
      const name =
        suppliers.find(item => item.id === order.id_proveedor)?.razon_social ?? '';
      return (
        order.numero.toLowerCase().includes(query) ||
        name.toLowerCase().includes(query)
      );
    })
    .map(order => ({
      label: `${order.numero} · ${
        suppliers.find(item => item.id === order.id_proveedor)?.razon_social ?? 'Proveedor'
      }`,
      value: String(order.id),
    }));

  const entryOptions = selectedOrderDetails.map(detail => {
    const variant = variants.find(item => item.id === detail.id_variante);
    const product = products.find(item => item.id === variant?.id_producto);
    const size = tallas.find(talla => talla.id === variant?.id_talla)?.numero_talla ?? '—';
    return {
      label: `${product?.nombre ?? 'Producto'} · T${size} · esperado ${detail.cantidad}`,
      value: String(detail.id),
    };
  });

  const addEntryLine = () => {
    const detail = selectedOrderDetails.find(item => String(item.id) === entryVariantId);
    if (!detail) {
      showAlert('warning', 'Datos incompletos', 'Selecciona un producto de la orden.');
      return;
    }
    const id = `entry-${detail.id}`;
    if (lines.some(line => line.id === id)) {
      showAlert('info', 'Ya agregado', 'Ese producto ya está en la recepción.');
      return;
    }

    const variant = variants.find(item => item.id === detail.id_variante);
    const product = products.find(item => item.id === variant?.id_producto);
    setLines(previous => [
      ...previous,
      {
        id,
        variantId: detail.id_variante,
        producto: product?.nombre ?? 'Producto',
        talla: tallas.find(talla => talla.id === variant?.id_talla)?.numero_talla ?? '—',
        esperado: detail.cantidad,
        recibido: detail.cantidad,
      },
    ]);
    setEntryVariantId('');
  };

  const summary = useMemo(() => {
    const expected = lines.reduce((sum, line) => sum + line.esperado, 0);
    const received = lines.reduce((sum, line) => sum + line.recibido, 0);
    const incomplete = lines.filter(line => line.recibido < line.esperado).length;
    return { expected, received, incomplete };
  }, [lines]);

  const updateReceived = (id: string, value: string) => {
    const quantity = Number(value.replace(/\D/g, '')) || 0;
    setLines(previous =>
      previous.map(line => (line.id === id ? { ...line, recibido: quantity } : line)),
    );
  };

  const columns: DataTableColumn<EntryLine>[] = [
    {
      key: 'producto',
      label: 'Producto',
      flex: 2.2,
      render: line => <Text style={S.textBold}>{line.producto}</Text>,
    },
    {
      key: 'talla',
      label: 'Talla',
      flex: 0.7,
      align: 'center',
      render: line => <Text style={S.text}>{line.talla}</Text>,
    },
    {
      key: 'esperado',
      label: 'Esperado',
      flex: 0.8,
      align: 'center',
      render: line => <Text style={S.text}>{line.esperado}</Text>,
    },
    {
      key: 'recibido',
      label: 'Recibido',
      flex: 1,
      align: 'center',
      render: line => (
        <TextField
          value={String(line.recibido)}
          onChangeText={value => updateReceived(line.id, value)}
          keyboardType="number-pad"
          compact
          style={{ width: 64 }}
        />
      ),
    },
    {
      key: 'estado',
      label: 'Estado',
      flex: 1,
      align: 'center',
      render: line =>
        line.recibido >= line.esperado ? (
          <StatusBadge label="Completo" tone="success" align="center" />
        ) : (
          <StatusBadge label="Incompleto" tone="warning" align="center" />
        ),
    },
  ];

  return (
    <AdminPage
      active="Almacén"
      title="Guía de entrada"
      subtitle="Selecciona la orden, agrega productos y registra lo recibido."
      tabs={almacenTabs('guia-entrada')}
    >
      <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
        <View style={[S.col70, styles.stack]}>
          <AdminCard title="Cabecera">
            <View style={S.row}>
              <TextField label="N° de guía" value={guide} onChangeText={setGuide} style={S.field} />
              <TextField
                label="Fecha de recepción"
                value={date}
                onChangeText={setDate}
                style={S.field}
              />
              <TextField
                label="Buscar OC"
                value={orderQuery}
                onChangeText={setOrderQuery}
                placeholder="N° o proveedor"
                style={S.field}
              />
            </View>
            <SelectField
              label="Orden de compra"
              value={orderId || (selectedOrder ? String(selectedOrder.id) : '')}
              options={orderOptions}
              onChange={value => {
                setOrderId(value);
                setLines([]);
                setEntryVariantId('');
              }}
              placeholder="Selecciona orden"
            />
            <View style={S.row}>
              <TextField
                label="Proveedor"
                value={provider?.razon_social ?? 'Sin proveedor'}
                editable={false}
                style={S.field}
              />
              <TextField
                label="Fecha de emisión"
                value={selectedOrder?.fecha ?? '—'}
                editable={false}
                style={S.field}
              />
              <TextField
                label="Responsable"
                value={user?.name ?? '—'}
                editable={false}
                style={S.field}
              />
              <TextField
                label="Estado"
                value="Registrada"
                editable={false}
                style={S.field}
              />
            </View>
          </AdminCard>

          <AdminCard title="Mercadería recibida">
            <View style={S.row}>
              <SelectField
                label="Producto de la orden"
                value={entryVariantId}
                options={entryOptions}
                onChange={setEntryVariantId}
                placeholder="Selecciona producto"
                style={S.fieldWide}
              />
              <AdminButton
                label="+ Agregar producto"
                icon="add"
                onPress={addEntryLine}
                style={styles.addButton}
              />
            </View>
            <DataTable
              columns={columns}
              rows={lines}
              keyExtractor={line => line.id}
              minWidth={600}
              emptyText="Agrega productos de la orden seleccionada."
            />
          </AdminCard>
        </View>

        <View style={S.col30}>
          <AdminCard title="Confirmar recepción">
            <View style={S.summaryRow}>
              <Text style={S.summaryLabel}>Pares esperados</Text>
              <Text style={S.summaryValue}>{summary.expected}</Text>
            </View>
            <View style={S.summaryRow}>
              <Text style={S.summaryLabel}>Pares recibidos</Text>
              <Text style={S.summaryValue}>{summary.received}</Text>
            </View>
            <View style={S.summaryRow}>
              <Text style={S.summaryLabel}>Líneas incompletas</Text>
              <StatusBadge
                label={String(summary.incomplete)}
                tone={summary.incomplete > 0 ? 'warning' : 'success'}
              />
            </View>
            <View style={S.divider} />
            <TextField
              label="Observaciones"
              value={observations}
              onChangeText={setObservations}
              placeholder="Diferencias, faltantes o incidencias"
              multiline
            />
            <AdminButton
              label="Registrar entrada"
              icon="arrow-down-circle-outline"
              fullWidth
              onPress={async () => {
                if (!selectedOrder) {
                  showAlert('warning', 'Sin orden', 'No hay una orden de compra seleccionada.');
                  return;
                }
                if (date > today()) {
                  showAlert('error', 'Fecha inválida', 'La fecha no puede ser futura.');
                  return;
                }
                if (lines.length === 0) {
                  showAlert('warning', 'Sin mercadería', 'Agrega al menos un producto.');
                  return;
                }
                if (summary.received === 0) {
                  showAlert('warning', 'Sin recepción', 'Debes recibir al menos un producto.');
                  return;
                }
                const result = await createEntryGuide({
                  numero: guide,
                  fecha: date,
                  orderId: selectedOrder.id,
                  providerId: selectedOrder.id_proveedor,
                  observaciones: observations || undefined,
                  lines: lines.map(line => ({
                    variantId: line.variantId,
                    cantidadEsperada: line.esperado,
                    cantidadRecibida: line.recibido,
                  })),
                });
                if (!result.success) {
                  showAlert('error', 'No se pudo registrar', result.error ?? 'Error al guardar.');
                  return;
                }
                setLines([]);
                showAlert(
                  summary.incomplete > 0 ? 'warning' : 'success',
                  summary.incomplete > 0 ? 'Entrada con diferencias' : 'Entrada registrada',
                  `${result.numero ?? guide} · ${summary.received} de ${summary.expected} pares registrados.`,
                );
                void loadNextGuide();
              }}
            />
            <AdminButton
              label="Nuevo"
              variant="secondary"
              fullWidth
              onPress={() => {
                setLines([]);
                setOrderId('');
                setEntryVariantId('');
                setObservations('');
                void loadNextGuide();
              }}
            />
            <AdminButton label="Actualizar" variant="secondary" fullWidth onPress={() => void refresh()} />
            <AdminButton
              label="Volver"
              variant="secondary"
              fullWidth
              onPress={() => router.replace('/(admin)/almacen/inventario' as any)}
            />
          </AdminCard>
        </View>
      </View>

      <AlertModal
        visible={alert.visible}
        type={alert.type}
        title={alert.title}
        message={alert.message}
        onClose={closeAlert}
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
});
