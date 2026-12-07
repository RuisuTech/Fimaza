-- ==========================================================
-- Fimaza - Modelo físico MySQL 8 (entregable académico)
-- Réplica del modelo normalizado que usa la aplicación.
-- Nota: el runtime usa PostgreSQL (Supabase) por Auth/RLS/Edge Functions.
-- ==========================================================

CREATE DATABASE IF NOT EXISTS bdfimaza
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE bdfimaza;

-- Catálogos maestros
CREATE TABLE IF NOT EXISTS cargos (
  id BIGINT NOT NULL PRIMARY KEY,
  nombre_cargo VARCHAR(60) NOT NULL,
  descripcion VARCHAR(255) NULL,
  estado BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS marcas (
  id BIGINT NOT NULL PRIMARY KEY,
  nombre_marca VARCHAR(80) NOT NULL UNIQUE,
  estado BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categorias (
  id BIGINT NOT NULL PRIMARY KEY,
  nombre_categoria VARCHAR(80) NOT NULL UNIQUE,
  descripcion VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS generos (
  id BIGINT NOT NULL PRIMARY KEY,
  nombre_genero VARCHAR(60) NOT NULL UNIQUE,
  estado BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tallas (
  id BIGINT NOT NULL PRIMARY KEY,
  numero_talla VARCHAR(10) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS colores (
  id BIGINT NOT NULL PRIMARY KEY,
  nombre_color VARCHAR(60) NOT NULL UNIQUE
) ENGINE=InnoDB;

-- Personas y acceso
CREATE TABLE IF NOT EXISTS clientes (
  id BIGINT NOT NULL PRIMARY KEY,
  codigo VARCHAR(30) NULL UNIQUE,
  nombres VARCHAR(150) NOT NULL,
  apellidos VARCHAR(80) NULL,
  direccion VARCHAR(255) NULL,
  ruc VARCHAR(11) NULL UNIQUE,
  dni VARCHAR(8) NULL UNIQUE,
  tipo_cliente VARCHAR(20) NOT NULL,
  telefono VARCHAR(20) NULL,
  correo VARCHAR(100) NULL,
  estado BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT chk_clientes_tipo CHECK (tipo_cliente IN ('Persona', 'Empresa')),
  CONSTRAINT chk_clientes_documento CHECK (
    (tipo_cliente = 'Persona' AND dni IS NOT NULL) OR
    (tipo_cliente = 'Empresa' AND ruc IS NOT NULL)
  )
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS proveedores (
  id BIGINT NOT NULL PRIMARY KEY,
  ruc VARCHAR(11) NOT NULL UNIQUE,
  razon_social VARCHAR(150) NOT NULL,
  contacto VARCHAR(150) NULL,
  telefono VARCHAR(20) NULL,
  direccion VARCHAR(255) NULL,
  email VARCHAR(100) NULL,
  estado BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS empleados (
  id BIGINT NOT NULL PRIMARY KEY,
  auth_user_id CHAR(36) NULL UNIQUE,
  id_cargo BIGINT NOT NULL,
  nombres VARCHAR(80) NOT NULL,
  apellidos VARCHAR(80) NOT NULL,
  documento_identidad VARCHAR(20) NOT NULL UNIQUE,
  usuario VARCHAR(30) NULL UNIQUE,
  email VARCHAR(100) NULL UNIQUE,
  estado BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_empleados_cargo FOREIGN KEY (id_cargo) REFERENCES cargos(id)
) ENGINE=InnoDB;

-- Productos e inventario
CREATE TABLE IF NOT EXISTS productos (
  id BIGINT NOT NULL PRIMARY KEY,
  id_marca BIGINT NOT NULL,
  id_categoria BIGINT NOT NULL,
  id_genero BIGINT NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  descripcion VARCHAR(255) NULL,
  fecha_vencimiento DATE NULL,
  estado BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_productos_marca FOREIGN KEY (id_marca) REFERENCES marcas(id),
  CONSTRAINT fk_productos_categoria FOREIGN KEY (id_categoria) REFERENCES categorias(id),
  CONSTRAINT fk_productos_genero FOREIGN KEY (id_genero) REFERENCES generos(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS producto_variantes (
  id BIGINT NOT NULL PRIMARY KEY,
  id_producto BIGINT NOT NULL,
  id_talla BIGINT NOT NULL,
  id_color BIGINT NOT NULL,
  codigo_barras VARCHAR(60) NULL UNIQUE,
  precio_compra DECIMAL(12,2) NOT NULL DEFAULT 0,
  precio_venta DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_variantes_producto FOREIGN KEY (id_producto) REFERENCES productos(id) ON DELETE CASCADE,
  CONSTRAINT fk_variantes_talla FOREIGN KEY (id_talla) REFERENCES tallas(id),
  CONSTRAINT fk_variantes_color FOREIGN KEY (id_color) REFERENCES colores(id),
  CONSTRAINT uq_variante_combinacion UNIQUE (id_producto, id_talla, id_color)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventario (
  id BIGINT NOT NULL PRIMARY KEY,
  id_variante BIGINT NOT NULL UNIQUE,
  stock_actual INT NOT NULL DEFAULT 0,
  stock_minimo INT NOT NULL DEFAULT 0,
  stock_maximo INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_inventario_variante FOREIGN KEY (id_variante) REFERENCES producto_variantes(id) ON DELETE CASCADE,
  CONSTRAINT chk_inventario_stock CHECK (stock_actual >= 0 AND stock_minimo >= 0 AND stock_maximo >= 0)
) ENGINE=InnoDB;

-- Ventas
CREATE TABLE IF NOT EXISTS ventas (
  id BIGINT NOT NULL PRIMARY KEY,
  id_cliente BIGINT NULL,
  id_empleado BIGINT NOT NULL,
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  subtotal DECIMAL(12,2) NOT NULL,
  igv DECIMAL(12,2) NOT NULL,
  total DECIMAL(12,2) NOT NULL,
  metodo_pago VARCHAR(30) NOT NULL DEFAULT 'efectivo',
  estado VARCHAR(20) NOT NULL DEFAULT 'Completada',
  comprobante VARCHAR(30) NULL UNIQUE,
  CONSTRAINT fk_ventas_cliente FOREIGN KEY (id_cliente) REFERENCES clientes(id),
  CONSTRAINT fk_ventas_empleado FOREIGN KEY (id_empleado) REFERENCES empleados(id),
  CONSTRAINT chk_ventas_estado CHECK (estado IN ('Completada', 'Anulada'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS venta_detalles (
  id BIGINT NOT NULL PRIMARY KEY,
  id_venta BIGINT NOT NULL,
  id_variante BIGINT NOT NULL,
  cantidad INT NOT NULL,
  precio_unitario DECIMAL(12,2) NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_venta_detalle_venta FOREIGN KEY (id_venta) REFERENCES ventas(id) ON DELETE CASCADE,
  CONSTRAINT fk_venta_detalle_variante FOREIGN KEY (id_variante) REFERENCES producto_variantes(id),
  CONSTRAINT chk_venta_detalle_cantidad CHECK (cantidad > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS movimientos_inventario (
  id BIGINT NOT NULL PRIMARY KEY,
  id_variante BIGINT NOT NULL,
  tipo VARCHAR(10) NOT NULL,
  cantidad INT NOT NULL,
  motivo VARCHAR(150) NULL,
  referencia VARCHAR(100) NULL,
  id_empleado BIGINT NULL,
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mov_variante FOREIGN KEY (id_variante) REFERENCES producto_variantes(id),
  CONSTRAINT fk_mov_empleado FOREIGN KEY (id_empleado) REFERENCES empleados(id),
  CONSTRAINT chk_mov_tipo CHECK (tipo IN ('entrada', 'salida', 'ajuste')),
  CONSTRAINT chk_mov_cantidad CHECK (cantidad > 0)
) ENGINE=InnoDB;

-- Almacén
CREATE TABLE IF NOT EXISTS guias_salida (
  id BIGINT NOT NULL PRIMARY KEY,
  numero VARCHAR(30) NOT NULL UNIQUE,
  fecha DATE NOT NULL,
  motivo VARCHAR(150) NOT NULL,
  referencia VARCHAR(100) NULL,
  id_empleado BIGINT NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'Emitida',
  CONSTRAINT fk_guia_salida_empleado FOREIGN KEY (id_empleado) REFERENCES empleados(id),
  CONSTRAINT chk_guia_salida_estado CHECK (estado IN ('Emitida', 'Anulada'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS guia_salida_detalles (
  id BIGINT NOT NULL PRIMARY KEY,
  id_guia BIGINT NOT NULL,
  id_variante BIGINT NOT NULL,
  cantidad INT NOT NULL,
  CONSTRAINT fk_gsd_guia FOREIGN KEY (id_guia) REFERENCES guias_salida(id) ON DELETE CASCADE,
  CONSTRAINT fk_gsd_variante FOREIGN KEY (id_variante) REFERENCES producto_variantes(id),
  CONSTRAINT chk_gsd_cantidad CHECK (cantidad > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS guias_entrada (
  id BIGINT NOT NULL PRIMARY KEY,
  numero VARCHAR(30) NOT NULL UNIQUE,
  fecha DATE NOT NULL,
  id_orden_compra BIGINT NULL,
  id_proveedor BIGINT NOT NULL,
  observaciones VARCHAR(255) NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'Registrada',
  CONSTRAINT fk_guia_entrada_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedores(id),
  CONSTRAINT chk_guia_entrada_estado CHECK (estado IN ('Registrada'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS guia_entrada_detalles (
  id BIGINT NOT NULL PRIMARY KEY,
  id_guia BIGINT NOT NULL,
  id_variante BIGINT NOT NULL,
  cantidad_esperada INT NOT NULL DEFAULT 0,
  cantidad_recibida INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_ged_guia FOREIGN KEY (id_guia) REFERENCES guias_entrada(id) ON DELETE CASCADE,
  CONSTRAINT fk_ged_variante FOREIGN KEY (id_variante) REFERENCES producto_variantes(id),
  CONSTRAINT chk_ged_cantidades CHECK (cantidad_esperada >= 0 AND cantidad_recibida >= 0)
) ENGINE=InnoDB;

-- Compras
CREATE TABLE IF NOT EXISTS pedidos_compra (
  id BIGINT NOT NULL PRIMARY KEY,
  numero VARCHAR(30) NOT NULL UNIQUE,
  id_proveedor BIGINT NOT NULL,
  fecha DATE NOT NULL,
  fecha_requerida DATE NULL,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  estado VARCHAR(20) NOT NULL DEFAULT 'Borrador',
  CONSTRAINT fk_pedido_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedores(id),
  CONSTRAINT chk_pedido_estado CHECK (estado IN ('Borrador', 'Enviado', 'Atendido'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pedido_compra_detalles (
  id BIGINT NOT NULL PRIMARY KEY,
  id_pedido BIGINT NOT NULL,
  id_variante BIGINT NOT NULL,
  cantidad INT NOT NULL,
  precio_unitario DECIMAL(12,2) NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_pcd_pedido FOREIGN KEY (id_pedido) REFERENCES pedidos_compra(id) ON DELETE CASCADE,
  CONSTRAINT fk_pcd_variante FOREIGN KEY (id_variante) REFERENCES producto_variantes(id),
  CONSTRAINT chk_pcd_cantidad CHECK (cantidad > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cotizaciones_compra (
  id BIGINT NOT NULL PRIMARY KEY,
  numero VARCHAR(30) NOT NULL UNIQUE,
  id_proveedor BIGINT NOT NULL,
  fecha DATE NOT NULL,
  valida_hasta DATE NULL,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  estado VARCHAR(20) NOT NULL DEFAULT 'Pendiente',
  CONSTRAINT fk_cotizacion_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedores(id),
  CONSTRAINT chk_cotizacion_estado CHECK (estado IN ('Pendiente', 'Aceptada', 'Rechazada'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cotizacion_detalles (
  id BIGINT NOT NULL PRIMARY KEY,
  id_cotizacion BIGINT NOT NULL,
  id_variante BIGINT NOT NULL,
  cantidad INT NOT NULL,
  precio_unitario DECIMAL(12,2) NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_cd_cotizacion FOREIGN KEY (id_cotizacion) REFERENCES cotizaciones_compra(id) ON DELETE CASCADE,
  CONSTRAINT fk_cd_variante FOREIGN KEY (id_variante) REFERENCES producto_variantes(id),
  CONSTRAINT chk_cd_cantidad CHECK (cantidad > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ordenes_compra (
  id BIGINT NOT NULL PRIMARY KEY,
  numero VARCHAR(30) NOT NULL UNIQUE,
  id_cotizacion BIGINT NULL,
  id_proveedor BIGINT NOT NULL,
  fecha DATE NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  igv DECIMAL(12,2) NOT NULL,
  total DECIMAL(12,2) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'Emitida',
  CONSTRAINT fk_orden_cotizacion FOREIGN KEY (id_cotizacion) REFERENCES cotizaciones_compra(id),
  CONSTRAINT fk_orden_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedores(id),
  CONSTRAINT chk_orden_estado CHECK (estado IN ('Emitida', 'Recibida', 'Pagada'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orden_compra_detalles (
  id BIGINT NOT NULL PRIMARY KEY,
  id_orden BIGINT NOT NULL,
  id_variante BIGINT NOT NULL,
  cantidad INT NOT NULL,
  precio_unitario DECIMAL(12,2) NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_ocd_orden FOREIGN KEY (id_orden) REFERENCES ordenes_compra(id) ON DELETE CASCADE,
  CONSTRAINT fk_ocd_variante FOREIGN KEY (id_variante) REFERENCES producto_variantes(id),
  CONSTRAINT chk_ocd_cantidad CHECK (cantidad > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS facturas_compra (
  id BIGINT NOT NULL PRIMARY KEY,
  serie VARCHAR(10) NOT NULL,
  numero VARCHAR(20) NOT NULL,
  id_orden_compra BIGINT NULL,
  id_proveedor BIGINT NOT NULL,
  fecha_emision DATE NOT NULL,
  fecha_vencimiento DATE NULL,
  base_imponible DECIMAL(12,2) NOT NULL DEFAULT 0,
  igv DECIMAL(12,2) NOT NULL DEFAULT 0,
  monto DECIMAL(12,2) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'Pendiente',
  CONSTRAINT fk_factura_orden FOREIGN KEY (id_orden_compra) REFERENCES ordenes_compra(id),
  CONSTRAINT fk_factura_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedores(id),
  CONSTRAINT uq_factura_proveedor_numero UNIQUE (id_proveedor, serie, numero),
  CONSTRAINT chk_factura_estado CHECK (estado IN ('Pendiente', 'Pagada', 'Vencida'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS factura_compra_detalles (
  id BIGINT NOT NULL PRIMARY KEY,
  id_factura BIGINT NOT NULL,
  id_variante BIGINT NOT NULL,
  cantidad INT NOT NULL,
  precio_unitario DECIMAL(12,2) NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_factura_detalle_factura FOREIGN KEY (id_factura) REFERENCES facturas_compra(id) ON DELETE CASCADE,
  CONSTRAINT fk_factura_detalle_variante FOREIGN KEY (id_variante) REFERENCES producto_variantes(id),
  CONSTRAINT chk_factura_detalle_cantidad CHECK (cantidad > 0),
  CONSTRAINT chk_factura_detalle_precio CHECK (precio_unitario >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS backups (
  id BIGINT NOT NULL PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  nombre_archivo VARCHAR(255) NOT NULL,
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  tamano_bytes BIGINT NOT NULL DEFAULT 0,
  ubicacion VARCHAR(255) NOT NULL DEFAULT 'Supabase · PostgreSQL (respaldo lógico)',
  estado VARCHAR(20) NOT NULL DEFAULT 'Válido',
  tipo VARCHAR(20) NOT NULL DEFAULT 'Manual',
  checksum VARCHAR(64) NULL,
  payload JSON NOT NULL,
  created_by BIGINT NULL,
  restored_at DATETIME NULL,
  restored_by BIGINT NULL,
  restore_detail TEXT NULL,
  CONSTRAINT fk_backup_created_by FOREIGN KEY (created_by) REFERENCES empleados(id),
  CONSTRAINT fk_backup_restored_by FOREIGN KEY (restored_by) REFERENCES empleados(id),
  CONSTRAINT chk_backup_estado CHECK (estado IN ('Válido', 'Inválido', 'Restaurado', 'Error')),
  CONSTRAINT chk_backup_tipo CHECK (tipo IN ('Manual', 'Automático', 'Importado'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS backup_policies (
  id INT NOT NULL PRIMARY KEY DEFAULT 1,
  frecuencia_horas INT NOT NULL DEFAULT 24,
  retencion_dias INT NOT NULL DEFAULT 30,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by BIGINT NULL,
  CONSTRAINT fk_backup_policy_user FOREIGN KEY (updated_by) REFERENCES empleados(id),
  CONSTRAINT chk_backup_frecuencia CHECK (frecuencia_horas BETWEEN 1 AND 168),
  CONSTRAINT chk_backup_retencion CHECK (retencion_dias BETWEEN 1 AND 3650)
) ENGINE=InnoDB;

-- Operación y auditoría
CREATE TABLE IF NOT EXISTS auditoria_sesion (
  id BIGINT NOT NULL PRIMARY KEY,
  id_empleado BIGINT NOT NULL,
  tipo_accion VARCHAR(60) NOT NULL,
  detalle TEXT NOT NULL,
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_auditoria_empleado FOREIGN KEY (id_empleado) REFERENCES empleados(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_errors (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  message TEXT NOT NULL,
  stack TEXT NULL,
  component_stack TEXT NULL,
  route VARCHAR(500) NULL,
  user_agent VARCHAR(500) NULL,
  user_id CHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_attempts (
  identifier VARCHAR(150) NOT NULL PRIMARY KEY,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Índices
CREATE INDEX idx_empleados_cargo ON empleados(id_cargo);
CREATE INDEX idx_productos_marca ON productos(id_marca);
CREATE INDEX idx_productos_categoria ON productos(id_categoria);
CREATE INDEX idx_productos_genero ON productos(id_genero);
CREATE INDEX idx_variantes_producto ON producto_variantes(id_producto);
CREATE INDEX idx_inventario_variante ON inventario(id_variante);
CREATE INDEX idx_auditoria_empleado ON auditoria_sesion(id_empleado);
CREATE INDEX idx_ventas_cliente ON ventas(id_cliente);
CREATE INDEX idx_venta_detalles_venta ON venta_detalles(id_venta);
CREATE INDEX idx_movimientos_variante ON movimientos_inventario(id_variante);
CREATE INDEX idx_gsd_guia ON guia_salida_detalles(id_guia);
CREATE INDEX idx_ged_guia ON guia_entrada_detalles(id_guia);
CREATE INDEX idx_pcd_pedido ON pedido_compra_detalles(id_pedido);
CREATE INDEX idx_cd_cotizacion ON cotizacion_detalles(id_cotizacion);
CREATE INDEX idx_ocd_orden ON orden_compra_detalles(id_orden);
