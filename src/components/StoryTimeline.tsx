import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Users,
  Building2,
  UserMinus,
  UserPlus,
  Landmark,
  Banknote,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  FileText,
  Clock,
} from 'lucide-react';
import type { DisplayUnit, NormalizedFiling } from '../types/filings';
import {
  formatDisplayDate,
  formatExactInr,
  formatMoney,
  formatPct,
  formatRawFiledAmount,
} from '../lib/format';

interface StoryTimelineProps {
  filings: NormalizedFiling[];
  displayUnit: DisplayUnit;
}

type CategoryFilter = 'all' | 'financials' | 'governance' | 'capital-debt';

function getCategory(form: string): Exclude<CategoryFilter, 'all'> {
  const fl = form.toLowerCase();
  if (fl === 'accounts') return 'financials';
  if (
    fl === 'incorporation' ||
    fl === 'annual return' ||
    fl === 'director left' ||
    fl === 'director joined'
  ) {
    return 'governance';
  }
  return 'capital-debt';
}

function getFormVisuals(form: string): {
  icon: React.ReactNode;
  badgeClass: string;
  dotClass: string;
} {
  switch (form.toLowerCase()) {
    case 'accounts':
      return {
        icon: <FileSpreadsheet className="h-3.5 w-3.5" />,
        badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
        dotClass: 'bg-slate-800',
      };
    case 'annual return':
      return {
        icon: <Users className="h-3.5 w-3.5" />,
        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dotClass: 'bg-indigo-600',
      };
    case 'incorporation':
      return {
        icon: <Building2 className="h-3.5 w-3.5" />,
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dotClass: 'bg-emerald-600',
      };
    case 'share allotment':
      return {
        icon: <Banknote className="h-3.5 w-3.5" />,
        badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
        dotClass: 'bg-sky-600',
      };
    case 'loan registered':
    case 'loan repaid':
      return {
        icon: <Landmark className="h-3.5 w-3.5" />,
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        dotClass: 'bg-slate-500',
      };
    case 'director left':
      return {
        icon: <UserMinus className="h-3.5 w-3.5" />,
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        dotClass: 'bg-slate-400',
      };
    case 'director joined':
      return {
        icon: <UserPlus className="h-3.5 w-3.5" />,
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        dotClass: 'bg-indigo-500',
      };
    default:
      return {
        icon: <FileText className="h-3.5 w-3.5" />,
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        dotClass: 'bg-slate-400',
      };
  }
}

function describeFiling(f: NormalizedFiling, displayUnit: DisplayUnit): string {
  const fl = f.form.toLowerCase();
  if (fl === 'incorporation') {
    const dirs = f.directors?.join(', ') ?? 'unspecified directors';
    return `Company incorporated with initial capital of ${formatMoney(f.capitalInr, displayUnit)} and founding directors ${dirs}.`;
  }
  if (fl === 'accounts') {
    const rev = formatMoney(f.revenueInr, displayUnit);
    const prof = formatMoney(f.profitInr, displayUnit);
    const margin = f.marginPct !== null ? ` (${formatPct(f.marginPct)} margin)` : '';
    const prefix = f.isRevised ? 'Revised accounts: ' : f.status === 'superseded' ? 'Original accounts (superseded): ' : '';
    return `${prefix}Revenue ${rev}, Profit ${prof}${margin}.`;
  }
  if (fl === 'annual return') {
    return `Annual return filed confirming ${f.shareholders ?? 'unknown'} shareholders.`;
  }
  if (fl === 'share allotment') {
    const pricePart =
      f.impliedSharePriceInr !== null
        ? ` (implied ${formatExactInr(f.impliedSharePriceInr)}/share; par/premium unstated)`
        : '';
    return `Allotted ${f.shares !== null ? f.shares.toLocaleString('en-IN') : '?'} shares raising ${formatMoney(f.raisedInr, displayUnit)}${pricePart}.`;
  }
  if (fl === 'loan registered') {
    return `Registered loan from ${f.lender ?? 'unknown lender'} for ${formatMoney(f.amountInr, displayUnit)}.`;
  }
  if (fl === 'loan repaid') {
    return `Recorded repayment to ${f.lender ?? 'unknown lender'} of ${formatMoney(f.amountInr, displayUnit)}.`;
  }
  if (fl === 'director left') {
    return `${f.personName ?? 'Unnamed director'} resigned / left the board.`;
  }
  if (fl === 'director joined') {
    return `${f.personName ?? 'Unnamed director'} joined the board.`;
  }
  return `Filing recorded (${f.form}).`;
}

const INITIAL_VISIBLE = 30;

