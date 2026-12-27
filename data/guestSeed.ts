export type GuestDatabase = Record<string, any[]>;

const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
const daysAhead = (days: number) => new Date(Date.now() + days * 86400000).toISOString();
const dateAgo = (days: number) => daysAgo(days).slice(0, 10);
const dateAhead = (days: number) => daysAhead(days).slice(0, 10);

const placeholderImage = (label: string) =>
  `https://placehold.co/600x400/EFF6FF/1D4ED8?text=${encodeURIComponent(label)}`;

const seedProducts = [
  {
    id: 1,
    id_marca: 1,
    id_categoria: 1,
    id_genero: 1,
    nombre: 'Nike Air Zoom Pegasus 41',
    descripcion: 'Zapatilla de running con amortiguación ReactX para entrenamientos diarios.',
    estado: true,
  },
  {
    id: 2,
    id_marca: 2,
    id_categoria: 1,
    id_genero: 3,
    nombre: 'Adidas Ultraboost Light',
    descripcion: 'Running liviana con espuma Light BOOST y retorno de energía.',
    estado: true,
  },
  {
    id: 3,
    id_marca: 3,
    id_categoria: 2,
    id_genero: 3,
    nombre: 'New Balance 550',
    descripcion: 'Sneaker retro de caña baja para uso urbano y casual.',
    estado: true,
  },
  {
    id: 4,
    id_marca: 4,
    id_categoria: 2,
    id_genero: 3,
    nombre: 'Puma Suede Classic',
    descripcion: 'Clásico en gamuza con suela de goma y silueta atemporal.',
    estado: false,
  },
  {
    id: 5,
    id_marca: 5,
    id_categoria: 2,
    id_genero: 1,
    nombre: 'Reebok Club C 85',
    descripcion: 'Zapatilla casual de cuero con diseño minimalista.',
    estado: true,
  },
  {
    id: 6,
    id_marca: 6,
    id_categoria: 2,
    id_genero: 3,
    nombre: 'Converse Chuck Taylor All Star',
    descripcion: 'Lona clásica con puntera y suela de goma vulcanizada.',
    estado: true,
  },
  {
    id: 7,
    id_marca: 7,
    id_categoria: 6,
    id_genero: 3,
    nombre: 'Vans Old Skool',
    descripcion: 'Skate shoe de caña baja con franja lateral característica.',
    estado: true,
  },
  {
    id: 8,
    id_marca: 8,
    id_categoria: 1,
    id_genero: 1,
    nombre: 'Under Armour HOVR Infinite 5',
    descripcion: 'Running de larga distancia con tecnología HOVR.',
    estado: true,
  },
  {
    id: 9,
    id_marca: 1,
    id_categoria: 2,
    id_genero: 3,
    nombre: "Nike Air Force 1 '07",
    descripcion: 'Ícono del streetwear con cuero premium y amortiguación Air.',
    estado: true,
  },
  {
    id: 10,
    id_marca: 2,
    id_categoria: 2,
    id_genero: 3,
    nombre: 'Adidas Samba OG',
    descripcion: 'Zapatilla de perfil bajo con gamuza y suela gum.',
    estado: true,
  },
].map(product => ({
  ...product,
  fecha_vencimiento: null,
  imagen_url: placeholderImage(product.nombre),
}));

