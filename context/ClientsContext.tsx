import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { nextId } from '@/lib/ids';
import { useAuth } from '@/context/AuthContext';
import { Cliente } from '@/types';

export interface ClientInput {
  codigo?: string;
  nombres: string;
  apellidos: string;
  direccion: string;
  ruc?: string;
  dni?: string;
  tipo_cliente: string;
  telefono?: string;
  correo?: string;
  estado?: boolean;
}

interface MutationResult {
  success: boolean;
  error?: string;
}

interface ClientsContextType {
  clients: Cliente[];
  isLoading: boolean;
  addClient: (data: ClientInput) => Promise<MutationResult>;
  updateClient: (id: number, updates: ClientInput) => Promise<MutationResult>;
  deleteClient: (id: number) => Promise<MutationResult>;
}

const ClientsContext = createContext<ClientsContextType | undefined>(undefined);

function mapClient(row: any): Cliente {
  return {
    id: Number(row.id),
    codigo: row.codigo ?? undefined,
    tipo_documento: row.tipo_documento,
    numero_documento: row.numero_documento,
    nombres_razon_social: row.nombres_razon_social,
    nombres: row.nombres ?? undefined,
    apellidos: row.apellidos ?? undefined,
    direccion: row.direccion ?? undefined,
    ruc: row.ruc ?? undefined,
    dni: row.dni ?? undefined,
    tipo_cliente: row.tipo_cliente ?? undefined,
    telefono: row.telefono ?? undefined,
    correo: row.correo ?? undefined,
    estado: row.estado ?? true,
  };
}

function buildRow(data: ClientInput, id: number) {
  const nombres = data.nombres.trim();
  const apellidos = data.apellidos.trim();
  const tipoCliente = data.tipo_cliente?.trim() || (data.ruc?.trim() ? 'Empresa' : 'Persona');
  const ruc = data.ruc?.trim() || null;
  const dni = data.dni?.trim() || null;
  const tipoDocumento = tipoCliente === 'Empresa' ? 'RUC' : 'DNI';
  const numeroDocumento = (tipoCliente === 'Empresa' ? ruc : dni) ?? '';
  const razonSocial =
    `${nombres} ${apellidos}`.trim() || data.codigo?.trim() || `Cliente ${id}`;

  return {
    id,
    codigo: data.codigo?.trim() || String(id),
    tipo_documento: tipoDocumento,
    numero_documento: numeroDocumento,
    nombres_razon_social: razonSocial,
    nombres,
    apellidos,
    direccion: data.direccion?.trim() || null,
    ruc,
    dni,
    tipo_cliente: tipoCliente,
    telefono: data.telefono?.trim() || null,
    correo: data.correo?.trim().toLowerCase() || null,
    estado: data.estado ?? true,
  };
}

export function ClientsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [clients, setClients] = useState<Cliente[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setClients([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    loadClients();
  }, [user]);

  const loadClients = async () => {
    try {
      const { data, error } = await supabase
        .from('clientes')
        .select('*')
        .order('id', { ascending: true });
      if (error) throw error;
      setClients((data ?? []).map(mapClient));
    } catch (error) {
      console.error('Error cargando clientes:', error);
      setClients([]);
    } finally {
      setIsLoading(false);
    }
  };

  const addClient = async (data: ClientInput): Promise<MutationResult> => {
    const dni = data.dni?.trim() || '';
    const ruc = data.ruc?.trim() || '';
    const tipoDocumento = data.tipo_cliente === 'Empresa' ? 'RUC' : 'DNI';
    const numeroDocumento = tipoDocumento === 'RUC' ? ruc : dni;

    const duplicated = clients.some(
      client =>
        (dni && client.dni === dni) ||
        (ruc && client.ruc === ruc) ||
        (!client.dni &&
          !client.ruc &&
          client.tipo_documento === tipoDocumento &&
          client.numero_documento === numeroDocumento),
    );

    if (duplicated) {
      return { success: false, error: 'El documento ya está registrado' };
    }

    const id = nextId();
    const row = buildRow(data, id);
    const { error } = await supabase.from('clientes').insert(row);

    if (error) {
      return { success: false, error: error.message };
    }

    setClients(previous => [...previous, mapClient(row)]);
    return { success: true };
  };

  const updateClient = async (id: number, updates: ClientInput): Promise<MutationResult> => {
    const dni = updates.dni?.trim() || '';
    const ruc = updates.ruc?.trim() || '';

    const duplicated = clients.some(
      client =>
        client.id !== id &&
        ((dni && client.dni === dni) || (ruc && client.ruc === ruc)),
    );

    if (duplicated) {
      return { success: false, error: 'El documento ya está registrado' };
    }

    const row = buildRow(updates, id);
    const { error } = await supabase
      .from('clientes')
      .update({
        codigo: row.codigo,
        tipo_documento: row.tipo_documento,
        numero_documento: row.numero_documento,
        nombres_razon_social: row.nombres_razon_social,
        nombres: row.nombres,
        apellidos: row.apellidos,
        direccion: row.direccion,
        ruc: row.ruc,
        dni: row.dni,
        tipo_cliente: row.tipo_cliente,
        telefono: row.telefono,
        correo: row.correo,
        estado: row.estado,
      })
      .eq('id', id);

    if (error) return { success: false, error: error.message };

    setClients(previous =>
      previous.map(client => (client.id === id ? mapClient(row) : client)),
    );
    return { success: true };
  };

  const deleteClient = async (id: number): Promise<MutationResult> => {
    const { error } = await supabase.from('clientes').delete().eq('id', id);
    if (error) {
      return {
        success: false,
        error:
          'No se puede eliminar: el cliente tiene ventas asociadas. Desactívalo en su lugar.',
      };
    }

    setClients(previous => previous.filter(client => client.id !== id));
    return { success: true };
  };

  return (
    <ClientsContext.Provider value={{ clients, isLoading, addClient, updateClient, deleteClient }}>
      {children}
    </ClientsContext.Provider>
  );
}

export function useClients() {
  const context = useContext(ClientsContext);
  if (!context) throw new Error('useClients must be used within ClientsProvider');
  return context;
}
