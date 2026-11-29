import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import AdminTopNav from '@/components/AdminTopNav';
import AlertModal from '@/components/AlertModal';
import AdminSummaryChips from '@/components/AdminSummaryChips';
import ModuleTabs from '@/components/admin/ModuleTabs';
import TableScrollView from '@/components/admin/TableScrollView';
import { gestionTabs } from '@/constants/adminTabs';
import { ADMIN, ADMIN_SHADOW } from '@/constants/adminTheme';
import { supabase } from '@/lib/supabase';
import { useUsers } from '@/context/UsersContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useAuth } from '@/context/AuthContext';
import { useActivity } from '@/context/ActivityContext';
import { Spacing, BorderRadius, FontSize, FontWeight } from '@/constants/theme';
import { buildUsername, uniqueUsername, matchesUsernameRule } from '@/lib/username';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '@/lib/password';
import { Empleado } from '@/types';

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
  dark: ADMIN.heading,
  white: ADMIN.white,
  tableHead: ADMIN.tableHead,
  rowBorder: ADMIN.rowBorder,
  badgeActiveBg: ADMIN.statusActiveSoft,
  badgeActiveText: ADMIN.statusActiveText,
  badgeInactiveBg: ADMIN.statusInactiveSoft,
  badgeInactiveText: ADMIN.statusInactiveText,
};

const CARD_SHADOW = ADMIN_SHADOW;

type FormData = {
  nombres: string;
  apellidos: string;
  dni: string;
  usuario: string;
  email: string;
  password: string;
  id_cargo: number;
  estado: boolean;
  modulos: string[];
};

const EMPTY_FORM: FormData = {
  nombres: '',
  apellidos: '',
  dni: '',
  usuario: '',
  email: '',
  password: '',
  id_cargo: 2,
  estado: true,
  modulos: ['Ventas'],
};

const MODULES = ['Ventas', 'Compras', 'Almacen'] as const;

const defaultModulesForCargo = (idCargo: number): string[] => {
  if (idCargo === 1) return ['Ventas', 'Compras', 'Almacen'];
  if (idCargo === 3) return ['Almacen'];
  if (idCargo === 4) return ['Ventas', 'Compras'];
  return ['Ventas'];
};

interface SecurityPolicy {
  max_failed_attempts: number;
  lockout_minutes: number;
  password_change_days: number;
}

const EMPTY_POLICY: SecurityPolicy = {
  max_failed_attempts: 3,
  lockout_minutes: 15,
  password_change_days: 90,
};

const getCuenta = (employee: Empleado) =>
  employee.usuario || employee.email?.split('@')[0] || employee.documento_identidad;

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