const seedVariants = [
  { id: 1, id_producto: 1, id_talla: 8, id_color: 1, codigo_barras: 'FIM-NK-PEG41-42', precio_compra: 260, precio_venta: 429.9 },
  { id: 2, id_producto: 2, id_talla: 6, id_color: 2, codigo_barras: 'FIM-AD-UBL-40', precio_compra: 310, precio_venta: 519.9 },
  { id: 3, id_producto: 3, id_talla: 5, id_color: 9, codigo_barras: 'FIM-NB-550-39', precio_compra: 230, precio_venta: 389.9 },
  { id: 4, id_producto: 4, id_talla: 7, id_color: 3, codigo_barras: 'FIM-PM-SUE-41', precio_compra: 160, precio_venta: 279.9 },
  { id: 5, id_producto: 5, id_talla: 9, id_color: 2, codigo_barras: 'FIM-RB-CLUB-43', precio_compra: 180, precio_venta: 299.9 },
  { id: 6, id_producto: 6, id_talla: 4, id_color: 1, codigo_barras: 'FIM-CV-CT-38', precio_compra: 110, precio_venta: 199.9 },
  { id: 7, id_producto: 7, id_talla: 8, id_color: 4, codigo_barras: 'FIM-VN-OS-42', precio_compra: 140, precio_venta: 249.9 },
  { id: 8, id_producto: 8, id_talla: 10, id_color: 6, codigo_barras: 'FIM-UA-HOVR-44', precio_compra: 280, precio_venta: 459.9 },
  { id: 9, id_producto: 9, id_talla: 6, id_color: 2, codigo_barras: 'FIM-NK-AF1-40', precio_compra: 270, precio_venta: 449.9 },
  { id: 10, id_producto: 10, id_talla: 7, id_color: 5, codigo_barras: 'FIM-AD-SAMBA-41', precio_compra: 240, precio_venta: 399.9 },
];

const seedInventory = [
  { id: 1, id_variante: 1, stock_actual: 14, stock_minimo: 5, stock_maximo: 30 },
  { id: 2, id_variante: 2, stock_actual: 6, stock_minimo: 4, stock_maximo: 24 },
  { id: 3, id_variante: 3, stock_actual: 3, stock_minimo: 5, stock_maximo: 20 },
  { id: 4, id_variante: 4, stock_actual: 9, stock_minimo: 3, stock_maximo: 18 },
  { id: 5, id_variante: 5, stock_actual: 0, stock_minimo: 4, stock_maximo: 16 },
  { id: 6, id_variante: 6, stock_actual: 22, stock_minimo: 6, stock_maximo: 40 },
  { id: 7, id_variante: 7, stock_actual: 11, stock_minimo: 4, stock_maximo: 28 },
  { id: 8, id_variante: 8, stock_actual: 5, stock_minimo: 4, stock_maximo: 20 },
  { id: 9, id_variante: 9, stock_actual: 8, stock_minimo: 4, stock_maximo: 22 },
  { id: 10, id_variante: 10, stock_actual: 4, stock_minimo: 5, stock_maximo: 18 },
];

const seedClients = [
  { id: 1, codigo: 'C001', nombres: 'Ana', apellidos: 'Quispe', direccion: 'Av. Arequipa 123, Lima', ruc: null, dni: '45678912', tipo_cliente: 'Persona', telefono: '999111222', correo: 'ana.quispe@example.com', estado: true },
  { id: 2, codigo: 'C002', nombres: 'Carlos', apellidos: 'Mendoza', direccion: 'Jr. Puno 456, Lima', ruc: null, dni: '41234567', tipo_cliente: 'Persona', telefono: '988222333', correo: 'carlos.mendoza@example.com', estado: true },
  { id: 3, codigo: 'C003', nombres: 'Luis', apellidos: 'Ramírez', direccion: 'Calle Los Pinos 789, Surco', ruc: null, dni: '70112233', tipo_cliente: 'Persona', telefono: '977333444', correo: 'luis.ramirez@example.com', estado: true },
  { id: 4, codigo: 'C004', nombres: 'Comercial Textiles del Sur SAC', apellidos: null, direccion: 'Av. Industrial 210, Ate', ruc: '20511223344', dni: null, tipo_cliente: 'Empresa', telefono: '944444555', correo: 'compras@textilesdelsur.pe', estado: true },
  { id: 5, codigo: 'C005', nombres: 'María', apellidos: 'Fernández', direccion: 'Av. Brasil 980, Jesús María', ruc: null, dni: '44556677', tipo_cliente: 'Persona', telefono: '966555444', correo: 'maria.fernandez@example.com', estado: false },
];

