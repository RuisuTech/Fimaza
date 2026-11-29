// Política de contraseña del sistema: 8+ caracteres, una mayúscula,
// un número y un carácter especial.

export const PASSWORD_POLICY_MESSAGE =
  'La contraseña debe tener al menos 8 caracteres, una letra mayúscula, un número y un carácter especial.';

export function isStrongPassword(value: string): boolean {
  if (typeof value !== 'string') return false;
  return (
    value.length >= 8 &&
    /[A-Z]/.test(value) &&
    /[0-9]/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  );
}
