import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceArea,
  Cell,
} from 'recharts';
import { AlertTriangle, Eye } from 'lucide-react';
import type { DisplayUnit, ParsedCompanyDataset, YearlySummary } from '../types/filings';
import {
  formatAxisTick,
  formatMoney,
  formatPct,
  formatRawFiledAmount,
  toDisplayNumber,
  unitLabel,
} from '../lib/format';

interface FinancialsChartProps {
  data: ParsedCompanyDataset;
  displayUnit: DisplayUnit;
}

interface ChartPoint {
  fyLabel: string;
  financialYear: string;
  revenue: number | null;
  profit: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  marginPct: number | null;
  isMissing: boolean;
  isPartial: boolean;
  partialDays: number | null;
  isRevised: boolean;
  hasSuspectUnit: boolean;
  showingAdjusted: boolean;
  filingId: string | null;
  rawRevText: string | null;
  rawProfText: string | null;
  rawUnit: string | null;
  yoyRevenuePct: number | null;
  yoyYearsSpan: number | null;
  summary: YearlySummary;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
  displayUnit: DisplayUnit;
}

const CustomTooltip: React.FC<CustomTooltipProps> = ({ active, payload, displayUnit }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;

  return (
    <div className="w-64 rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <span className="font-semibold text-slate-900">FY {pt.financialYear}</span>
        {pt.filingId && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
            {pt.filingId}
          </span>
        )}
      </div>

      {pt.isMissing ? (
        <div className="mt-2.5 text-slate-600">
          <p className="font-medium text-amber-800">No Accounts filed</p>
          <p className="mt-1 text-[11px] text-slate-500">
            Gap preserved explicitly — values are never interpolated or zero-filled.
          </p>
        </div>
      ) : (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="h-2 w-2 rounded-sm bg-slate-800" />
              Revenue{pt.showingAdjusted ? ' (if Cr)' : ''}
            </span>
            <span className="tabular-nums font-semibold text-slate-900">
              {formatMoney(pt.revenueInr, displayUnit)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-500">
              <span className="h-2 w-2 rounded-full bg-indigo-600" />
              Profit{pt.showingAdjusted ? ' (if Cr)' : ''}
            </span>
            <span
              className={`tabular-nums font-semibold ${
                pt.profitInr !== null && pt.profitInr < 0
                  ? 'text-red-700'
                  : 'text-emerald-700'
              }`}
            >
              {formatMoney(pt.profitInr, displayUnit)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-500">Net Margin</span>
            <span
              className={`tabular-nums font-medium ${
                pt.marginPct !== null && pt.marginPct < 0
                  ? 'text-red-700'
                  : 'text-slate-800'
              }`}
            >
              {formatPct(pt.marginPct)}
            </span>
          </div>

          {pt.rawRevText && (
            <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
              <p className="font-medium text-slate-500">Raw filed value:</p>
              <p className="tabular-nums mt-0.5 text-slate-800">
                Rev: {pt.rawRevText}
              </p>
              <p className="tabular-nums text-slate-800">
                Profit: {pt.rawProfText}
              </p>
            </div>
          )}

          {pt.hasSuspectUnit && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
              {pt.showingAdjusted
                ? 'Previewing hypothetical ×100 ("crores") unit — raw filing says "lakhs".'
                : 'Probable unit error: filed as "lakhs", looks 100× low vs neighboring years.'}
            </div>
          )}

          {pt.isRevised && (
            <p className="text-[11px] font-medium text-indigo-700">
              Using revised Accounts (original preserved in audit trail).
            </p>
          )}

          {pt.isPartial && (
            <p className="text-[11px] text-slate-500">
              Partial first year ({pt.partialDays} days).
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export const FinancialsChart: React.FC<FinancialsChartProps> = ({ data, displayUnit }) => {
  const suspectYears = useMemo(
    () => data.yearlySummaries.filter((y) => y.hasSuspectUnit),
    [data.yearlySummaries]
  );
  const [showAdjustedUnits, setShowAdjustedUnits] = useState(false);

  const missingYears = useMemo(
    () => data.yearlySummaries.filter((y) => y.isMissingAccounts),
    [data.yearlySummaries]
  );

  const chartData: ChartPoint[] = useMemo(() => {
    return data.yearlySummaries.map((y) => {
      const useAdj = showAdjustedUnits && y.hasSuspectUnit;
      const revInr = y.isMissingAccounts
        ? null
        : useAdj
          ? y.adjustedRevenueInr
          : y.revenueInr;
      const profInr = y.isMissingAccounts
        ? null
        : useAdj
          ? y.adjustedProfitInr
          : y.profitInr;

      return {
        fyLabel: y.financialYear,
        financialYear: y.financialYear,
        revenue: revInr !== null ? toDisplayNumber(revInr, displayUnit) : null,
        profit: profInr !== null ? toDisplayNumber(profInr, displayUnit) : null,
        revenueInr: revInr,
        profitInr: profInr,
        marginPct: y.marginPct,
        isMissing: y.isMissingAccounts,
        isPartial: y.isPartialYear,
        partialDays: y.partialDays,
        isRevised: y.hasRevision,
        hasSuspectUnit: y.hasSuspectUnit,
        showingAdjusted: useAdj,
        filingId: y.accounts?.id ?? null,
        rawRevText: y.accounts
          ? formatRawFiledAmount(y.accounts.revenueRaw, y.accounts.unitRaw)
          : null,
        rawProfText: y.accounts
          ? formatRawFiledAmount(y.accounts.profitRaw, y.accounts.unitRaw)
          : null,
        rawUnit: y.accounts?.unitRaw ?? null,
        yoyRevenuePct: y.yoyRevenuePct,
        yoyYearsSpan: y.yoyYearsSpan,
        summary: y,
      };
    });
  }, [data.yearlySummaries, displayUnit, showAdjustedUnits]);

  const hasAnyAccounts = chartData.some((p) => !p.isMissing);
  const suspectLabel =
    suspectYears.length > 0
      ? `Show FY ${suspectYears.map((y) => y.financialYear).join(', ')} if crores`
      : null;

  return (
    <section
      aria-labelledby="financials-chart-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="financials-chart-heading"
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            Revenue &amp; Profit by Financial Year
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Normalized to <span className="font-medium text-slate-700">{unitLabel(displayUnit)}</span>.
            Hover any year for net margin and original filed figures.
          </p>
        </div>

        {/* Critical toggle: As-filed vs hypothetical crores */}
        {suspectLabel && (
          <div
            className="inline-flex self-start rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
            role="group"
            aria-label="Unit anomaly view mode"
          >
            <button
              type="button"
              onClick={() => setShowAdjustedUnits(false)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                !showAdjustedUnits
                  ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              As-filed values
            </button>
            <button
              type="button"
              onClick={() => setShowAdjustedUnits(true)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                showAdjustedUnits
                  ? 'bg-amber-50 text-amber-900 shadow-xs ring-1 ring-amber-300'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="h-3 w-3" />
              {suspectLabel}
            </button>
          </div>
        )}
      </div>

      {/* Inline context banners for flagged items */}
      {suspectYears.length > 0 && (
        <div
          className={`mt-4 flex flex-col gap-1.5 rounded-lg border px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between ${
            showAdjustedUnits
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : 'border-amber-200 bg-amber-50/60 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-2 sm:items-center">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 sm:mt-0" />
            <span>
              {showAdjustedUnits ? (
                <>
                  <strong>Hypothetical preview active:</strong> Showing{' '}
                  {suspectYears.map((y) => `FY ${y.financialYear} (${y.accounts?.id})`).join(', ')}{' '}
                  multiplied by 100 as <em>crores</em>. The source JSON still declares{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                    &quot;lakhs&quot;
                  </code>
                  .
                </>
              ) : (
                <>
                  <strong>As-filed view:</strong>{' '}
                  {suspectYears.map((y) => `FY ${y.financialYear} (${y.accounts?.id})`).join(', ')}{' '}
                  looks 100× too small (declared as{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                    &quot;lakhs&quot;
                  </code>{' '}
                  right after a <em>crores</em> filing). Toggle above to preview if entered in crores.
                </>
              )}
            </span>
          </div>
        </div>
      )}

      {!hasAnyAccounts ? (
        <div className="mt-6 flex h-56 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
          No numeric Accounts filings found in this dataset to plot.
        </div>
      ) : (
        <div className="mt-5 h-72 w-full sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 18, right: 12, left: 4, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="fyLabel"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => formatAxisTick(v, displayUnit)}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip
                cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                content={<CustomTooltip displayUnit={displayUnit} />}
              />

              {/* Highlight missing FY gap(s) */}
              {missingYears.map((my) => (
                <ReferenceArea
                  key={my.financialYear}
                  x1={my.financialYear}
                  x2={my.financialYear}
                  fill="#f1f5f9"
                  fillOpacity={0.95}
                  stroke="#cbd5e1"
                  strokeDasharray="4 4"
                  label={{
                    value: 'No Accounts',
                    position: 'inside',
                    fill: '#64748b',
                    fontSize: 10,
                  }}
                />
              ))}

              <Bar
                dataKey="revenue"
                name="Revenue"
                radius={[5, 5, 0, 0]}
                maxBarSize={44}
              >
                {chartData.map((entry) => {
                  let fill = '#0f172a';
                  let stroke: string | undefined;
                  let strokeDasharray: string | undefined;
                  if (entry.hasSuspectUnit && entry.showingAdjusted) {
                    fill = '#d97706';
                    stroke = '#92400e';
                    strokeDasharray = '4 3';
                  } else if (entry.hasSuspectUnit) {
                    fill = '#f59e0b';
                    stroke = '#b45309';
                  } else if (entry.isPartial) {
                    fill = '#64748b';
                  }
                  return (
                    <Cell
                      key={`bar-${entry.financialYear}`}
                      fill={fill}
                      fillOpacity={entry.hasSuspectUnit && entry.showingAdjusted ? 0.55 : 0.92}
                      stroke={stroke}
                      strokeWidth={stroke ? 1.5 : 0}
                      strokeDasharray={strokeDasharray}
                    />
                  );
                })}
              </Bar>

              <Line
                type="monotone"
                dataKey="profit"
                name="Profit"
                stroke="#4338ca"
                strokeWidth={2.5}
                connectNulls={false}
                dot={(props: {
                  cx?: number;
                  cy?: number;
                  payload?: ChartPoint;
                }) => {
                  const { cx, cy, payload } = props;
                  if (cx === undefined || cy === undefined || !payload || payload.isMissing) {
                    return <g key={`empty-${payload?.financialYear ?? cx}`} />;
                  }
                  const isNeg = payload.profitInr !== null && payload.profitInr < 0;
                  const isSuspect = payload.hasSuspectUnit;
                  return (
                    <circle
                      key={`dot-${payload.financialYear}`}
                      cx={cx}
                      cy={cy}
                      r={isSuspect ? 5.5 : 4}
                      fill={isSuspect ? '#fef3c7' : isNeg ? '#dc2626' : '#ffffff'}
                      stroke={isSuspect ? '#b45309' : isNeg ? '#991b1b' : '#4338ca'}
                      strokeWidth={2.2}
                    />
                  );
                }}
                activeDot={{ r: 6, strokeWidth: 2, stroke: '#1e1b4b', fill: '#ffffff' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Clean legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-slate-900" />
          Revenue (active filing)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-slate-500" />
          Partial first year
        </span>
        {suspectYears.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2.5 w-2.5 rounded-xs border border-amber-700 ${
                showAdjustedUnits ? 'border-dashed bg-amber-400/60' : 'bg-amber-500'
              }`}
            />
            {showAdjustedUnits ? 'Suspect unit (preview ×100)' : 'Suspect unit (as-filed)'}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-indigo-700 bg-white" />
          Profit (negative in red)
        </span>
        {missingYears.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-dashed border-slate-400 bg-slate-100" />
            Missing Accounts ({missingYears.map((y) => `FY ${y.financialYear}`).join(', ')})
          </span>
        )}
      </div>
    </section>
  );
};