export default function UsuariosScreen() {
  const {
    employees,
    isLoading,
    addEmployee,
    updateEmployee,
    toggleEmployeeStatus,
    deleteEmployee,
    refresh,
  } = useUsers();
  const { cargos } = useCatalogs();
  const { user } = useAuth();
  const { log } = useActivity();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isDesktop = width >= 1024;
  const isMobile = width < 700;

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [editingEmployee, setEditingEmployee] = useState<Empleado | null>(null);
  const [search, setSearch] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [alertState, setAlertState] = useState<{
    visible: boolean;
    type: 'success' | 'error' | 'warning' | 'info';
    title: string;
    message: string;
    onConfirm?: () => void;
    showCancel?: boolean;
    confirmText?: string;
  }>({ visible: false, type: 'error', title: '', message: '' });

  const [policy, setPolicy] = useState<SecurityPolicy>(EMPTY_POLICY);
  const [policySaving, setPolicySaving] = useState(false);
  const [policyLoading, setPolicyLoading] = useState(false);
  const [policyError, setPolicyError] = useState('');

  const loadPolicy = useCallback(async () => {
    setPolicyLoading(true);
    setPolicyError('');
    const { data, error } = await supabase
      .from('security_policies')
      .select('max_failed_attempts, lockout_minutes, password_change_days')
      .eq('id', 1)
      .single();
    if (error || !data) {
      setPolicyError('No se pudieron cargar las políticas de seguridad.');
      setPolicyLoading(false);
      return;
    }
    setPolicy({
      max_failed_attempts: Number(data.max_failed_attempts ?? 3),
      lockout_minutes: Number(data.lockout_minutes ?? 15),
      password_change_days: Number(data.password_change_days ?? 90),
    });
    setPolicyLoading(false);
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') void loadPolicy();
  }, [user, loadPolicy]);

  const toggleModulo = (modulo: string) => {
    Haptics.selectionAsync();
    setForm(prev => ({
      ...prev,
      modulos: prev.modulos.includes(modulo)
        ? prev.modulos.filter(item => item !== modulo)
        : [...prev.modulos, modulo],
    }));
  };

  const handleSavePolicy = async () => {
    if (
      policy.max_failed_attempts < 1 ||
      policy.max_failed_attempts > 20 ||
      policy.lockout_minutes < 1 ||
      policy.lockout_minutes > 1440 ||
      policy.password_change_days < 0 ||
      policy.password_change_days > 3650
    ) {
      showAlert(
        'error',
        'Valores inválidos',
        'Intentos: 1-20, bloqueo: 1-1440 min, cambio de contraseña: 0-3650 días.',
      );
      return;
    }

    setPolicySaving(true);
    const { error } = await supabase.rpc('update_security_policies', {
      p_max_failed_attempts: policy.max_failed_attempts,
      p_lockout_minutes: policy.lockout_minutes,
      p_password_change_days: policy.password_change_days,
    });
    setPolicySaving(false);

    if (error) {
      showAlert('error', 'No se pudo guardar', error.message);
      return;
    }
    showAlert('success', 'Políticas actualizadas', 'La configuración de seguridad se guardó.');
  };

  const roleOptions = useMemo(
    () =>
      cargos
        .filter(cargo => cargo.estado)
        .map(cargo => ({
          value: cargo.id,
          label:
            cargo.id === 1
              ? 'Administrador'
              : cargo.id === 2
                ? 'Vendedor'
                : cargo.nombre_cargo,
        })),
    [cargos],
  );

  const statusOptions: SelectOption<boolean>[] = [
    { value: true, label: 'Activo' },
    { value: false, label: 'Inactivo' },
  ];

  const getRoleLabel = (idCargo: number) => {
    if (idCargo === 1) return 'Administrador';
    if (idCargo === 2) return 'Vendedor';
    return cargos.find(cargo => cargo.id === idCargo)?.nombre_cargo ?? 'Vendedor';
  };

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return employees;
    return employees.filter(employee => {
      const name = `${employee.nombres} ${employee.apellidos}`.toLowerCase();
      return (
        name.includes(query) ||
        employee.documento_identidad.includes(query) ||
        getCuenta(employee).toLowerCase().includes(query) ||
        (employee.email ?? '').toLowerCase().includes(query)
      );
    });
  }, [employees, search]);

  const activeCount = useMemo(
    () => employees.filter(employee => employee.estado).length,
    [employees],
  );

  const showAlert = (
    type: 'success' | 'error' | 'warning' | 'info',
    title: string,
    message: string,
    options?: { onConfirm?: () => void; showCancel?: boolean; confirmText?: string },
  ) => {
    setAlertState({ visible: true, type, title, message, ...options });
  };

  const handleClear = () => {
    setEditingEmployee(null);
    setForm(EMPTY_FORM);
    setShowPassword(false);
  };

  const handleEdit = (employee: Empleado) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingEmployee(employee);
    setForm({
      nombres: employee.nombres,
      apellidos: employee.apellidos,
      dni: employee.documento_identidad,
      usuario: getCuenta(employee),
      email: employee.email ?? '',
      password: '',
      id_cargo: employee.id_cargo,
      estado: employee.estado,
      modulos:
        employee.modulos && employee.modulos.length > 0
          ? employee.modulos
          : defaultModulesForCargo(employee.id_cargo),
    });
    setShowPassword(false);
  };

  const handleSave = async () => {
    const nombres = form.nombres.trim();
    const apellidos = form.apellidos.trim();

    if (!nombres || !apellidos || !form.dni.trim()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Datos incompletos', 'Completa nombres, apellidos, DNI y usuario.');
      return;
    }

    if (!/^\d{8}$/.test(form.dni.trim())) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'DNI inválido', 'El DNI debe tener exactamente 8 dígitos.');
      return;
    }

    if (!editingEmployee && !isStrongPassword(form.password)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Contraseña inválida', PASSWORD_POLICY_MESSAGE);
      return;
    }

    if (editingEmployee && form.password.trim() && !isStrongPassword(form.password)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Contraseña inválida', PASSWORD_POLICY_MESSAGE);
      return;
    }

    const takenUsernames = employees
      .filter(employee => employee.id !== editingEmployee?.id)
      .map(employee => employee.usuario ?? employee.email?.split('@')[0] ?? '');

    const typedUsername = form.usuario.trim().toLowerCase();
    const usuario =
      typedUsername ||
      (editingEmployee ? '' : uniqueUsername(buildUsername(nombres, apellidos), takenUsernames));

    if (!usuario) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Datos incompletos', 'Ingresa un nombre de usuario.');
      return;
    }

    if (
      !editingEmployee &&
      typedUsername &&
      !matchesUsernameRule(typedUsername, nombres, apellidos)
    ) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert(
        'error',
        'Usuario inválido',
        'Usa la inicial del primer nombre y la inicial del apellido paterno (ej. mp o mp1).',
      );
      return;
    }

    if (usuario.length > 8 && (!editingEmployee || typedUsername !== editingEmployee.usuario)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Usuario inválido', 'El usuario debe tener como máximo 8 caracteres.');
      return;
    }

    const email = form.email.trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Correo inválido', 'Ingresa un correo electrónico válido.');
      return;
    }

    const duplicated = employees.some(employee => {
      if (editingEmployee && employee.id === editingEmployee.id) return false;
      return (employee.usuario ?? employee.email?.split('@')[0] ?? '').toLowerCase() === usuario;
    });

    if (duplicated) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Usuario duplicado', 'Ese nombre de usuario ya está registrado.');
      return;
    }

    const duplicatedEmail = email
      ? employees.some(
          employee =>
            employee.id !== editingEmployee?.id &&
            (employee.email ?? '').toLowerCase() === email,
        )
      : false;

    if (duplicatedEmail) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert('error', 'Correo duplicado', 'Ese correo ya está registrado.');
      return;
    }

    if (editingEmployee) {
      const updates: Partial<Empleado> = {
        nombres,
        apellidos,
        documento_identidad: form.dni.trim(),
        usuario,
        email,
        id_cargo: form.id_cargo,
        estado: form.estado,
        modulos: form.modulos,
      };
      const result = await updateEmployee(
        editingEmployee.id,
        updates,
        form.password.trim() || undefined,
      );
      if (!result.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showAlert('error', 'No se pudo actualizar', result.error || 'Error al guardar.');
        return;
      }
      if (user?.employeeId) {
        log(
          user.employeeId,
          'EMPLOYEE_UPDATED',
          `Empleado "${`${nombres} ${apellidos}`.trim()}" actualizado`,
        );
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showAlert('success', 'Usuario actualizado', 'Los cambios se guardaron correctamente.');
    } else {
      const result = await addEmployee({
        id_cargo: form.id_cargo,
        nombres,
        apellidos,
        documento_identidad: form.dni.trim(),
        usuario,
        email,
        password: form.password,
        estado: form.estado,
        modulos: form.modulos,
      });

      if (!result.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showAlert('error', 'No se pudo crear', result.error || 'Error al crear el usuario.');
        return;
      }

      if (user?.employeeId) {
        log(
          user.employeeId,
          'EMPLOYEE_CREATED',
          `Empleado "${`${nombres} ${apellidos}`.trim()}" creado`,
        );
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showAlert('success', 'Usuario creado', 'El usuario se registró correctamente.');
    }

    handleClear();
  };

  const handleToggleStatus = (employee: Empleado) => {
    if (employee.id === user?.employeeId) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert(
        'warning',
        'Acción no permitida',
        'No puedes desactivar tu propio usuario mientras tienes la sesión activa.',
      );
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const willDeactivate = employee.estado;

    showAlert(
      'warning',
      willDeactivate ? 'Desactivar usuario' : 'Activar usuario',
      willDeactivate
        ? `"${employee.nombres} ${employee.apellidos}" no podrá iniciar sesión. ¿Continuar?`
        : `"${employee.nombres} ${employee.apellidos}" podrá iniciar sesión nuevamente. ¿Continuar?`,
      {
        showCancel: true,
        confirmText: willDeactivate ? 'Desactivar' : 'Activar',
        onConfirm: async () => {
          const result = await toggleEmployeeStatus(employee.id);
          if (!result.success) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            showAlert(
              'error',
              'No se pudo cambiar',
              result.error || 'Error al actualizar el estado.',
            );
            return;
          }
          if (user?.employeeId) {
            log(
              user.employeeId,
              'EMPLOYEE_TOGGLED',
              `Empleado "${employee.nombres} ${employee.apellidos}" ${
                willDeactivate ? 'desactivado' : 'activado'
              }`,
            );
          }
          setAlertState(prev => ({ ...prev, visible: false, onConfirm: undefined }));
        },
      },
    );
  };

  const handleDeleteEmployee = (employee: Empleado) => {
    if (employee.id === user?.employeeId) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showAlert(
        'warning',
        'Acción no permitida',
        'No puedes eliminar tu propio usuario mientras tienes la sesión activa.',
      );
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    showAlert(
      'warning',
      'Eliminar usuario',
      `Se eliminarán el acceso y el perfil de "${employee.nombres} ${employee.apellidos}". Esta acción no se puede deshacer.`,
      {
        showCancel: true,
        confirmText: 'Eliminar',
        onConfirm: async () => {
          const result = await deleteEmployee(employee.id);
          if (!result.success) {
            showAlert('error', 'No se pudo eliminar', result.error || 'Error al eliminar.');
            return;
          }
          if (user?.employeeId) {
            log(
              user.employeeId,
              'EMPLOYEE_DELETED',
              `Empleado "${employee.nombres} ${employee.apellidos}" eliminado`,
            );
          }
          setAlertState(prev => ({ ...prev, visible: false, onConfirm: undefined }));
        },
      },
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
            Registro de usuarios
          </Text>
          <Text style={styles.subtitle}>
            Solo el Administrador puede crear, modificar y desactivar usuarios.
          </Text>

          <ModuleTabs
            items={gestionTabs('usuarios', {
              isAdmin: user?.role === 'admin',
              modules: user?.modules ?? [],
            })}
          />

          <AdminSummaryChips
            items={[
              { label: 'Total', value: employees.length },
              { label: 'Activos', value: activeCount, tone: 'success' },
              {
                label: 'Inactivos',
                value: employees.length - activeCount,
                tone: 'muted',
              },
            ]}
          />

          <View style={[styles.columns, isDesktop && styles.columnsDesktop]}>
            <View style={[styles.formColumn, isDesktop && styles.formColumnDesktop]}>
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardHeaderText}>
                    {editingEmployee ? 'FICHA · EDITAR USUARIO' : 'FICHA · NUEVO USUARIO'}
                  </Text>
                </View>

                <View style={[styles.formBody, isMobile && styles.formBodyMobile]}>
                  <Text style={styles.helpText}>
                    El acceso se gestiona con Supabase Auth. Crea la cuenta con usuario y
                    contraseña; el perfil, el rol y el estado se guardan aquí.
                  </Text>

                  <View style={styles.rowTwo}>
                    <View style={styles.rowHalf}>
                      <Text style={styles.label}>Código de usuario</Text>
                      <TextInput
                        style={[styles.input, styles.inputReadonly]}
                        value={editingEmployee ? String(editingEmployee.id) : ''}
                        editable={false}
                        placeholder="Se asigna al guardar"
                        placeholderTextColor={PALETTE.textMuted}
                        underlineColorAndroid="transparent"
                      />
                    </View>
                    <View style={styles.rowHalf}>
                      <Text style={styles.label}>Fecha de creación</Text>
                      <TextInput
                        style={[styles.input, styles.inputReadonly]}
                        value={
                          editingEmployee?.created_at
                            ? new Date(editingEmployee.created_at).toLocaleString('es-PE')
                            : ''
                        }
                        editable={false}
                        placeholder="Se asigna al guardar"
                        placeholderTextColor={PALETTE.textMuted}
                        underlineColorAndroid="transparent"
                      />
                    </View>
                  </View>

                  <View style={styles.rowTwo}>
                    <View style={styles.rowHalf}>
                      <Text style={styles.label}>Nombres</Text>
                      <TextInput
                        style={styles.input}
                        value={form.nombres}
                        onChangeText={value => setForm(prev => ({ ...prev, nombres: value }))}
                        placeholder="Ej. María José"
                        placeholderTextColor={PALETTE.textMuted}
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
                        placeholder="Ej. Pérez"
                        placeholderTextColor={PALETTE.textMuted}
                        underlineColorAndroid="transparent"
                        selectionColor={PALETTE.active}
                      />
                    </View>
                  </View>

                  <View>
                    <Text style={styles.label}>DNI</Text>
                    <TextInput
                      style={styles.input}
                      value={form.dni}
                      onChangeText={value => setForm(prev => ({ ...prev, dni: value }))}
                      placeholder="8 dígitos"
                      placeholderTextColor={PALETTE.textMuted}
                      keyboardType="numeric"
                      maxLength={8}
                      underlineColorAndroid="transparent"
                      selectionColor={PALETTE.active}
                    />
                  </View>

                  <View>
                    <Text style={styles.label}>Usuario</Text>
                    <TextInput
                      style={styles.input}
                      value={form.usuario}
                      onChangeText={value => setForm(prev => ({ ...prev, usuario: value }))}
                      placeholder="vendedora01"
                      placeholderTextColor={PALETTE.textMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      underlineColorAndroid="transparent"
                      selectionColor={PALETTE.active}
                    />
                    <Text style={styles.helpText}>
                      Se usa la inicial del nombre + la inicial del apellido paterno (máx. 8).
                    </Text>
                  </View>

                  <View>
                    <Text style={styles.label}>Correo electrónico</Text>
                    <TextInput
                      style={styles.input}
                      value={form.email}
                      onChangeText={value => setForm(prev => ({ ...prev, email: value }))}
                      placeholder="usuario@fimaza.com"
                      placeholderTextColor={PALETTE.textMuted}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      maxLength={100}
                      underlineColorAndroid="transparent"
                      selectionColor={PALETTE.active}
                    />
                    <Text style={styles.helpText}>
                      {editingEmployee
                        ? 'Si cambias el correo se actualiza también en Supabase Auth.'
                        : 'También se usará para iniciar sesión.'}
                    </Text>
                  </View>

                  <View>
                    <Text style={styles.label}>
                      {editingEmployee ? 'Nueva contraseña (opcional)' : 'Contraseña inicial'}
                    </Text>
                      <View style={styles.passwordRow}>
                        <TextInput
                          style={[styles.input, styles.passwordInput]}
                          value={form.password}
                          onChangeText={value => setForm(prev => ({ ...prev, password: value }))}
                          placeholder="Mín. 8, 1 mayúscula, 1 número y 1 especial"
                          placeholderTextColor={PALETTE.textMuted}
                          secureTextEntry={!showPassword}
                          autoCapitalize="none"
                          autoCorrect={false}
                          underlineColorAndroid="transparent"
                          selectionColor={PALETTE.active}
                        />
                        <TouchableOpacity
                          style={styles.revealButton}
                          onPress={() => setShowPassword(value => !value)}
                          activeOpacity={0.8}
                          accessibilityRole="button"
                          accessibilityLabel={
                            showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                          }
                        >
                          <Ionicons
                            name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                            size={18}
                            color={PALETTE.textMuted}
                          />
                        </TouchableOpacity>
                      </View>
                    <Text style={styles.helpText}>
                      {editingEmployee
                        ? 'Se actualizará en Supabase Auth mediante admin-update-employee.'
                        : 'Se crea en Supabase Auth mediante admin-create-employee.'}
                    </Text>
                  </View>

                  <View>
                    <Text style={styles.label}>Rol</Text>
                    <View style={styles.roleOptions}>
                      {roleOptions.map(option => {
                        const isActive = form.id_cargo === option.value;
                        return (
                          <TouchableOpacity
                            key={option.value}
                            style={[styles.roleOption, isActive && styles.roleOptionActive]}
                            onPress={() => {
                              Haptics.selectionAsync();
                              setForm(prev => ({
                                ...prev,
                                id_cargo: option.value,
                                modulos: defaultModulesForCargo(option.value),
                              }));
                            }}
                            activeOpacity={0.8}
                            accessibilityRole="radio"
                            accessibilityLabel={option.label}
                            accessibilityState={{ selected: isActive }}
                            hitSlop={4}
                          >
                            <Text
                              style={[
                                styles.roleOptionText,
                                isActive && styles.roleOptionTextActive,
                              ]}
                            >
                              {option.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <View>
                    <Text style={styles.label}>Permisos de módulos</Text>
                    <View style={styles.moduleOptions}>
                      {MODULES.map(modulo => {
                        const checked = form.modulos.includes(modulo);
                        return (
                          <TouchableOpacity
                            key={modulo}
                            style={[
                              styles.moduleOption,
                              checked && styles.moduleOptionActive,
                            ]}
                            onPress={() => toggleModulo(modulo)}
                            activeOpacity={0.8}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked }}
                            accessibilityLabel={`Permiso ${modulo}`}
                          >
                            <Ionicons
                              name={checked ? 'checkbox' : 'square-outline'}
                              size={18}
                              color={checked ? PALETTE.active : PALETTE.textMuted}
                            />
                            <Text
                              style={[
                                styles.moduleOptionText,
                                checked && styles.moduleOptionTextActive,
                              ]}
                            >
                              {modulo}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <SelectField
                    label="Estado"
                    value={form.estado}
                    options={statusOptions}
                    onChange={value => setForm(prev => ({ ...prev, estado: value }))}
                  />

                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.saveButton}
                      onPress={handleSave}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityLabel="Guardar usuario"
                    >
                      <Text style={styles.saveButtonText}>
                        {editingEmployee ? 'Guardar cambios' : 'Guardar usuario'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.clearButton}
                      onPress={handleClear}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Nuevo usuario"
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
                  <Text style={styles.cardHeaderText}>HOJA · USUARIOS REGISTRADOS</Text>
                </View>

                <View style={[styles.tableBody, isMobile && styles.tableBodyMobile]}>
                  <View style={styles.searchField}>
                    <Text style={styles.label}>Buscar</Text>
                    <View style={styles.searchRow}>
                      <TextInput
                        style={[styles.input, styles.searchInput]}
                        value={search}
                        onChangeText={setSearch}
                        placeholder="Nombre, DNI, usuario o correo"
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
                        accessibilityLabel="Ver todos los usuarios"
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
                        <Text style={[styles.th, styles.colUser]}>Usuario</Text>
                        <Text style={[styles.th, styles.colDni]}>DNI</Text>
                        <Text style={[styles.th, styles.colCuenta]}>Cuenta</Text>
                        <Text style={[styles.th, styles.colRol]}>Rol</Text>
                        <Text style={[styles.th, styles.colCreado]}>Creado</Text>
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
                          <Text style={styles.emptyText}>Cargando usuarios…</Text>
                        </View>
                      ) : filteredEmployees.length === 0 ? (
                        <View style={styles.emptyRow}>
                          <Text style={styles.emptyText}>
                            {search.trim()
                              ? 'No se encontraron usuarios.'
                              : 'Sin usuarios registrados.'}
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
                        filteredEmployees.map(employee => (
                          <View key={employee.id} style={styles.tr}>
                            <Text style={[styles.td, styles.colCodigo, styles.cellText]}>
                              {String(employee.id)}
                            </Text>
                            <View style={[styles.td, styles.colUser, styles.userCell]}>
                              <View style={styles.avatar}>
                                <Text style={styles.avatarText}>
                                  {employee.nombres.charAt(0).toUpperCase() || 'N'}
                                </Text>
                              </View>
                              <Text style={styles.userName} numberOfLines={1}>
                                {`${employee.nombres} ${employee.apellidos}`.trim()}
                              </Text>
                            </View>

                            <Text
                              style={[styles.td, styles.colDni, styles.cellText]}
                              numberOfLines={1}
                            >
                              {employee.documento_identidad}
                            </Text>
                            <View style={[styles.td, styles.colCuenta]}>
                              <Text style={styles.cellText} numberOfLines={1}>
                                {getCuenta(employee)}
                              </Text>
                              {employee.email ? (
                                <Text style={styles.cellSubtext} numberOfLines={1}>
                                  {employee.email}
                                </Text>
                              ) : null}
                            </View>
                            <Text style={[styles.td, styles.colRol, styles.cellText]} numberOfLines={1}>
                              {getRoleLabel(employee.id_cargo)}
                            </Text>

                            <Text
                              style={[styles.td, styles.colCreado, styles.cellText]}
                              numberOfLines={1}
                            >
                              {employee.created_at
                                ? new Date(employee.created_at).toLocaleDateString('es-PE')
                                : '—'}
                            </Text>

                            <View style={[styles.td, styles.colEstado, styles.tdCenter]}>
                              <View
                                style={[
                                  styles.badge,
                                  employee.estado ? styles.badgeActive : styles.badgeInactive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.badgeText,
                                    employee.estado
                                      ? styles.badgeTextActive
                                      : styles.badgeTextInactive,
                                  ]}
                                >
                                  {employee.estado ? 'Activo' : 'Inactivo'}
                                </Text>
                              </View>
                            </View>

                            <View style={[styles.td, styles.colAcciones, styles.actionsCell]}>
                              <TouchableOpacity
                                style={styles.editButton}
                                onPress={() => handleEdit(employee)}
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityLabel={`Editar ${employee.nombres} ${employee.apellidos}`}
                                hitSlop={4}
                              >
                                <Text style={styles.editButtonText}>Editar</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[
                                  styles.statusButton,
                                  employee.estado
                                    ? styles.statusButtonDanger
                                    : styles.statusButtonSuccess,
                                ]}
                                onPress={() => handleToggleStatus(employee)}
                                activeOpacity={0.85}
                                accessibilityRole="button"
                                accessibilityLabel={
                                  employee.estado
                                    ? `Desactivar ${employee.nombres} ${employee.apellidos}`
                                    : `Activar ${employee.nombres} ${employee.apellidos}`
                                }
                                hitSlop={4}
                              >
                                <Text style={styles.statusButtonText}>
                                  {employee.estado ? 'Desactivar' : 'Activar'}
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.deleteButton}
                                onPress={() => handleDeleteEmployee(employee)}
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityLabel={`Eliminar ${employee.nombres} ${employee.apellidos}`}
                                hitSlop={4}
                              >
                                <Text style={styles.deleteButtonText}>Eliminar</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        ))
                      )}
                    </View>
                  </TableScrollView>

                  <Text style={styles.tableFooter}>
                    Puedes desactivar o eliminar usuarios. Un usuario inactivo no puede iniciar
                    sesión.
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardHeaderText}>POLÍTICAS DE SEGURIDAD</Text>
            </View>
            <View style={[styles.formBody, isMobile && styles.formBodyMobile]}>
              <Text style={styles.helpText}>
                Configura el bloqueo por intentos fallidos y la vigencia del cambio de
                contraseña. La contraseña debe tener al menos 8 caracteres, una mayúscula, un
                número y un carácter especial.
              </Text>
              {policyLoading ? (
                <View style={styles.policyStatus}>
                  <ActivityIndicator size="small" color={PALETTE.active} />
                  <Text style={styles.helpText}>Cargando políticas…</Text>
                </View>
              ) : policyError ? (
                <Text style={styles.policyError}>{policyError}</Text>
              ) : null}
              <View style={styles.rowTwo}>
                <View style={styles.rowHalf}>
                  <Text style={styles.label}>Intentos fallidos máximos</Text>
                  <TextInput
                    style={styles.input}
                    value={String(policy.max_failed_attempts)}
                    onChangeText={value =>
                      setPolicy(prev => ({
                        ...prev,
                        max_failed_attempts: Number(value.replace(/\D/g, '')) || 0,
                      }))
                    }
                    keyboardType="number-pad"
                    underlineColorAndroid="transparent"
                    selectionColor={PALETTE.active}
                  />
                </View>
                <View style={styles.rowHalf}>
                  <Text style={styles.label}>Bloqueo (minutos)</Text>
                  <TextInput
                    style={styles.input}
                    value={String(policy.lockout_minutes)}
                    onChangeText={value =>
                      setPolicy(prev => ({
                        ...prev,
                        lockout_minutes: Number(value.replace(/\D/g, '')) || 0,
                      }))
                    }
                    keyboardType="number-pad"
                    underlineColorAndroid="transparent"
                    selectionColor={PALETTE.active}
                  />
                </View>
              </View>
              <View style={styles.rowTwo}>
                <View style={styles.rowHalf}>
                  <Text style={styles.label}>Cambio de contraseña (días)</Text>
                  <TextInput
                    style={styles.input}
                    value={String(policy.password_change_days)}
                    onChangeText={value =>
                      setPolicy(prev => ({
                        ...prev,
                        password_change_days: Number(value.replace(/\D/g, '')) || 0,
                      }))
                    }
                    keyboardType="number-pad"
                    underlineColorAndroid="transparent"
                    selectionColor={PALETTE.active}
                  />
                </View>
              </View>
              <TouchableOpacity
                style={[
                  styles.policySave,
                  (policySaving || policyLoading || Boolean(policyError)) &&
                    styles.disabledButton,
                ]}
                onPress={handleSavePolicy}
                disabled={policySaving || policyLoading || Boolean(policyError)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Guardar políticas de seguridad"
              >
                <Text style={styles.saveButtonText}>
                  {policySaving ? 'Guardando...' : 'Guardar políticas'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      <AlertModal
        visible={alertState.visible}
        type={alertState.type}
        title={alertState.title}
        message={alertState.message}
        showCancel={alertState.showCancel}
        confirmText={alertState.confirmText}
        onConfirm={alertState.onConfirm}
        onClose={() =>
          setAlertState(prev => ({ ...prev, visible: false, onConfirm: undefined }))
        }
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
    backgroundColor: ADMIN.graySoft,
    color: PALETTE.textMuted,
  },
  rowTwo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  rowHalf: {
    flex: 1,
    minWidth: 180,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  passwordInput: {
    flex: 1,
  },
  revealButton: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: PALETTE.inputBorder,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.card,
    cursor: 'pointer',
  },
  helpText: {
    color: PALETTE.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 6,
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
  roleOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  roleOption: {
    borderWidth: 1,
    borderColor: PALETTE.inputBorder,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: PALETTE.card,
    cursor: 'pointer',
  },
  roleOptionActive: {
    borderColor: PALETTE.active,
    backgroundColor: PALETTE.active,
  },
  roleOptionText: {
    color: PALETTE.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  roleOptionTextActive: {
    color: PALETTE.white,
  },
  moduleOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  moduleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: PALETTE.inputBorder,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: PALETTE.card,
    cursor: 'pointer',
  },
  moduleOptionActive: {
    borderColor: PALETTE.active,
    backgroundColor: ADMIN.activeSoft,
  },
  moduleOptionText: {
    color: PALETTE.textMuted,
    fontSize: 12,
    fontWeight: FontWeight.semibold,
  },
  moduleOptionTextActive: {
    color: PALETTE.active,
  },
  policyStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  policyError: {
    color: ADMIN.danger,
    fontSize: FontSize.sm,
    marginBottom: 12,
  },
  policySave: {
    height: 44,
    marginTop: 4,
    backgroundColor: PALETTE.active,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  disabledButton: {
    opacity: 0.6,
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
    minWidth: 980,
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
  tdCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: {
    color: PALETTE.text,
    fontSize: FontSize.sm,
  },
  cellSubtext: {
    color: PALETTE.textMuted,
    fontSize: 10,
    marginTop: 2,
  },
  colUser: {
    flex: 2.2,
  },
  colCodigo: {
    flex: 0.9,
  },
  colDni: {
    flex: 0.9,
  },
  colCuenta: {
    flex: 1.2,
  },
  colRol: {
    flex: 1.1,
  },
  colCreado: {
    flex: 1,
  },
  colEstado: {
    flex: 0.9,
  },
  colAcciones: {
    flex: 2.6,
  },
  userCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: ADMIN.graySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: ADMIN.grayText,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  userName: {
    color: PALETTE.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    flexShrink: 1,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: BorderRadius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  badgeActive: {
    backgroundColor: PALETTE.badgeActiveBg,
  },
  badgeInactive: {
    backgroundColor: PALETTE.badgeInactiveBg,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: FontWeight.semibold,
  },
  badgeTextActive: {
    color: PALETTE.badgeActiveText,
  },
  badgeTextInactive: {
    color: PALETTE.badgeInactiveText,
  },
  actionsCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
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
  statusButton: {
    minHeight: 36,
    justifyContent: 'center',
    backgroundColor: PALETTE.dark,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    cursor: 'pointer',
  },
  statusButtonDanger: {
    backgroundColor: ADMIN.danger,
  },
  statusButtonSuccess: {
    backgroundColor: ADMIN.success,
  },
  statusButtonText: {
    color: PALETTE.white,
    fontSize: 11,
    fontWeight: FontWeight.semibold,
  },
  deleteButton: {
    minHeight: 36,
    justifyContent: 'center',
    backgroundColor: PALETTE.card,
    borderWidth: 1,
    borderColor: ADMIN.dangerBorder,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    cursor: 'pointer',
  },
  deleteButtonText: {
    color: ADMIN.danger,
    fontSize: 11,
    fontWeight: FontWeight.semibold,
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
  tableFooter: {
    color: PALETTE.textMuted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 14,
  },
});
