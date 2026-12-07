import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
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
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight } from '@/constants/theme';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useAuth } from '@/context/AuthContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useProducts } from '@/context/ProductsContext';
import { useWarehouse } from '@/context/WarehouseContext';
import {
  formatDateInput,
  parseDateInput,
  validateRange,
} from '@/lib/dates';
import { buildReportHtml, exportExcel, exportPdf } from '@/lib/export';

interface InventoryRow {
  idVariante: number;
  codigo: string;
  producto: string;
  modelo: string;
  marca: string;
  talla: string;
  inicial: number;
  entradas: number;
  salidas: number;
  final: number;
  minimo: number;
  maximo: number;
  estado: string;
}

const FREQUENCIES = ['Diario', 'Semanal', 'Quincenal', 'Mensual', 'Anual'];

const rangeForFrequency = (frequency: string): [string, string] => {
  const today = new Date();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const start = new Date(end);

  if (frequency === 'Diario') {
    return [formatDateInput(end), formatDateInput(end)];
  }
  if (frequency === 'Semanal') {
    start.setDate(end.getDate() - 6);
  } else if (frequency === 'Quincenal') {
    start.setDate(end.getDate() - 14);
  } else if (frequency === 'Anual') {
    start.setMonth(0, 1);
  } else {
    start.setDate(1);
  }

  return [formatDateInput(start), formatDateInput(end)];
};

