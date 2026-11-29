import type { Cliente } from '@/types';

export function clientDisplayName(client: Pick<Cliente, 'nombres' | 'apellidos'>): string {
  return [client.nombres, client.apellidos].filter(Boolean).join(' ').trim() || 'Cliente';
}

export function clientDocument(client: Pick<Cliente, 'ruc' | 'dni'>): string {
  if (client.ruc) return `RUC ${client.ruc}`;
  if (client.dni) return `DNI ${client.dni}`;
  return '—';
}

export function clientInitials(client: Pick<Cliente, 'nombres' | 'apellidos'>): string {
  return clientDisplayName(client).trim().charAt(0).toUpperCase() || 'C';
}
