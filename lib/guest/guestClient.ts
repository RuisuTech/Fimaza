import {
  cloneGuestRow,
  loadGuestDb,
  mutateGuestDb,
} from '@/lib/guest/guestStore';

type Filter =
  | { type: 'eq' | 'neq'; column: string; value: any }
  | { type: 'in'; column: string; values: any[] }
  | { type: 'ilike'; column: string; value: string };

interface OrderSpec {
  column: string;
  ascending: boolean;
}

interface QueryResult {
  data: any;
  error: { message: string; code?: string } | null;
  count?: number | null;
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function getTable(db: Record<string, any[]>, name: string): any[] {
  if (!Array.isArray(db[name])) db[name] = [];
  return db[name];
}

function nextRowId(rows: any[], field = 'id'): number {
  return rows.reduce((max, row) => Math.max(max, Number(row[field]) || 0), 0) + 1;
}

function matchesFilter(row: any, filter: Filter): boolean {
  const value = row[filter.column];
  if (filter.type === 'eq') return value === filter.value;
  if (filter.type === 'neq') return value !== filter.value;
  if (filter.type === 'in') return filter.values.some(item => item === value);

  const escaped = String(filter.value ?? '')
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/%/g, '.*')
    .replace(/_/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(String(value ?? ''));
}

function matchesFilters(row: any, filters: Filter[]): boolean {
  return filters.every(filter => matchesFilter(row, filter));
}

function compareValues(left: any, right: any): number {
  if (left == null && right == null) return 0;
  if (left == null) return -1;
  if (right == null) return 1;
  if (typeof left === 'number' && typeof right === 'number') return left - right;
  return String(left).localeCompare(String(right));
}

function finalizeRows(rows: any[], singleMode: 'single' | 'maybe' | null): QueryResult {
  if (singleMode === 'single') {
    if (rows.length === 0) {
      return {
        data: null,
        error: { message: 'No rows found', code: 'PGRST116' },
      };
    }
    return { data: rows[0], error: null };
  }
  if (singleMode === 'maybe') {
    return { data: rows[0] ?? null, error: null };
  }
  return { data: rows, error: null };
}

class GuestQueryBuilder {
  private tableName: string;
  private operation: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: any = null;
  private filters: Filter[] = [];
  private orders: OrderSpec[] = [];
  private limitCount: number | null = null;
  private singleMode: 'single' | 'maybe' | null = null;
  private returning = false;
  private selectOptions: { count?: string; head?: boolean } = {};

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  select(_columns?: string, options?: { count?: string; head?: boolean }) {
    if (this.operation !== 'select') this.returning = true;
    if (options) this.selectOptions = options;
    return this;
  }

  insert(values: any | any[]) {
    this.operation = 'insert';
    this.payload = values;
    return this;
  }

  update(values: any) {
    this.operation = 'update';
    this.payload = values;
    return this;
  }

  delete() {
    this.operation = 'delete';
    return this;
  }

  eq(column: string, value: any) {
    this.filters.push({ type: 'eq', column, value });
    return this;
  }

  neq(column: string, value: any) {
    this.filters.push({ type: 'neq', column, value });
    return this;
  }

  in(column: string, values: any[]) {
    this.filters.push({ type: 'in', column, values });
    return this;
  }

