import React from 'react';
import {
  TrendingUp,
  IndianRupee,
  AlertTriangle,
  ArrowDownRight,
  Building2,
  Users,
  Calendar,
  Landmark,
  ShieldAlert,
} from 'lucide-react';
import type { DisplayUnit, ParsedCompanyDataset } from '../types/filings';
import { formatDisplayDate, formatMoney, formatPct } from '../lib/format';

interface ExecutiveSummaryProps {
  data: ParsedCompanyDataset;
  displayUnit: DisplayUnit;
  onJumpToAudit: () => void;
}

export const ExecutiveSummary: React.FC<ExecutiveSummaryProps> = ({
  data,
  displayUnit,
  onJumpToAudit,
}) => {
  const { metrics, issueCounts, storySentences } = data;
  const latestFy = metrics.latestAccounts?.effectiveFinancialYear;
  const latestProfitNeg = metrics.latestProfitInr !== null && metrics.latestProfitInr < 0;

  return (
    <section aria-labelledby="executive-summary-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id="executive-summary-heading"
            className="text-xs font-semibold uppercase tracking-wider text-slate-500"
          >
            Executive Summary
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Key financials and data health at a glance
          </p>
        </div>
        <span className="text-xs text-slate-500">
          {data.sourceStats.activeCount} unique filings processed ({data.sourceStats.rawCount} raw)
        </span>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {/* Latest Revenue */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Latest Revenue
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <IndianRupee className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="tabular-nums mt-2.5 text-2xl font-semibold tracking-tight text-slate-900">
            {formatMoney(metrics.latestRevenueInr, displayUnit)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {latestFy ? `FY ${latestFy}` : 'No accounts'}
            {metrics.latestAccounts?.unitRaw && (
              <span className="text-slate-400">
                {' '}
                · filed in {metrics.latestAccounts.unitRaw}
              </span>
            )}
          </p>
        </div>

        {/* Latest Profit & Margin */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Latest Profit &amp; Margin
            </span>
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                latestProfitNeg
                  ? 'bg-red-50 text-red-600'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {latestProfitNeg ? (
                <ArrowDownRight className="h-3.5 w-3.5" />
              ) : (
                <TrendingUp className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
          <p
            className={`tabular-nums mt-2.5 text-2xl font-semibold tracking-tight ${
              latestProfitNeg ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {formatMoney(metrics.latestProfitInr, displayUnit)}
          </p>
          <div className="mt-1 flex items-center gap-1.5 text-xs">
            <span
              className={`tabular-nums inline-flex items-center rounded-full px-2 py-0.5 font-medium ${
                latestProfitNeg
                  ? 'bg-red-50 text-red-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {metrics.latestMarginPct !== null
                ? `${formatPct(metrics.latestMarginPct)} margin`
                : '— margin'}
            </span>
            <span className="text-slate-400">basis unstated</span>
          </div>
        </div>

        {/* Revenue CAGR */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Revenue CAGR
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <TrendingUp className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="tabular-nums mt-2.5 text-2xl font-semibold tracking-tight text-slate-900">
            {formatPct(metrics.cagrPct)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.cagrStartFy && metrics.cagrEndFy ? (
              <>
                FY {metrics.cagrStartFy} → FY {metrics.cagrEndFy}{' '}
                <span className="text-slate-400">
                  ({metrics.cagrUsedFullYearBase ? 'full-yr base' : `${metrics.cagrYears}y`})
                </span>
              </>
            ) : (
              'Insufficient years for CAGR'
            )}
          </p>
        </div>

        {/* Data Quality Alerts (clickable) */}
        <button
          type="button"
          onClick={onJumpToAudit}
          className={`group rounded-xl border p-4 text-left shadow-2xs transition ${
            issueCounts.high > 0
              ? 'border-amber-200 bg-amber-50/40 hover:border-amber-300 hover:bg-amber-50/70'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Data Quality Alerts
            </span>
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                issueCounts.high > 0
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {issueCounts.high > 0 ? (
                <ShieldAlert className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
          <p className="tabular-nums mt-2.5 text-2xl font-semibold tracking-tight text-slate-900">
            {issueCounts.total}{' '}
            <span className="text-sm font-medium text-slate-500">
              found
            </span>
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="tabular-nums font-medium text-red-700">
              {issueCounts.high} high
            </span>
            <span className="text-slate-300">·</span>
            <span className="tabular-nums font-medium text-amber-700">
              {issueCounts.medium} med
            </span>
            <span className="text-slate-300">·</span>
            <span className="tabular-nums text-slate-500">
              {issueCounts.low} low
            </span>
            <span className="ml-auto text-[11px] font-medium text-indigo-700 group-hover:underline">
              Inspect →
            </span>
          </div>
        </button>
      </div>

      {/* Plain-English Story Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-indigo-600" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-800">
                In a nutshell
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-slate-700 sm:text-[15px]">
              {storySentences.join(' ')}
            </p>
          </div>

          {/* Snapshot chips */}
          <div className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-2.5 border-t border-slate-100 pt-3 text-xs lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <div className="flex items-start gap-2">
              <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <div>
                <p className="text-slate-400">Incorporated</p>
                <p className="font-medium text-slate-800">
                  {metrics.incorporationDate
                    ? formatDisplayDate(metrics.incorporationDate)
                    : 'Not in file'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Landmark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <div>
                <p className="text-slate-400">Equity Raised</p>
                <p className="tabular-nums font-medium text-slate-800">
                  {metrics.totalRaisedInr !== null
                    ? formatMoney(metrics.totalRaisedInr, displayUnit)
                    : 'None filed'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <div>
                <p className="text-slate-400">Board (inferred)</p>
                <p className="max-w-[160px] truncate font-medium text-slate-800" title={metrics.inferredDirectors.join(', ')}>
                  {metrics.inferredDirectors.length > 0
                    ? metrics.inferredDirectors.join(', ')
                    : 'Not in file'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <div>
                <p className="text-slate-400">Shareholders</p>
                <p className="tabular-nums font-medium text-slate-800">
                  {metrics.latestShareholders !== null
                    ? `${metrics.latestShareholders}`
                    : 'Not filed'}
                  {metrics.latestShareholdersFy && (
                    <span className="font-normal text-slate-400">
                      {' '}
                      (FY {metrics.latestShareholdersFy})
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
