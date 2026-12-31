import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Search,
  Table2,
} from 'lucide-react';
import type { DisplayUnit, NormalizedFiling } from '../types/filings';
import { formatDisplayDate, formatMoney, formatRawFiledAmount } from '../lib/format';

interface FilingsLedgerProps {
  filings: NormalizedFiling[];
  deduplicatedCount: number;
  displayUnit: DisplayUnit;
}

export const FilingsLedger: React.FC<FilingsLedgerProps> = ({
  filings,
  deduplicatedCount,
  displayUnit,
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'superseded' | 'flagged'>('all');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return filings.filter((f) => {
      if (statusFilter === 'active' && f.status !== 'active') return false;
      if (statusFilter === 'superseded' && f.status !== 'superseded') return false;
      if (
        statusFilter === 'flagged' &&
        !f.suspectUnit &&
        !f.hasDateConflict &&
        f.duplicateCount === 0 &&
        f.status !== 'conflict' &&
        f.status !== 'superseded'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        f.id.toLowerCase().includes(q) ||
        f.form.toLowerCase().includes(q) ||
        (f.effectiveFinancialYear ?? '').toLowerCase().includes(q) ||
        (f.lender ?? '').toLowerCase().includes(q) ||
        (f.personName ?? '').toLowerCase().includes(q) ||
        (f.note ?? '').toLowerCase().includes(q)
      );
    });
  }, [filings, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(startIdx, startIdx + pageSize);

  const selectedFiling = useMemo(
    () => (selectedUid ? filings.find((f) => f.uid === selectedUid) ?? null : null),
    [filings, selectedUid]
  );

  return (
    <section
      aria-labelledby="ledger-heading"
      className="rounded-xl border border-slate-200 bg-white shadow-2xs"
    >
      {/* Collapsible header */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-slate-50/70 sm:px-6"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Table2 className="h-4 w-4" />
          </span>
          <div>
            <h2
              id="ledger-heading"
              className="text-sm font-semibold text-slate-900 sm:text-base"
            >
              Normalized Filings Ledger
            </h2>
            <p className="text-xs text-slate-500">
              {filings.length} records shown
              {deduplicatedCount > 0 ? ` · ${deduplicatedCount} exact duplicate removed` : ''}
            </p>
          </div>
        </div>
        <span className="text-slate-400">
          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {isOpen && (
        <div className="border-t border-slate-100 px-4 pb-5 pt-4 sm:px-6">
          {/* Controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ID, form, FY, name..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as typeof statusFilter);
                  setPage(1);
                }}
                aria-label="Filter ledger by status"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-400 focus:outline-none"
              >
                <option value="all">All statuses</option>
                <option value="active">Active only</option>
                <option value="superseded">Superseded only</option>
                <option value="flagged">Flagged / Revised / Dedup</option>
              </select>

              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-400 focus:outline-none"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="subtle-scroll mt-4 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[720px] border-collapse text-xs">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5 font-medium">ID</th>
                  <th className="px-3 py-2.5 font-medium">Form</th>
                  <th className="px-3 py-2.5 font-medium">Filed Date</th>
                  <th className="px-3 py-2.5 font-medium">FY</th>
                  <th className="px-3 py-2.5 font-medium">Key Details</th>
                  <th className="px-3 py-2.5 text-right font-medium">Normalized Amount</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No matching filings found.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((f) => {
                    const isSelected = selectedUid === f.uid;
                    let keyDetail = '—';
                    let amountCell = '—';

                    const fl = f.form.toLowerCase();
                    if (fl === 'accounts') {
                      keyDetail = `Raw: ${formatRawFiledAmount(f.revenueRaw, f.unitRaw)} rev / ${formatRawFiledAmount(f.profitRaw, f.unitRaw)} prof`;
                      amountCell = `${formatMoney(f.revenueInr, displayUnit)} rev`;
                    } else if (fl === 'annual return') {
                      keyDetail = `${f.shareholders ?? '?'} shareholders`;
                    } else if (fl === 'incorporation') {
                      keyDetail = f.directors ? f.directors.join(', ') : 'Founding filing';
                      amountCell = formatMoney(f.capitalInr, displayUnit);
                    } else if (fl === 'share allotment') {
                      keyDetail = `${f.shares?.toLocaleString('en-IN') ?? '?'} shares`;
                      amountCell = formatMoney(f.raisedInr, displayUnit);
                    } else if (fl === 'loan registered' || fl === 'loan repaid') {
                      keyDetail = f.lender ?? 'Unknown lender';
                      amountCell = formatMoney(f.amountInr, displayUnit);
                    } else if (fl === 'director left' || fl === 'director joined') {
                      keyDetail = f.personName ?? '—';
                    }

                    return (
                      <tr
                        key={f.uid}
                        onClick={() => setSelectedUid(isSelected ? null : f.uid)}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? 'bg-indigo-50/70'
                            : f.status === 'superseded'
                              ? 'bg-slate-50/60 text-slate-500 hover:bg-slate-100/60'
                              : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-2.5 font-mono text-[11px] font-medium text-slate-800">
                          {f.id}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {f.form}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-slate-600">
                          {formatDisplayDate(f.filedIso, f.filedRaw)}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-slate-600">
                          {f.effectiveFinancialYear ? (
                            <>
                              {f.effectiveFinancialYear}
                              {f.isFinancialYearDerived && (
                                <span className="ml-1 text-[10px] text-slate-400">*</span>
                              )}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="max-w-[240px] truncate px-3 py-2.5 text-slate-600" title={keyDetail}>
                          {keyDetail}
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-3 py-2.5 text-right font-medium text-slate-800">
                          {amountCell}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="flex items-center gap-1">
                            {f.suspectUnit ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                Unit?
                              </span>
                            ) : f.hasDateConflict ? (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-900">
                                Date conflict
                              </span>
                            ) : f.status === 'conflict' ? (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-900">
                                Conflict
                              </span>
                            ) : f.status === 'superseded' ? (
                              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                Superseded
                              </span>
                            ) : f.isRevised ? (
                              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-800">
                                Revised
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                                Active
                              </span>
                            )}
                            {f.duplicateCount > 0 && (
                              <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                Dedup
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <p className="mt-2 text-[11px] text-slate-400">
            * Derived Indian FY (Apr–Mar) because source JSON had <code className="font-mono">financial_year: null</code>. Click any row to inspect original JSON.
          </p>

          {/* Selected row inspector */}
          {selectedFiling && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-950 p-3.5 text-[11px] text-slate-100">
              <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="font-mono font-semibold text-indigo-200">
                  {selectedFiling.id} — Raw Record (array index #{selectedFiling.sourceIndex})
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedUid(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              <pre className="subtle-scroll overflow-x-auto font-mono leading-relaxed text-slate-100">
                {JSON.stringify(selectedFiling.raw, null, 2)}
              </pre>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="tabular-nums">
                Showing {startIdx + 1}–{Math.min(startIdx + pageSize, filtered.length)} of{' '}
                {filtered.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <span className="tabular-nums px-2 text-slate-500">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