  ilike(column: string, value: string) {
    this.filters.push({ type: 'ilike', column, value });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orders.push({ column, ascending: options?.ascending !== false });
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  single() {
    this.singleMode = 'single';
    return this;
  }

  maybeSingle() {
    this.singleMode = 'maybe';
    return this;
  }

  then(
    onfulfilled?: ((value: QueryResult) => any) | null,
    onrejected?: ((reason: any) => any) | null,
  ): Promise<any> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<QueryResult> {
    if (this.operation === 'select') return this.executeSelect();
    return this.executeMutation();
  }

  private async executeSelect(): Promise<QueryResult> {
    const db = await loadGuestDb();
    const rows = getTable(db, this.tableName);
    let result = rows.map(row => cloneGuestRow(row));
    result = result.filter(row => matchesFilters(row, this.filters));

    if (this.orders.length > 0) {
      result.sort((left, right) => {
        for (const spec of this.orders) {
          const comparison = compareValues(left[spec.column], right[spec.column]);
          if (comparison !== 0) return spec.ascending ? comparison : -comparison;
        }
        return 0;
      });
    }

    const totalCount = result.length;
    if (this.limitCount !== null) result = result.slice(0, this.limitCount);

    if (this.selectOptions.head) {
      return { data: null, error: null, count: totalCount };
    }

    return finalizeRows(result, this.singleMode);
  }

  private async executeMutation(): Promise<QueryResult> {
    const outcome = await mutateGuestDb(db => {
      const rows = getTable(db, this.tableName);

      if (this.operation === 'insert') {
        const incoming = Array.isArray(this.payload) ? this.payload : [this.payload];
        const inserted = incoming.map(item => {
          const row = cloneGuestRow(item ?? {});
          if (row.id == null) row.id = nextRowId(rows);
          rows.push(row);
          return cloneGuestRow(row);
        });
        return { rows: inserted };
      }

      if (this.operation === 'update') {
        const updates: Record<string, any> = {};
        for (const [key, value] of Object.entries(this.payload ?? {})) {
          if (value !== undefined) updates[key] = value;
        }

        const matched: any[] = [];
        for (const row of rows) {
          if (!matchesFilters(row, this.filters)) continue;
          Object.assign(row, updates);
          matched.push(cloneGuestRow(row));
        }

        applyUpdateTriggers(db, this.tableName, updates, matched);
        return { rows: matched };
      }

      const deleted = rows.filter(row => matchesFilters(row, this.filters));
      db[this.tableName] = rows.filter(row => !matchesFilters(row, this.filters));
      applyDeleteCascades(db, this.tableName, deleted);
      return { rows: deleted };
    });

    if (!this.returning) return { data: null, error: null };
    return finalizeRows(outcome.rows, this.singleMode);
  }
}

function applyUpdateTriggers(
  db: Record<string, any[]>,
  tableName: string,
  updates: Record<string, any>,
  matched: any[],
): void {
  if (tableName === 'facturas_compra' && updates.estado === 'Pagada') {
    const orderIds = matched
      .map(row => Number(row.id_orden_compra))
      .filter(id => Number.isFinite(id));
    if (orderIds.length > 0) {
      for (const order of getTable(db, 'ordenes_compra')) {
        if (orderIds.includes(Number(order.id))) order.estado = 'Pagada';
      }
    }
  }
}

function applyDeleteCascades(
  db: Record<string, any[]>,
  tableName: string,
  deleted: any[],
): void {
  if (deleted.length === 0) return;

  if (tableName === 'productos') {
    const productIds = deleted.map(row => Number(row.id));
    const variants = getTable(db, 'producto_variantes');
    const variantIds = variants
      .filter(row => productIds.includes(Number(row.id_producto)))
      .map(row => Number(row.id));
    db.producto_variantes = variants.filter(
      row => !productIds.includes(Number(row.id_producto)),
    );
    if (variantIds.length > 0) {
      db.inventario = getTable(db, 'inventario').filter(
        row => !variantIds.includes(Number(row.id_variante)),
      );
    }
  }

  if (tableName === 'producto_variantes') {
    const variantIds = deleted.map(row => Number(row.id));
    db.inventario = getTable(db, 'inventario').filter(
      row => !variantIds.includes(Number(row.id_variante)),
    );
  }

  const detailCascades: Record<string, { child: string; foreignKey: string }> = {
    ventas: { child: 'venta_detalles', foreignKey: 'id_venta' },
    guias_salida: { child: 'guia_salida_detalles', foreignKey: 'id_guia' },
    guias_entrada: { child: 'guia_entrada_detalles', foreignKey: 'id_guia' },
    cotizaciones_compra: { child: 'cotizacion_detalles', foreignKey: 'id_cotizacion' },
    pedidos_compra: { child: 'pedido_compra_detalles', foreignKey: 'id_pedido' },
    ordenes_compra: { child: 'orden_compra_detalles', foreignKey: 'id_orden' },
    facturas_compra: { child: 'factura_compra_detalles', foreignKey: 'id_factura' },
  };
  const cascade = detailCascades[tableName];
  if (cascade) {
    const parentIds = deleted.map(row => Number(row.id));
    db[cascade.child] = getTable(db, cascade.child).filter(
      row => !parentIds.includes(Number(row[cascade.foreignKey])),
    );
  }
}

function addMovement(
  db: Record<string, any[]>,
  data: {
    id_variante: number;
    tipo: 'entrada' | 'salida' | 'ajuste';
    cantidad: number;
    motivo?: string | null;
    referencia?: string | null;
    id_empleado?: number;
    fecha?: string;
  },
): void {
  const movements = getTable(db, 'movimientos_inventario');
  movements.push({
    id: nextRowId(movements),
    id_variante: Number(data.id_variante),
    tipo: data.tipo,
    cantidad: Number(data.cantidad),
    motivo: data.motivo ?? null,
    referencia: data.referencia ?? null,
    id_empleado: data.id_empleado ?? 1,
    fecha: data.fecha ?? new Date().toISOString(),
  });
}

function applyInventoryDelta(
  db: Record<string, any[]>,
  variantId: number,
  delta: number,
): number {
  const inventory = getTable(db, 'inventario');
  const row = inventory.find(item => Number(item.id_variante) === Number(variantId));
  if (!row) throw new Error(`Inventario no encontrado para la variante ${variantId}.`);
  row.stock_actual = Number(row.stock_actual) + delta;
  return Number(row.stock_actual);
}

function requireInventory(
  db: Record<string, any[]>,
  variantId: number,
  required: number,
): void {
  const inventory = getTable(db, 'inventario');
  const row = inventory.find(item => Number(item.id_variante) === Number(variantId));
  const current = Number(row?.stock_actual ?? 0);
  if (!row || current < required) {
    throw new Error(`Stock insuficiente. Solo hay ${current} unidades disponibles.`);
  }
}

function buildChecksum(value: unknown): string {
  const text = JSON.stringify(value);
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return `demo-${hash.toString(16).padStart(8, '0')}`;
}

function countsForPayload(payload: any): { tables: number; rows: number } {
  const tables = Object.values(payload?.tables ?? {}) as unknown[];
  return {
    tables: tables.length,
    rows: tables.reduce<number>(
      (sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0),
      0,
    ),
  };
}

function validateBackupPayload(payload: any) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, error: 'El contenido del respaldo no es un objeto válido.' };
  }
  if (!payload.tables || typeof payload.tables !== 'object' || Array.isArray(payload.tables)) {
    return { valid: false, error: 'El respaldo no contiene el mapa de tablas.' };
  }
  for (const [name, rows] of Object.entries(payload.tables)) {
    if (!Array.isArray(rows)) {
      return { valid: false, error: `La tabla ${name} no contiene una lista de filas.` };
    }
  }
  const counts = countsForPayload(payload);
  return {
    valid: true,
    version: Number(payload.version ?? 1),
    created_at: payload.created_at,
    tables: counts.tables,
    rows: counts.rows,
    missing_tables: [],
    checksum: buildChecksum(payload),
  };
}

