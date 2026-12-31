export type DisplayUnit = 'lakhs' | 'crores' | 'inr';

export type IssueSeverity = 'high' | 'medium' | 'low';

export type IssueCategory =
  | 'unit-outlier'
  | 'loan-conflict'
  | 'duplicate'
  | 'conflicting-duplicate'
  | 'revision'
  | 'mixed-units'
  | 'date-format'
  | 'invalid-date'
  | 'missing-fy'
  | 'missing-annual-return'
  | 'out-of-order'
  | 'late-filing'
  | 'partial-fy'
  | 'null-fy'
  | 'share-allotment'
  | 'metadata'
  | 'numeric-coercion'
  | 'schema-warning';

export type FilingStatus = 'active' | 'superseded' | 'duplicate-removed' | 'conflict';

export type DateFormatKind = 'iso' | 'dmy-slash' | 'iso-datetime' | 'invalid' | 'missing';

export interface ParsedDate {
  raw: string;
  iso: string | null;
  timestamp: number | null;
  format: DateFormatKind;
  ambiguous: boolean;
}

export interface RawFiling {
  [key: string]: unknown;
  id?: unknown;
  form?: unknown;
  filed?: unknown;
  financial_year?: unknown;
  unit?: unknown;
  revenue?: unknown;
  profit?: unknown;
  note?: unknown;
  directors?: unknown;
  capital_inr?: unknown;
  shareholders?: unknown;
  shares?: unknown;
  raised_inr?: unknown;
  lender?: unknown;
  amount_inr?: unknown;
  name?: unknown;
}

export interface NormalizedFiling {
  /** Stable unique UI key even when IDs are duplicated or missing */
  uid: string;
  sourceIndex: number;
  id: string;
  hasMissingId: boolean;
  form: string;
  filedRaw: string;
  filedIso: string | null;
  filedTimestamp: number | null;
  filedFormat: DateFormatKind;
  financialYear: string | null;
  derivedFinancialYear: string | null;
  /** Effective FY for grouping: explicit if valid, otherwise derived from filed date */
  effectiveFinancialYear: string | null;
  isFinancialYearDerived: boolean;
  /** Accounts-specific normalized fields */
  unitRaw: string | null;
  unitCanonical: string | null;
  revenueRaw: number | null;
  profitRaw: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  marginPct: number | null;
  note: string | null;
  /** Event-specific normalized fields */
  directors: string[] | null;
  capitalInr: number | null;
  shareholders: number | null;
  shares: number | null;
  raisedInr: number | null;
  impliedSharePriceInr: number | null;
  lender: string | null;
  amountInr: number | null;
  personName: string | null;
  /** Audit & lifecycle metadata */
  status: FilingStatus;
  supersededBy: string | null;
  isRevised: boolean;
  duplicateCount: number;
  duplicateRawDates: string[];
  lagDaysFromFyEnd: number | null;
  isPartialFy: boolean;
  partialFyDays: number | null;
  /** Suspected 100x unit mismatch (never silently applied) */
  suspectUnit: {
    rawUnit: string;
    suggestedUnit: string;
    multiplier: number;
    adjustedRevenueInr: number;
    adjustedProfitInr: number;
    reason: string;
  } | null;
  hasDateConflict: boolean;
  isOutOfOrder: boolean;
  issueIds: string[];
  /** Preserved raw JSON object for traceability */
  raw: Record<string, unknown>;
}

export interface RevisionDiff {
  financialYear: string;
  original: NormalizedFiling;
  revised: NormalizedFiling;
  allVersions: NormalizedFiling[];
  revenueDeltaInr: number | null;
  revenueDeltaPct: number | null;
  profitDeltaInr: number | null;
  profitDeltaPct: number | null;
  marginBeforePct: number | null;
  marginAfterPct: number | null;
  daysBetweenFilings: number | null;
}

export interface LoanPair {
  key: string;
  lender: string;
  amountInr: number | null;
  registered: NormalizedFiling | null;
  repaid: NormalizedFiling | null;
  hasDateConflict: boolean;
  /** Negative when repaid before registered */
  daysFromRegisterToRepay: number | null;
  idOrderSuggestsLaterRepayment: boolean;
}

export interface AuditIssue {
  id: string;
  severity: IssueSeverity;
  category: IssueCategory;
  title: string;
  filingIds: string[];
  rawValue?: string;
  whyItMatters: string;
  howHandled: string;
  financialYear?: string | null;
}

export interface YearlySummary {
  financialYear: string;
  startYear: number;
  accounts: NormalizedFiling | null;
  supersededAccounts: NormalizedFiling[];
  annualReturn: NormalizedFiling | null;
  events: NormalizedFiling[];
  revenueInr: number | null;
  profitInr: number | null;
  marginPct: number | null;
  /** Hypothetical values if a suspect unit error is toggled on */
  adjustedRevenueInr: number | null;
  adjustedProfitInr: number | null;
  hasSuspectUnit: boolean;
  isPartialYear: boolean;
  partialDays: number | null;
  isMissingAccounts: boolean;
  isMissingAnnualReturn: boolean;
  hasRevision: boolean;
  hasLateFiling: boolean;
  hasDateConflict: boolean;
  hasDuplicateRemoved: boolean;
  yoyRevenuePct: number | null;
  yoyYearsSpan: number | null;
}

export interface ExecutiveMetrics {
  latestAccounts: NormalizedFiling | null;
  latestRevenueInr: number | null;
  latestProfitInr: number | null;
  latestMarginPct: number | null;
  cagrPct: number | null;
  cagrStartFy: string | null;
  cagrEndFy: string | null;
  cagrYears: number | null;
  cagrUsedFullYearBase: boolean;
  incorporationDate: string | null;
  initialCapitalInr: number | null;
  totalRaisedInr: number | null;
  inferredDirectors: string[];
  latestShareholders: number | null;
  latestShareholdersFy: string | null;
  totalFysInRange: number;
  accountsPresentCount: number;
  annualReturnsPresentCount: number;
  missingAccountsFys: string[];
  missingAnnualReturnFys: string[];
}

export interface ParsedCompanyDataset {
  company: string;
  note: string | null;
  isSynthetic: boolean;
  sourceStats: {
    rawCount: number;
    activeCount: number;
    deduplicatedCount: number;
    supersededCount: number;
    skippedNonObjectCount: number;
    uniqueFormTypes: string[];
    distinctAccountUnits: string[];
    hasBom: boolean;
    rawByteSize: number;
  };
  /** Chronologically sorted deduplicated filings (includes superseded) */
  filings: NormalizedFiling[];
  /** Raw parsed normalized list including removed duplicates, for complete audit */
  allProcessedFilings: NormalizedFiling[];
  yearlySummaries: YearlySummary[];
  issues: AuditIssue[];
  issueCounts: {
    high: number;
    medium: number;
    low: number;
    total: number;
  };
  revisions: RevisionDiff[];
  loanPairs: LoanPair[];
  metrics: ExecutiveMetrics;
  storySentences: string[];
}

export type ParseResult =
  | { ok: true; data: ParsedCompanyDataset }
  | { ok: false; error: string; code: 'EMPTY' | 'INVALID_JSON' | 'INVALID_SCHEMA'; detail?: string };
