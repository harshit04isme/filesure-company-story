import type {
  AuditIssue,
  ExecutiveMetrics,
  LoanPair,
  NormalizedFiling,
  ParsedDate,
  ParseResult,
  RevisionDiff,
  YearlySummary,
} from '../types/filings';
import { formatDisplayDate, formatExactInr, formatPct, formatRawFiledAmount } from './format';

const MS_PER_DAY = 86_400_000;

const UNIT_MULTIPLIERS = new Map<string, { canonical: string; multiplier: number }>([
  ['rupee', { canonical: 'rupees', multiplier: 1 }],
  ['rupees', { canonical: 'rupees', multiplier: 1 }],
  ['inr', { canonical: 'rupees', multiplier: 1 }],
  ['rs', { canonical: 'rupees', multiplier: 1 }],
  ['rs.', { canonical: 'rupees', multiplier: 1 }],
  ['thousand', { canonical: 'thousands', multiplier: 1e3 }],
  ['thousands', { canonical: 'thousands', multiplier: 1e3 }],
  ['lakh', { canonical: 'lakhs', multiplier: 1e5 }],
  ['lakhs', { canonical: 'lakhs', multiplier: 1e5 }],
  ['lac', { canonical: 'lakhs', multiplier: 1e5 }],
  ['lacs', { canonical: 'lakhs', multiplier: 1e5 }],
  ['l', { canonical: 'lakhs', multiplier: 1e5 }],
  ['million', { canonical: 'millions', multiplier: 1e6 }],
  ['millions', { canonical: 'millions', multiplier: 1e6 }],
  ['crore', { canonical: 'crores', multiplier: 1e7 }],
  ['crores', { canonical: 'crores', multiplier: 1e7 }],
  ['cr', { canonical: 'crores', multiplier: 1e7 }],
  ['crs', { canonical: 'crores', multiplier: 1e7 }],
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function utcMsFromIso(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Strict date parser that accepts YYYY-MM-DD, DD/MM/YYYY, and ISO datetimes.
 * Never relies on `new Date("DD/MM/YYYY")`.
 */
export function parseFilingDate(rawInput: unknown): ParsedDate {
  if (rawInput === null || rawInput === undefined || rawInput === '') {
    return { raw: '', iso: null, timestamp: null, format: 'missing', ambiguous: false };
  }
  if (typeof rawInput !== 'string') {
    return {
      raw: String(rawInput),
      iso: null,
      timestamp: null,
      format: 'invalid',
      ambiguous: false,
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { raw: '', iso: null, timestamp: null, format: 'missing', ambiguous: false };
  }

  // Case 1: ISO YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { raw: trimmed, iso: null, timestamp: null, format: 'invalid', ambiguous: false };
    }
    const iso = toIsoDate(year, month, day);
    return { raw: trimmed, iso, timestamp: utcMsFromIso(iso), format: 'iso', ambiguous: false };
  }

  // Case 2: ISO datetime prefix YYYY-MM-DDT...
  const isoDtMatch = /^(\d{4})-(\d{2})-(\d{2})T/.exec(trimmed);
  if (isoDtMatch) {
    const year = Number(isoDtMatch[1]);
    const month = Number(isoDtMatch[2]);
    const day = Number(isoDtMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { raw: trimmed, iso: null, timestamp: null, format: 'invalid', ambiguous: false };
    }
    const iso = toIsoDate(year, month, day);
    return {
      raw: trimmed,
      iso,
      timestamp: utcMsFromIso(iso),
      format: 'iso-datetime',
      ambiguous: false,
    };
  }

  // Case 3: DD/MM/YYYY (Indian convention)
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { raw: trimmed, iso: null, timestamp: null, format: 'invalid', ambiguous: false };
    }
    const ambiguous = day <= 12 && month <= 12 && day !== month;
    const iso = toIsoDate(year, month, day);
    return { raw: trimmed, iso, timestamp: utcMsFromIso(iso), format: 'dmy-slash', ambiguous };
  }

  return { raw: trimmed, iso: null, timestamp: null, format: 'invalid', ambiguous: false };
}

function parseFinancialYear(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const startYear = Number(match[1]);
  const endTwoDigit = Number(match[2]);
  if (startYear < 1900 || startYear > 2200) return null;
  if ((startYear + 1) % 100 !== endTwoDigit) return null;
  return `${startYear}-${String(endTwoDigit).padStart(2, '0')}`;
}

function fyStartYear(fy: string): number {
  return Number(fy.slice(0, 4));
}

function makeFyString(startYear: number): string {
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

function deriveIndianFy(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m] = iso.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return null;
  const startYear = m >= 4 ? y : y - 1;
  return makeFyString(startYear);
}

function toFiniteNumber(
  value: unknown
): { num: number | null; coerced: boolean; invalid: boolean } {
  if (value === null || value === undefined || value === '') {
    return { num: null, coerced: false, invalid: false };
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { num: null, coerced: false, invalid: true };
    return { num: value, coerced: false, invalid: false };
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[,\s₹]/g, '');
    if (!cleaned) return { num: null, coerced: false, invalid: false };
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) return { num: null, coerced: false, invalid: true };
    return { num: parsed, coerced: true, invalid: false };
  }
  return { num: null, coerced: false, invalid: true };
}

function safeString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function safeStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const cleaned = value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((s) => s.trim());
  return cleaned.length > 0 ? cleaned : null;
}

function cloneSafeRaw(obj: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const key of Object.keys(obj)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    safe[key] = obj[key];
  }
  return safe;
}