type RpcHandler = (params: Record<string, any>) => any | Promise<any>;

const rpcHandlers: Record<string, RpcHandler> = {
  adjust_inventory_with_reason: params =>
    mutateGuestDb(db => {
      const variantId = Number(params.p_variant_id);
      const inventory = getTable(db, 'inventario');
      const existing = inventory.find(item => Number(item.id_variante) === variantId);
      const previousStock = Number(existing?.stock_actual ?? 0);
      const nextStock = Number(params.p_stock_actual ?? previousStock);
      const nextMin = Number(params.p_stock_minimo ?? existing?.stock_minimo ?? 0);
      const nextMax = Number(params.p_stock_maximo ?? existing?.stock_maximo ?? 0);

      if (existing) {
        existing.stock_actual = nextStock;
        existing.stock_minimo = nextMin;
        existing.stock_maximo = nextMax;
      } else {
        inventory.push({
          id: nextRowId(inventory),
          id_variante: variantId,
          stock_actual: nextStock,
          stock_minimo: nextMin,
          stock_maximo: nextMax,
        });
      }

      addMovement(db, {
        id_variante: variantId,
        tipo: 'ajuste',
        cantidad: nextStock - previousStock,
        motivo: params.p_motivo ?? 'Ajuste de inventario',
      });

      return {
        id_variante: variantId,
        stock_actual: nextStock,
        stock_minimo: nextMin,
        stock_maximo: nextMax,
        motivo: params.p_motivo ?? 'Ajuste de inventario',
      };
    }),

  create_sale: params =>
    mutateGuestDb(db => {
      const items = Array.isArray(params.p_items) ? params.p_items : [];
      if (items.length === 0) throw new Error('El carrito está vacío.');

      for (const item of items) {
        requireInventory(db, Number(item.variant_id), Number(item.cantidad));
      }

      const subtotal = round2(
        items.reduce(
          (sum, item) => sum + Number(item.cantidad) * Number(item.precio_unitario),
          0,
        ),
      );
      const discount = Math.max(0, Math.min(Number(params.p_descuento ?? 0), subtotal));
      const taxable = subtotal - discount;
      const igv = round2(taxable * 0.18);
      const total = round2(taxable + igv);

      const sales = getTable(db, 'ventas');
      const saleId = nextRowId(sales);
      const comprobante = `B001-${String(saleId).padStart(8, '0')}`;
      const sale = {
        id: saleId,
        id_cliente: params.p_client_id ?? null,
        id_empleado: 1,
        fecha: new Date().toISOString(),
        subtotal,
        descuento: discount,
        igv,
        total,
        metodo_pago: params.p_metodo_pago ?? 'efectivo',
        estado: 'Completada',
        comprobante,
      };
      sales.push(sale);

      const details = getTable(db, 'venta_detalles');
      for (const item of items) {
        const quantity = Number(item.cantidad);
        const price = Number(item.precio_unitario);
        details.push({
          id: nextRowId(details),
          id_venta: saleId,
          id_variante: Number(item.variant_id),
          cantidad: quantity,
          precio_unitario: price,
          subtotal: round2(quantity * price),
        });
        applyInventoryDelta(db, Number(item.variant_id), -quantity);
        addMovement(db, {
          id_variante: Number(item.variant_id),
          tipo: 'salida',
          cantidad: quantity,
          motivo: 'Venta',
          referencia: comprobante,
          id_empleado: 1,
          fecha: sale.fecha,
        });
      }

      return cloneGuestRow(sale);
    }),

  next_guide_number: params => {
    const tipo = String(params.p_tipo ?? 'salida');
    const prefix = tipo === 'entrada' ? 'GE' : tipo === 'ventas' ? 'GV' : 'GS';
    const tableName = tipo === 'entrada' ? 'guias_entrada' : 'guias_salida';
    return loadGuestDb().then(db => {
      const rows = getTable(db, tableName);
      const max = rows.reduce((current, row) => {
        const value = Number(String(row.numero ?? '').replace(/\D/g, ''));
        return Math.max(current, Number.isFinite(value) ? value : 0);
      }, 0);
      return `${prefix}-${String(max + 1).padStart(4, '0')}`;
    });
  },

  create_exit_guide: params =>
    mutateGuestDb(db => {
      const lines = Array.isArray(params.p_lines) ? params.p_lines : [];
      if (lines.length === 0) throw new Error('Agrega al menos un producto.');
      for (const line of lines) {
        requireInventory(db, Number(line.variant_id), Number(line.cantidad));
      }

      const guides = getTable(db, 'guias_salida');
      const details = getTable(db, 'guia_salida_detalles');
      const guideId = nextRowId(guides);
      const guide = {
        id: guideId,
        numero: params.p_numero,
        fecha: params.p_fecha ?? new Date().toISOString().slice(0, 10),
        motivo: params.p_motivo ?? 'Salida de almacén',
        referencia: params.p_referencia ?? null,
        destinatario: null,
        id_empleado: 1,
        estado: 'Emitida',
      };
      guides.push(guide);

      for (const line of lines) {
        const quantity = Number(line.cantidad);
        details.push({
          id: nextRowId(details),
          id_guia: guideId,
          id_variante: Number(line.variant_id),
          cantidad: quantity,
        });
        applyInventoryDelta(db, Number(line.variant_id), -quantity);
        addMovement(db, {
          id_variante: Number(line.variant_id),
          tipo: 'salida',
          cantidad: quantity,
          motivo: guide.motivo,
          referencia: guide.numero,
          fecha: new Date().toISOString(),
        });
      }

      return cloneGuestRow(guide);
    }),

  create_sales_exit_guide: params =>
    mutateGuestDb(db => {
      const lines = Array.isArray(params.p_lines) ? params.p_lines : [];
      if (lines.length === 0) throw new Error('Agrega al menos un producto.');
      for (const line of lines) {
        requireInventory(db, Number(line.variant_id), Number(line.cantidad));
      }

      const guides = getTable(db, 'guias_salida');
      const details = getTable(db, 'guia_salida_detalles');
      const guideId = nextRowId(guides);
      const guide = {
        id: guideId,
        numero: params.p_numero,
        fecha: params.p_fecha ?? new Date().toISOString().slice(0, 10),
        motivo: params.p_motivo ?? 'Salida por venta',
        referencia: params.p_referencia ?? null,
        destinatario: params.p_destinatario ?? null,
        id_empleado: 1,
        estado: 'Emitida',
      };
      guides.push(guide);

      for (const line of lines) {
        const quantity = Number(line.cantidad);
        details.push({
          id: nextRowId(details),
          id_guia: guideId,
          id_variante: Number(line.variant_id),
          cantidad: quantity,
        });
        applyInventoryDelta(db, Number(line.variant_id), -quantity);
        addMovement(db, {
          id_variante: Number(line.variant_id),
          tipo: 'salida',
          cantidad: quantity,
          motivo: guide.motivo,
          referencia: guide.numero,
          fecha: new Date().toISOString(),
        });
      }

      return cloneGuestRow(guide);
    }),

  update_exit_guide: params =>
    mutateGuestDb(db => {
      const guideId = Number(params.p_guide_id);
      const guides = getTable(db, 'guias_salida');
      const guide = guides.find(row => Number(row.id) === guideId);
      if (!guide) throw new Error('Guía de salida no encontrada.');
      if (guide.estado !== 'Emitida') {
        throw new Error('Solo se puede editar una guía emitida.');
      }

      const lines = Array.isArray(params.p_lines) ? params.p_lines : [];
      if (lines.length === 0) throw new Error('Agrega al menos un producto.');

      const details = getTable(db, 'guia_salida_detalles');
      const currentDetails = details.filter(row => Number(row.id_guia) === guideId);
      for (const detail of currentDetails) {
        applyInventoryDelta(db, Number(detail.id_variante), Number(detail.cantidad));
      }
      db.guia_salida_detalles = details.filter(row => Number(row.id_guia) !== guideId);

      for (const line of lines) {
        requireInventory(db, Number(line.variant_id), Number(line.cantidad));
      }

      guide.fecha = params.p_fecha ?? guide.fecha;
      guide.motivo = params.p_motivo ?? guide.motivo;
      guide.referencia = params.p_referencia ?? null;
      guide.destinatario = params.p_destinatario ?? null;

      const nextDetails = getTable(db, 'guia_salida_detalles');
      for (const line of lines) {
        const quantity = Number(line.cantidad);
        nextDetails.push({
          id: nextRowId(nextDetails),
          id_guia: guideId,
          id_variante: Number(line.variant_id),
          cantidad: quantity,
        });
        applyInventoryDelta(db, Number(line.variant_id), -quantity);
      }

      return cloneGuestRow(guide);
    }),

  update_exit_guide_header: params =>
    mutateGuestDb(db => {
      const guideId = Number(params.p_guide_id);
      const guide = getTable(db, 'guias_salida').find(row => Number(row.id) === guideId);
      if (!guide) throw new Error('Guía de salida no encontrada.');
      guide.fecha = params.p_fecha ?? guide.fecha;
      guide.motivo = params.p_motivo ?? guide.motivo;
      guide.referencia = params.p_referencia ?? null;
      guide.destinatario = params.p_destinatario ?? null;
      return cloneGuestRow(guide);
    }),

  cancel_exit_guide: params =>
    mutateGuestDb(db => {
      const guideId = Number(params.p_guide_id);
      const guide = getTable(db, 'guias_salida').find(row => Number(row.id) === guideId);
      if (!guide) throw new Error('Guía de salida no encontrada.');
      if (guide.estado === 'Anulada') return cloneGuestRow(guide);

      const details = getTable(db, 'guia_salida_detalles').filter(
        row => Number(row.id_guia) === guideId,
      );
      for (const detail of details) {
        applyInventoryDelta(db, Number(detail.id_variante), Number(detail.cantidad));
        addMovement(db, {
          id_variante: Number(detail.id_variante),
          tipo: 'entrada',
          cantidad: Number(detail.cantidad),
          motivo: 'Anulación de guía de salida',
          referencia: guide.numero,
        });
      }
      guide.estado = 'Anulada';
      return cloneGuestRow(guide);
    }),

  create_entry_guide: params =>
    mutateGuestDb(db => {
      const lines = Array.isArray(params.p_lines) ? params.p_lines : [];
      if (lines.length === 0) throw new Error('No hay mercadería para registrar.');

      const guides = getTable(db, 'guias_entrada');
      const details = getTable(db, 'guia_entrada_detalles');
      const guideId = nextRowId(guides);
      const guide = {
        id: guideId,
        numero: params.p_numero,
        fecha: params.p_fecha ?? new Date().toISOString().slice(0, 10),
        id_orden_compra: params.p_order_id ?? null,
        id_proveedor: Number(params.p_provider_id ?? 0),
        observaciones: params.p_observaciones ?? null,
        estado: 'Registrada',
      };
      guides.push(guide);

      for (const line of lines) {
        const expected = Number(line.cantidad_esperada ?? 0);
        const received = Number(line.cantidad_recibida ?? 0);
        details.push({
          id: nextRowId(details),
          id_guia: guideId,
          id_variante: Number(line.variant_id),
          cantidad_esperada: expected,
          cantidad_recibida: received,
        });
        if (received > 0) {
          applyInventoryDelta(db, Number(line.variant_id), received);
          addMovement(db, {
            id_variante: Number(line.variant_id),
            tipo: 'entrada',
            cantidad: received,
            motivo: guide.observaciones ?? 'Guía de entrada',
            referencia: guide.numero,
          });
        }
      }

      if (guide.id_orden_compra) {
        const order = getTable(db, 'ordenes_compra').find(
          row => Number(row.id) === Number(guide.id_orden_compra),
        );
        if (order && order.estado === 'Emitida') order.estado = 'Recibida';
        const purchaseOrder = getTable(db, 'pedidos_compra').find(
          row => Number(row.id) === Number(guide.id_orden_compra),
        );
        if (purchaseOrder) purchaseOrder.estado = 'Atendido';
      }

      return cloneGuestRow(guide);
    }),

  create_quote: params =>
    mutateGuestDb(db => {
      const lines = Array.isArray(params.p_lines) ? params.p_lines : [];
      if (lines.length === 0) throw new Error('Agrega al menos una línea.');
      const quotes = getTable(db, 'cotizaciones_compra');
      const details = getTable(db, 'cotizacion_detalles');
      const quoteId = nextRowId(quotes);
      const total = round2(
        lines.reduce(
          (sum, line) => sum + Number(line.cantidad) * Number(line.precio_unitario),
          0,
        ),
      );
      const quote = {
        id: quoteId,
        numero: `COT-${String(quoteId).padStart(4, '0')}`,
        id_proveedor: Number(params.p_provider_id),
        fecha: params.p_fecha ?? new Date().toISOString().slice(0, 10),
        valida_hasta: params.p_valid_until ?? null,
        total,
        estado: 'Pendiente',
      };
      quotes.push(quote);

      for (const line of lines) {
        const quantity = Number(line.cantidad);
        const price = Number(line.precio_unitario);
        details.push({
          id: nextRowId(details),
          id_cotizacion: quoteId,
          id_variante: Number(line.variant_id),
          cantidad: quantity,
          precio_unitario: price,
          subtotal: round2(quantity * price),
        });
      }

      return cloneGuestRow(quote);
    }),

  update_quote: params =>
    mutateGuestDb(db => {
      const quoteId = Number(params.p_quote_id);
      const quote = getTable(db, 'cotizaciones_compra').find(
        row => Number(row.id) === quoteId,
      );
      if (!quote) throw new Error('Cotización no encontrada.');

      const lines = Array.isArray(params.p_lines) ? params.p_lines : [];
      if (lines.length === 0) throw new Error('Agrega al menos una línea.');

      const total = round2(
        lines.reduce(
          (sum, line) => sum + Number(line.cantidad) * Number(line.precio_unitario),
          0,
        ),
      );
      quote.id_proveedor = Number(params.p_provider_id);
      quote.fecha = params.p_fecha ?? quote.fecha;
      quote.valida_hasta = params.p_valid_until ?? null;
      quote.total = total;

      db.cotizacion_detalles = getTable(db, 'cotizacion_detalles').filter(
        row => Number(row.id_cotizacion) !== quoteId,
      );
      const details = getTable(db, 'cotizacion_detalles');
      for (const line of lines) {
        const quantity = Number(line.cantidad);
        const price = Number(line.precio_unitario);
        details.push({
          id: nextRowId(details),
          id_cotizacion: quoteId,
          id_variante: Number(line.variant_id),
          cantidad: quantity,
          precio_unitario: price,
          subtotal: round2(quantity * price),
        });
      }
      return cloneGuestRow(quote);
    }),

  create_purchase_order: params =>
    mutateGuestDb(db => {
      const lines = Array.isArray(params.p_lines) ? params.p_lines : [];
      if (lines.length === 0) throw new Error('Agrega al menos una línea.');
      const orders = getTable(db, 'pedidos_compra');
      const details = getTable(db, 'pedido_compra_detalles');
      const orderId = nextRowId(orders);
      const total = round2(
        lines.reduce(
          (sum, line) => sum + Number(line.cantidad) * Number(line.precio_unitario),
          0,
        ),
      );
      const order = {
        id: orderId,
        numero: `PC-${String(orderId).padStart(4, '0')}`,
        id_proveedor: Number(params.p_provider_id),
        fecha: params.p_fecha ?? new Date().toISOString().slice(0, 10),
        fecha_requerida: params.p_required_date ?? null,
        total,
        estado: 'Borrador',
      };
      orders.push(order);

      for (const line of lines) {
        const quantity = Number(line.cantidad);
        const price = Number(line.precio_unitario);
        details.push({
          id: nextRowId(details),
          id_pedido: orderId,
          id_variante: Number(line.variant_id),
          cantidad: quantity,
          precio_unitario: price,
          subtotal: round2(quantity * price),
        });
      }
      return cloneGuestRow(order);
    }),

  create_order_from_quote: params =>
    mutateGuestDb(db => {
      const quoteId = Number(params.p_quote_id);
      const quote = getTable(db, 'cotizaciones_compra').find(
        row => Number(row.id) === quoteId,
      );
      if (!quote) throw new Error('Cotización no encontrada.');

      const quoteDetails = getTable(db, 'cotizacion_detalles').filter(
        row => Number(row.id_cotizacion) === quoteId,
      );
      if (quoteDetails.length === 0) throw new Error('La cotización no tiene detalle.');

      const orders = getTable(db, 'ordenes_compra');
      const details = getTable(db, 'orden_compra_detalles');
      const orderId = nextRowId(orders);
      const subtotal = round2(
        quoteDetails.reduce((sum, line) => sum + Number(line.subtotal ?? 0), 0),
      );
      const igv = round2(subtotal * 0.18);
      const order = {
        id: orderId,
        numero: params.p_numero ?? `OC-${String(orderId).padStart(4, '0')}`,
        id_cotizacion: quoteId,
        id_proveedor: Number(quote.id_proveedor),
        fecha: params.p_fecha ?? new Date().toISOString().slice(0, 10),
        subtotal,
        igv,
        total: round2(subtotal + igv),
        estado: 'Emitida',
      };
      orders.push(order);

      for (const line of quoteDetails) {
        details.push({
          id: nextRowId(details),
          id_orden: orderId,
          id_variante: Number(line.id_variante),
          cantidad: Number(line.cantidad),
          precio_unitario: Number(line.precio_unitario),
          subtotal: Number(line.subtotal),
        });
      }
      return cloneGuestRow(order);
    }),

  create_purchase_invoice: params =>
    mutateGuestDb(db => {
      const lines = Array.isArray(params.p_lines) ? params.p_lines : [];
      if (lines.length === 0) throw new Error('Agrega al menos un producto a la factura.');
      const invoices = getTable(db, 'facturas_compra');
      const details = getTable(db, 'factura_compra_detalles');
      const invoiceId = nextRowId(invoices);
      const base = round2(
        lines.reduce(
          (sum, line) => sum + Number(line.cantidad) * Number(line.precio_unitario),
          0,
        ),
      );
      const igv = round2(base * 0.18);
      const invoice = {
        id: invoiceId,
        serie: params.p_serie,
        numero: params.p_numero,
        id_orden_compra: params.p_order_id ?? null,
        id_proveedor: Number(params.p_provider_id),
        fecha_emision: params.p_emission ?? new Date().toISOString().slice(0, 10),
        fecha_vencimiento: params.p_due_date ?? null,
        base_imponible: base,
        igv,
        monto: round2(base + igv),
        estado: params.p_status ?? 'Pendiente',
      };
      invoices.push(invoice);

      for (const line of lines) {
        const quantity = Number(line.cantidad);
        const price = Number(line.precio_unitario);
        details.push({
          id: nextRowId(details),
          id_factura: invoiceId,
          id_variante: Number(line.variant_id),
          cantidad: quantity,
          precio_unitario: price,
          subtotal: round2(quantity * price),
        });
      }
      return cloneGuestRow(invoice);
    }),

  update_purchase_invoice: params =>
    mutateGuestDb(db => {
      const invoiceId = Number(params.p_invoice_id);
      const invoice = getTable(db, 'facturas_compra').find(
        row => Number(row.id) === invoiceId,
      );
      if (!invoice) throw new Error('Factura no encontrada.');

      const lines = Array.isArray(params.p_lines) ? params.p_lines : [];
      if (lines.length === 0) throw new Error('Agrega al menos un producto a la factura.');

      const base = round2(
        lines.reduce(
          (sum, line) => sum + Number(line.cantidad) * Number(line.precio_unitario),
          0,
        ),
      );
      const igv = round2(base * 0.18);
      invoice.serie = params.p_serie;
      invoice.numero = params.p_numero;
      invoice.id_orden_compra = params.p_order_id ?? null;
      invoice.id_proveedor = Number(params.p_provider_id);
      invoice.fecha_emision = params.p_emission ?? invoice.fecha_emision;
      invoice.fecha_vencimiento = params.p_due_date ?? null;
      invoice.base_imponible = base;
      invoice.igv = igv;
      invoice.monto = round2(base + igv);
      invoice.estado = params.p_status ?? invoice.estado;

      db.factura_compra_detalles = getTable(db, 'factura_compra_detalles').filter(
        row => Number(row.id_factura) !== invoiceId,
      );
      const details = getTable(db, 'factura_compra_detalles');
      for (const line of lines) {
        const quantity = Number(line.cantidad);
        const price = Number(line.precio_unitario);
        details.push({
          id: nextRowId(details),
          id_factura: invoiceId,
          id_variante: Number(line.variant_id),
          cantidad: quantity,
          precio_unitario: price,
          subtotal: round2(quantity * price),
        });
      }
      return cloneGuestRow(invoice);
    }),

  create_logical_backup: params =>
    mutateGuestDb(db => {
      const backups = getTable(db, 'backups');
      const tables: Record<string, any[]> = {};
      for (const [name, rows] of Object.entries(db)) {
        if (name === 'backups' || !Array.isArray(rows)) continue;
        tables[name] = cloneGuestRow(rows);
      }
      const payload = {
        version: 1,
        created_at: new Date().toISOString(),
        tables,
      };
      const counts = countsForPayload(payload);
      const now = new Date();
      const stamp = now.toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
      const backup = {
        id: nextRowId(backups),
        codigo: `BK-${stamp}`,
        nombre_archivo: `fimaza-backup-${stamp}.json`,
        fecha_creacion: now.toISOString(),
        tamano_bytes: JSON.stringify(payload).length,
        ubicacion: 'Almacenamiento local del dispositivo',
        estado: 'Válido',
        tipo: params.p_tipo ?? 'Manual',
        checksum: buildChecksum(payload),
        created_by: 1,
        payload,
      };
      backups.push(backup);
      return {
        ...cloneGuestRow(backup),
        tables: counts.tables,
        rows: counts.rows,
      };
    }),

  validate_logical_backup: params => {
    const validation = validateBackupPayload(params.p_payload);
    return Promise.resolve(validation);
  },

  import_logical_backup: params =>
    mutateGuestDb(db => {
      const validation = validateBackupPayload(params.p_payload);
      if (!validation.valid) throw new Error(validation.error ?? 'Respaldo inválido.');
      const backups = getTable(db, 'backups');
      const now = new Date();
      const stamp = now.toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
      const backup = {
        id: nextRowId(backups),
        codigo: `BK-${stamp}`,
        nombre_archivo: params.p_nombre_archivo ?? `respaldo-importado-${stamp}.json`,
        fecha_creacion: now.toISOString(),
        tamano_bytes: JSON.stringify(params.p_payload ?? {}).length,
        ubicacion: 'Archivo importado',
        estado: 'Válido',
        tipo: 'Importado',
        checksum: validation.checksum,
        created_by: 1,
        payload: params.p_payload,
      };
      backups.push(backup);
      return cloneGuestRow(backup);
    }),

  restore_logical_backup: params =>
    mutateGuestDb(db => {
      const backupId = Number(params.p_backup_id);
      const backups = getTable(db, 'backups');
      const backup = backups.find(row => Number(row.id) === backupId);
      if (!backup) throw new Error('Respaldo no encontrado.');
      const payload = backup.payload;
      const validation = validateBackupPayload(payload);
      if (!validation.valid) throw new Error(validation.error ?? 'Respaldo inválido.');

      let tablesRestored = 0;
      let rowsRestored = 0;
      for (const [name, rows] of Object.entries(payload.tables as Record<string, any[]>)) {
        if (name === 'backups') continue;
        db[name] = cloneGuestRow(rows);
        tablesRestored += 1;
        rowsRestored += rows.length;
      }

      backup.estado = 'Restaurado';
      backup.restored_at = new Date().toISOString();
      backup.restored_by = 1;
      backup.restore_detail = `Restauración demo: ${tablesRestored} tablas, ${rowsRestored} filas`;
      return { tables: tablesRestored, rows: rowsRestored };
    }),

  delete_logical_backup: params =>
    mutateGuestDb(db => {
      const backupId = Number(params.p_backup_id);
      db.backups = getTable(db, 'backups').filter(row => Number(row.id) !== backupId);
      return true;
    }),

  update_backup_policy: params =>
    mutateGuestDb(db => {
      const policies = getTable(db, 'backup_policies');
      let policy = policies.find(row => Number(row.id) === 1);
      if (!policy) {
        policy = { id: 1 };
        policies.push(policy);
      }
      policy.frecuencia_horas = Number(params.p_frecuencia_horas ?? 24);
      policy.retencion_dias = Number(params.p_retencion_dias ?? 30);
      policy.activo = Boolean(params.p_activo ?? true);
      policy.updated_at = new Date().toISOString();
      policy.updated_by = 1;
      return cloneGuestRow(policy);
    }),

  get_employee_directory: () =>
    loadGuestDb().then(db =>
      getTable(db, 'empleados').map(employee => ({
        id: Number(employee.id),
        nombres: employee.nombres,
        apellidos: employee.apellidos,
      })),
    ),

  update_security_policies: params =>
    mutateGuestDb(db => {
      const policies = getTable(db, 'security_policies');
      let policy = policies.find(row => Number(row.id) === 1);
      if (!policy) {
        policy = { id: 1 };
        policies.push(policy);
      }
      policy.max_failed_attempts = Number(params.p_max_failed_attempts ?? 3);
      policy.lockout_minutes = Number(params.p_lockout_minutes ?? 15);
      policy.password_change_days = Number(params.p_password_change_days ?? 90);
      return cloneGuestRow(policy);
    }),

  log_audit: params =>
    mutateGuestDb(db => {
      const audits = getTable(db, 'auditoria_sesion');
      const entry = {
        id: nextRowId(audits),
        id_empleado: 1,
        tipo_accion: params.p_tipo_accion ?? 'LOGIN',
        detalle: params.p_detalle ?? '',
        fecha: new Date().toISOString(),
      };
      audits.push(entry);
      return cloneGuestRow(entry);
    }),
};

