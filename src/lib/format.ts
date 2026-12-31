import type { DisplayUnit } from '../types/filings';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const inrIntegerFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function unitLabel(unit: DisplayUnit): string {
  switch (unit) {
    case 'lakhs':
      return '₹ Lakhs';
    case 'crores':
      return '₹ Crores';
    case 'inr':
      return 'INR';
  }
}

export function unitShortSuffix(unit: DisplayUnit): string {
  switch (unit) {
    case 'lakhs':
      return 'L';
    case 'crores':
      return 'Cr';
    case 'inr':
      return '';
  }
}

export function toDisplayNumber(inr: number, unit: DisplayUnit): number {
  if (!Number.isFinite(inr)) return 0;
  switch (unit) {
    case 'lakhs':
      return inr / 1e5;
    case 'crores':
      return inr / 1e7;
    case 'inr':
      return inr;
  }
}

/**
 * Formats an INR value in the selected display scale with Indian digit grouping
 * and a proper minus sign (−) for negative numbers.
 */
export function formatMoney(
  inr: number | null | undefined,
  unit: DisplayUnit,
  options?: { compact?: boolean; signed?: boolean }
): string {
  if (inr === null || inr === undefined || !Number.isFinite(inr)) {
    return '—';
  }

  const isNeg = inr < 0;
  const absInr = Math.abs(inr);
  const sign = isNeg ? '−' : options?.signed && inr > 0 ? '+' : '';

  if (unit === 'inr') {
    const formatted =
      absInr >= 1e12
        ? absInr.toExponential(2)
        : inrIntegerFormatter.format(Math.round(absInr));
    return `${sign}₹${formatted}`;
  }

  const scaled = unit === 'lakhs' ? absInr / 1e5 : absInr / 1e7;
  const suffix = unit === 'lakhs' ? 'L' : 'Cr';

  if (scaled >= 1e9) {
    return `${sign}₹${scaled.toExponential(2)} ${suffix}`;
  }

  const decimals = options?.compact
    ? scaled >= 100
      ? 1
      : 2
    : scaled === 0
      ? 2
      : unit === 'crores' && scaled < 0.1
        ? 3
        : 2;

  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(scaled);

  return `${sign}₹${formatted} ${suffix}`;
}

/** Always formats exact INR integer string (e.g., ₹45,00,000) */
export function formatExactInr(inr: number | null | undefined): string {
  if (inr === null || inr === undefined || !Number.isFinite(inr)) return '—';
  const sign = inr < 0 ? '−' : '';
  return `${sign}₹${inrIntegerFormatter.format(Math.round(Math.abs(inr)))}`;
}

/** Formats raw filed figure alongside its declared unit string without conversion */
export function formatRawFiledAmount(
  value: number | null | undefined,
  rawUnit: string | null | undefined
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '−' : '';
  const absVal = Math.abs(value);
  const formatted =
    rawUnit?.toLowerCase() === 'rupees' || rawUnit?.toLowerCase() === 'inr'
      ? inrIntegerFormatter.format(absVal)
      : Number.isInteger(absVal)
        ? inrIntegerFormatter.format(absVal)
        : inrDecimalFormatter.format(absVal);
  return `${sign}${formatted}${rawUnit ? ` ${rawUnit}` : ''}`;
}

/** Formats percentage with proper minus sign */
export function formatPct(
  pct: number | null | undefined,
  options?: { signed?: boolean; decimals?: number }
): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—';
  const decimals = options?.decimals ?? 1;
  const isNeg = pct < 0;
  const sign = isNeg ? '−' : options?.signed && pct > 0 ? '+' : '';
  const absFormatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(pct));
  return `${sign}${absFormatted}%`;
}

/** Formats compact chart axis ticks */
export function formatAxisTick(value: number, unit: DisplayUnit): string {
  if (!Number.isFinite(value)) return '';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  if (unit === 'inr') {
    if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(abs % 1e7 === 0 ? 0 : 1)}Cr`;
    if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(abs % 1e5 === 0 ? 0 : 0)}L`;
    if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(0)}k`;
    return `${sign}₹${abs}`;
  }
  const suffix = unit === 'lakhs' ? 'L' : 'Cr';
  if (abs >= 1000) {
    return `${sign}₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(abs)}${suffix}`;
  }
  return `${sign}₹${abs % 1 === 0 ? abs : abs.toFixed(1)}${suffix}`;
}

/** Formats ISO YYYY-MM-DD as "29 Oct 2019" without timezone shift */
export function formatDisplayDate(iso: string | null | undefined, fallback?: string): string {
  if (!iso) return fallback || 'Unknown date';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return fallback || iso;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return fallback || iso;
  return `${day} ${MONTHS_SHORT[monthIdx]} ${year}`;
}

export function formatShortFy(fy: string | null | undefined): string {
  if (!fy) return 'No FY';
  return `FY ${fy}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
