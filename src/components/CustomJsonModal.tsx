import React, { useRef, useState } from 'react';
import {
  X,
  Upload,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  FlaskConical,
} from 'lucide-react';
import { formatBytes } from '../lib/format';

interface CustomJsonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitJson: (rawText: string, sourceName: string) => { ok: true } | { ok: false; error: string; detail?: string };
  onResetSample: () => void;
}

function buildStressTestJson(count = 2000): string {
  const filings = [];
  for (let i = 0; i < count; i++) {
    const year = 2016 + (i % 9);
    const month = String(((i * 3) % 12) + 1).padStart(2, '0');
    const day = String(((i * 7) % 28) + 1).padStart(2, '0');
    filings.push({
      id: `ST${String(i + 1).padStart(4, '0')}`,
      form: i % 5 === 0 ? 'Annual return' : 'Director joined',
      filed: `${year}-${month}-${day}`,
      financial_year: i % 5 === 0 ? `${year}-${String((year + 1) % 100).padStart(2, '0')}` : null,
      ...(i % 5 === 0 ? { shareholders: 2 + (i % 6) } : { name: `Director ${i + 1}` }),
    });
  }
  filings.unshift({
    id: 'ST0000',
    form: 'Accounts',
    filed: '2025-10-28',
    financial_year: '2024-25',
    unit: 'crores',
    revenue: 14.2,
    profit: 1.85,
  });
  return JSON.stringify(
    {
      note: 'Generated stress-test dataset (2,001 filings)',
      company: 'Kaveri Precision Components Pvt Ltd',
      filings,
    },
    null,
    2
  );
}

const TEST_PRESETS = [
  {
    label: 'Empty input',
    source: 'Edge test: Empty input',
    getContent: () => '   ',
  },
  {
    label: 'Malformed JSON',
    source: 'Edge test: Malformed JSON',
    getContent: () => '{ "company": "Broken Ltd", "filings": [ { "id": "A1", } ]',
  },
  {
    label: 'Empty filings []',
    source: 'Edge test: Empty filings array',
    getContent: () =>
      JSON.stringify({ company: 'Dormant Ventures Pvt Ltd', note: 'Zero filings sample', filings: [] }, null, 2),
  },
  {
    label: 'Conflicting IDs + Invalid dates',
    source: 'Edge test: Conflicts & bad dates',
    getContent: () =>
      JSON.stringify(
        {
          company: 'Deccan Logistics Private Limited',
          note: 'Synthetic edge-case test payload',
          filings: [
            { id: 'D1', form: 'Accounts', filed: '2023-02-30', financial_year: '2021-22', unit: 'lakhs', revenue: 0, profit: -5 },
            { id: 'D2', form: 'Accounts', filed: '05/06/2023', financial_year: '2022-23', unit: 'lakhs', revenue: '120.5', profit: '12.4' },
            { id: 'D2', form: 'Accounts', filed: '2023-10-30', financial_year: '2022-23', unit: 'lakhs', revenue: 135.0, profit: 14.0 },
            'not-an-object',
            null,
          ],
        },
        null,
        2
      ),
  },
  {
    label: '2,000+ filings',
    source: 'Stress test: 2,001 filings',
    getContent: () => buildStressTestJson(2000),
  },
];

export const CustomJsonModal: React.FC<CustomJsonModalProps> = ({
  isOpen,
  onClose,
  onSubmitJson,
  onResetSample,
}) => {
  const [text, setText] = useState('');
  const [sourceName, setSourceName] = useState('Pasted JSON');
  const [error, setError] = useState<{ message: string; detail?: string } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const tryApply = (raw: string, label: string) => {
    const res = onSubmitJson(raw, label);
    if (!res.ok) {
      setError({ message: res.error, detail: res.detail });
      return;
    }
    setError(null);
    onClose();
  };

  const handleFile = (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      setError({
        message: `File is too large (${formatBytes(file.size)}). Please keep uploads under 25 MB.`,
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setText(content.length > 200_000 ? content.slice(0, 200_000) : content);
      setSourceName(file.name);
      tryApply(content, file.name);
    };
    reader.onerror = () => {
      setError({ message: 'Failed to read the selected file.' });
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-json-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="custom-json-title" className="text-base font-semibold text-slate-900">
              Load Custom Filings JSON
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload a file, paste JSON, or test empty, malformed, and large inputs. Processing stays 100% in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="subtle-scroll space-y-4 overflow-y-auto px-5 py-4">
          {/* File Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files[0];
              if (file) handleFile(file);
            }}
            className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
              isDragging
                ? 'border-indigo-400 bg-indigo-50/70'
                : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
            }`}
          >
            <Upload className="h-5 w-5 text-slate-400" />
            <p className="text-xs text-slate-600">
              Drag &amp; drop a <code className="font-mono">.json</code> file here, or{' '}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="font-semibold text-indigo-700 hover:underline"
              >
                browse your computer
              </button>
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
          </div>

          {/* Textarea */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="json-input" className="text-xs font-medium text-slate-700">
                Or paste raw JSON
              </label>
              {text.length > 0 && (
                <span className="tabular-nums text-[11px] text-slate-400">
                  {formatBytes(new TextEncoder().encode(text).length)}
                </span>
              )}
            </div>
            <textarea
              id="json-input"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setSourceName('Pasted JSON');
                if (error) setError(null);
              }}
              rows={8}
              spellCheck={false}
              placeholder='{\n  "company": "Example Private Limited",\n  "filings": [ ... ]\n}'
              className="subtle-scroll w-full rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
          </div>

          {/* Edge-case test presets */}
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <FlaskConical className="h-3.5 w-3.5" />
              Quick edge-case presets for reviewers:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {TEST_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const content = preset.getContent();
                    setText(content.length > 20_000 ? content.slice(0, 20_000) + '\n/* preview truncated in editor */' : content);
                    setSourceName(preset.source);
                    tryApply(content, preset.source);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-800"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Error alert */}
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <div className="min-w-0">
                  <p className="font-semibold">{error.message}</p>
                  {error.detail && (
                    <p className="mt-1 break-words font-mono text-[11px] text-red-700">
                      {error.detail}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            onClick={() => {
              onResetSample();
              setError(null);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to sample
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:text-slate-900"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => tryApply(text, sourceName)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-900"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Parse &amp; Inspect
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
