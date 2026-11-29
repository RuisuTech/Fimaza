export type Role = 'admin' | 'vendedor' | 'almacenero';

export interface User {
  id: string;
  email: string;
  password: string;
  name: string;
  role: Role;
  cargoId?: number;
  employeeId?: number;
}

export * from './database';