const guestAuth = {
  getSession: async () => ({ data: { session: null }, error: null }),
  onAuthStateChange: (_callback: (...args: any[]) => void) => ({
    data: { subscription: { unsubscribe: () => {} } },
  }),
  signOut: async () => ({ error: null }),
  signInWithPassword: async () => ({
    data: { user: null, session: null },
    error: { message: 'La sesión de invitado no usa autenticación real.' },
  }),
  updateUser: async () => ({ data: { user: null }, error: null }),
  resetPasswordForEmail: async () => ({
    data: null,
    error: { message: 'La recuperación de contraseña no está disponible en modo invitado.' },
  }),
};

const guestFunctions = {
  async invoke(name: string, options?: { body?: Record<string, any> }) {
    const body = options?.body ?? {};
    try {
      const data = await mutateGuestDb(db => {
        const employees = getTable(db, 'empleados');

        if (name === 'admin-create-employee') {
          const employee = {
            id: nextRowId(employees),
            id_cargo: Number(body.id_cargo),
            nombres: body.nombres,
            apellidos: body.apellidos,
            documento_identidad: body.documento_identidad,
            usuario: body.usuario,
            email: body.email,
            estado: Boolean(body.estado ?? true),
            created_at: new Date().toISOString(),
            modulos: Array.isArray(body.modulos) ? [...body.modulos] : [],
          };
          employees.push(employee);
          return { employee: cloneGuestRow(employee) };
        }

        if (name === 'admin-update-employee') {
          const employeeId = Number(body.employee_id);
          const employee = employees.find(row => Number(row.id) === employeeId);
          if (!employee) throw new Error('Usuario no encontrado.');
          const fields = [
            'id_cargo',
            'nombres',
            'apellidos',
            'documento_identidad',
            'usuario',
            'email',
            'estado',
            'modulos',
          ];
          for (const field of fields) {
            if (field in body && body[field] !== undefined) {
              employee[field] = body[field];
            }
          }
          return { success: true, employee: cloneGuestRow(employee) };
        }

        if (name === 'admin-delete-employee') {
          const employeeId = Number(body.employee_id);
          db.empleados = employees.filter(row => Number(row.id) !== employeeId);
          return { success: true };
        }

        return { success: true };
      });
      return { data, error: null };
    } catch (error) {
      return {
        data: null,
        error: {
          message: error instanceof Error ? error.message : 'Error en modo invitado.',
        },
      };
    }
  },
};

export interface GuestClient {
  from: (table: string) => GuestQueryBuilder;
  rpc: (
    name: string,
    params?: Record<string, any>,
  ) => Promise<{ data: any; error: { message: string } | null }>;
  functions: typeof guestFunctions;
  auth: typeof guestAuth;
}

let guestClient: GuestClient | null = null;

export function createGuestClient(): GuestClient {
  if (guestClient) return guestClient;
  guestClient = {
    from: tableName => new GuestQueryBuilder(tableName),
    rpc: async (name, params = {}) => {
      const handler = rpcHandlers[name];
      if (!handler) {
        return { data: null, error: null };
      }
      try {
        const data = await handler(params);
        return { data, error: null };
      } catch (error) {
        return {
          data: null,
          error: {
            message: error instanceof Error ? error.message : 'Error en modo invitado.',
          },
        };
      }
    },
    functions: guestFunctions,
    auth: guestAuth,
  };
  return guestClient;
}