const seedSuppliers = [
  { id: 1, ruc: '20512345671', razon_social: 'Distribuidora Calzado Andino SAC', contacto: 'Miguel Salazar', telefono: '987654321', direccion: 'Av. Larco 450, Lima', email: 'ventas@calzadoandino.pe', estado: true },
  { id: 2, ruc: '20598765432', razon_social: 'Importaciones Sport Perú EIRL', contacto: 'Rosa Medina', telefono: '976543210', direccion: 'Av. Colonial 1200, Callao', email: 'contacto@sportperu.pe', estado: true },
  { id: 3, ruc: '20456789123', razon_social: 'Comercial Deportiva Sur SAC', contacto: 'Jorge Paredes', telefono: '965432109', direccion: 'Av. Los Proceres 301, Arequipa', email: 'pedidos@deportivasur.pe', estado: true },
];

const seedBrands = [
  { id: 1, nombre_marca: 'Nike', estado: true },
  { id: 2, nombre_marca: 'Adidas', estado: true },
  { id: 3, nombre_marca: 'New Balance', estado: true },
  { id: 4, nombre_marca: 'Puma', estado: true },
  { id: 5, nombre_marca: 'Reebok', estado: true },
  { id: 6, nombre_marca: 'Converse', estado: true },
  { id: 7, nombre_marca: 'Vans', estado: true },
  { id: 8, nombre_marca: 'Under Armour', estado: true },
];

const seedCategories = [
  { id: 1, nombre_categoria: 'Running', descripcion: 'Zapatillas para correr' },
  { id: 2, nombre_categoria: 'Casual', descripcion: 'Uso diario' },
  { id: 3, nombre_categoria: 'Basketball', descripcion: 'Baloncesto' },
  { id: 4, nombre_categoria: 'Football', descripcion: 'Fútbol' },
  { id: 5, nombre_categoria: 'Training', descripcion: 'Entrenamiento' },
  { id: 6, nombre_categoria: 'Skate', descripcion: 'Skateboarding' },
];

const seedGenders = [
  { id: 1, nombre_genero: 'Hombre', estado: true },
  { id: 2, nombre_genero: 'Mujer', estado: true },
  { id: 3, nombre_genero: 'Unisex', estado: true },
  { id: 4, nombre_genero: 'Niño', estado: true },
  { id: 5, nombre_genero: 'Niña', estado: true },
];

const seedSizes = [
  { id: 1, numero_talla: '35' },
  { id: 2, numero_talla: '36' },
  { id: 3, numero_talla: '37' },
  { id: 4, numero_talla: '38' },
  { id: 5, numero_talla: '39' },
  { id: 6, numero_talla: '40' },
  { id: 7, numero_talla: '41' },
  { id: 8, numero_talla: '42' },
  { id: 9, numero_talla: '43' },
  { id: 10, numero_talla: '44' },
  { id: 11, numero_talla: '45' },
];

const seedColors = [
  { id: 1, nombre_color: 'Negro' },
  { id: 2, nombre_color: 'Blanco' },
  { id: 3, nombre_color: 'Rojo' },
  { id: 4, nombre_color: 'Azul' },
  { id: 5, nombre_color: 'Verde' },
  { id: 6, nombre_color: 'Gris' },
  { id: 7, nombre_color: 'Rosa' },
  { id: 8, nombre_color: 'Naranja' },
  { id: 9, nombre_color: 'Beige' },
];

const seedCargos = [
  { id: 1, nombre_cargo: 'Administrador', descripcion: 'Acceso completo al sistema', estado: true },
  { id: 2, nombre_cargo: 'Vendedor', descripcion: 'Registro de ventas y consulta de inventario', estado: true },
  { id: 3, nombre_cargo: 'Almacenero', descripcion: 'Gestión de inventario', estado: true },
  { id: 4, nombre_cargo: 'Jefe de Ventas', descripcion: 'Supervisión de ventas y reportes', estado: true },
];

