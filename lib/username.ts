// Reglas de nombre de usuario del sistema de ventas.
// Usuario = inicial del primer nombre + inicial del apellido paterno (máx. 8).

export function buildUsername(nombres: string, apellidos: string): string {
  const firstName = nombres.trim().split(/\s+/)[0] ?? '';
  const firstSurname = apellidos.trim().split(/\s+/)[0] ?? '';
  const raw = `${firstName.charAt(0)}${firstSurname.charAt(0)}`
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return (raw || 'usuario').slice(0, 8);
}

export function uniqueUsername(base: string, taken: Iterable<string>): string {
  const normalizedBase = base.trim().toLowerCase().slice(0, 8) || 'usuario';
  const used = new Set(Array.from(taken, value => value.trim().toLowerCase()));
  if (!used.has(normalizedBase)) return normalizedBase;

  for (let index = 1; index < 100; index += 1) {
    const suffix = String(index);
    const candidate = `${normalizedBase.slice(0, Math.max(1, 8 - suffix.length))}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
  return normalizedBase;
}

export function matchesUsernameRule(
  username: string,
  nombres: string,
  apellidos: string,
): boolean {
  const base = buildUsername(nombres, apellidos);
  if (!base) return false;
  const candidate = username.trim().toLowerCase();
  if (candidate.length > 8) return false;
  return candidate === base || new RegExp(`^${base}\\d{1,6}$`).test(candidate);
}
