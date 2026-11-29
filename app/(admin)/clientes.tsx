import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import AdminTopNav from '@/components/AdminTopNav';
import AlertModal from '@/components/AlertModal';
import AdminSummaryChips from '@/components/AdminSummaryChips';
import ModuleTabs from '@/components/admin/ModuleTabs';
import TableScrollView from '@/components/admin/TableScrollView';
import { gestionTabs } from '@/constants/adminTabs';
import { ADMIN, ADMIN_SHADOW } from '@/constants/adminTheme';
import { useClients } from '@/context/ClientsContext';
import { useAuth } from '@/context/AuthContext';
import { Spacing, BorderRadius, FontSize, FontWeight } from '@/constants/theme';
import { Cliente } from '@/types';
import { clientDisplayName, clientDocument, clientInitials } from '@/lib/clients';

const PALETTE = {
  page: ADMIN.page,
  card: ADMIN.card,
  cardBorder: ADMIN.border,
  cardHeader: ADMIN.cardHeader,
  cardHeaderText: ADMIN.cardHeaderText,
  heading: ADMIN.heading,
  text: ADMIN.text,
  textMuted: ADMIN.textMuted,
  inputBorder: ADMIN.inputBorder,
  active: ADMIN.active,
  white: ADMIN.white,
  tableHead: ADMIN.tableHead,
  rowBorder: ADMIN.rowBorder,
  avatarBg: ADMIN.avatarBg,
  avatarText: ADMIN.avatarText,
};

const CARD_SHADOW = ADMIN_SHADOW;

type FormData = {
  codigo: string;
  nombres: string;
  apellidos: string;
  direccion: string;
  tipo_cliente: string;
  ruc: string;
  dni: string;
  telefono: string;
  correo: string;
  estado: boolean;
};

const EMPTY_FORM: FormData = {
  codigo: '',
  nombres: '',
  apellidos: '',
  direccion: '',
  tipo_cliente: 'Persona',
  ruc: '',
  dni: '',
  telefono: '',
  correo: '',
  estado: true,
};

const TIPO_CLIENTE_OPTIONS = [
  { label: 'Persona', value: 'Persona' },
  { label: 'Empresa', value: 'Empresa' },
];

const ESTADO_OPTIONS = [
  { label: 'Activo', value: true },
  { label: 'Inactivo', value: false },
];

interface SelectOption<T> {
  label: string;
  value: T;
}

interface SelectFieldProps<T> {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
}

