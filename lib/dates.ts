export type PeriodMode = 'Diario' | 'Semanal' | 'Mensual' | 'Anual';

export const PERIOD_MODES: PeriodMode[] = ['Diario', 'Semanal', 'Mensual', 'Anual'];

export interface PeriodBucket {
  key: string;
  label: string;
  start: Date;
  end: Date;
}

const pad = (value: number) => String(value).padStart(2, '0');

export function parseDateInput(value: string, endOfDay = false): Date | null {
  const trimmed = value.trim();

  const dmy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    const [, day, month, year] = dmy;
    const date = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      endOfDay ? 23 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 999 : 0,
    );
    if (
      date.getFullYear() === Number(year) &&
      date.getMonth() === Number(month) - 1 &&
      date.getDate() === Number(day)
    ) {
      return date;
    }
    return null;
  }

  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const [, year, month, day] = iso;
    const date = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      endOfDay ? 23 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 999 : 0,
    );
    if (
      date.getFullYear() === Number(year) &&
      date.getMonth() === Number(month) - 1 &&
      date.getDate() === Number(day)
    ) {
      return date;
    }
    return null;
  }

  return null;
}

export function formatDateInput(date: Date): string {
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatDateTime(date: Date): string {
  return `${formatDateInput(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function startOfMonth(reference = new Date()): Date {
  return new Date(reference.getFullYear(), reference.getMonth(), 1);
}

export function endOfToday(reference = new Date()): Date {
  return new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate(),
    23,
    59,
    59,
    999,
  );
}

export function startOfToday(reference = new Date()): Date {
  return new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
}

export function monthRange(reference = new Date()): { from: string; to: string } {
  return {
    from: formatDateInput(startOfMonth(reference)),
    to: formatDateInput(endOfToday(reference)),
  };
}

export interface RangeValidation {
  valid: boolean;
  error?: string;
  start?: Date;
  end?: Date;
}

export function validateRange(
  from: string,
  to: string,
  options: { allowFuture?: boolean; requireBoth?: boolean } = {},
): RangeValidation {
  const { allowFuture = false, requireBoth = true } = options;
  const start = parseDateInput(from);
  const end = parseDateInput(to, true);

  if (requireBoth && (!start || !end)) {
    return { valid: false, error: 'Usa el formato DD/MM/AAAA en ambas fechas.' };
  }
  if (!start || !end) {
    return { valid: false, error: 'Las fechas no tienen un formato válido (DD/MM/AAAA).' };
  }
  if (start.getTime() > end.getTime()) {
    return { valid: false, error: 'La fecha inicial no puede ser posterior a la fecha final.' };
  }
  if (!allowFuture) {
    const today = endOfToday();
    if (start.getTime() > today.getTime() || end.getTime() > today.getTime()) {
      return { valid: false, error: 'Las fechas no pueden ser posteriores a la fecha actual.' };
    }
  }

  return { valid: true, start, end };
}

const dayMs = 24 * 60 * 60 * 1000;

export function daysBetween(start: Date, end: Date): number {
  const a = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const b = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.max(0, Math.floor((b.getTime() - a.getTime()) / dayMs));
}

function bucketKey(mode: PeriodMode, start: Date): string {
  if (mode === 'Anual') return String(start.getFullYear());
  if (mode === 'Mensual') return `${start.getFullYear()}-${pad(start.getMonth() + 1)}`;
  return formatIsoDate(start);
}

function bucketLabel(mode: PeriodMode, start: Date, end: Date): string {
  if (mode === 'Anual') return String(start.getFullYear());
  if (mode === 'Mensual') {
    const months = [
      'Ene',
      'Feb',
      'Mar',
      'Abr',
      'May',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Oct',
      'Nov',
      'Dic',
    ];
    return `${months[start.getMonth()]} ${String(start.getFullYear()).slice(2)}`;
  }
  if (mode === 'Semanal') {
    return `${pad(start.getDate())}/${pad(start.getMonth() + 1)}`;
  }
  return `${pad(start.getDate())}/${pad(start.getMonth() + 1)}`;
}

export function buildPeriodBuckets(
  start: Date,
  end: Date,
  mode: PeriodMode,
): PeriodBucket[] {
  if (start.getTime() > end.getTime()) return [];

  const buckets: PeriodBucket[] = [];
  const push = (bucketStart: Date, bucketEnd: Date) => {
    buckets.push({
      key: bucketKey(mode, bucketStart),
      label: bucketLabel(mode, bucketStart, bucketEnd),
      start: bucketStart,
      end: bucketEnd,
    });
  };

  if (mode === 'Anual') {
    for (let year = start.getFullYear(); year <= end.getFullYear(); year += 1) {
      push(new Date(year, 0, 1), new Date(year + 1, 0, 1));
    }
    return buckets;
  }

  if (mode === 'Mensual') {
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const limit = new Date(end.getFullYear(), end.getMonth(), 1);
    while (cursor.getTime() <= limit.getTime()) {
      const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      push(new Date(cursor), next);
      cursor = next;
    }
    return buckets;
  }

  const totalDays = daysBetween(start, end) + 1;
  let step = 1;
  if (mode === 'Semanal') {
    step = 7;
  } else if (totalDays > 45) {
    step = Math.ceil(totalDays / 30);
  }

  let cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cursor.getTime() <= end.getTime()) {
    const next = new Date(cursor);
    next.setDate(next.getDate() + step);
    push(new Date(cursor), next);
    cursor = next;
  }

  return buckets;
}

export function findBucket(
  buckets: PeriodBucket[],
  date: Date,
): PeriodBucket | undefined {
  return buckets.find(
    bucket => date.getTime() >= bucket.start.getTime() && date.getTime() < bucket.end.getTime(),
  );
}

export function groupSum<T>(
  items: T[],
  buckets: PeriodBucket[],
  getDate: (item: T) => Date,
  getValue: (item: T) => number,
): number[] {
  const totals = buckets.map(() => 0);
  for (const item of items) {
    const bucket = findBucket(buckets, getDate(item));
    if (bucket) {
      const index = buckets.indexOf(bucket);
      totals[index] += getValue(item);
    }
  }
  return totals;
}
