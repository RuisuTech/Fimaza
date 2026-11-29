export type Role = 'admin' | 'vendedor' | 'almacenero' | 'jefe_ventas';

export interface User {
  id: string;
  email: string;
  password: string;
  name: string;
  role: Role;
  cargoId?: number;
  employeeId?: number;
  modules?: string[];
}

export * from './database';
