import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import DataTable, { DataTableColumn } from '@/components/admin/DataTable';
import AlertModal from '@/components/AlertModal';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ventasTabs } from '@/constants/adminTabs';
import { ADMIN } from '@/constants/adminTheme';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useAuth } from '@/context/AuthContext';
import { useClients } from '@/context/ClientsContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useProducts } from '@/context/ProductsContext';
import { useSales } from '@/context/SalesContext';
import { clientDisplayName, clientDocument } from '@/lib/clients';
import { exportPdf } from '@/lib/export';
import { buildSaleReceiptHtml, SaleReceiptData } from '@/lib/saleReceipt';

interface CartLine {
  id: string;
  variantId: number;
  productName: string;
  size: string;
  qty: number;
  price: number;
}

export default function CarritoScreen() {
  const { isDesktop } = useAdminLayout();
  const { alert, showAlert, closeAlert } = useAdminAlert();
  const { user } = useAuth();
  const { clients } = useClients();
  const { products, variants, inventory } = useProducts();
  const { tallas } = useCatalogs();
  const { createSale } = useSales();

  const [productId, setProductId] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [variantId, setVariantId] = useState('');
  const [qty, setQty] = useState('1');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [clientQuery, setClientQuery] = useState('');
  const [clientId, setClientId] = useState<number | null>(null);
  const [descuento, setDescuento] = useState('0');
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [lastSale, setLastSale] = useState<SaleReceiptData | null>(null);

  const selectedProduct = products.find(product => String(product.id) === productId);
  const productVariants = variants.filter(variant => variant.id_producto === selectedProduct?.id);
  const selectedVariant = variants.find(variant => String(variant.id) === variantId);
  const selectedInventory = inventory.find(item => item.id_variante === selectedVariant?.id);
  const activeClients = clients.filter(client => client.estado);
  const selectedClient = clientId
    ? activeClients.find(client => client.id === clientId)
    : undefined;

  const productOptions = products
    .filter(product =>
      product.nombre.toLowerCase().includes(productQuery.trim().toLowerCase()),
    )
    .map(product => ({
      label: product.nombre,
      value: String(product.id),
    }));
  const sizeOptions = productVariants.map(variant => ({
    label: tallas.find(talla => talla.id === variant.id_talla)?.numero_talla ?? '—',
    value: String(variant.id),
  }));
  const filteredClients = activeClients.filter(client => {
    const query = clientQuery.trim().toLowerCase();
    if (!query) return false;
    return (
      clientDisplayName(client).toLowerCase().includes(query) ||
      (client.dni ?? '').includes(query) ||
      (client.ruc ?? '').includes(query)
    );
  });

  const totals = useMemo(() => {
    const subtotal = cart.reduce((sum, line) => sum + line.qty * line.price, 0);
    const rawDiscount = Number(descuento.replace(',', '.')) || 0;
    const discount = Math.min(Math.max(rawDiscount, 0), subtotal);
    const taxable = subtotal - discount;
    const igv = taxable * 0.18;
    return {
      subtotal,
      descuento: discount,
      igv,
      total: taxable + igv,
      rawDiscount,
    };
  }, [cart, descuento]);

  const formatMoney = (value: number) => `S/ ${value.toFixed(2)}`;

  const handleAdd = () => {
    const quantity = Number(qty);
    if (!selectedProduct || !selectedVariant || !Number.isInteger(quantity) || quantity <= 0) {
      showAlert('warning', 'Datos incompletos', 'Selecciona producto, talla y una cantidad válida.');
      return;
    }
    const existingLine = cart.find(line => line.variantId === selectedVariant.id);
    const totalQty = (existingLine?.qty ?? 0) + quantity;

    if (!selectedInventory || totalQty > selectedInventory.stock_actual) {
      showAlert(
        'warning',
        'Stock insuficiente',
        `Solo hay ${selectedInventory?.stock_actual ?? 0} unidades.`,
      );
      return;
    }

    Haptics.selectionAsync();
    const sizeName =
      tallas.find(talla => talla.id === selectedVariant.id_talla)?.numero_talla ?? '—';
    setCart(previous => {
      const existing = previous.find(line => line.variantId === selectedVariant.id);
      if (existing) {
        return previous.map(line =>
          line.id === existing.id ? { ...line, qty: line.qty + quantity } : line,
        );
      }
      return [
        ...previous,
        {
          id: `line-${Date.now()}`,
          variantId: selectedVariant.id,
          productName: selectedProduct.nombre,
          size: sizeName,
          qty: quantity,
          price: selectedVariant.precio_venta,
        },
      ];
    });
    setQty('1');
  };

  const changeQty = (line: CartLine, delta: number) => {
    const stock =
      inventory.find(item => item.id_variante === line.variantId)?.stock_actual ?? 0;
    const next = line.qty + delta;

    if (next <= 0) {
      setCart(previous => previous.filter(item => item.id !== line.id));
      return;
    }

    if (next > stock) {
      showAlert(
        'warning',
        'Stock insuficiente',
        `Solo hay ${stock} unidades de ${line.productName}.`,
      );
      return;
    }

    Haptics.selectionAsync();
    setCart(previous =>
      previous.map(item => (item.id === line.id ? { ...item, qty: next } : item)),
    );
  };

  const openConfirm = () => {
    if (cart.length === 0) {
      showAlert('warning', 'Carrito vacío', 'Agrega al menos un producto.');
      return;
    }
    if (!selectedClient) {
      showAlert('warning', 'Cliente requerido', 'Registra un cliente antes de vender.');
      return;
    }
    if (!user?.employeeId) {
      showAlert('error', 'Sesión inválida', 'Vuelve a iniciar sesión.');
      return;
    }
    if (totals.rawDiscount < 0 || totals.rawDiscount > totals.subtotal) {
      showAlert(
        'error',
        'Descuento inválido',
        'El descuento no puede ser negativo ni superar el subtotal.',
      );
      return;
    }
    setConfirmVisible(true);
  };

  const handleCreateSale = async () => {
    setConfirmVisible(false);
    if (!selectedClient || !user?.employeeId) return;

    const result = await createSale({
      clientId: selectedClient.id,
      employeeId: user.employeeId,
      descuento: totals.descuento,
      items: cart.map(line => ({
        variantId: line.variantId,
        cantidad: line.qty,
        precioUnitario: line.price,
      })),
    });

    if (!result.success || !result.venta) {
      showAlert('error', 'No se pudo generar', result.error ?? 'Error al guardar.');
      return;
    }

    setLastSale({
      comprobante: result.venta.comprobante ?? '',
      fecha: new Date(result.venta.fecha).toLocaleString('es-PE'),
      cliente: clientDisplayName(selectedClient),
      documentoCliente: clientDocument(selectedClient),
      items: cart.map(line => ({
        producto: line.productName,
        talla: line.size,
        cantidad: line.qty,
        precio: line.price,
        subtotal: line.qty * line.price,
      })),
      subtotal: result.venta.subtotal,
      descuento: result.venta.descuento ?? totals.descuento,
      igv: result.venta.igv,
      total: result.venta.total,
    });
    setCart([]);
    setDescuento('0');
    showAlert(
      'success',
      'Boleta generada',
      `${result.venta.comprobante} · Total ${formatMoney(result.venta.total)}`,
    );
  };

  const columns: DataTableColumn<CartLine>[] = [
    {
      key: 'product',
      label: 'Producto',
      flex: 2.2,
      render: line => <Text style={S.textBold}>{line.productName}</Text>,
    },
    {
      key: 'size',
      label: 'Talla',
      flex: 0.7,
      align: 'center',
      render: line => <Text style={S.text}>{line.size}</Text>,
    },
    {
      key: 'qty',
      label: 'Cant.',
      flex: 1.4,
      align: 'center',
      render: line => (
        <View style={styles.qtyEditor}>
          <TouchableOpacity
            style={styles.qtyButton}
            onPress={() => changeQty(line, -1)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Disminuir cantidad de ${line.productName}`}
          >
            <Text style={styles.qtyButtonText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.qtyValue}>{line.qty}</Text>
          <TouchableOpacity
            style={styles.qtyButton}
            onPress={() => changeQty(line, 1)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Aumentar cantidad de ${line.productName}`}
          >
            <Text style={styles.qtyButtonText}>+</Text>
          </TouchableOpacity>
          <Text style={styles.qtyStock}>
            /{inventory.find(item => item.id_variante === line.variantId)?.stock_actual ?? 0}
          </Text>
        </View>
      ),
    },
    {
      key: 'price',
      label: 'Precio',
      flex: 1,
      align: 'right',
      render: line => <Text style={S.text}>{formatMoney(line.price)}</Text>,
    },
    {
      key: 'subtotal',
      label: 'Subtotal',
      flex: 1.2,
      align: 'right',
      render: line => <Text style={S.textBold}>{formatMoney(line.qty * line.price)}</Text>,
    },
    {
      key: 'action',
      label: 'Acción',
      flex: 0.8,
      align: 'center',
      render: line => (
        <TouchableOpacity
          onPress={() => setCart(previous => previous.filter(item => item.id !== line.id))}
          activeOpacity={0.8}
        >
          <Text style={S.linkDanger}>Quitar</Text>
        </TouchableOpacity>
      ),
    },
  ];

  return (
    <AdminPage
      active="Ventas"
      title="Carrito de ventas"
      subtitle="Arma la venta, selecciona al cliente y genera la boleta."
      tabs={ventasTabs('carrito')}
    >
      <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
        <View style={[S.col65, styles.stack]}>
          <AdminCard title="Agregar producto">
            <TextField
              label="Buscar producto"
              value={productQuery}
              onChangeText={setProductQuery}
              placeholder="Modelo o código"
              autoCapitalize="none"
            />
            <View style={S.row}>
              <SelectField
                label="Producto"
                value={productId}
                options={productOptions}
                onChange={value => {
                  setProductId(value);
                  setVariantId('');
                }}
                placeholder="Selecciona producto"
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
                label="Agregar"
                icon="add"
                onPress={handleAdd}
                style={styles.addButton}
              />
            </View>
            <Text style={S.helpText}>
              {selectedVariant
                ? `Stock disponible: ${selectedInventory?.stock_actual ?? 0} unidades.`
                : 'Selecciona un producto y talla para ver el stock.'}
            </Text>
          </AdminCard>

          <AdminCard title="Detalle del carrito">
            <DataTable
              columns={columns}
              rows={cart}
              keyExtractor={line => line.id}
              minWidth={640}
              emptyText="El carrito está vacío."
            />
          </AdminCard>
        </View>

        <View style={[S.col35, styles.stack]}>
          <AdminCard title="Cliente">
            <TextField
              label="Buscar cliente"
              value={clientQuery}
              onChangeText={setClientQuery}
              placeholder="DNI o nombre"
              autoCapitalize="none"
            />
            <View style={S.clientBox}>
              <Text style={S.clientName}>
                {selectedClient
                  ? clientDisplayName(selectedClient)
                  : activeClients.length === 0
                    ? 'Sin clientes registrados'
                    : 'Selecciona un cliente'}
              </Text>
              <Text style={S.clientMeta}>
                {selectedClient ? clientDocument(selectedClient) : '—'}
              </Text>
              <Text style={S.clientMeta}>{selectedClient?.correo ?? '—'}</Text>
            </View>
            {filteredClients.length > 0 ? (
              <View style={styles.clientResults}>
                {filteredClients.map(client => (
                  <TouchableOpacity
                    key={client.id}
                    style={styles.clientResult}
                    onPress={() => {
                      setClientId(client.id);
                      setClientQuery('');
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={S.clientName}>{clientDisplayName(client)}</Text>
                    <Text style={S.clientMeta}>{clientDocument(client)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </AdminCard>

          <AdminCard title="Resumen de la venta">
            <TextField
              label="Descuento (S/)"
              value={descuento}
              onChangeText={setDescuento}
              keyboardType="decimal-pad"
              placeholder="0.00"
            />
            <View style={S.summaryRow}>
              <Text style={S.summaryLabel}>Subtotal</Text>
              <Text style={S.summaryValue}>{formatMoney(totals.subtotal)}</Text>
            </View>
            <View style={S.summaryRow}>
              <Text style={S.summaryLabel}>Descuento</Text>
              <Text style={S.summaryValue}>- {formatMoney(totals.descuento)}</Text>
            </View>
            <View style={S.summaryRow}>
              <Text style={S.summaryLabel}>IGV 18%</Text>
              <Text style={S.summaryValue}>{formatMoney(totals.igv)}</Text>
            </View>
            <View style={S.dividerStrong} />
            <View style={S.summaryRow}>
              <Text style={S.totalLabel}>Total</Text>
              <Text style={S.totalValue}>{formatMoney(totals.total)}</Text>
            </View>
            <AdminButton
              label="Generar boleta"
              icon="receipt-outline"
              fullWidth
              onPress={openConfirm}
            />
            <AdminButton
              label="Vaciar carrito"
              variant="secondary"
              fullWidth
              onPress={() => setCart([])}
            />
          </AdminCard>

          {lastSale ? (
            <AdminCard title="Última boleta">
              <View style={S.summaryRow}>
                <Text style={S.summaryLabel}>Comprobante</Text>
                <Text style={S.summaryValue}>{lastSale.comprobante}</Text>
              </View>
              <View style={S.summaryRow}>
                <Text style={S.summaryLabel}>Cliente</Text>
                <Text style={S.summaryValue}>{lastSale.cliente}</Text>
              </View>
              <View style={S.summaryRow}>
                <Text style={S.summaryLabel}>Total</Text>
                <Text style={S.summaryValue}>{formatMoney(lastSale.total)}</Text>
              </View>
              <AdminButton
                label="Descargar boleta PDF"
                icon="download-outline"
                fullWidth
                onPress={async () => {
                  try {
                    await exportPdf(buildSaleReceiptHtml(lastSale));
                    showAlert(
                      'success',
                      'Boleta generada',
                      'La boleta se abrió para imprimir o guardar.',
                    );
                  } catch (error) {
                    showAlert(
                      'error',
                      'No se pudo generar la boleta',
                      error instanceof Error ? error.message : 'Error al generar el PDF.',
                    );
                  }
                }}
              />
            </AdminCard>
          ) : null}
        </View>
      </View>

      <AlertModal
        visible={confirmVisible}
        type="warning"
        title="Confirmar venta"
        message={`Total a cobrar: ${formatMoney(totals.total)}${
          totals.descuento > 0 ? ` (descuento ${formatMoney(totals.descuento)})` : ''
        }`}
        showCancel
        confirmText="Confirmar venta"
        onConfirm={handleCreateSale}
        onClose={() => setConfirmVisible(false)}
      />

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
    minWidth: 110,
    height: 44,
  },
  clientResults: {
    gap: 6,
  },
  clientResult: {
    borderWidth: 1,
    borderColor: ADMIN.border,
    borderRadius: 8,
    padding: 10,
    backgroundColor: ADMIN.card,
  },
  qtyEditor: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  qtyButton: {
    width: 34,
    height: 34,
    borderWidth: 1,
    borderColor: ADMIN.border,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ADMIN.card,
    cursor: 'pointer',
  },
  qtyButtonText: {
    color: ADMIN.text,
    fontSize: 14,
    fontWeight: 'bold',
    lineHeight: 18,
  },
  qtyValue: {
    minWidth: 20,
    textAlign: 'center',
    color: ADMIN.text,
    fontSize: 12,
    fontWeight: 'bold',
  },
  qtyStock: {
    color: ADMIN.textMuted,
    fontSize: 10,
  },
});
