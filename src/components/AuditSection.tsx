import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Info,
  ArrowRight,
  CheckCircle2,
  XCircle,
  GitCompareArrows,
  ClockAlert,
} from 'lucide-react';
import type {
  AuditIssue,
  DisplayUnit,
  IssueSeverity,
  ParsedCompanyDataset,
} from '../types/filings';
import {
  formatDisplayDate,
  formatMoney,
  formatPct,
  formatRawFiledAmount,
} from '../lib/format';

interface AuditSectionProps {
  data: ParsedCompanyDataset;
  displayUnit: DisplayUnit;
}

const SEVERITY_META = new Map<
  IssueSeverity,
  { label: string; badge: string; border: string; icon: React.ReactNode }
>([
  [
    'high',
    {
      label: 'High',
      badge: 'bg-red-50 text-red-800 border-red-200',
      border: 'border-l-red-600',
      icon: <AlertOctagon className="h-4 w-4 text-red-600" />,
    },
  ],
  [
    'medium',
    {
      label: 'Medium',
      badge: 'bg-amber-50 text-amber-800 border-amber-200',
      border: 'border-l-amber-500',
      icon: <AlertTriangle className="h-4 w-4 text-amber-600" />,
    },
  ],
  [
    'low',
    {
      label: 'Low',
      badge: 'bg-slate-100 text-slate-700 border-slate-200',
      border: 'border-l-slate-400',
      icon: <Info className="h-4 w-4 text-slate-500" />,
    },
  ],
]);

