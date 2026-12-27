import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useGuest } from '@/context/GuestContext';
import { User, Empleado } from '@/types';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  mustChangePassword: boolean;
  login: (
    identifier: string,
    password: string,
  ) => Promise<{ success: boolean; error?: string; user?: User }>;
  changePassword: (password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const roleForCargo = (idCargo: number): User['role'] => {
  if (idCargo === 1) return 'admin';
  if (idCargo === 3) return 'almacenero';
  if (idCargo === 4) return 'jefe_ventas';
  return 'vendedor';
};

const buildSessionUser = (employee: Empleado): User => ({
  id: String(employee.id),
  email: employee.email ?? `${employee.usuario ?? employee.documento_identidad}@fimaza.local`,
  password: '',
  name: `${employee.nombres} ${employee.apellidos}`.trim(),
  role: roleForCargo(employee.id_cargo),
  cargoId: employee.id_cargo,
  employeeId: employee.id,
});

const LOCKED_MESSAGE =
  'Demasiados intentos fallidos. Tu acceso está bloqueado temporalmente. Intenta de nuevo en unos minutos.';

const GUEST_USER: User = {
  id: '1',
  email: 'invitado@fimaza.local',
  password: '',
  name: 'Invitado Demo',
  role: 'admin',
  cargoId: 1,
  employeeId: 1,
  modules: ['Ventas', 'Compras', 'Almacen'],
};

async function getMyProfile(): Promise<Empleado | null> {
  const { data, error } = await supabase.rpc('get_my_profile');
  if (error) return null;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;

  return {
    id: Number(row.id),
    id_cargo: Number(row.id_cargo),
    nombres: row.nombres,
    apellidos: row.apellidos,
    documento_identidad: row.documento_identidad,
    usuario: row.usuario ?? undefined,
    email: row.email ?? undefined,
    estado: Boolean(row.estado),
  };
}

async function getMyModules(): Promise<string[]> {
  const { data, error } = await supabase.rpc('get_my_permisos');
  if (error) return [];
  return Array.isArray(data) ? (data as string[]) : [];
}

async function getPasswordExpired(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_password_expired');
  if (error) return false;
  return data === true;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { isGuestMode, isReady: isGuestReady, guestRevision, exitGuestMode } = useGuest();
  const [realUser, setRealUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [mustChangePassword, setMustChangePassword] = useState(false);

  const guestUser = useMemo<User | null>(
    () => (isGuestMode ? { ...GUEST_USER, modules: [...(GUEST_USER.modules ?? [])] } : null),
    [isGuestMode, guestRevision],
  );
  const user = isGuestMode ? guestUser : realUser;
  const isLoading = !isGuestReady || (!isGuestMode && authLoading);
  const effectiveMustChangePassword = isGuestMode ? false : mustChangePassword;

  const loadUser = useCallback(async () => {
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setRealUser(null);
        setMustChangePassword(false);
        return;
      }
      const profile = await getMyProfile();
      if (!profile || !profile.estado) {
        await supabase.auth.signOut();
        setRealUser(null);
        setMustChangePassword(false);
        return;
      }
      const modules = await getMyModules();
      const passwordExpired = await getPasswordExpired();
      setRealUser({ ...buildSessionUser(profile), modules });
      setMustChangePassword(passwordExpired);
    } catch {
      setRealUser(null);
      setMustChangePassword(false);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isGuestReady) return;
    if (isGuestMode) {
      setAuthLoading(false);
      return;
    }

    setAuthLoading(true);
    void loadUser();

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) setRealUser(null);
    });
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') void loadUser();
    });

    return () => {
      data.subscription.unsubscribe();
      appStateSubscription.remove();
    };
  }, [isGuestReady, isGuestMode, loadUser]);

  const login = async (
    identifier: string,
    password: string,
  ): Promise<{ success: boolean; error?: string; user?: User }> => {
    if (isGuestMode) {
      return {
        success: false,
        error: 'Estás en una sesión de invitado. Sal de la sesión para ingresar con tu cuenta.',
      };
    }

    const normalized = identifier.trim();

    let email: string | null = null;
    let lockedUntil: string | null = null;
    let isActive = true;

    const { data: preCheck, error: preError } = await supabase.rpc('pre_login_check', {
      p_identifier: normalized,
    });

    if (!preError && preCheck) {
      const result = preCheck as {
        email?: string | null;
        estado?: boolean | null;
        locked_until?: string | null;
      };
      email = result.email ?? null;
      isActive = result.estado ?? true;
      lockedUntil = result.locked_until ?? null;
    } else {
      const { data: resolved } = await supabase.rpc('resolve_login_email', {
        p_identifier: normalized,
      });
      email = (resolved as string | null) ?? null;
    }

    if (lockedUntil && new Date(lockedUntil).getTime() > Date.now()) {
      return { success: false, error: LOCKED_MESSAGE };
    }

    if (email && !isActive) {
      return {
        success: false,
        error: 'Este usuario está inactivo. Contacta al Administrador.',
      };
    }

    if (!email) {
      await supabase.rpc('register_failed_login', { p_identifier: normalized });
      return { success: false, error: 'Usuario o contraseña incorrectos.' };
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      const { data: attempt } = await supabase.rpc('register_failed_login', {
        p_identifier: normalized,
      });
      const attemptLockedUntil = (attempt as { locked_until?: string | null } | null)
        ?.locked_until;
      if (attemptLockedUntil && new Date(attemptLockedUntil).getTime() > Date.now()) {
        return { success: false, error: LOCKED_MESSAGE };
      }
      return { success: false, error: 'Usuario o contraseña incorrectos.' };
    }

    await supabase.rpc('reset_login_attempts', { p_identifier: normalized });

    const profile = await getMyProfile();
    if (!profile) {
      await supabase.auth.signOut();
      return { success: false, error: 'Tu usuario no tiene un perfil activo.' };
    }

    if (!profile.estado) {
      await supabase.auth.signOut();
      return { success: false, error: 'Este usuario está inactivo. Contacta al Administrador.' };
    }

    const sessionUser = buildSessionUser(profile);
    const modules = await getMyModules();
    const passwordExpired = await getPasswordExpired();
    const nextUser = { ...sessionUser, modules };
    void supabase.rpc('log_audit', {
      p_tipo_accion: 'LOGIN',
      p_detalle: `Inicio de sesión (${nextUser.role})`,
    });
    setRealUser(nextUser);
    setMustChangePassword(passwordExpired);
    return { success: true, user: nextUser };
  };

  const changePassword = async (
    password: string,
  ): Promise<{ success: boolean; error?: string }> => {
    if (isGuestMode) return { success: true };

    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { success: false, error: error.message };

    const { error: markError } = await supabase.rpc('mark_password_changed');
    if (markError) return { success: false, error: markError.message };

    setMustChangePassword(false);
    return { success: true };
  };

  const logout = async () => {
    if (isGuestMode) {
      await exitGuestMode();
      setRealUser(null);
      setMustChangePassword(false);
      return;
    }

    void supabase.rpc('log_audit', {
      p_tipo_accion: 'LOGOUT',
      p_detalle: 'Cierre de sesión',
    });
    await supabase.auth.signOut();
    setRealUser(null);
    setMustChangePassword(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        mustChangePassword: effectiveMustChangePassword,
        login,
        changePassword,
        logout,
        isAdmin: user?.role === 'admin',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