export default function InventarioScreen() {
  const { alert, showAlert, closeAlert } = useAdminAlert();
  const { user } = useAuth();
  const { inventory, variants, products, isLoading, setVariantInventory } = useProducts();
  const { tallas, marcas } = useCatalogs();
  const { movements, refresh: refreshWarehouse } = useWarehouse();

  const [frequency, setFrequency] = useState('Mensual');
  const [from, setFrom] = useState(rangeForFrequency('Mensual')[0]);
  const [to, setTo] = useState(rangeForFrequency('Mensual')[1]);
  const [productId, setProductId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [sizeId, setSizeId] = useState('');
  const [stockStatus, setStockStatus] = useState('Todos');
  const [model, setModel] = useState('');

  const [adjustVariantId, setAdjustVariantId] = useState('');
  const [adjustStock, setAdjustStock] = useState('0');
  const [adjustMin, setAdjustMin] = useState('0');
  const [adjustMax, setAdjustMax] = useState('0');
  const [adjustReason, setAdjustReason] = useState('');
  const [savingAdjustment, setSavingAdjustment] = useState(false);

  const productOptions = useMemo(
    () => [
      { label: 'Todos los productos', value: '' },
      ...products.map(item => ({ label: item.nombre, value: String(item.id) })),
    ],
    [products],
  );
  const brandOptions = useMemo(
    () => [
      { label: 'Todas las marcas', value: '' },
      ...marcas.map(item => ({ label: item.nombre_marca, value: String(item.id) })),
    ],
    [marcas],
  );
  const sizeOptions = useMemo(
    () => [
      { label: 'Todas las tallas', value: '' },
      ...tallas.map(item => ({ label: item.numero_talla, value: String(item.id) })),
    ],
    [tallas],
  );

  const variantOptions = useMemo(
    () =>
      variants
        .map(variant => {
          const product = products.find(item => item.id === variant.id_producto);
          if (!product) return null;
          const size = tallas.find(item => item.id === variant.id_talla)?.numero_talla ?? '—';
          return {
            label: `${variant.codigo_barras ?? `VAR-${variant.id}`} · ${product.nombre} · Talla ${size}`,
            value: String(variant.id),
          };
        })
        .filter((item): item is { label: string; value: string } => item !== null),
    [variants, products, tallas],
  );

  const variantIndex = useMemo(() => {
    const map = new Map<
      number,
      {
        producto: string;
        productId: number;
        marca: string;
        marcaId: number;
        talla: string;
        tallaId: number;
        codigo: string;
      }
    >();
    for (const variant of variants) {
      const product = products.find(item => item.id === variant.id_producto);
      if (!product) continue;
      map.set(variant.id, {
        producto: product.nombre,
        productId: product.id,
        marca: marcas.find(item => item.id === product.id_marca)?.nombre_marca ?? '—',
        marcaId: product.id_marca,
        talla: tallas.find(item => item.id === variant.id_talla)?.numero_talla ?? '—',
        tallaId: variant.id_talla,
        codigo: variant.codigo_barras ?? `VAR-${variant.id}`,
      });
    }
    return map;
  }, [variants, products, marcas, tallas]);

  const range = validateRange(from, to, { allowFuture: false });
  const start = range.valid ? (parseDateInput(from) ?? null) : null;
  const end = range.valid ? parseDateInput(to, true) : null;

  const rows = useMemo<InventoryRow[]>(() => {
    return inventory.flatMap(item => {
      const info = variantIndex.get(item.id_variante);
      if (!info) return [];
      if (productId && String(info.productId) !== productId) return [];
      if (brandId && String(info.marcaId) !== brandId) return [];
      if (sizeId && String(info.tallaId) !== sizeId) return [];
      if (model && !info.producto.toLowerCase().includes(model.trim().toLowerCase())) return [];

      const filtered = movements.filter(movement => {
        if (movement.id_variante !== item.id_variante) return false;
        if (!start || !end) return true;
        const date = new Date(movement.fecha);
        if (date < start || date > end) return false;
        return true;
      });
      const entradas = filtered
        .filter(movement => movement.tipo === 'entrada')
        .reduce((sum, movement) => sum + movement.cantidad, 0);
      const salidas = filtered
        .filter(movement => movement.tipo === 'salida')
        .reduce((sum, movement) => sum + movement.cantidad, 0);
      const inicial = item.stock_actual - entradas + salidas;
      const estado =
        item.stock_actual <= item.stock_minimo
          ? item.stock_actual === 0
            ? 'Sin stock'
            : 'Stock bajo'
          : 'Normal';

      if (stockStatus !== 'Todos' && estado !== stockStatus) return [];

      return [
        {
          idVariante: item.id_variante,
          codigo: info.codigo,
          producto: info.producto,
          modelo: info.marca ? `${info.marca} · ${info.producto}` : info.producto,
          marca: info.marca,
          talla: info.talla,
          inicial,
          entradas,
          salidas,
          final: item.stock_actual,
          minimo: item.stock_minimo,
          maximo: item.stock_maximo,
          estado,
        },
      ];
    });
  }, [
    inventory,
    variantIndex,
    movements,
    start,
    end,
    productId,
    brandId,
    sizeId,
    stockStatus,
    model,
  ]);

  const lowStockCount = rows.filter(
    row => row.estado === 'Stock bajo' || row.estado === 'Sin stock',
  ).length;
  const totalPairs = rows.reduce((sum, row) => sum + row.final, 0);

  useEffect(() => {
    if (!adjustVariantId) return;
    const item = inventory.find(
      inventoryItem => inventoryItem.id_variante === Number(adjustVariantId),
    );
    if (item) {
      setAdjustStock(String(item.stock_actual));
      setAdjustMin(String(item.stock_minimo));
      setAdjustMax(String(item.stock_maximo));
    } else {
      setAdjustStock('0');
      setAdjustMin('0');
      setAdjustMax('0');
    }
  }, [adjustVariantId, inventory]);

  const columns: DataTableColumn<InventoryRow>[] = [
    {
      key: 'codigo',
      label: 'Código',
      flex: 1,
      render: row => <Text style={S.text}>{row.codigo}</Text>,
    },
    {
      key: 'producto',
      label: 'Producto',
      flex: 1.8,
      render: row => <Text style={S.textBold}>{row.producto}</Text>,
    },
    {
      key: 'marca',
      label: 'Marca',
      flex: 1,
      render: row => <Text style={S.text}>{row.marca}</Text>,
    },
    {
      key: 'talla',
      label: 'Talla',
      flex: 0.6,
      align: 'center',
      render: row => <Text style={S.text}>{row.talla}</Text>,
    },
    {
      key: 'inicial',
      label: 'Stock inicial',
      flex: 0.9,
      align: 'center',
      render: row => <Text style={S.text}>{row.inicial}</Text>,
    },
    {
      key: 'entradas',
      label: 'Entradas',
      flex: 0.8,
      align: 'center',
      render: row => <Text style={[S.text, styles.entry]}>{row.entradas}</Text>,
    },
    {
      key: 'salidas',
      label: 'Salidas',
      flex: 0.8,
      align: 'center',
      render: row => <Text style={[S.text, styles.exit]}>{row.salidas}</Text>,
    },
    {
      key: 'final',
      label: 'Stock final',
      flex: 0.9,
      align: 'center',
      render: row => <Text style={S.textBold}>{row.final}</Text>,
    },
    {
      key: 'minimo',
      label: 'Mínimo',
      flex: 0.7,
      align: 'center',
      render: row => <Text style={S.text}>{row.minimo}</Text>,
    },
    {
      key: 'estado',
      label: 'Estado',
      flex: 1,
      align: 'center',
      render: row => (
        <StatusBadge
          label={row.estado}
          tone={
            row.estado === 'Sin stock'
              ? 'danger'
              : row.estado === 'Stock bajo'
                ? 'warning'
                : 'success'
          }
          align="center"
        />
      ),
    },
  ];

  const exportHeaders = [
    'Código',
    'Producto',
    'Marca',
    'Talla',
    'Stock inicial',
    'Entradas',
    'Salidas',
    'Stock final',
    'Mínimo',
    'Máximo',
    'Estado',
  ];
  const exportRows = () =>
    rows.map(row => [
      row.codigo,
      row.producto,
      row.marca,
      row.talla,
      row.inicial,
      row.entradas,
      row.salidas,
      row.final,
      row.minimo,
      row.maximo,
      row.estado,
    ]);

  const clearFilters = () => {
    setFrequency('Mensual');
    const [startDate, endDate] = rangeForFrequency('Mensual');
    setFrom(startDate);
    setTo(endDate);
    setProductId('');
    setBrandId('');
    setSizeId('');
    setStockStatus('Todos');
    setModel('');
  };

  const saveAdjustment = async () => {
    const variantId = Number(adjustVariantId);
    const stock = Number(adjustStock);
    const minimo = Number(adjustMin);
    const maximo = Number(adjustMax);

    if (!variantId) {
      showAlert('warning', 'Producto requerido', 'Selecciona la variante que deseas ajustar.');
      return;
    }
    if (!Number.isFinite(stock) || !Number.isFinite(minimo) || !Number.isFinite(maximo)) {
      showAlert('warning', 'Valores inválidos', 'Ingresa números válidos para el stock.');
      return;
    }
    if (stock < 0 || minimo < 0 || maximo < 0) {
      showAlert('warning', 'Valores inválidos', 'El stock no puede ser negativo.');
      return;
    }
    if (maximo > 0 && stock > maximo) {
      showAlert('warning', 'Stock inválido', 'El stock actual no puede superar el stock máximo.');
      return;
    }
    if (!adjustReason.trim()) {
      showAlert('warning', 'Motivo requerido', 'Indica el motivo del ajuste para dejar trazabilidad.');
      return;
    }

    setSavingAdjustment(true);
    try {
      await setVariantInventory(variantId, stock, minimo, maximo, adjustReason.trim());
      await refreshWarehouse();
      setAdjustReason('');
      showAlert(
        'success',
        'Ajuste registrado',
        `Stock actualizado a ${stock} unidades. Responsable: ${user?.name ?? 'usuario actual'}.`,
      );
    } catch (error) {
      showAlert(
        'error',
        'No se pudo ajustar',
        error instanceof Error ? error.message : 'Error al registrar el ajuste.',
      );
    } finally {
      setSavingAdjustment(false);
    }
  };

  return (
    <AdminPage
      active="Almacén"
      title="Inventario"
      subtitle="Consulta existencias, movimientos por periodo y registra ajustes con trazabilidad."
      tabs={almacenTabs('inventario')}
    >
      <View style={S.stack}>
        <AdminCard title="Filtros del inventario">
          <View style={styles.filters}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.segmentedScroll}
            >
              <View style={S.segmented}>
                {FREQUENCIES.map(item => (
                  <TouchableOpacity
                    key={item}
                    style={[S.segment, frequency === item && S.segmentActive]}
                    onPress={() => {
                      setFrequency(item);
                      const [startDate, endDate] = rangeForFrequency(item);
                      setFrom(startDate);
                      setTo(endDate);
                    }}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={item}
                    accessibilityState={{ selected: frequency === item }}
                  >
                    <Text style={[S.segmentText, frequency === item && S.segmentTextActive]}>
                      {item}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={S.row}>
              <TextField
                label="Desde"
                value={from}
                onChangeText={setFrom}
                placeholder="DD/MM/AAAA"
                style={S.field}
              />
              <TextField
                label="Hasta"
                value={to}
                onChangeText={setTo}
                placeholder="DD/MM/AAAA"
                style={S.field}
              />
              <SelectField
                label="Producto"
                value={productId}
                options={productOptions}
                onChange={setProductId}
                style={S.fieldWide}
              />
              <TextField
                label="Modelo"
                value={model}
                onChangeText={setModel}
                placeholder="Buscar modelo…"
                style={S.field}
              />
              <SelectField
                label="Marca"
                value={brandId}
                options={brandOptions}
                onChange={setBrandId}
                style={S.field}
              />
              <SelectField
                label="Talla"
                value={sizeId}
                options={sizeOptions}
                onChange={setSizeId}
                style={S.fieldSmall}
              />
              <SelectField
                label="Estado del stock"
                value={stockStatus}
                options={[
                  { label: 'Todos', value: 'Todos' },
                  { label: 'Normal', value: 'Normal' },
                  { label: 'Stock bajo', value: 'Stock bajo' },
                  { label: 'Sin stock', value: 'Sin stock' },
                ]}
                onChange={setStockStatus}
                style={S.field}
              />
            </View>

            <View style={S.actionsRow}>
              <AdminButton
                label="Limpiar"
                variant="secondary"
                icon="refresh-outline"
                onPress={clearFilters}
              />
              <AdminButton
                label="Exportar Excel"
                variant="secondary"
                icon="grid-outline"
                onPress={async () => {
                  if (rows.length === 0) {
                    showAlert('info', 'Sin datos', 'No hay inventario para exportar.');
                    return;
                  }
                  try {
                    await exportExcel(
                      `inventario-${new Date().toISOString().slice(0, 10)}`,
                      'Inventario',
                      exportHeaders,
                      exportRows(),
                    );
                    showAlert('success', 'Excel generado', 'El inventario fue exportado.');
                  } catch (error) {
                    showAlert(
                      'error',
                      'No se pudo exportar',
                      error instanceof Error ? error.message : 'Error al generar Excel.',
                    );
                  }
                }}
              />
              <AdminButton
                label="Generar PDF"
                variant="secondary"
                icon="document-text-outline"
                onPress={async () => {
                  if (rows.length === 0) {
                    showAlert('info', 'Sin datos', 'No hay inventario para generar el PDF.');
                    return;
                  }
                  try {
                    const html = buildReportHtml({
                      title: 'Inventario de Almacén',
                      subtitle: `Periodo ${from} al ${to}`,
                      headers: exportHeaders,
                      rows: exportRows(),
                      summary: [
                        { label: 'Existencias totales', value: `${totalPairs} pares` },
                        { label: 'Productos con stock bajo', value: String(lowStockCount) },
                      ],
                    });
                    await exportPdf(html);
                    showAlert('success', 'PDF generado', 'Se abrió el documento para imprimir o guardar.');
                  } catch (error) {
                    showAlert(
                      'error',
                      'No se pudo generar el PDF',
                      error instanceof Error ? error.message : 'Error al generar PDF.',
                    );
                  }
                }}
              />
            </View>
            <Text style={[styles.hint, !range.valid && styles.hintError]}>
              {range.valid
                ? `${rows.length} variante(s) · ${totalPairs} pares en stock · ${lowStockCount} con stock bajo o sin stock.`
                : range.error}
            </Text>
          </View>
        </AdminCard>

        <AdminCard title="Ajuste de inventario con trazabilidad">
          <View style={S.row}>
            <SelectField
              label="Producto / variante"
              value={adjustVariantId}
              options={variantOptions}
              onChange={setAdjustVariantId}
              placeholder="Selecciona una variante"
              style={S.fieldWide}
            />
            <TextField
              label="Stock actual"
              value={adjustStock}
              onChangeText={setAdjustStock}
              keyboardType="number-pad"
              style={S.fieldSmall}
            />
            <TextField
              label="Stock mínimo"
              value={adjustMin}
              onChangeText={setAdjustMin}
              keyboardType="number-pad"
              style={S.fieldSmall}
            />
            <TextField
              label="Stock máximo"
              value={adjustMax}
              onChangeText={setAdjustMax}
              keyboardType="number-pad"
              style={S.fieldSmall}
            />
            <TextField
              label="Motivo del ajuste *"
              value={adjustReason}
              onChangeText={setAdjustReason}
              placeholder="Ej. conteo físico, merma, corrección…"
              style={S.fieldWide}
            />
          </View>
          <View style={S.actionsRow}>
            <AdminButton
              label={savingAdjustment ? 'Guardando…' : 'Registrar ajuste'}
              icon="construct-outline"
              disabled={savingAdjustment}
              onPress={saveAdjustment}
            />
            <Text style={styles.responsible}>
              Responsable: {user?.name ?? 'usuario actual'}
            </Text>
          </View>
        </AdminCard>

        <AdminCard title="Hoja · Inventario">
          <DataTable
            columns={columns}
            rows={rows}
            keyExtractor={(row, index) => `${row.idVariante}-${index}`}
            minWidth={1080}
            loading={isLoading}
            emptyText="Sin inventario para los filtros seleccionados"
            emptyHint="Ajusta el rango de fechas, marca, talla o estado del stock."
          />
        </AdminCard>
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
  filters: {
    gap: 16,
  },
  segmentedScroll: {
    paddingRight: 4,
  },
  entry: {
    color: ADMIN.success,
    fontWeight: FontWeight.semibold,
  },
  exit: {
    color: ADMIN.danger,
    fontWeight: FontWeight.semibold,
  },
  hint: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    lineHeight: 17,
    marginTop: 8,
  },
  hintError: {
    color: ADMIN.danger,
  },
  responsible: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    alignSelf: 'center',
  },
});