const seedEmployees = [
  { id: 1, id_cargo: 1, nombres: 'Invitado', apellidos: 'Demo', documento_identidad: '00000001', usuario: 'invitado', email: 'invitado@fimaza.local', estado: true, created_at: daysAgo(30), modulos: ['Ventas', 'Compras', 'Almacen'] },
  { id: 2, id_cargo: 2, nombres: 'María', apellidos: 'Torres', documento_identidad: '70123456', usuario: 'maria.torres', email: 'maria.torres@fimaza.local', estado: true, created_at: daysAgo(24), modulos: ['Ventas'] },
  { id: 3, id_cargo: 3, nombres: 'Luis', apellidos: 'Ramírez', documento_identidad: '70987654', usuario: 'luis.ramirez', email: 'luis.ramirez@fimaza.local', estado: true, created_at: daysAgo(18), modulos: ['Almacen'] },
  { id: 4, id_cargo: 4, nombres: 'Sofía', apellidos: 'Vega', documento_identidad: '70887766', usuario: 'sofia.vega', email: 'sofia.vega@fimaza.local', estado: true, created_at: daysAgo(12), modulos: ['Ventas'] },
];

const seedSales = [
  { id: 1, id_cliente: 1, id_empleado: 2, fecha: daysAgo(0), subtotal: 429.9, descuento: 0, igv: 77.38, total: 507.28, metodo_pago: 'efectivo', estado: 'Completada', comprobante: 'B001-00000001' },
  { id: 2, id_cliente: 2, id_empleado: 2, fecha: daysAgo(1), subtotal: 399.8, descuento: 20, igv: 68.36, total: 448.16, metodo_pago: 'yape', estado: 'Completada', comprobante: 'B001-00000002' },
  { id: 3, id_cliente: 3, id_empleado: 2, fecha: daysAgo(3), subtotal: 249.9, descuento: 0, igv: 44.98, total: 294.88, metodo_pago: 'tarjeta', estado: 'Completada', comprobante: 'B001-00000003' },
  { id: 4, id_cliente: 4, id_empleado: 4, fecha: daysAgo(4), subtotal: 449.9, descuento: 0, igv: 80.98, total: 530.88, metodo_pago: 'transferencia', estado: 'Completada', comprobante: 'B001-00000004' },
];

const seedSaleDetails = [
  { id: 1, id_venta: 1, id_variante: 1, cantidad: 1, precio_unitario: 429.9, subtotal: 429.9 },
  { id: 2, id_venta: 2, id_variante: 6, cantidad: 2, precio_unitario: 199.9, subtotal: 399.8 },
  { id: 3, id_venta: 3, id_variante: 7, cantidad: 1, precio_unitario: 249.9, subtotal: 249.9 },
  { id: 4, id_venta: 4, id_variante: 9, cantidad: 1, precio_unitario: 449.9, subtotal: 449.9 },
];

const seedMovements = [
  { id: 1, id_variante: 1, tipo: 'entrada', cantidad: 20, motivo: 'Ingreso inicial de temporada', referencia: 'GE-0001', id_empleado: 3, fecha: daysAgo(6) },
  { id: 2, id_variante: 1, tipo: 'salida', cantidad: 1, motivo: 'Venta', referencia: 'B001-00000001', id_empleado: 2, fecha: daysAgo(0) },
  { id: 3, id_variante: 6, tipo: 'salida', cantidad: 2, motivo: 'Venta', referencia: 'B001-00000002', id_empleado: 2, fecha: daysAgo(1) },
  { id: 4, id_variante: 3, tipo: 'ajuste', cantidad: -2, motivo: 'Conteo físico de almacén', referencia: null, id_empleado: 3, fecha: daysAgo(2) },
  { id: 5, id_variante: 9, tipo: 'salida', cantidad: 1, motivo: 'Venta', referencia: 'B001-00000004', id_empleado: 4, fecha: daysAgo(4) },
];

const seedExitGuides = [
  { id: 1, numero: 'GS-0001', fecha: dateAgo(4), motivo: 'Venta', referencia: 'B001-00000004', destinatario: 'Comercial Textiles del Sur SAC', id_empleado: 4, estado: 'Emitida' },
];

const seedExitDetails = [
  { id: 1, id_guia: 1, id_variante: 9, cantidad: 1 },
];

const seedEntryGuides = [
  { id: 1, numero: 'GE-0001', fecha: dateAgo(6), id_orden_compra: 1, id_proveedor: 1, observaciones: 'Ingreso inicial de mercadería demo', estado: 'Registrada' },
];

const seedEntryDetails = [
  { id: 1, id_guia: 1, id_variante: 1, cantidad_esperada: 20, cantidad_recibida: 20 },
];

