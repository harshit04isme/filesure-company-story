import React from 'react';
import { FileJson2, RotateCcw, ShieldCheck, Info } from 'lucide-react';
import type { DisplayUnit } from '../types/filings';
import { unitLabel } from '../lib/format';

interface HeaderProps {
  company: string;
  note: string | null;
  isSynthetic: boolean;
  isCustomData: boolean;
  customSourceName: string | null;
  displayUnit: DisplayUnit;
  onDisplayUnitChange: (unit: DisplayUnit) => void;
  onOpenCustomModal: () => void;
  onResetSample: () => void;
}

const UNITS: DisplayUnit[] = ['lakhs', 'crores', 'inr'];

export const Header: React.FC<HeaderProps> = ({
  company,
  note,
  isSynthetic,
  isCustomData,
  customSourceName,
  displayUnit,
  onDisplayUnitChange,
  onOpenCustomModal,
  onResetSample,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Top bar: Brand + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs">
              <ShieldCheck className="h-4 w-4 text-indigo-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-tight text-slate-900">
                  FileSure
                </span>
                <span className="hidden text-slate-300 sm:inline">/</span>
                <span className="hidden truncate text-xs font-medium text-slate-500 sm:inline">
                  Company Filings Intelligence
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Unit toggle */}
            <div
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
              role="group"
              aria-label="Monetary display unit"
            >
              {UNITS.map((u) => {
                const active = displayUnit === u;
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => onDisplayUnitChange(u)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all sm:px-3 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {unitLabel(u)}
                  </button>
                );
              })}
            </div>

            {isCustomData && (
              <button
                type="button"
                onClick={onResetSample}
                title="Reset to bundled sample dataset"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset to sample</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCustomModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-900"
            >
              <FileJson2 className="h-3.5 w-3.5 text-indigo-200" />
              <span className="whitespace-nowrap">Load custom JSON</span>
            </button>
          </div>
        </div>

        {/* Company title band */}
        <div className="flex flex-col gap-2 border-t border-slate-100 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
              {company}
            </h1>
            {isCustomData && customSourceName && (
              <p className="mt-0.5 text-xs text-indigo-700">
                Inspecting custom input: <span className="font-medium">{customSourceName}</span>
              </p>
            )}
          </div>

          {note && (
            <div
              className={`inline-flex max-w-full items-center gap-1.5 self-start rounded-full border px-2.5 py-1 text-[11px] font-medium sm:self-auto ${
                isSynthetic
                  ? 'border-slate-200 bg-slate-100 text-slate-600'
                  : 'border-indigo-100 bg-indigo-50 text-indigo-700'
              }`}
            >
              <Info className="h-3 w-3 shrink-0" />
              <span className="truncate">{note}</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
