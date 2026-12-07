import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import TextField from '@/components/admin/TextField';
import Checkbox from '@/components/admin/Checkbox';
import DataTable, { DataTableColumn } from '@/components/admin/DataTable';
import StatusBadge, { BadgeTone } from '@/components/admin/StatusBadge';
import AlertModal from '@/components/AlertModal';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight, Spacing } from '@/constants/theme';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { BackupPolicy, BackupRecord, BackupValidation } from '@/types';
import { formatDateTime } from '@/lib/dates';
import { exportJson } from '@/lib/export';

const STATUS_TONES: Record<string, BadgeTone> = {
  Válido: 'success',
  Restaurado: 'info',
  Inválido: 'danger',
  Error: 'danger',
};

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

export default function RespaldosScreen() {
  const router = useRouter();
  const { isAdmin, user } = useAuth();
  const { alert, showAlert, showConfirm, closeAlert, confirmAlert } = useAdminAlert();

  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [policy, setPolicy] = useState<BackupPolicy | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [lastValidation, setLastValidation] = useState<BackupValidation | null>(null);
  const [policyHours, setPolicyHours] = useState('24');
  const [policyDays, setPolicyDays] = useState('30');
  const [policyActive, setPolicyActive] = useState(true);

  const selected = backups.find(item => item.id === selectedId) ?? null;

  const load = async () => {
    setLoading(true);
    try {
      const [backupResult, policyResult] = await Promise.all([
        supabase
          .from('backups')
          .select(
            'id, codigo, nombre_archivo, fecha_creacion, tamano_bytes, ubicacion, estado, tipo, checksum, created_by, restored_at, restored_by, restore_detail',
          )
          .order('fecha_creacion', { ascending: false }),
        supabase.from('backup_policies').select('*').eq('id', 1).maybeSingle(),
      ]);
      if (backupResult.error) throw backupResult.error;
      if (policyResult.error) throw policyResult.error;
      setBackups((backupResult.data ?? []) as BackupRecord[]);
      const nextPolicy = (policyResult.data ?? null) as BackupPolicy | null;
      setPolicy(nextPolicy);
      if (nextPolicy) {
        setPolicyHours(String(nextPolicy.frecuencia_horas));
        setPolicyDays(String(nextPolicy.retencion_dias));
        setPolicyActive(nextPolicy.activo);
      }
    } catch (error) {
      showAlert(
        'error',
        'No se pudieron cargar los respaldos',
        error instanceof Error ? error.message : 'Error al consultar la base de datos.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void load();
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const filtered = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term) return backups;
    return backups.filter(
      item =>
        item.codigo.toLowerCase().includes(term) ||
        item.nombre_archivo.toLowerCase().includes(term) ||
        item.tipo.toLowerCase().includes(term) ||
        item.estado.toLowerCase().includes(term),
    );
  }, [backups, filter]);

  const createManualBackup = async () => {
    setWorking(true);
    try {
      const { data, error } = await supabase.rpc('create_logical_backup', {
        p_tipo: 'Manual',
      });
      if (error) throw error;
      const created = data as { id?: number; codigo?: string } | null;
      await load();
      if (created?.id) setSelectedId(created.id);
      showAlert(
        'success',
        'Respaldo generado',
        `Se creó el respaldo ${created?.codigo ?? ''} con éxito.`,
      );
    } catch (error) {
      showAlert(
        'error',
        'No se pudo generar el respaldo',
        error instanceof Error ? error.message : 'Error al generar el respaldo.',
      );
    } finally {
      setWorking(false);
    }
  };

  const pickBackupFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', 'application/octet-stream'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || result.assets.length === 0) return;
      const asset = result.assets[0];
      let text = '';
      if (Platform.OS === 'web') {
        const response = await fetch(asset.uri);
        text = await response.text();
      } else {
        text = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.UTF8,
        });
      }

      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        showAlert(
          'error',
          'Archivo inválido',
          'El archivo seleccionado no contiene un JSON válido.',
        );
        return;
      }

      const validationResult = await supabase.rpc('validate_logical_backup', {
        p_payload: payload,
      });
      if (validationResult.error) throw validationResult.error;
      const validation = validationResult.data as BackupValidation | null;
      setLastValidation(validation ?? null);
      if (!validation?.valid) {
        showAlert(
          'error',
          'Respaldo incompatible',
          validation?.error ?? 'El archivo no corresponde a un respaldo válido de Fimaza.',
        );
        return;
      }

      const imported = await supabase.rpc('import_logical_backup', {
        p_nombre_archivo: asset.name ?? 'respaldo-importado.json',
        p_payload: payload,
      });
      if (imported.error) throw imported.error;
      const record = imported.data as { id?: number; codigo?: string } | null;
      await load();
      if (record?.id) setSelectedId(record.id);
      showAlert(
        'success',
        'Respaldo importado',
        `El archivo fue validado e importado como ${record?.codigo ?? 'respaldo'}.`,
      );
    } catch (error) {
      showAlert(
        'error',
        'No se pudo importar',
        error instanceof Error ? error.message : 'Error al leer el archivo seleccionado.',
      );
    }
  };

  const validateSelected = async (): Promise<BackupValidation | null> => {
    if (!selected) {
      showAlert('warning', 'Sin respaldo', 'Selecciona un respaldo del listado o importa un archivo.');
      return null;
    }
    setWorking(true);
    try {
      const { data, error } = await supabase
        .from('backups')
        .select('payload')
        .eq('id', selected.id)
        .single();
      if (error) throw error;
      const validationResult = await supabase.rpc('validate_logical_backup', {
        p_payload: (data as { payload?: unknown } | null)?.payload,
      });
      if (validationResult.error) throw validationResult.error;
      const validation = validationResult.data as BackupValidation | null;
      setLastValidation(validation ?? null);
      showAlert(
        validation?.valid ? 'success' : 'error',
        validation?.valid ? 'Respaldo válido' : 'Respaldo inválido',
        validation?.valid
          ? `Estructura compatible. ${validation.tables ?? 0} tablas y ${validation.rows ?? 0} filas.`
          : validation?.error ?? 'El respaldo no es compatible con la base de datos actual.',
      );
      return validation ?? null;
    } catch (error) {
      showAlert(
        'error',
        'No se pudo validar',
        error instanceof Error ? error.message : 'Error al validar el respaldo.',
      );
      return null;
    } finally {
      setWorking(false);
    }
  };

  const restoreSelected = async () => {
    if (!selected) {
      showAlert('warning', 'Sin respaldo', 'Selecciona el respaldo que deseas restaurar.');
      return;
    }
    const validation = await validateSelected();
    if (!validation?.valid) return;

    showConfirm({
      title: 'Restaurar base de datos',
      message: `Esta operación reemplazará la información existente de ventas, compras, inventario y catálogos con el respaldo ${selected.codigo}. ¿Deseas continuar?`,
      confirmText: 'Restaurar',
      onConfirm: async () => {
        setWorking(true);
        try {
          const { data, error } = await supabase.rpc('restore_logical_backup', {
            p_backup_id: selected.id,
          });
          if (error) throw error;
          await load();
          const result = data as {
            tables?: number;
            rows?: number;
          } | null;
          showAlert(
            'success',
            'Restauración exitosa',
            `Se restauraron ${result?.tables ?? 0} tablas y ${result?.rows ?? 0} filas. Responsable: ${
              user?.name ?? 'Administrador'
            }. Recarga la aplicación para ver los datos actualizados.`,
          );
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.setTimeout(() => window.location.reload(), 2000);
          }
        } catch (error) {
          showAlert(
            'error',
            'No se pudo restaurar',
            error instanceof Error ? error.message : 'Error al restaurar la base de datos.',
          );
        } finally {
          setWorking(false);
        }
      },
    });
  };

  const downloadSelected = async () => {
    if (!selected) {
      showAlert('warning', 'Sin respaldo', 'Selecciona un respaldo para descargarlo.');
      return;
    }
    try {
      const { data, error } = await supabase
        .from('backups')
        .select('payload')
        .eq('id', selected.id)
        .single();
      if (error) throw error;
      await exportJson(selected.nombre_archivo, (data as { payload?: unknown } | null)?.payload);
      showAlert('success', 'Descarga generada', 'El archivo del respaldo fue generado.');
    } catch (error) {
      showAlert(
        'error',
        'No se pudo descargar',
        error instanceof Error ? error.message : 'Error al descargar el respaldo.',
      );
    }
  };

  const deleteSelected = () => {
    if (!selected) {
      showAlert('warning', 'Sin respaldo', 'Selecciona un respaldo para eliminarlo.');
      return;
    }
    showConfirm({
      title: 'Eliminar respaldo',
      message: `Se eliminará permanentemente el respaldo ${selected.codigo}. Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      type: 'error',
      onConfirm: async () => {
        try {
          const { error } = await supabase.rpc('delete_logical_backup', {
            p_backup_id: selected.id,
          });
          if (error) throw error;
          setSelectedId(null);
          setLastValidation(null);
          await load();
          showAlert('success', 'Respaldo eliminado', 'El registro fue eliminado correctamente.');
        } catch (error) {
          showAlert(
            'error',
            'No se pudo eliminar',
            error instanceof Error ? error.message : 'Error al eliminar el respaldo.',
          );
        }
      },
    });
  };

  const savePolicy = async () => {
    const hours = Number(policyHours);
    const days = Number(policyDays);
    if (!Number.isFinite(hours) || hours < 1 || hours > 168) {
      showAlert('warning', 'Frecuencia inválida', 'La frecuencia debe estar entre 1 y 168 horas.');
      return;
    }
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      showAlert('warning', 'Retención inválida', 'La retención debe estar entre 1 y 3650 días.');
      return;
    }
    try {
      const { error } = await supabase.rpc('update_backup_policy', {
        p_frecuencia_horas: hours,
        p_retencion_dias: days,
        p_activo: policyActive,
      });
      if (error) throw error;
      await load();
      showAlert('success', 'Política actualizada', 'La política de respaldo fue guardada.');
    } catch (error) {
      showAlert(
        'error',
        'No se pudo guardar',
        error instanceof Error ? error.message : 'Error al actualizar la política.',
      );
    }
  };

  const columns: DataTableColumn<BackupRecord>[] = [
    {
      key: 'codigo',
      label: 'Código de respaldo',
      flex: 1.3,
      render: row => <Text style={S.textBold}>{row.codigo}</Text>,
    },
    {
      key: 'archivo',
      label: 'Nombre del archivo',
      flex: 1.6,
      render: row => <Text style={S.text}>{row.nombre_archivo}</Text>,
    },
    {
      key: 'fecha',
      label: 'Fecha de creación',
      flex: 1.2,
      render: row => <Text style={S.text}>{formatDateTime(new Date(row.fecha_creacion))}</Text>,
    },
    {
      key: 'tamano',
      label: 'Tamaño',
      flex: 0.8,
      align: 'right',
      render: row => <Text style={S.text}>{formatBytes(row.tamano_bytes)}</Text>,
    },
    {
      key: 'ubicacion',
      label: 'Ubicación',
      flex: 1.5,
      render: row => <Text style={S.text}>{row.ubicacion}</Text>,
    },
    {
      key: 'tipo',
      label: 'Tipo',
      flex: 0.7,
      align: 'center',
      render: row => <Text style={S.text}>{row.tipo}</Text>,
    },
    {
      key: 'estado',
      label: 'Estado',
      flex: 0.8,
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
      flex: 1.1,
      align: 'center',
      render: row => (
        <View style={styles.rowActions}>
          <AdminButton
            label={selectedId === row.id ? 'Seleccionado' : 'Usar'}
            size="sm"
            variant={selectedId === row.id ? 'primary' : 'secondary'}
            onPress={() => {
              setSelectedId(row.id);
              setLastValidation(null);
            }}
          />
        </View>
      ),
    },
  ];

  if (!isAdmin) {
    return (
      <AdminPage
        active="Respaldos"
        title="Respaldos de la Base de Datos"
        subtitle="Gestión de copias de seguridad y restauración."
      >
        <AdminCard title="Acceso restringido">
          <Text style={styles.empty}>
            La gestión de respaldos está disponible únicamente para el perfil Administrador.
          </Text>
          <AdminButton
            label="Retornar"
            variant="secondary"
            icon="arrow-back-outline"
              onPress={() => router.replace('/(admin)' as any)}
          />
        </AdminCard>
      </AdminPage>
    );
  }

  return (
    <AdminPage
      active="Respaldos"
      title="Respaldos de la Base de Datos"
      subtitle="Genera, valida y restaura copias de seguridad de la información del sistema."
    >
      <View style={S.stack}>
        <AdminCard title="Política de respaldo">
          <View style={S.row}>
            <TextField
              label="Frecuencia (horas)"
              value={policyHours}
              onChangeText={setPolicyHours}
              keyboardType="number-pad"
              style={S.fieldSmall}
            />
            <TextField
              label="Retención (días)"
              value={policyDays}
              onChangeText={setPolicyDays}
              keyboardType="number-pad"
              style={S.fieldSmall}
            />
            <View style={styles.checkboxRow}>
              <Checkbox
                checked={policyActive}
                onToggle={() => setPolicyActive(previous => !previous)}
                label="Política activa"
              />
              <Text style={styles.checkboxLabel}>Política activa</Text>
            </View>
            <AdminButton
              label="Guardar política"
              variant="secondary"
              icon="save-outline"
              onPress={savePolicy}
            />
            <AdminButton
              label={working ? 'Procesando…' : 'Generar respaldo manual'}
              icon="cloud-upload-outline"
              disabled={working}
              onPress={createManualBackup}
            />
          </View>
          <Text style={styles.hint}>
            Respaldo automático en la nube: el workflow de GitHub ejecuta un pg_dump diario a las
            03:00 UTC, lo cifra con GPG y lo publica como release. Esta política documenta la
            frecuencia y retención del sistema. El respaldo manual genera además una copia lógica
            consultable desde esta pantalla.
          </Text>
          {policy ? (
            <Text style={styles.policyMeta}>
              Configuración actual: cada {policy.frecuencia_horas} h · retención{' '}
              {policy.retencion_dias} días · {policy.activo ? 'activa' : 'inactiva'}
            </Text>
          ) : null}
        </AdminCard>

        <AdminCard title="Buscar y seleccionar respaldo">
          <View style={S.row}>
            <TextField
              label="Filtrar listado"
              value={filter}
              onChangeText={setFilter}
              placeholder="Código, archivo, tipo o estado…"
              style={S.fieldWide}
            />
            <AdminButton
              label="Buscar Respaldo"
              variant="secondary"
              icon="folder-open-outline"
              onPress={pickBackupFile}
            />
            <AdminButton
              label="Listar"
              variant="secondary"
              icon="list-outline"
              onPress={load}
            />
            <AdminButton
              label="Validar"
              variant="secondary"
              icon="shield-checkmark-outline"
              disabled={working || !selected}
              onPress={() => void validateSelected()}
            />
            <AdminButton
              label="Restaurar"
              icon="refresh-circle-outline"
              disabled={working || !selected}
              onPress={() => void restoreSelected()}
            />
            <AdminButton
              label="Descargar"
              variant="secondary"
              icon="download-outline"
              disabled={!selected}
              onPress={() => void downloadSelected()}
            />
            <AdminButton
              label="Eliminar"
              variant="danger"
              icon="trash-outline"
              disabled={!selected}
              onPress={deleteSelected}
            />
            <AdminButton
              label="Retornar"
              variant="secondary"
              icon="arrow-back-outline"
            onPress={() => router.replace('/(admin)' as any)}
            />
          </View>
          <Text style={styles.hint}>
            Buscar Respaldo permite seleccionar un archivo .json generado por el sistema. El
            archivo se valida antes de importarse y nunca se restaura si es inválido o incompatible.
          </Text>
        </AdminCard>

        {selected ? (
          <AdminCard title="Respaldo seleccionado">
            <View style={styles.detailGrid}>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Código de respaldo</Text>
                <Text style={styles.detailValue}>{selected.codigo}</Text>
              </View>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Nombre del archivo</Text>
                <Text style={styles.detailValue}>{selected.nombre_archivo}</Text>
              </View>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Fecha de creación</Text>
                <Text style={styles.detailValue}>
                  {formatDateTime(new Date(selected.fecha_creacion))}
                </Text>
              </View>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Tamaño del archivo</Text>
                <Text style={styles.detailValue}>{formatBytes(selected.tamano_bytes)}</Text>
              </View>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Ubicación del respaldo</Text>
                <Text style={styles.detailValue}>{selected.ubicacion}</Text>
              </View>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Estado</Text>
                <StatusBadge label={selected.estado} tone={STATUS_TONES[selected.estado] ?? 'muted'} />
              </View>
            </View>
            {lastValidation ? (
              <Text style={styles.validationText}>
                Última validación: {lastValidation.valid ? 'válida' : 'inválida'} ·{' '}
                {lastValidation.tables ?? 0} tablas · {lastValidation.rows ?? 0} filas
                {lastValidation.error ? ` · ${lastValidation.error}` : ''}
              </Text>
            ) : null}
            {selected.restore_detail ? (
              <Text style={styles.validationText}>{selected.restore_detail}</Text>
            ) : null}
          </AdminCard>
        ) : null}

        <AdminCard title="Historial de respaldos">
          <DataTable
            columns={columns}
            rows={filtered}
            loading={loading}
            keyExtractor={row => String(row.id)}
            minWidth={1120}
            emptyText="Sin respaldos registrados"
            emptyHint="Genera un respaldo manual o importa un archivo para comenzar."
          />
        </AdminCard>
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
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  hint: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    lineHeight: 18,
    marginTop: 10,
  },
  policyMeta: {
    color: ADMIN.info,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    marginTop: 6,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 6,
  },
  checkboxLabel: {
    color: ADMIN.text,
    fontSize: FontSize.sm,
  },
  empty: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    paddingVertical: 16,
    textAlign: 'center',
  },
  rowActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.lg,
  },
  detailItem: {
    minWidth: 180,
    flexGrow: 1,
    flexBasis: 180,
    gap: 4,
  },
  detailLabel: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  detailValue: {
    color: ADMIN.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  validationText: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    marginTop: 12,
  },
});