const seedQuotes = [
  { id: 1, numero: 'COT-0001', id_proveedor: 1, fecha: dateAgo(5), valida_hasta: dateAhead(9), total: 520, estado: 'Aceptada' },
];

const seedQuoteDetails = [
  { id: 1, id_cotizacion: 1, id_variante: 1, cantidad: 2, precio_unitario: 260, subtotal: 520 },
];

const seedPurchaseOrders = [
  { id: 1, numero: 'PC-0001', id_proveedor: 2, fecha: dateAgo(2), fecha_requerida: dateAhead(12), total: 220, estado: 'Enviado' },
];

const seedPurchaseDetails = [
  { id: 1, id_pedido: 1, id_variante: 6, cantidad: 2, precio_unitario: 110, subtotal: 220 },
];

const seedOrders = [
  { id: 1, numero: 'OC-0001', id_cotizacion: 1, id_proveedor: 1, fecha: dateAgo(4), subtotal: 520, igv: 93.6, total: 613.6, estado: 'Recibida' },
];

const seedOrderDetails = [
  { id: 1, id_orden: 1, id_variante: 1, cantidad: 2, precio_unitario: 260, subtotal: 520 },
];

const seedInvoices = [
  { id: 1, serie: 'F001', numero: '000001', id_orden_compra: 1, id_proveedor: 1, fecha_emision: dateAgo(3), fecha_vencimiento: dateAhead(27), base_imponible: 520, igv: 93.6, monto: 613.6, estado: 'Pendiente' },
];

const seedInvoiceDetails = [
  { id: 1, id_factura: 1, id_variante: 1, cantidad: 2, precio_unitario: 260, subtotal: 520 },
];

export function createGuestSeed(): GuestDatabase {
  return {
    marcas: seedBrands.map(item => ({ ...item })),
    categorias: seedCategories.map(item => ({ ...item })),
    generos: seedGenders.map(item => ({ ...item })),
    tallas: seedSizes.map(item => ({ ...item })),
    colores: seedColors.map(item => ({ ...item })),
    cargos: seedCargos.map(item => ({ ...item })),
    productos: seedProducts.map(item => ({ ...item })),
    producto_variantes: seedVariants.map(item => ({ ...item })),
    inventario: seedInventory.map(item => ({ ...item })),
    clientes: seedClients.map(item => ({ ...item })),
    proveedores: seedSuppliers.map(item => ({ ...item })),
    empleados: seedEmployees.map(item => ({ ...item, modulos: [...item.modulos] })),
    ventas: seedSales.map(item => ({ ...item })),
    venta_detalles: seedSaleDetails.map(item => ({ ...item })),
    movimientos_inventario: seedMovements.map(item => ({ ...item })),
    guias_salida: seedExitGuides.map(item => ({ ...item })),
    guia_salida_detalles: seedExitDetails.map(item => ({ ...item })),
    guias_entrada: seedEntryGuides.map(item => ({ ...item })),
    guia_entrada_detalles: seedEntryDetails.map(item => ({ ...item })),
    cotizaciones_compra: seedQuotes.map(item => ({ ...item })),
    cotizacion_detalles: seedQuoteDetails.map(item => ({ ...item })),
    pedidos_compra: seedPurchaseOrders.map(item => ({ ...item })),
    pedido_compra_detalles: seedPurchaseDetails.map(item => ({ ...item })),
    ordenes_compra: seedOrders.map(item => ({ ...item })),
    orden_compra_detalles: seedOrderDetails.map(item => ({ ...item })),
    facturas_compra: seedInvoices.map(item => ({ ...item })),
    factura_compra_detalles: seedInvoiceDetails.map(item => ({ ...item })),
    backups: [],
    backup_policies: [
      { id: 1, frecuencia_horas: 24, retencion_dias: 30, activo: true, updated_at: daysAgo(10), updated_by: 1 },
    ],
    security_policies: [
      { id: 1, max_failed_attempts: 3, lockout_minutes: 15, password_change_days: 90 },
    ],
    auditoria_sesion: [],
  };
}