export const AuditSection: React.FC<AuditSectionProps> = ({ data, displayUnit }) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all');

  const filteredIssues: AuditIssue[] = useMemo(() => {
    if (severityFilter === 'all') return data.issues;
    return data.issues.filter((i) => i.severity === severityFilter);
  }, [data.issues, severityFilter]);

  const conflictLoans = useMemo(
    () => data.loanPairs.filter((lp) => lp.hasDateConflict),
    [data.loanPairs]
  );

  return (
    <section
      id="data-audit"
      aria-labelledby="data-audit-heading"
      className="scroll-mt-32 space-y-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="data-audit-heading"
            className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg"
          >
            Data Problems Found &amp; How We Handled Them
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Every anomaly stays visible for CAs and lawyers — nothing is silently rewritten.
          </p>
        </div>

        {/* Severity Filter */}
        <div
          className="inline-flex self-start rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs"
          role="group"
          aria-label="Filter issues by severity"
        >
          {(
            [
              ['all', `All (${data.issueCounts.total})`],
              ['high', `High (${data.issueCounts.high})`],
              ['medium', `Med (${data.issueCounts.medium})`],
              ['low', `Low (${data.issueCounts.low})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setSeverityFilter(val)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                severityFilter === val
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Spotlight Forensic Cards: Revision Diff + Loan Conflict */}
      {(data.revisions.length > 0 || conflictLoans.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Revision Diff Card(s) */}
          {data.revisions.map((rev) => (
            <div
              key={`${rev.financialYear}-${rev.revised.id}`}
              className="rounded-xl border border-indigo-200/80 bg-white p-4 shadow-2xs sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                    <GitCompareArrows className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      FY {rev.financialYear} Revision Comparison
                    </h3>
                    <p className="text-xs text-slate-500">
                      {rev.original.id} superseded by {rev.revised.id}
                      {rev.daysBetweenFilings !== null
                        ? ` · ${rev.daysBetweenFilings} days later`
                        : ''}
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
                  Revised used
                </span>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-slate-500">
                      <th className="pb-2 font-medium">Metric</th>
                      <th className="pb-2 text-right font-medium">
                        Original ({rev.original.id})
                      </th>
                      <th className="pb-2 text-right font-medium">
                        Revised ({rev.revised.id})
                      </th>
                      <th className="pb-2 text-right font-medium">Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    <tr>
                      <td className="py-2 text-slate-600">Filed Date</td>
                      <td className="py-2 text-right text-slate-500">
                        {formatDisplayDate(rev.original.filedIso, rev.original.filedRaw)}
                      </td>
                      <td className="py-2 text-right font-medium text-slate-900">
                        {formatDisplayDate(rev.revised.filedIso, rev.revised.filedRaw)}
                      </td>
                      <td className="py-2 text-right text-slate-400">
                        {rev.daysBetweenFilings !== null ? `+${rev.daysBetweenFilings}d` : '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-600">Revenue</td>
                      <td className="py-2 text-right text-slate-500 line-through decoration-slate-300">
                        {formatMoney(rev.original.revenueInr, displayUnit)}
                      </td>
                      <td className="py-2 text-right font-semibold text-slate-900">
                        {formatMoney(rev.revised.revenueInr, displayUnit)}
                      </td>
                      <td className="py-2 text-right font-medium text-emerald-700">
                        {formatMoney(rev.revenueDeltaInr, displayUnit, { signed: true })}
                        <span className="ml-1 block text-[10px] font-normal text-slate-500">
                          {formatPct(rev.revenueDeltaPct, { signed: true, decimals: 2 })}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-600">Profit</td>
                      <td className="py-2 text-right text-slate-500 line-through decoration-slate-300">
                        {formatMoney(rev.original.profitInr, displayUnit)}
                      </td>
                      <td className="py-2 text-right font-semibold text-slate-900">
                        {formatMoney(rev.revised.profitInr, displayUnit)}
                      </td>
                      <td
                        className={`py-2 text-right font-medium ${
                          (rev.profitDeltaInr ?? 0) < 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatMoney(rev.profitDeltaInr, displayUnit, { signed: true })}
                        <span className="ml-1 block text-[10px] font-normal text-slate-500">
                          {formatPct(rev.profitDeltaPct, { signed: true, decimals: 2 })}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-slate-600">Net Margin</td>
                      <td className="py-2 text-right text-slate-500">
                        {formatPct(rev.marginBeforePct, { decimals: 2 })}
                      </td>
                      <td className="py-2 text-right font-medium text-slate-900">
                        {formatPct(rev.marginAfterPct, { decimals: 2 })}
                      </td>
                      <td className="py-2 text-right text-slate-500">
                        {rev.marginAfterPct !== null && rev.marginBeforePct !== null
                          ? `${(rev.marginAfterPct - rev.marginBeforePct).toFixed(2)} pp`
                          : '—'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-2.5 text-[11px] text-slate-500">
                Raw filed: {rev.original.id} ({formatRawFiledAmount(rev.original.revenueRaw, rev.original.unitRaw)} / {formatRawFiledAmount(rev.original.profitRaw, rev.original.unitRaw)}) → {rev.revised.id} ({formatRawFiledAmount(rev.revised.revenueRaw, rev.revised.unitRaw)} / {formatRawFiledAmount(rev.revised.profitRaw, rev.revised.unitRaw)})
              </p>
            </div>
          ))}

          {/* Loan Date Conflict Card(s) */}
          {conflictLoans.map((loan) => (
            <div
              key={loan.key}
              className="rounded-xl border border-red-200 bg-white p-4 shadow-2xs sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
                    <ClockAlert className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Loan Date Conflict
                    </h3>
                    <p className="text-xs text-slate-500">
                      {loan.lender} ·{' '}
                      <span className="tabular-nums font-medium text-slate-700">
                        {formatMoney(loan.amountInr, displayUnit)}
                      </span>
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-800">
                  {Math.abs(loan.daysFromRegisterToRepay ?? 0)} days reversed
                </span>
              </div>

              {/* Visual impossible sequence */}
              <div className="mt-4 flex flex-col gap-3 rounded-lg border border-red-100 bg-red-50/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-red-700">
                    1. Repaid ({loan.repaid?.id})
                  </p>
                  <p className="tabular-nums mt-0.5 text-sm font-semibold text-slate-900">
                    {formatDisplayDate(loan.repaid?.filedIso, loan.repaid?.filedRaw)}
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    raw: &quot;{loan.repaid?.filedRaw}&quot;
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-medium text-red-700">
                  <ArrowRight className="h-4 w-4 shrink-0" />
                  <span className="tabular-nums whitespace-nowrap">
                    {Math.abs(loan.daysFromRegisterToRepay ?? 0)}d before
                  </span>
                </div>

                <div className="min-w-0 sm:text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                    2. Registered ({loan.registered?.id})
                  </p>
                  <p className="tabular-nums mt-0.5 text-sm font-semibold text-slate-900">
                    {formatDisplayDate(loan.registered?.filedIso, loan.registered?.filedRaw)}
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    raw: &quot;{loan.registered?.filedRaw}&quot;
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                No charge ID links these two records.{' '}
                {loan.idOrderSuggestsLaterRepayment && (
                  <>
                    In addition, <span className="font-mono font-medium">{loan.repaid?.id}</span>{' '}
                    sits much later in the Filing ID sequence than{' '}
                    <span className="font-mono font-medium">{loan.registered?.id}</span>, pointing to
                    a likely year typo — we kept the exact recorded date rather than guessing.
                  </>
                )}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Filing Completeness Matrix */}
      {data.yearlySummaries.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Filing Completeness Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Accounts ({data.metrics.accountsPresentCount}/{data.metrics.totalFysInRange} FYs) ·
                Annual Returns ({data.metrics.annualReturnsPresentCount}/{data.metrics.totalFysInRange} FYs)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Filed
              </span>
              <span className="inline-flex items-center gap-1">
                <XCircle className="h-3.5 w-3.5 text-slate-300" /> Missing
              </span>
            </div>
          </div>

          <div className="subtle-scroll mt-4 overflow-x-auto pb-1">
            <table className="w-full min-w-[540px] border-collapse text-xs">
              <thead>
                <tr>
                  <th className="w-32 py-2 pr-3 text-left font-medium text-slate-500">
                    Filing Type
                  </th>
                  {data.yearlySummaries.map((y) => (
                    <th
                      key={y.financialYear}
                      className="px-2 py-2 text-center font-medium text-slate-700"
                    >
                      <span className="tabular-nums whitespace-nowrap">{y.financialYear}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 pr-3 font-medium text-slate-700">Accounts</td>
                  {data.yearlySummaries.map((y) => (
                    <td key={`acc-${y.financialYear}`} className="px-2 py-2.5 text-center">
                      {y.isMissingAccounts ? (
                        <span
                          className="inline-flex flex-col items-center gap-0.5 text-[10px] font-medium text-amber-700"
                          title={`No Accounts filed for FY ${y.financialYear}`}
                        >
                          <XCircle className="h-4 w-4 text-amber-400" />
                          Missing
                        </span>
                      ) : (
                        <span className="inline-flex flex-col items-center gap-0.5">
                          <CheckCircle2
                            className={`h-4 w-4 ${
                              y.hasSuspectUnit ? 'text-amber-600' : 'text-emerald-600'
                            }`}
                          />
                          <span className="font-mono text-[10px] text-slate-500">
                            {y.hasRevision
                              ? 'Rev.'
                              : y.hasSuspectUnit
                                ? 'Unit!'
                                : y.hasLateFiling
                                  ? 'Late'
                                  : y.hasDuplicateRemoved
                                    ? 'Dedup'
                                    : y.isPartialYear
                                      ? 'Part.'
                                      : 'OK'}
                          </span>
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 font-medium text-slate-700">Annual Return</td>
                  {data.yearlySummaries.map((y) => (
                    <td key={`ar-${y.financialYear}`} className="px-2 py-2.5 text-center">
                      {y.isMissingAnnualReturn ? (
                        <span
                          className="inline-flex flex-col items-center gap-0.5 text-[10px] text-slate-400"
                          title={`No Annual return filed for FY ${y.financialYear}`}
                        >
                          <XCircle className="h-4 w-4 text-slate-300" />
                          —
                        </span>
                      ) : (
                        <span className="inline-flex flex-col items-center gap-0.5">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          <span className="tabular-nums text-[10px] text-slate-600">
                            {y.annualReturn?.shareholders ?? '?'} sh.
                          </span>
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed Audit Issues List */}
      <div className="space-y-2.5">
        {filteredIssues.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No {severityFilter} severity issues found.
          </div>
        ) : (
          filteredIssues.map((issue) => {
            const meta = SEVERITY_META.get(issue.severity)!;
            return (
              <article
                key={issue.id}
                className={`rounded-xl border border-slate-200 border-l-4 ${meta.border} bg-white p-4 shadow-2xs`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 shrink-0">{meta.icon}</span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900">{issue.title}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                        {issue.filingIds.slice(0, 8).map((fid) => (
                          <span
                            key={`${issue.id}-${fid}`}
                            className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700"
                          >
                            {fid}
                          </span>
                        ))}
                        {issue.filingIds.length > 8 && (
                          <span className="text-[10px] text-slate-400">
                            +{issue.filingIds.length - 8} more
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {issue.rawValue && (
                  <p className="mt-2.5 break-words rounded-lg bg-slate-50 px-3 py-1.5 font-mono text-[11px] text-slate-700">
                    {issue.rawValue}
                  </p>
                )}

                <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs leading-relaxed sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-slate-700">Why it matters: </span>
                    <span className="text-slate-600">{issue.whyItMatters}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">How we handled it: </span>
                    <span className="text-slate-600">{issue.howHandled}</span>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