function buildExactDedupeSignature(f: NormalizedFiling): string {
  return JSON.stringify([
    f.id.toUpperCase(),
    f.form.toLowerCase(),
    f.filedIso ?? f.filedRaw,
    f.financialYear ?? '',
    f.unitCanonical ?? '',
    f.revenueInr ?? '',
    f.profitInr ?? '',
    f.capitalInr ?? '',
    f.shareholders ?? '',
    f.shares ?? '',
    f.raisedInr ?? '',
    (f.lender ?? '').toLowerCase(),
    f.amountInr ?? '',
    (f.personName ?? '').toLowerCase(),
    f.directors ? [...f.directors].sort().join('|') : '',
    (f.note ?? '').toLowerCase(),
  ]);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function parseNumericIdSuffix(id: string): number | null {
  const match = /(\d+)$/.exec(id);
  return match ? Number(match[1]) : null;
}

function sortFilingsChronologically(list: NormalizedFiling[]): NormalizedFiling[] {
  return [...list].sort((a, b) => {
    const aHas = a.filedTimestamp !== null;
    const bHas = b.filedTimestamp !== null;
    if (aHas && bHas && a.filedTimestamp !== b.filedTimestamp) {
      return a.filedTimestamp! - b.filedTimestamp!;
    }
    if (aHas !== bHas) return aHas ? -1 : 1;
    // Tie-breaker: natural ID order, then sourceIndex
    const idCmp = a.id.localeCompare(b.id, undefined, { numeric: true });
    if (idCmp !== 0) return idCmp;
    return a.sourceIndex - b.sourceIndex;
  });
}

function severityRank(s: AuditIssue['severity']): number {
  return s === 'high' ? 0 : s === 'medium' ? 1 : 2;
}

function computePlainEnglishStory(
  company: string,
  metrics: ExecutiveMetrics,
  yearlySummaries: YearlySummary[],
  loanPairs: LoanPair[],
  revisions: RevisionDiff[],
  issues: AuditIssue[]
): string[] {
  const sentences: string[] = [];

  // Sentence 1: Origin + latest scale
  if (metrics.incorporationDate && metrics.latestAccounts && metrics.latestRevenueInr !== null) {
    const incorpYear = metrics.incorporationDate.slice(0, 4);
    const revCrores = metrics.latestRevenueInr / 1e7;
    const revText =
      revCrores >= 1
        ? `₹${revCrores.toFixed(2)} Cr`
        : `₹${(metrics.latestRevenueInr / 1e5).toFixed(2)} L`;
    const profitText =
      metrics.latestProfitInr === null
        ? ''
        : metrics.latestProfitInr >= 0
          ? `profitable (${metrics.latestMarginPct !== null ? formatPct(metrics.latestMarginPct) : ''} net margin)`
          : `loss-making (${metrics.latestMarginPct !== null ? formatPct(metrics.latestMarginPct) : ''} net margin)`;
    sentences.push(
      `Incorporated in ${incorpYear}, ${company} reached ${revText} in revenue in FY ${metrics.latestAccounts.effectiveFinancialYear}${profitText ? ` and is ${profitText}` : ''}.`
    );
  } else if (metrics.latestAccounts && metrics.latestRevenueInr !== null) {
    sentences.push(
      `${company} reported revenue of ${formatExactInr(metrics.latestRevenueInr)} in FY ${metrics.latestAccounts.effectiveFinancialYear}.`
    );
  } else {
    sentences.push(
      `This file contains limited structured accounts for ${company}. Review the filings ledger and alerts below for details.`
    );
  }

  // Sentence 2: Trajectory / milestones
  const growthParts: string[] = [];
  if (metrics.cagrPct !== null && metrics.cagrStartFy && metrics.cagrEndFy) {
    growthParts.push(
      `grew revenue at ${formatPct(metrics.cagrPct)} CAGR from FY ${metrics.cagrStartFy} to FY ${metrics.cagrEndFy}`
    );
  }
  if (metrics.totalRaisedInr && metrics.totalRaisedInr > 0) {
    growthParts.push(`raised ${formatExactInr(metrics.totalRaisedInr)} via share allotment`);
  }
  const hasLossYear = yearlySummaries.some((y) => y.profitInr !== null && y.profitInr < 0);
  if (hasLossYear && metrics.latestProfitInr !== null && metrics.latestProfitInr > 0) {
    growthParts.push('recovered cleanly from earlier loss-making years');
  }
  if (growthParts.length > 0) {
    const joinNaturally = (items: string[]): string => {
      if (items.length <= 1) return items[0] ?? '';
      if (items.length === 2) return `${items[0]} and ${items[1]}`;
      return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
    };
    sentences.push(`Over time, the company ${joinNaturally(growthParts)}.`);
  }

  // Sentence 3: Forensic caveat summary
  const highCount = issues.filter((i) => i.severity === 'high').length;
  const caveats: string[] = [];
  if (yearlySummaries.some((y) => y.hasSuspectUnit)) caveats.push('a probable unit-entry error');
  if (loanPairs.some((l) => l.hasDateConflict)) caveats.push('a loan date contradiction');
  if (metrics.missingAccountsFys.length > 0) {
    caveats.push(`missing FY ${metrics.missingAccountsFys.join(', ')} accounts`);
  }
  if (revisions.length > 0) caveats.push(`${revisions.length} revised filing${revisions.length > 1 ? 's' : ''}`);
  if (highCount > 0 || caveats.length > 0) {
    const topCaveats = caveats.slice(0, 3);
    const listText =
      topCaveats.length <= 1
        ? topCaveats[0] ?? ''
        : topCaveats.length === 2
          ? `${topCaveats[0]} and ${topCaveats[1]}`
          : `${topCaveats.slice(0, -1).join(', ')}, and ${topCaveats[topCaveats.length - 1]}`;
    sentences.push(
      `Before relying on these numbers, review ${highCount > 0 ? `${highCount} high-priority alert${highCount > 1 ? 's' : ''}` : 'the audit notes'} including ${listText}.`
    );
  } else {
    sentences.push('No major data-integrity contradictions were detected across the loaded filings.');
  }

  return sentences;
}

/**
 * Main defensive JSON string parser entry point.
 */
export function parseFilingsJsonString(rawText: string): ParseResult {
  const hasBom = rawText.charCodeAt(0) === 0xfeff;
  const cleaned = hasBom ? rawText.slice(1) : rawText;
  const rawByteSize = new TextEncoder().encode(cleaned).length;

  if (!cleaned.trim()) {
    return {
      ok: false,
      code: 'EMPTY',
      error: 'The JSON input is empty. Paste a valid company filings JSON object or load the sample dataset.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Syntax error while parsing JSON';
    return {
      ok: false,
      code: 'INVALID_JSON',
      error: 'Invalid JSON syntax. Please check commas, quotes, and brackets.',
      detail: message,
    };
  }

  return normalizeFilingsData(parsed, { hasBom, rawByteSize });
}

/**
 * Pure normalization & forensic audit pipeline for already-parsed JSON data.
 */
export function normalizeFilingsData(
  input: unknown,
  meta?: { hasBom?: boolean; rawByteSize?: number }
): ParseResult {
  if (!isPlainObject(input)) {
    return {
      ok: false,
      code: 'INVALID_SCHEMA',
      error: 'Root JSON value must be an object containing a "filings" array.',
      detail: `Received ${Array.isArray(input) ? 'array' : input === null ? 'null' : typeof input}.`,
    };
  }

  const rawFilings = input['filings'];
  if (!Array.isArray(rawFilings)) {
    return {
      ok: false,
      code: 'INVALID_SCHEMA',
      error: 'Missing or invalid "filings" field. Expected an array of filing objects.',
    };
  }

  const company = safeString(input['company']) ?? 'Unnamed Company';
  const note = safeString(input['note']);
  const isSynthetic = Boolean(note && /made up|sample|fictional|dummy|synthetic/i.test(note));

  const issues: AuditIssue[] = [];
  let issueSeq = 1;
  const addIssue = (issue: Omit<AuditIssue, 'id'>): AuditIssue => {
    const created: AuditIssue = { id: `ISSUE-${String(issueSeq++).padStart(2, '0')}`, ...issue };
    issues.push(created);
    return created;
  };

  let skippedNonObjectCount = 0;
  const processed: NormalizedFiling[] = [];
  const formTypesSet = new Set<string>();
  const unitSet = new Set<string>();
  const mixedDateRecords: NormalizedFiling[] = [];
  const invalidDateRecords: NormalizedFiling[] = [];
  const ambiguousDateRecords: NormalizedFiling[] = [];
  const coercedNumericIds: string[] = [];
  const unknownUnitRecords: { id: string; unit: string }[] = [];
  const invalidFyRecords: { id: string; fy: string }[] = [];

  for (let i = 0; i < rawFilings.length; i++) {
    const entry = rawFilings[i];
    if (!isPlainObject(entry)) {
      skippedNonObjectCount++;
      continue;
    }

    const rawId = safeString(entry['id']);
    const id = rawId ?? `UNID-${i + 1}`;
    const hasMissingId = rawId === null;
    const form = safeString(entry['form']) ?? 'Unknown filing';
    formTypesSet.add(form);

    const parsedDate = parseFilingDate(entry['filed']);
    const rawFy = entry['financial_year'];
    const explicitFy = parseFinancialYear(rawFy);
    if (rawFy !== null && rawFy !== undefined && rawFy !== '' && !explicitFy) {
      invalidFyRecords.push({ id, fy: String(rawFy) });
    }
    const derivedFy = deriveIndianFy(parsedDate.iso);
    const effectiveFy = explicitFy ?? derivedFy;

    const unitRaw = safeString(entry['unit']);
    const unitInfo = unitRaw ? UNIT_MULTIPLIERS.get(unitRaw.toLowerCase()) : undefined;
    if (unitRaw && !unitInfo) {
      unknownUnitRecords.push({ id, unit: unitRaw });
    }
    if (form.toLowerCase() === 'accounts' && unitInfo) {
      unitSet.add(unitInfo.canonical);
    }

    const revParsed = toFiniteNumber(entry['revenue']);
    const profParsed = toFiniteNumber(entry['profit']);
    const capParsed = toFiniteNumber(entry['capital_inr']);
    const raisedParsed = toFiniteNumber(entry['raised_inr']);
    const sharesParsed = toFiniteNumber(entry['shares']);
    const amountParsed = toFiniteNumber(entry['amount_inr']);
    const shareholdersParsed = toFiniteNumber(entry['shareholders']);

    if (
      revParsed.coerced ||
      profParsed.coerced ||
      capParsed.coerced ||
      raisedParsed.coerced ||
      sharesParsed.coerced ||
      amountParsed.coerced ||
      shareholdersParsed.coerced
    ) {
      coercedNumericIds.push(id);
    }

    const multiplier = unitInfo?.multiplier ?? 1;
    const canNormalizeAccountsMoney = unitInfo !== undefined;

    const roundInr = (val: number) => Math.round(val * 100) / 100;

    const revenueInr =
      revParsed.num !== null && (form.toLowerCase() !== 'accounts' || canNormalizeAccountsMoney)
        ? roundInr(revParsed.num * multiplier)
        : null;
    const profitInr =
      profParsed.num !== null && (form.toLowerCase() !== 'accounts' || canNormalizeAccountsMoney)
        ? roundInr(profParsed.num * multiplier)
        : null;

    const marginPct =
      revenueInr !== null && profitInr !== null && revenueInr !== 0
        ? (profitInr / revenueInr) * 100
        : null;

    const impliedSharePriceInr =
      raisedParsed.num !== null && sharesParsed.num !== null && sharesParsed.num > 0
        ? raisedParsed.num / sharesParsed.num
        : null;

    const filing: NormalizedFiling = {
      uid: `rec-${i}-${id}`,
      sourceIndex: i,
      id,
      hasMissingId,
      form,
      filedRaw: parsedDate.raw,
      filedIso: parsedDate.iso,
      filedTimestamp: parsedDate.timestamp,
      filedFormat: parsedDate.format,
      financialYear: explicitFy,
      derivedFinancialYear: derivedFy,
      effectiveFinancialYear: effectiveFy,
      isFinancialYearDerived: explicitFy === null && derivedFy !== null,
      unitRaw,
      unitCanonical: unitInfo?.canonical ?? null,
      revenueRaw: revParsed.num,
      profitRaw: profParsed.num,
      revenueInr,
      profitInr,
      marginPct,
      note: safeString(entry['note']),
      directors: safeStringArray(entry['directors']),
      capitalInr: capParsed.num,
      shareholders: shareholdersParsed.num,
      shares: sharesParsed.num,
      raisedInr: raisedParsed.num,
      impliedSharePriceInr,
      lender: safeString(entry['lender']),
      amountInr: amountParsed.num,
      personName: safeString(entry['name']),
      status: 'active',
      supersededBy: null,
      isRevised: false,
      duplicateCount: 0,
      duplicateRawDates: [],
      lagDaysFromFyEnd: null,
      isPartialFy: false,
      partialFyDays: null,
      suspectUnit: null,
      hasDateConflict: false,
      isOutOfOrder: false,
      issueIds: [],
      raw: cloneSafeRaw(entry),
    };

    if (parsedDate.format === 'dmy-slash') mixedDateRecords.push(filing);
    if (parsedDate.format === 'invalid') invalidDateRecords.push(filing);
    if (parsedDate.ambiguous) ambiguousDateRecords.push(filing);

    processed.push(filing);
  }

  // Flag malformed schema entries if any
  if (skippedNonObjectCount > 0) {
    addIssue({
      severity: 'medium',
      category: 'schema-warning',
      title: `Skipped ${skippedNonObjectCount} non-object record${skippedNonObjectCount > 1 ? 's' : ''} inside filings array`,
      filingIds: [],
      whyItMatters:
        'Malformed entries (null, strings, arrays, or primitives) inside "filings" cannot represent valid filings.',
      howHandled: 'Skipped safely during parsing without crashing the dashboard.',
    });
  }

  if (coercedNumericIds.length > 0) {
    addIssue({
      severity: 'low',
      category: 'numeric-coercion',
      title: 'Numeric values stored as strings',
      filingIds: [...new Set(coercedNumericIds)],
      whyItMatters: 'String-encoded numbers can silently concatenate instead of adding in naive JavaScript.',
      howHandled: 'Converted cleanly to finite numbers after stripping commas, spaces, and ₹ symbols.',
    });
  }

  if (unknownUnitRecords.length > 0) {
    addIssue({
      severity: 'high',
      category: 'mixed-units',
      title: 'Unrecognized monetary unit encountered',
      filingIds: unknownUnitRecords.map((r) => r.id),
      rawValue: unknownUnitRecords.map((r) => `${r.id}: "${r.unit}"`).join(', '),
      whyItMatters: 'Without a known scale factor, figures cannot be safely converted to INR or compared with other years.',
      howHandled: 'Left un-normalized (excluded from INR charts) so values are never silently mis-scaled.',
    });
  }

  if (invalidFyRecords.length > 0) {
    addIssue({
      severity: 'medium',
      category: 'schema-warning',
      title: 'Malformed financial_year format',
      filingIds: invalidFyRecords.map((r) => r.id),
      rawValue: invalidFyRecords.map((r) => `${r.id}: "${r.fy}"`).join(', '),
      whyItMatters: 'Invalid FY strings break yearly grouping and YoY comparisons.',
      howHandled: 'Ignored invalid string and derived Indian FY (Apr–Mar) from the normalized filing date where possible.',
    });
  }

  // Exact deduplication (using Map)
  const signatureMap = new Map<string, NormalizedFiling>();
  const kept: NormalizedFiling[] = [];
  let deduplicatedCount = 0;

  for (const f of processed) {
    const sig = buildExactDedupeSignature(f);
    const existing = signatureMap.get(sig);
    if (existing) {
      deduplicatedCount++;
      f.status = 'duplicate-removed';
      // Prefer ISO date format as the canonical kept entry
      if (existing.filedFormat !== 'iso' && f.filedFormat === 'iso') {
        existing.duplicateCount += 1;
        existing.duplicateRawDates.push(existing.filedRaw);
        existing.filedRaw = f.filedRaw;
        existing.filedFormat = f.filedFormat;
      } else {
        existing.duplicateCount += 1;
        existing.duplicateRawDates.push(f.filedRaw);
      }
      continue;
    }
    signatureMap.set(sig, f);
    kept.push(f);
  }

  // Report exact duplicates
  for (const f of kept) {
    if (f.duplicateCount > 0) {
      const datesSeen = [f.filedRaw, ...f.duplicateRawDates].filter(Boolean);
      const hasFormatDiff = new Set(datesSeen).size > 1;
      const iss = addIssue({
        severity: 'high',
        category: 'duplicate',
        title: `Duplicate filing removed (${f.id})`,
        filingIds: [f.id],
        financialYear: f.effectiveFinancialYear,
        rawValue: hasFormatDiff
          ? `${f.duplicateCount + 1} identical entries with dates: ${datesSeen.map((d) => `"${d}"`).join(' vs ')}`
          : `${f.duplicateCount + 1} identical entries on ${f.filedIso ?? f.filedRaw}`,
        whyItMatters: hasFormatDiff
          ? 'The duplicate was masked by mismatched date formatting (DD/MM/YYYY vs YYYY-MM-DD). Naive string deduplication would miss it and double-count this filing.'
          : 'Duplicate filings inflate totals and clutter the company timeline.',
        howHandled:
          'Parsed dates strictly to ISO format, merged identical records into a single entry, and preserved the removed copy count in the audit trail.',
      });
      f.issueIds.push(iss.id);
    }
  }

  // Check conflicting duplicates (same real ID, different payload)
  const byIdMap = new Map<string, NormalizedFiling[]>();
  for (const f of kept) {
    if (f.hasMissingId) continue;
    const key = f.id.toUpperCase();
    const list = byIdMap.get(key) ?? [];
    list.push(f);
    byIdMap.set(key, list);
  }
  for (const [idKey, group] of byIdMap.entries()) {
    if (group.length > 1) {
      for (const g of group) g.status = 'conflict';
      const iss = addIssue({
        severity: 'high',
        category: 'conflicting-duplicate',
        title: `Conflicting records share Filing ID ${idKey}`,
        filingIds: [idKey],
        rawValue: group.map((g) => `${g.form} (${g.filedRaw})`).join(' vs '),
        whyItMatters:
          'Two records claim the same Filing ID but carry different values — auto-dropping either one could discard legitimate data.',
        howHandled: 'Preserved all conflicting entries and flagged them for manual verification.',
      });
      for (const g of group) g.issueIds.push(iss.id);
    }
  }

  // Check out-of-order array positions among unique records (excluding exact duplicates)
  const outOfOrderItems: NormalizedFiling[] = [];
  let maxSeenTs = -Infinity;
  for (const f of kept) {
    if (f.filedTimestamp === null) continue;
    if (f.filedTimestamp < maxSeenTs) {
      f.isOutOfOrder = true;
      outOfOrderItems.push(f);
    } else {
      maxSeenTs = f.filedTimestamp;
    }
  }
  if (outOfOrderItems.length > 0) {
    const iss = addIssue({
      severity: 'medium',
      category: 'out-of-order',
      title: 'Input filings are not sorted chronologically',
      filingIds: outOfOrderItems.map((x) => x.id),
      rawValue: outOfOrderItems
        .map((x) => `${x.id} (${x.filedIso ?? x.filedRaw}) appears after a later-dated filing`)
        .join('; '),
      whyItMatters: 'Rendering records in raw array order scrambles the company story and hides timing anomalies.',
      howHandled: 'Sorted all timeline and ledger views strictly by normalized ISO date with ID tie-breaking.',
    });
    for (const x of outOfOrderItems) x.issueIds.push(iss.id);
  }

  // Sort chronologically
  const filings = sortFilingsChronologically(kept);

  // Date format issues
  if (mixedDateRecords.length > 0) {
    const ids = [...new Set(mixedDateRecords.map((r) => r.id))];
    const iss = addIssue({
      severity: 'medium',
      category: 'date-format',
      title: 'Non-ISO date format detected (DD/MM/YYYY)',
      filingIds: ids,
      rawValue: mixedDateRecords.map((r) => `${r.id}: "${r.filedRaw}"`).join(', '),
      whyItMatters:
        'JavaScript’s built-in Date parser returns Invalid Date for "DD/MM/YYYY" strings and string sorting breaks chronology.',
      howHandled:
        'Parsed strictly with calendar validation (supporting DD/MM/YYYY and YYYY-MM-DD), normalized internally to ISO, and displayed consistently.',
    });
    for (const r of filings) {
      if (ids.includes(r.id)) r.issueIds.push(iss.id);
    }
  }

  if (invalidDateRecords.length > 0) {
    const iss = addIssue({
      severity: 'high',
      category: 'invalid-date',
      title: 'Invalid or impossible filing date',
      filingIds: invalidDateRecords.map((r) => r.id),
      rawValue: invalidDateRecords.map((r) => `${r.id}: "${r.filedRaw}"`).join(', '),
      whyItMatters: 'Impossible dates (like Feb 30 or unparseable text) cannot be placed accurately on a timeline.',
      howHandled: 'Preserved raw string safely and placed record at the end of the timeline with a warning.',
    });
    for (const r of invalidDateRecords) r.issueIds.push(iss.id);
  }

  if (ambiguousDateRecords.length > 0) {
    addIssue({
      severity: 'low',
      category: 'date-format',
      title: 'Ambiguous slash date interpreted as DD/MM/YYYY',
      filingIds: ambiguousDateRecords.map((r) => r.id),
      rawValue: ambiguousDateRecords.map((r) => `${r.id}: "${r.filedRaw}"`).join(', '),
      whyItMatters: 'When both day and month are ≤ 12, DD/MM/YYYY vs MM/DD/YYYY cannot be proven from syntax alone.',
      howHandled: 'Applied Indian DD/MM/YYYY convention and noted the assumption.',
    });
  }

  // Mixed units issue
  if (unitSet.size > 1) {
    const list = [...unitSet];
    addIssue({
      severity: 'medium',
      category: 'mixed-units',
      title: `Mixed monetary units across Accounts (${list.length} scales)`,
      filingIds: filings
        .filter((f) => f.form.toLowerCase() === 'accounts')
        .map((f) => f.id),
      rawValue: `Accounts use: ${list.join(', ')} (event filings use raw *_inr integers)`,
      whyItMatters:
        'Comparing raw numbers across rupees, lakhs, and crores without normalization creates orders-of-magnitude errors.',
      howHandled:
        'Normalized every figure to INR internally as a single source of truth. Use the unit toggle above to view everything in Lakhs, Crores, or INR.',
    });
  }

  // Revisions & Accounts grouping by FY using Map
  const accountsByFy = new Map<string, NormalizedFiling[]>();
  const annualReturnsByFy = new Map<string, NormalizedFiling[]>();
  const eventsByFy = new Map<string, NormalizedFiling[]>();
  let incorporationRecord: NormalizedFiling | null = null;

  for (const f of filings) {
    const formLower = f.form.toLowerCase();
    const fy = f.effectiveFinancialYear;

    if (formLower === 'incorporation' && !incorporationRecord) {
      incorporationRecord = f;
    }

    if (formLower === 'accounts' && fy) {
      const list = accountsByFy.get(fy) ?? [];
      list.push(f);
      accountsByFy.set(fy, list);
    } else if (formLower === 'annual return' && fy) {
      const list = annualReturnsByFy.get(fy) ?? [];
      list.push(f);
      annualReturnsByFy.set(fy, list);
    } else if (fy) {
      const list = eventsByFy.get(fy) ?? [];
      list.push(f);
      eventsByFy.set(fy, list);
    }
  }

  const revisions: RevisionDiff[] = [];
  const activeAccountsByFy = new Map<string, NormalizedFiling>();
  const supersededAccountsByFy = new Map<string, NormalizedFiling[]>();

  for (const [fy, group] of accountsByFy.entries()) {
    const sorted = [...group].sort((a, b) => {
      const aTs = a.filedTimestamp ?? 0;
      const bTs = b.filedTimestamp ?? 0;
      if (aTs !== bTs) return aTs - bTs;
      const aRev = a.note && /revis/i.test(a.note) ? 1 : 0;
      const bRev = b.note && /revis/i.test(b.note) ? 1 : 0;
      if (aRev !== bRev) return aRev - bRev;
      return a.id.localeCompare(b.id, undefined, { numeric: true });
    });

    const latest = sorted[sorted.length - 1];
    activeAccountsByFy.set(fy, latest);

    if (sorted.length > 1) {
      latest.isRevised = true;
      const earlier = sorted.slice(0, -1);
      for (const oldRec of earlier) {
        if (oldRec.status !== 'conflict') {
          oldRec.status = 'superseded';
          oldRec.supersededBy = latest.id;
        }
      }
      supersededAccountsByFy.set(fy, earlier);

      const original = earlier[0];
      const revDelta =
        latest.revenueInr !== null && original.revenueInr !== null
          ? latest.revenueInr - original.revenueInr
          : null;
      const revDeltaPct =
        revDelta !== null && original.revenueInr !== null && original.revenueInr !== 0
          ? (revDelta / original.revenueInr) * 100
          : null;
      const profDelta =
        latest.profitInr !== null && original.profitInr !== null
          ? latest.profitInr - original.profitInr
          : null;
      const profDeltaPct =
        profDelta !== null && original.profitInr !== null && original.profitInr !== 0
          ? (profDelta / Math.abs(original.profitInr)) * 100
          : null;
      const daysBetween =
        latest.filedTimestamp !== null && original.filedTimestamp !== null
          ? Math.round((latest.filedTimestamp - original.filedTimestamp) / MS_PER_DAY)
          : null;

      revisions.push({
        financialYear: fy,
        original,
        revised: latest,
        allVersions: sorted,
        revenueDeltaInr: revDelta,
        revenueDeltaPct: revDeltaPct,
        profitDeltaInr: profDelta,
        profitDeltaPct: profDeltaPct,
        marginBeforePct: original.marginPct,
        marginAfterPct: latest.marginPct,
        daysBetweenFilings: daysBetween,
      });

      const iss = addIssue({
        severity: 'high',
        category: 'revision',
        title: `Revised Accounts superseded original filing (FY ${fy})`,
        filingIds: sorted.map((s) => s.id),
        financialYear: fy,
        rawValue: `${original.id} (rev ${formatRawFiledAmount(original.revenueRaw, original.unitRaw)}, profit ${formatRawFiledAmount(original.profitRaw, original.unitRaw)}) → ${latest.id} (rev ${formatRawFiledAmount(latest.revenueRaw, latest.unitRaw)}, profit ${formatRawFiledAmount(latest.profitRaw, latest.unitRaw)})`,
        whyItMatters: `Using the superseded filing or summing both distorts FY ${fy}. Revenue changed by ${revDeltaPct !== null ? formatPct(revDeltaPct, { signed: true }) : '—'} and profit changed by ${profDeltaPct !== null ? formatPct(profDeltaPct, { signed: true }) : '—'}.`,
        howHandled: `Used revised filing ${latest.id} as authoritative in KPIs and charts; kept ${original.id} visible in the revision diff card and ledger.`,
      });
      for (const s of sorted) s.issueIds.push(iss.id);
    }
  }

  // Loan pairing & chronology conflict detection
  const loanGroups = new Map<string, { lender: string; amountInr: number | null; registered: NormalizedFiling[]; repaid: NormalizedFiling[] }>();
  for (const f of filings) {
    const fl = f.form.toLowerCase();
    if (fl !== 'loan registered' && fl !== 'loan repaid') continue;
    const lender = f.lender ?? 'Unknown Lender';
    const key = `${lender.toLowerCase()}::${f.amountInr ?? 'unknown'}`;
    const existing = loanGroups.get(key) ?? { lender, amountInr: f.amountInr, registered: [], repaid: [] };
    if (fl === 'loan registered') existing.registered.push(f);
    else existing.repaid.push(f);
    loanGroups.set(key, existing);
  }

  const loanPairs: LoanPair[] = [];
  for (const [key, grp] of loanGroups.entries()) {
    const count = Math.max(grp.registered.length, grp.repaid.length);
    for (let i = 0; i < count; i++) {
      const reg = grp.registered[i] ?? null;
      const rep = grp.repaid[i] ?? null;
      let daysDelta: number | null = null;
      let hasConflict = false;
      let idSuggestsLater = false;
      if (reg && rep && reg.filedTimestamp !== null && rep.filedTimestamp !== null) {
        daysDelta = Math.round((rep.filedTimestamp - reg.filedTimestamp) / MS_PER_DAY);
        if (daysDelta < 0) {
          hasConflict = true;
          reg.hasDateConflict = true;
          rep.hasDateConflict = true;
          const regNum = parseNumericIdSuffix(reg.id);
          const repNum = parseNumericIdSuffix(rep.id);
          if (regNum !== null && repNum !== null && repNum > regNum) {
            idSuggestsLater = true;
          }
          const iss = addIssue({
            severity: 'high',
            category: 'loan-conflict',
            title: `Loan repaid ${Math.abs(daysDelta)} days before it was registered`,
            filingIds: [reg.id, rep.id],
            rawValue: `${reg.id} registered ${reg.filedRaw} | ${rep.id} repaid ${rep.filedRaw} (${grp.lender}, ${formatExactInr(grp.amountInr)})`,
            whyItMatters: `A loan cannot normally be repaid before registration. No charge ID links the two records${idSuggestsLater ? `, and ${rep.id} appears much later in the Filing ID sequence than ${reg.id}, suggesting a possible year typo` : ''}.`,
            howHandled:
              'Preserved the recorded dates without guessing a corrected year, and surfaced a prominent conflict callout for CA/legal verification.',
          });
          reg.issueIds.push(iss.id);
          rep.issueIds.push(iss.id);
        }
      }
      loanPairs.push({
        key: `${key}-${i}`,
        lender: grp.lender,
        amountInr: grp.amountInr,
        registered: reg,
        repaid: rep,
        hasDateConflict: hasConflict,
        daysFromRegisterToRepay: daysDelta,
        idOrderSuggestsLaterRepayment: idSuggestsLater,
      });
    }
  }

  // Build ordered FY range across all accounts & annual returns & events
  const allFyStartYears: number[] = [];
  for (const fy of activeAccountsByFy.keys()) allFyStartYears.push(fyStartYear(fy));
  for (const fy of annualReturnsByFy.keys()) allFyStartYears.push(fyStartYear(fy));
  for (const fy of eventsByFy.keys()) allFyStartYears.push(fyStartYear(fy));

  const sortedAccountFys = [...activeAccountsByFy.keys()].sort((a, b) => fyStartYear(a) - fyStartYear(b));

  // Detect probable 100x unit mismatch (e.g., S1239 lakhs instead of crores)
  for (let i = 0; i < sortedAccountFys.length; i++) {
    const fy = sortedAccountFys[i];
    const acc = activeAccountsByFy.get(fy)!;
    if (acc.revenueInr === null || acc.revenueInr <= 0 || !acc.unitCanonical) continue;
    if (acc.unitCanonical !== 'lakhs' && acc.unitCanonical !== 'rupees') continue;

    const prev = i > 0 ? activeAccountsByFy.get(sortedAccountFys[i - 1]) : null;
    const next = i < sortedAccountFys.length - 1 ? activeAccountsByFy.get(sortedAccountFys[i + 1]) : null;

    const prevRev = prev?.revenueInr ?? null;
    const nextRev = next?.revenueInr ?? null;
    const curRev = acc.revenueInr;

    const precipitousDropFromPrev = prevRev !== null && prevRev > 0 && curRev / prevRev < 0.1;
    const giantJumpToNext = nextRev !== null && nextRev > 0 && nextRev / curRev > 10;

    if (precipitousDropFromPrev || giantJumpToNext) {
      const mult = 100;
      const adjRev = curRev * mult;
      const adjProf = acc.profitInr !== null ? acc.profitInr * mult : null;
      const fitsPrev = prevRev === null || (adjRev >= prevRev * 0.4 && adjRev <= prevRev * 3.5);
      const fitsNext = nextRev === null || (adjRev >= nextRev * 0.3 && adjRev <= nextRev * 2.5);

      if (fitsPrev && fitsNext && acc.unitCanonical === 'lakhs') {
        const dropPct = prevRev !== null ? ((curRev - prevRev) / prevRev) * 100 : null;
        const jumpPct = nextRev !== null ? ((nextRev - curRev) / curRev) * 100 : null;
        const reasonParts: string[] = [];
        if (dropPct !== null) reasonParts.push(`${formatPct(dropPct)} YoY drop vs FY ${prev?.effectiveFinancialYear}`);
        if (jumpPct !== null) reasonParts.push(`${formatPct(jumpPct, { signed: true })} jump into FY ${next?.effectiveFinancialYear}`);
        if (acc.marginPct !== null) reasonParts.push(`margin remains ${formatPct(acc.marginPct)}`);

        acc.suspectUnit = {
          rawUnit: acc.unitRaw ?? acc.unitCanonical,
          suggestedUnit: 'crores',
          multiplier: mult,
          adjustedRevenueInr: Math.round(adjRev * 100) / 100,
          adjustedProfitInr: Math.round((adjProf ?? 0) * 100) / 100,
          reason: reasonParts.join(', '),
        };

        const iss = addIssue({
          severity: 'high',
          category: 'unit-outlier',
          title: `Probable 100× unit mismatch in FY ${fy} (${acc.id})`,
          filingIds: [acc.id],
          financialYear: fy,
          rawValue: `unit: "${acc.unitRaw}", revenue: ${acc.revenueRaw}, profit: ${acc.profitRaw} (${formatExactInr(acc.revenueInr)} as filed)`,
          whyItMatters: `Taken literally as ${acc.unitRaw}, FY ${fy} shows an implausible ${reasonParts.join(' and ')}. ${prev?.unitCanonical === 'crores' ? `Notably, the preceding Accounts filing (${prev.id}) used "crores".` : ''} If entered as crores instead of lakhs, revenue would be ${formatExactInr(adjRev)}.`,
          howHandled:
            'Displayed as-filed by default (never silently rewritten) with a warning marker on the chart and an explicit toggle to preview "if crores".',
        });
        acc.issueIds.push(iss.id);
      }
    }
  }

  // Late Accounts filing check & partial first FY check
  const initialLagValues: number[] = [];
  for (const fy of sortedAccountFys) {
    const earliest = (supersededAccountsByFy.get(fy)?.[0] ?? activeAccountsByFy.get(fy))!;
    if (earliest.filedTimestamp !== null) {
      const fyEndMs = Date.UTC(fyStartYear(fy) + 1, 2, 31); // Mar 31
      const lag = Math.round((earliest.filedTimestamp - fyEndMs) / MS_PER_DAY);
      earliest.lagDaysFromFyEnd = lag;
      const active = activeAccountsByFy.get(fy)!;
      if (active !== earliest && active.filedTimestamp !== null) {
        active.lagDaysFromFyEnd = Math.round((active.filedTimestamp - fyEndMs) / MS_PER_DAY);
      }
      initialLagValues.push(lag);
    }
  }

  const medianLag = median(initialLagValues);
  const lateFys = new Set<string>();
  if (medianLag !== null && initialLagValues.length >= 3) {
    for (const fy of sortedAccountFys) {
      const earliest = (supersededAccountsByFy.get(fy)?.[0] ?? activeAccountsByFy.get(fy))!;
      if (
        earliest.lagDaysFromFyEnd !== null &&
        earliest.lagDaysFromFyEnd > 240 &&
        earliest.lagDaysFromFyEnd - medianLag >= 45
      ) {
        lateFys.add(fy);
        const iss = addIssue({
          severity: 'medium',
          category: 'late-filing',
          title: `Delayed Accounts filing for FY ${fy} (${earliest.id})`,
          filingIds: [earliest.id],
          financialYear: fy,
          rawValue: `Filed ${earliest.filedIso} (${earliest.lagDaysFromFyEnd} days after 31 Mar ${fyStartYear(fy) + 1}, vs median ~${Math.round(medianLag)} days)`,
          whyItMatters:
            'Substantially later than the company’s normal filing cadence (around late October). May reflect an extension or delayed audit; the file does not state the reason.',
          howHandled: 'Highlighted neutrally on the timeline without asserting non-compliance.',
        });
        earliest.issueIds.push(iss.id);
      }
    }
  }

  // Partial first FY check
  if (incorporationRecord && incorporationRecord.filedTimestamp !== null && sortedAccountFys.length > 0) {
    const firstFy = sortedAccountFys[0];
    const firstAcc = activeAccountsByFy.get(firstFy)!;
    const fyStartMs = Date.UTC(fyStartYear(firstFy), 3, 1); // Apr 1
    const fyEndMs = Date.UTC(fyStartYear(firstFy) + 1, 2, 31); // Mar 31
    if (
      incorporationRecord.filedTimestamp > fyStartMs + 14 * MS_PER_DAY &&
      incorporationRecord.filedTimestamp < fyEndMs
    ) {
      const activeDays = Math.round((fyEndMs - incorporationRecord.filedTimestamp) / MS_PER_DAY);
      firstAcc.isPartialFy = true;
      firstAcc.partialFyDays = activeDays;
      const iss = addIssue({
        severity: 'low',
        category: 'partial-fy',
        title: `Partial first financial year (FY ${firstFy})`,
        filingIds: [incorporationRecord.id, firstAcc.id],
        financialYear: firstFy,
        rawValue: `Incorporated ${incorporationRecord.filedIso} → ${activeDays} days until 31 Mar ${fyStartYear(firstFy) + 1}`,
        whyItMatters:
          'Comparing a partial opening year (~8.6 months) against the next full year artificially inflates first-year YoY growth.',
        howHandled: 'Annotated as a partial year and used the first full financial year as the CAGR base.',
      });
      firstAcc.issueIds.push(iss.id);
    }
  }

  // Build continuous yearly summaries & detect missing FYs / Annual Returns
  const yearlySummaries: YearlySummary[] = [];
  const missingAccountsFys: string[] = [];
  const missingAnnualReturnFys: string[] = [];

  if (allFyStartYears.length > 0) {
    const minStart = Math.min(...allFyStartYears);
    const maxStart = Math.max(...allFyStartYears);

    // Guard against absurdly huge spans from corrupt dates
    const span = maxStart - minStart;
    const fyYears: number[] =
      span <= 50
        ? Array.from({ length: span + 1 }, (_, i) => minStart + i)
        : [...new Set(allFyStartYears)].sort((a, b) => a - b);

    let prevActiveAcc: { fyStart: number; acc: NormalizedFiling } | null = null;

    for (const startYear of fyYears) {
      const fy = makeFyString(startYear);
      const acc = activeAccountsByFy.get(fy) ?? null;
      const superseded = supersededAccountsByFy.get(fy) ?? [];
      const arList = annualReturnsByFy.get(fy) ?? [];
      const annualReturn = arList.length > 0 ? arList[arList.length - 1] : null;
      const evts = eventsByFy.get(fy) ?? [];

      const isMissingAccounts = acc === null;
      const isMissingAnnualReturn = annualReturn === null;
      if (isMissingAccounts) missingAccountsFys.push(fy);
      if (isMissingAnnualReturn) missingAnnualReturnFys.push(fy);

      let yoyRevPct: number | null = null;
      let yoySpan: number | null = null;
      if (acc && acc.revenueInr !== null && prevActiveAcc && prevActiveAcc.acc.revenueInr !== null && prevActiveAcc.acc.revenueInr !== 0) {
        yoyRevPct = ((acc.revenueInr - prevActiveAcc.acc.revenueInr) / prevActiveAcc.acc.revenueInr) * 100;
        yoySpan = startYear - prevActiveAcc.fyStart;
      }

      const hasDateConflict = evts.some((e) => e.hasDateConflict);
      const hasDuplicateRemoved =
        Boolean(acc && acc.duplicateCount > 0) ||
        Boolean(annualReturn && annualReturn.duplicateCount > 0) ||
        evts.some((e) => e.duplicateCount > 0);

      yearlySummaries.push({
        financialYear: fy,
        startYear,
        accounts: acc,
        supersededAccounts: superseded,
        annualReturn,
        events: evts,
        revenueInr: acc?.revenueInr ?? null,
        profitInr: acc?.profitInr ?? null,
        marginPct: acc?.marginPct ?? null,
        adjustedRevenueInr: acc?.suspectUnit?.adjustedRevenueInr ?? acc?.revenueInr ?? null,
        adjustedProfitInr: acc?.suspectUnit?.adjustedProfitInr ?? acc?.profitInr ?? null,
        hasSuspectUnit: Boolean(acc?.suspectUnit),
        isPartialYear: Boolean(acc?.isPartialFy),
        partialDays: acc?.partialFyDays ?? null,
        isMissingAccounts,
        isMissingAnnualReturn,
        hasRevision: superseded.length > 0,
        hasLateFiling: lateFys.has(fy),
        hasDateConflict,
        hasDuplicateRemoved,
        yoyRevenuePct: yoyRevPct,
        yoyYearsSpan: yoySpan,
      });

      if (acc) {
        prevActiveAcc = { fyStart: startYear, acc };
      }
    }
  }

  if (missingAccountsFys.length > 0) {
    addIssue({
      severity: 'medium',
      category: 'missing-fy',
      title: `Missing Accounts filing${missingAccountsFys.length > 1 ? 's' : ''}: FY ${missingAccountsFys.join(', ')}`,
      filingIds: [],
      financialYear: missingAccountsFys[0],
      rawValue: `No Accounts record for ${missingAccountsFys.map((fy) => `FY ${fy}`).join(', ')}`,
      whyItMatters:
        'Connecting adjacent years directly makes a multi-year gap look like single-year growth and obscures missing financial history.',
      howHandled: 'Left an explicit blank gap on charts and flagged the subsequent comparison as a multi-year change.',
    });
  }

  if (missingAnnualReturnFys.length > 0) {
    addIssue({
      severity: 'medium',
      category: 'missing-annual-return',
      title: `Missing Annual Return${missingAnnualReturnFys.length > 1 ? 's' : ''} (${missingAnnualReturnFys.length} of ${yearlySummaries.length} FYs)`,
      filingIds: [],
      rawValue: `Missing: ${missingAnnualReturnFys.map((fy) => `FY ${fy}`).join(', ')}`,
      whyItMatters:
        'Annual returns confirm shareholder count and ownership changes. Without them, intermediate shifts (and the latest count) cannot be verified.',
      howHandled: 'Mapped coverage in the Filing Completeness Matrix and labelled shareholder count with the exact last-reported FY.',
    });
  }

  // Null FY event filings note
  const nullFyEvents = filings.filter((f) => f.financialYear === null);
  if (nullFyEvents.length > 0) {
    addIssue({
      severity: 'low',
      category: 'null-fy',
      title: `${nullFyEvents.length} event filing${nullFyEvents.length > 1 ? 's have' : ' has'} financial_year: null`,
      filingIds: nullFyEvents.map((f) => f.id),
      rawValue: `Null FY on: ${nullFyEvents.map((f) => f.id).join(', ')}`,
      whyItMatters: 'Event filings are date-stamped rather than FY-scoped; naive grouping shows "FY null" or drops them.',
      howHandled: 'Derived each event’s Indian FY (Apr–Mar) from its normalized filing date and labelled derived FYs distinctly.',
    });
  }

  // Share allotment pricing nuance
  const shareAllotments = filings.filter((f) => f.form.toLowerCase() === 'share allotment');
  for (const sa of shareAllotments) {
    if (sa.impliedSharePriceInr !== null) {
      addIssue({
        severity: 'low',
        category: 'share-allotment',
        title: `Share allotment lacks face value vs. premium split (${sa.id})`,
        filingIds: [sa.id],
        rawValue: `${sa.shares?.toLocaleString('en-IN')} shares for ${formatExactInr(sa.raisedInr)} (implied ${formatExactInr(sa.impliedSharePriceInr)}/share)`,
        whyItMatters:
          'Without authorized par value, the app cannot determine how much of the price per share is face value vs. securities premium.',
        howHandled: 'Displayed the factual implied price per share without assuming a par value.',
      });
    }
  }

  // Metadata / provenance note
  addIssue({
    severity: 'low',
    category: 'metadata',
    title: note ? 'Synthetic dataset & missing statutory identifiers' : 'Missing statutory corporate identifiers',
    filingIds: [],
    rawValue: note ?? 'No CIN, DIN, auditor, or charge ID present',
    whyItMatters:
      'CIN, DINs, charge IDs, and profit basis (PBT vs. PAT) are absent, so entity links (such as loan pairs and directors) rely on names/amounts.',
    howHandled: 'Displayed the disclaimer badge prominently and flagged inferred links transparently.',
  });

  // Sort issues by severity
  issues.sort((a, b) => severityRank(a.severity) - severityRank(b.severity));

  const issueCounts = {
    high: issues.filter((i) => i.severity === 'high').length,
    medium: issues.filter((i) => i.severity === 'medium').length,
    low: issues.filter((i) => i.severity === 'low').length,
    total: issues.length,
  };

  // Executive metrics
  const latestAccounts =
    sortedAccountFys.length > 0
      ? activeAccountsByFy.get(sortedAccountFys[sortedAccountFys.length - 1]) ?? null
      : null;

  // Pick earliest full-year FY with positive revenue for CAGR if available
  const fullYearCandidates = sortedAccountFys
    .map((fy) => activeAccountsByFy.get(fy)!)
    .filter((a) => !a.isPartialFy && a.revenueInr !== null && a.revenueInr > 0);
  const allPositiveCandidates = sortedAccountFys
    .map((fy) => activeAccountsByFy.get(fy)!)
    .filter((a) => a.revenueInr !== null && a.revenueInr > 0);

  let cagrPct: number | null = null;
  let cagrStartFy: string | null = null;
  let cagrEndFy: string | null = null;
  let cagrYears: number | null = null;
  let cagrUsedFullYearBase = false;

  if (latestAccounts && latestAccounts.revenueInr !== null && latestAccounts.revenueInr > 0) {
    const startRec =
      fullYearCandidates.length >= 2 && fullYearCandidates[0] !== latestAccounts
        ? ((cagrUsedFullYearBase = true), fullYearCandidates[0])
        : allPositiveCandidates.length >= 2 && allPositiveCandidates[0] !== latestAccounts
          ? allPositiveCandidates[0]
          : null;

    if (startRec && startRec.effectiveFinancialYear && latestAccounts.effectiveFinancialYear && startRec.revenueInr) {
      const yrs = fyStartYear(latestAccounts.effectiveFinancialYear) - fyStartYear(startRec.effectiveFinancialYear);
      if (yrs > 0) {
        cagrPct = (Math.pow(latestAccounts.revenueInr / startRec.revenueInr, 1 / yrs) - 1) * 100;
        cagrStartFy = startRec.effectiveFinancialYear;
        cagrEndFy = latestAccounts.effectiveFinancialYear;
        cagrYears = yrs;
      }
    }
  }

  // Inferred director board
  const directorsSet = new Set<string>();
  for (const f of filings) {
    const fl = f.form.toLowerCase();
    if (fl === 'incorporation' && f.directors) {
      for (const d of f.directors) directorsSet.add(d);
    } else if (fl === 'director joined' && f.personName) {
      directorsSet.add(f.personName);
    } else if (fl === 'director left' && f.personName) {
      directorsSet.delete(f.personName);
    }
  }

  // Latest shareholder count
  let latestShareholders: number | null = null;
  let latestShareholdersFy: string | null = null;
  for (const y of yearlySummaries) {
    if (y.annualReturn && y.annualReturn.shareholders !== null) {
      latestShareholders = y.annualReturn.shareholders;
      latestShareholdersFy = y.financialYear;
    }
  }

  const totalRaisedInr = shareAllotments.reduce((acc, s) => acc + (s.raisedInr ?? 0), 0);

  const metrics: ExecutiveMetrics = {
    latestAccounts,
    latestRevenueInr: latestAccounts?.revenueInr ?? null,
    latestProfitInr: latestAccounts?.profitInr ?? null,
    latestMarginPct: latestAccounts?.marginPct ?? null,
    cagrPct,
    cagrStartFy,
    cagrEndFy,
    cagrYears,
    cagrUsedFullYearBase,
    incorporationDate: incorporationRecord?.filedIso ?? null,
    initialCapitalInr: incorporationRecord?.capitalInr ?? null,
    totalRaisedInr: shareAllotments.length > 0 ? totalRaisedInr : null,
    inferredDirectors: [...directorsSet],
    latestShareholders,
    latestShareholdersFy,
    totalFysInRange: yearlySummaries.length,
    accountsPresentCount: yearlySummaries.filter((y) => !y.isMissingAccounts).length,
    annualReturnsPresentCount: yearlySummaries.filter((y) => !y.isMissingAnnualReturn).length,
    missingAccountsFys,
    missingAnnualReturnFys,
  };

  const storySentences = computePlainEnglishStory(
    company,
    metrics,
    yearlySummaries,
    loanPairs,
    revisions,
    issues
  );

  // Build user-friendly display note notice if dates are formatted well
  void formatDisplayDate;

  return {
    ok: true,
    data: {
      company,
      note,
      isSynthetic,
      sourceStats: {
        rawCount: rawFilings.length,
        activeCount: filings.length,
        deduplicatedCount,
        supersededCount: filings.filter((f) => f.status === 'superseded').length,
        skippedNonObjectCount,
        uniqueFormTypes: [...formTypesSet],
        distinctAccountUnits: [...unitSet],
        hasBom: Boolean(meta?.hasBom),
        rawByteSize: meta?.rawByteSize ?? 0,
      },
      filings,
      allProcessedFilings: processed,
      yearlySummaries,
      issues,
      issueCounts,
      revisions,
      loanPairs,
      metrics,
      storySentences,
    },
  };
}