export const StoryTimeline: React.FC<StoryTimelineProps> = ({ filings, displayUnit }) => {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(() => {
    if (filter === 'all') return filings;
    return filings.filter((f) => getCategory(f.form) === filter);
  }, [filings, filter]);

  const visible = showAll ? filtered : filtered.slice(0, INITIAL_VISIBLE);
  const hasMore = filtered.length > INITIAL_VISIBLE && !showAll;

  return (
    <section aria-labelledby="timeline-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="timeline-heading"
            className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg"
          >
            Chronological Company Story
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Sorted strictly by normalized ISO filing date. Expand any event to inspect raw JSON.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap self-start rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs"
          role="group"
          aria-label="Filter timeline category"
        >
          {(
            [
              ['all', 'All'],
              ['financials', 'Financials'],
              ['governance', 'Governance'],
              ['capital-debt', 'Capital & Debt'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                filter === val
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          No filings match this filter.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
          <ol className="relative space-y-5 border-l border-slate-200 pl-5 sm:pl-6">
            {visible.map((f) => {
              const visuals = getFormVisuals(f.form);
              const isExpanded = expandedUid === f.uid;
              const isSuperseded = f.status === 'superseded';
              const isFlagged = Boolean(f.suspectUnit || f.hasDateConflict || f.status === 'conflict');

              return (
                <li key={f.uid} className="relative">
                  {/* Timeline node dot */}
                  <span
                    className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white sm:-left-[29px] ${
                      isFlagged
                        ? 'bg-amber-500'
                        : isSuperseded
                          ? 'bg-slate-300'
                          : visuals.dotClass
                    }`}
                  />

                  <div
                    className={`rounded-lg border p-3 transition sm:p-3.5 ${
                      f.hasDateConflict
                        ? 'border-red-200 bg-red-50/30'
                        : f.suspectUnit
                          ? 'border-amber-200 bg-amber-50/30'
                          : isSuperseded
                            ? 'border-slate-200 bg-slate-50/70 opacity-85'
                            : 'border-slate-200/80 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="tabular-nums text-xs font-semibold text-slate-900">
                            {formatDisplayDate(f.filedIso, f.filedRaw)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${visuals.badgeClass}`}
                          >
                            {visuals.icon}
                            {f.form}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                            {f.id}
                          </span>
                          {f.effectiveFinancialYear && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                f.isFinancialYearDerived
                                  ? 'bg-slate-100 text-slate-500'
                                  : 'bg-indigo-50/80 text-indigo-700'
                              }`}
                              title={
                                f.isFinancialYearDerived
                                  ? 'Source JSON had financial_year: null — derived from Indian FY (Apr–Mar)'
                                  : 'Explicit financial_year from source JSON'
                              }
                            >
                              FY {f.effectiveFinancialYear}
                              {f.isFinancialYearDerived ? ' (derived)' : ''}
                            </span>
                          )}
                        </div>

                        <p
                          className={`text-sm leading-snug ${
                            isSuperseded ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-700'
                          }`}
                        >
                          {describeFiling(f, displayUnit)}
                        </p>

                        {/* Contextual subtle status pills */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {f.isRevised && (
                            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-800">
                              Revised (authoritative)
                            </span>
                          )}
                          {isSuperseded && (
                            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              Superseded by {f.supersededBy}
                            </span>
                          )}
                          {f.duplicateCount > 0 && (
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                              {f.duplicateCount} duplicate merged
                            </span>
                          )}
                          {f.suspectUnit && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100/70 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              <AlertTriangle className="h-3 w-3" />
                              Suspect unit ({f.suspectUnit.rawUnit} vs {f.suspectUnit.suggestedUnit}?)
                            </span>
                          )}
                          {f.hasDateConflict && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-100/70 px-2 py-0.5 text-[10px] font-semibold text-red-900">
                              <AlertTriangle className="h-3 w-3" />
                              Loan date conflict
                            </span>
                          )}
                          {f.lagDaysFromFyEnd !== null && f.lagDaysFromFyEnd > 240 && !f.isRevised && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                              <Clock className="h-3 w-3" />
                              Filed {f.lagDaysFromFyEnd}d after FY end
                            </span>
                          )}
                          {f.isPartialFy && f.partialFyDays !== null && (
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              Partial year ({f.partialFyDays} days)
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setExpandedUid(isExpanded ? null : f.uid)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        aria-expanded={isExpanded}
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronRight className="h-3 w-3" />
                        )}
                        Raw JSON
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 rounded-lg border border-slate-200 bg-slate-950 p-3 text-[11px] text-slate-100">
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-1.5 text-[10px] text-slate-400">
                          <span>
                            Source index #{f.sourceIndex}
                            {f.unitRaw && f.revenueRaw !== null && (
                              <>
                                {' '}
                                · Raw rev:{' '}
                                {formatRawFiledAmount(f.revenueRaw, f.unitRaw)}
                              </>
                            )}
                          </span>
                          <span>Raw filed: &quot;{f.filedRaw}&quot;</span>
                        </div>
                        <pre className="subtle-scroll overflow-x-auto font-mono leading-relaxed text-indigo-100">
                          {JSON.stringify(f.raw, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          {hasMore && (
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Show all {filtered.length} timeline events
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