function SelectField<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
}: SelectFieldProps<T>) {
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.value === value);

  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        style={styles.select}
        onPress={() => setOpen(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        hitSlop={4}
      >
        <Text style={styles.selectText}>{selected?.label ?? 'Seleccionar'}</Text>
        <Ionicons name="chevron-down" size={16} color={PALETTE.textMuted} />
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.selectOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setOpen(false)}
          />
          <View style={styles.selectMenu}>
            {options.map(option => {
              const isSelected = option.value === value;
              return (
                <TouchableOpacity
                  key={String(option.value)}
                  style={[styles.selectOption, isSelected && styles.selectOptionSelected]}
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                >
                  <Text
                    style={[
                      styles.selectOptionText,
                      isSelected && styles.selectOptionTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                  {isSelected && (
                    <Ionicons name="checkmark" size={16} color={PALETTE.active} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>
    </View>
  );
}

export default function ClientesScreen() {
  const { clients, isLoading, addClient, updateClient, toggleClientStatus, deleteClient } = useClients();
  const { user } = useAuth();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isDesktop = width >= 1024;
  const isMobile = width < 700;

  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [editingClient, setEditingClient] = useState<Cliente | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Cliente | null>(null);
  const [search, setSearch] = useState('');
  const [alertState, setAlertState] = useState<{
    visible: boolean;
    type: 'success' | 'error';
    title: string;
    message: string;
  }>({ visible: false, type: 'error', title: '', message: '' });

  const filteredClients = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return clients;
    return clients.filter(client => {
      const name = clientDisplayName(client).toLowerCase();
      const document = clientDocument(client).toLowerCase();
      return (
        name.includes(query) ||
        (client.nombres ?? '').toLowerCase().includes(query) ||
        (client.apellidos ?? '').toLowerCase().includes(query) ||
        (client.direccion ?? '').toLowerCase().includes(query) ||
        (client.ruc ?? '').includes(query) ||
        (client.dni ?? '').includes(query) ||
        document.includes(query) ||
        (client.tipo_cliente ?? '').toLowerCase().includes(query) ||
        (client.telefono ?? '').includes(query) ||
        (client.correo ?? '').toLowerCase().includes(query)
      );
    });
  }, [clients, search]);

  const companyCount = useMemo(
    () => clients.filter(client => client.tipo_cliente === 'Empresa').length,
    [clients],
  );

  const activeCount = useMemo(
    () => clients.filter(client => client.estado).length,
    [clients],
  );

  const showAlert = (type: 'success' | 'error', title: string, message: string) => {
    setAlertState({ visible: true, type, title, message });
  };

  const handleClear = () => {
    setEditingClient(null);
    setForm(EMPTY_FORM);
  };

  const handleEdit = (client: Cliente) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingClient(client);
    setForm({
      codigo: String(client.codigo ?? client.id),
      nombres: client.nombres,
      apellidos: client.apellidos ?? '',
      direccion: client.direccion ?? '',
      tipo_cliente: client.tipo_cliente ?? 'Persona',
      ruc: client.ruc ?? '',
      dni: client.dni ?? '',
      telefono: client.telefono ?? '',
      correo: client.correo ?? '',
      estado: client.estado,
    });
  };

  const handleSave = async () => {
    const nombres = form.nombres.trim();
    const apellidos = form.apellidos.trim();
    const direccion = form.direccion.trim();
    const tipoCliente = form.tipo_cliente;
    const ruc = form.ruc.trim();
    const dni = form.dni.trim();
    const email = form.correo.trim().toLowerCase();
    const isEmpresa = tipoCliente === 'Empresa';

    if (!nombres || !direccion || !tipoCliente || !email || (!isEmpresa && !apellidos)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert(
        'error',
        'Datos incompletos',
        isEmpresa
          ? 'Completa razón social, dirección, tipo de cliente y correo.'
          : 'Completa nombres, apellidos, dirección, tipo de cliente y correo.',
      );
      return;
    }

    if (isEmpresa) {
      if (!/^\d{11}$/.test(ruc)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showAlert('error', 'RUC inválido', 'El RUC debe tener exactamente 11 dígitos.');
        return;
      }
      if (dni && !/^\d{8}$/.test(dni)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showAlert('error', 'DNI inválido', 'El DNI debe tener exactamente 8 dígitos.');
        return;
      }
    } else {
      if (!/^\d{8}$/.test(dni)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showAlert('error', 'DNI inválido', 'El DNI debe tener exactamente 8 dígitos.');
        return;
      }
      if (ruc && !/^\d{11}$/.test(ruc)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showAlert('error', 'RUC inválido', 'El RUC debe tener exactamente 11 dígitos.');
        return;
      }
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Correo inválido', 'Ingresa un correo electrónico válido.');
      return;
    }

    const duplicated = clients.some(
      client =>
        client.id !== editingClient?.id &&
        ((dni && client.dni === dni) || (ruc && client.ruc === ruc)),
    );

    if (duplicated) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Documento duplicado', 'Ese documento ya está registrado.');
      return;
    }

    const payload = {
      codigo: form.codigo.trim() || undefined,
      nombres,
      apellidos: isEmpresa ? undefined : apellidos,
      direccion,
      tipo_cliente: tipoCliente,
      ruc: ruc || undefined,
      dni: dni || undefined,
      telefono: form.telefono.trim() || undefined,
      correo: email,
      estado: form.estado,
    };

    if (editingClient) {
      const result = await updateClient(editingClient.id, payload);
      if (!result.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showAlert('error', 'No se pudo actualizar', result.error || 'Error al guardar el cliente.');
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showAlert('success', 'Cliente actualizado', 'Los cambios se guardaron correctamente.');
    } else {
      const result = await addClient(payload);
      if (!result.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showAlert('error', 'No se pudo crear', result.error || 'Error al crear el cliente.');
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showAlert('success', 'Cliente creado', 'El cliente se registró correctamente.');
    }

    handleClear();
  };

  const handleDelete = async (client: Cliente) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const result = await deleteClient(client.id);
    if (!result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'No se pudo eliminar', result.error || 'Error al eliminar.');
      return;
    }
    if (editingClient?.id === client.id) handleClear();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showAlert('success', 'Cliente eliminado', 'El cliente se eliminó correctamente.');
  };

  const handleToggleStatus = async (client: Cliente) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const result = await toggleClientStatus(client.id);
    if (!result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'No se pudo cambiar', result.error || 'Error al cambiar el estado.');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showAlert(
      'success',
      client.estado ? 'Cliente desactivado' : 'Cliente activado',
      client.estado
        ? 'El cliente ya no aparecerá al registrar una venta.'
        : 'El cliente vuelve a estar disponible para ventas.',
    );
  };

  return (
    <View style={styles.page}>
      <AdminTopNav active="Gestión" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isMobile && styles.scrollContentMobile,
          { paddingBottom: insets.bottom + Spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <Text accessibilityRole="header" style={[styles.title, isMobile && styles.titleMobile]}>
            Registro de clientes
          </Text>
          <Text style={styles.subtitle}>
            Registra al cliente una sola vez y úsalo en cada venta y boleta.
          </Text>

          <ModuleTabs
            items={gestionTabs('clientes', {
              isAdmin: user?.role === 'admin',
              modules: user?.modules ?? [],
            })}
          />

          <AdminSummaryChips
            items={[
              { label: 'Total', value: clients.length },
              { label: 'Activos', value: activeCount, tone: 'success' },
              { label: 'Empresas', value: companyCount },
            ]}
          />

          <View style={[styles.columns, isDesktop && styles.columnsDesktop]}>
            <View style={[styles.formColumn, isDesktop && styles.formColumnDesktop]}>
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardHeaderText}>
                    {editingClient ? 'FICHA · EDITAR CLIENTE' : 'FICHA · NUEVO CLIENTE'}
                  </Text>
                </View>

                <View style={[styles.formBody, isMobile && styles.formBodyMobile]}>
                  <View style={styles.rowTwo}>
                    <View style={styles.rowHalf}>
                      <Text style={styles.label}>Código</Text>
                      <TextInput
                        style={[styles.input, styles.inputReadonly]}
                        value={form.codigo}
                        editable={false}
                        placeholder="Se genera al guardar"
                        placeholderTextColor={PALETTE.textMuted}
                        underlineColorAndroid="transparent"
                      />
                    </View>
                    <View style={styles.rowHalf}>
                      <SelectField
                        label="Tipo de cliente"
                        value={form.tipo_cliente}
                        options={TIPO_CLIENTE_OPTIONS}
                        onChange={value => setForm(prev => ({ ...prev, tipo_cliente: value }))}
                      />
                    </View>
                  </View>

                  {form.tipo_cliente === 'Empresa' ? (
                    <View>
                      <Text style={styles.label}>Razón social</Text>
                      <TextInput
                        style={styles.input}
                        value={form.nombres}
                        onChangeText={value => setForm(prev => ({ ...prev, nombres: value }))}
                        maxLength={150}
                        underlineColorAndroid="transparent"
                        selectionColor={PALETTE.active}
                      />
                    </View>
                  ) : (
                    <View style={styles.rowTwo}>
                      <View style={styles.rowHalf}>
                        <Text style={styles.label}>Nombres</Text>
                        <TextInput
                          style={styles.input}
                          value={form.nombres}
                          onChangeText={value => setForm(prev => ({ ...prev, nombres: value }))}
                          maxLength={80}
                          underlineColorAndroid="transparent"
                          selectionColor={PALETTE.active}
                        />
                      </View>
                      <View style={styles.rowHalf}>
                        <Text style={styles.label}>Apellidos</Text>
                        <TextInput
                          style={styles.input}
                          value={form.apellidos}
                          onChangeText={value => setForm(prev => ({ ...prev, apellidos: value }))}
                          maxLength={80}
                          underlineColorAndroid="transparent"
                          selectionColor={PALETTE.active}
                        />
                      </View>
                    </View>
                  )}

                  <View>
                    <Text style={styles.label}>Dirección</Text>
                    <TextInput
                      style={styles.input}
                      value={form.direccion}
                      onChangeText={value => setForm(prev => ({ ...prev, direccion: value }))}
                      maxLength={255}
                      underlineColorAndroid="transparent"
                      selectionColor={PALETTE.active}
                    />
                  </View>

                  <View style={styles.rowTwo}>
                    <View style={styles.rowHalf}>
                      <Text style={styles.label}>RUC</Text>
                      <TextInput
                        style={styles.input}
                        value={form.ruc}
                        onChangeText={value => setForm(prev => ({ ...prev, ruc: value }))}
                        keyboardType="numeric"
                        maxLength={11}
                        underlineColorAndroid="transparent"
                        selectionColor={PALETTE.active}
                      />
                    </View>
                    <View style={styles.rowHalf}>
                      <Text style={styles.label}>DNI</Text>
                      <TextInput
                        style={styles.input}
                        value={form.dni}
                        onChangeText={value => setForm(prev => ({ ...prev, dni: value }))}
                        keyboardType="numeric"
                        maxLength={8}
                        underlineColorAndroid="transparent"
                        selectionColor={PALETTE.active}
                      />
                    </View>
                  </View>
                  <Text style={styles.helpText}>
                    {form.tipo_cliente === 'Empresa'
                      ? 'El RUC es obligatorio para empresas.'
                      : 'El DNI es obligatorio para personas.'}
                  </Text>

                  <View style={styles.rowTwo}>
                    <View style={styles.rowHalf}>
                      <Text style={styles.label}>Teléfono</Text>
                      <TextInput
                        style={styles.input}
                        value={form.telefono}
                        onChangeText={value => setForm(prev => ({ ...prev, telefono: value }))}
                        keyboardType="phone-pad"
                        maxLength={20}
                        underlineColorAndroid="transparent"
                        selectionColor={PALETTE.active}
                      />
                    </View>
                    <View style={styles.rowHalf}>
                      <Text style={styles.label}>Correo</Text>
                      <TextInput
                        style={styles.input}
                        value={form.correo}
                        onChangeText={value => setForm(prev => ({ ...prev, correo: value }))}
                        placeholder="Para enviar la boleta electrónica"
                        placeholderTextColor={PALETTE.textMuted}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={100}
                        underlineColorAndroid="transparent"
                        selectionColor={PALETTE.active}
                      />
                    </View>
                  </View>

                  <SelectField
                    label="Estado"
                    value={form.estado}
                    options={ESTADO_OPTIONS}
                    onChange={value => setForm(prev => ({ ...prev, estado: value }))}
                  />

                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.saveButton}
                      onPress={handleSave}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityLabel={editingClient ? 'Guardar cambios' : 'Guardar cliente'}
                    >
                      <Text style={styles.saveButtonText}>
                        {editingClient ? 'Guardar cambios' : 'Guardar cliente'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.clearButton}
                      onPress={handleClear}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Nuevo cliente"
                    >
                      <Text style={styles.clearButtonText}>NUEVO</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.clearButton}
                      onPress={() => router.back()}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Volver"
                    >
                      <Text style={styles.clearButtonText}>RETORNAR</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>

            <View style={[styles.tableColumn, isDesktop && styles.tableColumnDesktop]}>
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardHeaderText}>HOJA · CLIENTES REGISTRADOS</Text>
                </View>

                <View style={[styles.tableBody, isMobile && styles.tableBodyMobile]}>
                  <View style={styles.searchField}>
                    <Text style={styles.label}>Buscar</Text>
                    <View style={styles.searchRow}>
                      <TextInput
                        style={[styles.input, styles.searchInput]}
                        value={search}
                        onChangeText={setSearch}
                        placeholder="Nombre, documento, dirección o correo"
                        placeholderTextColor={PALETTE.textMuted}
                        autoCapitalize="none"
                        autoCorrect={false}
                        underlineColorAndroid="transparent"
                        selectionColor={PALETTE.active}
                      />
                      <TouchableOpacity
                        style={styles.listButton}
                        onPress={() => setSearch('')}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel="Ver todos los clientes"
                      >
                        <Text style={styles.listButtonText}>Ver todos</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <Text style={styles.tableHint}>Desliza horizontalmente para ver todas las columnas.</Text>
                  <TableScrollView>
                    <View style={styles.table}>
                      <View style={styles.tableHeader}>
                        <Text style={[styles.th, styles.colCodigo]}>Código</Text>
                        <Text style={[styles.th, styles.colCliente]}>Cliente</Text>
                        <Text style={[styles.th, styles.colDocumento]}>Documento</Text>
                        <Text style={[styles.th, styles.colDireccion]}>Dirección</Text>
                        <Text style={[styles.th, styles.colTipo]}>Tipo</Text>
                        <Text style={[styles.th, styles.colCorreo]}>Correo</Text>
                        <Text style={[styles.th, styles.colEstado, styles.thCenter]}>
                          Estado
                        </Text>
                        <Text style={[styles.th, styles.colAcciones, styles.thCenter]}>
                          Acciones
                        </Text>
                      </View>

                      {isLoading ? (
                        <View style={styles.emptyRow}>
                          <ActivityIndicator size="small" color={ADMIN.active} />
                          <Text style={styles.emptyText}>Cargando clientes…</Text>
                        </View>
                      ) : filteredClients.length === 0 ? (
                        <View style={styles.emptyRow}>
                          <Text style={styles.emptyText}>
                            {search.trim()
                              ? 'No se encontraron clientes.'
                              : 'Sin clientes registrados.'}
                          </Text>
                          {search.trim() ? (
                            <TouchableOpacity
                              style={styles.emptyAction}
                              onPress={() => setSearch('')}
                              activeOpacity={0.8}
                            >
                              <Text style={styles.emptyActionText}>Limpiar búsqueda</Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      ) : (
                        filteredClients.map(client => {
                          const nombre = clientDisplayName(client);
                          const documento = clientDocument(client);

                          return (
                            <View key={client.id} style={styles.tr}>
                              <Text
                                style={[styles.td, styles.colCodigo, styles.cellText]}
                                numberOfLines={1}
                              >
                                {client.codigo || String(client.id)}
                              </Text>

                              <View style={[styles.td, styles.colCliente, styles.clientCell]}>
                                <View style={styles.avatar}>
                                  <Text style={styles.avatarText}>
                                    {clientInitials(client)}
                                  </Text>
                                </View>
                                <Text style={styles.clientName} numberOfLines={2}>
                                  {nombre}
                                </Text>
                              </View>

                              <Text
                                style={[styles.td, styles.colDocumento, styles.cellText]}
                                numberOfLines={1}
                              >
                                {documento}
                              </Text>
                              <Text
                                style={[styles.td, styles.colDireccion, styles.cellText]}
                                numberOfLines={1}
                              >
                                {client.direccion || '—'}
                              </Text>
                              <Text
                                style={[styles.td, styles.colTipo, styles.cellText]}
                                numberOfLines={1}
                              >
                                {client.tipo_cliente}
                              </Text>
                              <Text
                                style={[styles.td, styles.colCorreo, styles.cellText]}
                                numberOfLines={1}
                              >
                                {client.correo || '—'}
                              </Text>

                              <View style={[styles.td, styles.colEstado, styles.actionsCell]}>
                                <View
                                  style={[
                                    styles.statusPill,
                                    client.estado ? styles.statusActive : styles.statusInactive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.statusText,
                                      client.estado
                                        ? styles.statusTextActive
                                        : styles.statusTextInactive,
                                    ]}
                                  >
                                    {client.estado ? 'Activo' : 'Inactivo'}
                                  </Text>
                                </View>
                              </View>

                              <View style={[styles.td, styles.colAcciones, styles.actionsCell]}>
                                <TouchableOpacity
                                  style={styles.editButton}
                                  onPress={() => handleEdit(client)}
                                  activeOpacity={0.8}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Editar ${nombre}`}
                                  hitSlop={4}
                                >
                                  <Text style={styles.editButtonText}>Editar</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[styles.editButton, client.estado && styles.deleteButton]}
                                  onPress={() => handleToggleStatus(client)}
                                  activeOpacity={0.8}
                                  accessibilityRole="button"
                                  accessibilityLabel={
                                    client.estado
                                      ? `Desactivar ${nombre}`
                                      : `Activar ${nombre}`
                                  }
                                  hitSlop={4}
                                >
                                  <Text
                                    style={[
                                      styles.editButtonText,
                                      client.estado && styles.deleteButtonText,
                                    ]}
                                  >
                                    {client.estado ? 'Desactivar' : 'Activar'}
                                  </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[styles.editButton, styles.deleteButton]}
                                  onPress={() => setConfirmDelete(client)}
                                  activeOpacity={0.8}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Eliminar ${nombre}`}
                                  hitSlop={4}
                                >
                                  <Text style={styles.deleteButtonText}>Eliminar</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })
                      )}
                    </View>
                  </TableScrollView>
                </View>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      <AlertModal
        visible={alertState.visible}
        type={alertState.type}
        title={alertState.title}
        message={alertState.message}
        onClose={() => setAlertState(prev => ({ ...prev, visible: false }))}
      />

      <AlertModal
        visible={confirmDelete !== null}
        type="warning"
        title="Eliminar cliente"
        message={
          confirmDelete
            ? `Se eliminará ${clientDisplayName(confirmDelete)}. Esta acción no se puede deshacer.`
            : ''
        }
        showCancel
        confirmText="Eliminar"
        onConfirm={() => {
          const client = confirmDelete;
          setConfirmDelete(null);
          if (client) void handleDelete(client);
        }}
        onClose={() => setConfirmDelete(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: PALETTE.page,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 32,
    paddingVertical: 36,
    alignItems: 'center',
  },
  scrollContentMobile: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xxl,
  },
  content: {
    width: '100%',
    maxWidth: 1200,
  },
  title: {
    color: PALETTE.heading,
    fontSize: 34,
    lineHeight: 42,
    fontWeight: FontWeight.extrabold,
    letterSpacing: -0.5,
  },
  titleMobile: {
    fontSize: 27,
    lineHeight: 33,
  },
  subtitle: {
    color: PALETTE.textMuted,
    fontSize: FontSize.md,
    lineHeight: 22,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  columns: {
    flexDirection: 'column',
    gap: Spacing.xl,
  },
  columnsDesktop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  formColumn: {
    width: '100%',
  },
  formColumnDesktop: {
    flex: 2,
    width: 'auto',
    minWidth: 0,
  },
  tableColumn: {
    width: '100%',
  },
  tableColumnDesktop: {
    flex: 3,
    width: 'auto',
    minWidth: 0,
  },
  card: {
    backgroundColor: PALETTE.card,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    ...CARD_SHADOW,
  },
  cardHeader: {
    backgroundColor: PALETTE.cardHeader,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopLeftRadius: BorderRadius.md - 1,
    borderTopRightRadius: BorderRadius.md - 1,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.rowBorder,
  },
  cardHeaderText: {
    color: PALETTE.cardHeaderText,
    fontSize: 10,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.9,
  },
  formBody: {
    padding: Spacing.xl,
    gap: 14,
  },
  formBodyMobile: {
    padding: Spacing.lg,
  },
  label: {
    color: PALETTE.text,
    fontSize: 12,
    fontWeight: FontWeight.bold,
    marginBottom: 6,
  },
  helpText: {
    color: PALETTE.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: -4,
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: PALETTE.inputBorder,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    fontSize: FontSize.sm,
    color: PALETTE.text,
    backgroundColor: PALETTE.card,
  },
  inputReadonly: {
    backgroundColor: ADMIN.cardHeader,
    color: PALETTE.textMuted,
  },
  select: {
    height: 44,
    borderWidth: 1,
    borderColor: PALETTE.inputBorder,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: PALETTE.card,
    gap: Spacing.sm,
    cursor: 'pointer',
  },
  selectText: {
    color: PALETTE.text,
    fontSize: FontSize.sm,
    flexShrink: 1,
  },
  selectOverlay: {
    flex: 1,
    backgroundColor: ADMIN.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xxl,
  },
  selectMenu: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: PALETTE.card,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    ...CARD_SHADOW,
  },
  selectOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
    gap: Spacing.md,
    cursor: 'pointer',
  },
  selectOptionSelected: {
    backgroundColor: ADMIN.activeSoft,
  },
  selectOptionText: {
    color: PALETTE.text,
    fontSize: FontSize.sm,
  },
  selectOptionTextSelected: {
    color: PALETTE.active,
    fontWeight: FontWeight.semibold,
  },
  rowTwo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  rowHalf: {
    flex: 1,
    minWidth: 150,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  saveButton: {
    flex: 7,
    minWidth: 150,
    height: 44,
    backgroundColor: PALETTE.active,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  saveButtonText: {
    color: PALETTE.white,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  clearButton: {
    flex: 3,
    minWidth: 96,
    height: 44,
    backgroundColor: PALETTE.card,
    borderWidth: 1,
    borderColor: PALETTE.inputBorder,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  clearButtonText: {
    color: PALETTE.text,
    fontSize: 12,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.5,
  },
  tableBody: {
    padding: Spacing.xl,
  },
  tableBodyMobile: {
    padding: Spacing.lg,
  },
  searchField: {
    marginBottom: 14,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
  },
  listButton: {
    height: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: PALETTE.inputBorder,
    borderRadius: BorderRadius.sm,
    backgroundColor: PALETTE.card,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  listButtonText: {
    color: PALETTE.active,
    fontSize: 12,
    fontWeight: FontWeight.bold,
  },
  table: {
    width: '100%',
    minWidth: 1180,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    borderRadius: BorderRadius.sm,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PALETTE.tableHead,
    borderTopLeftRadius: BorderRadius.sm - 1,
    borderTopRightRadius: BorderRadius.sm - 1,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.cardBorder,
  },
  th: {
    color: ADMIN.tableHeadText,
    fontSize: 10,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  thCenter: {
    textAlign: 'center',
  },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.rowBorder,
    backgroundColor: PALETTE.card,
  },
  td: {
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  cellText: {
    color: PALETTE.text,
    fontSize: FontSize.sm,
  },
  colCliente: {
    flex: 2.2,
  },
  colCodigo: {
    flex: 1,
  },
  colDocumento: {
    flex: 1.4,
  },
  colDireccion: {
    flex: 1.8,
  },
  colTipo: {
    flex: 1,
  },
  colEstado: {
    flex: 0.9,
  },
  colTelefono: {
    flex: 1,
  },
  colCorreo: {
    flex: 1.6,
  },
  colAcciones: {
    flex: 2,
  },
  clientCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: PALETTE.avatarBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: PALETTE.avatarText,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  clientName: {
    color: PALETTE.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    flexShrink: 1,
  },
  actionsCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  editButton: {
    minHeight: 36,
    justifyContent: 'center',
    backgroundColor: PALETTE.card,
    borderWidth: 1,
    borderColor: PALETTE.inputBorder,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    cursor: 'pointer',
  },
  editButtonText: {
    color: PALETTE.text,
    fontSize: 11,
    fontWeight: FontWeight.semibold,
  },
  deleteButton: {
    borderColor: ADMIN.dangerBorder,
  },
  deleteButtonText: {
    color: ADMIN.danger,
    fontSize: 11,
    fontWeight: FontWeight.semibold,
  },
  statusPill: {
    borderRadius: BorderRadius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusActive: {
    backgroundColor: ADMIN.statusActiveSoft,
  },
  statusInactive: {
    backgroundColor: ADMIN.statusInactiveSoft,
  },
  statusText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
  },
  statusTextActive: {
    color: ADMIN.statusActiveText,
  },
  statusTextInactive: {
    color: ADMIN.statusInactiveText,
  },
  tableHint: {
    color: PALETTE.textMuted,
    fontSize: 11,
    marginBottom: 8,
  },
  emptyRow: {
    paddingVertical: 40,
    paddingHorizontal: 16,
    alignItems: 'flex-start',
  },
  emptyText: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
  },
  emptyAction: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: PALETTE.inputBorder,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: PALETTE.card,
  },
  emptyActionText: {
    color: PALETTE.active,
    fontSize: 11,
    fontWeight: FontWeight.semibold,
  },
});
