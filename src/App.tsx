import { useCallback, useMemo, useState } from 'react';
import { FileSearch, RotateCcw, ShieldCheck } from 'lucide-react';
import sampleFilings from './data/filings.json';
import { normalizeFilingsData, parseFilingsJsonString } from './lib/parser';
import type { DisplayUnit, ParsedCompanyDataset } from './types/filings';
import { Header } from './components/Header';
import { ExecutiveSummary } from './components/ExecutiveSummary';
import { FinancialsChart } from './components/FinancialsChart';
import { AuditSection } from './components/AuditSection';
import { StoryTimeline } from './components/StoryTimeline';
import { FilingsLedger } from './components/FilingsLedger';
import { CustomJsonModal } from './components/CustomJsonModal';

const sampleResult = normalizeFilingsData(sampleFilings);
if (!sampleResult.ok) {
  throw new Error(`Bundled sample filings.json failed to parse: ${sampleResult.error}`);
}
const SAMPLE_DATASET: ParsedCompanyDataset = sampleResult.data;

export function App() {
  const [dataset, setDataset] = useState<ParsedCompanyDataset>(SAMPLE_DATASET);
  const [isCustomData, setIsCustomData] = useState(false);
  const [customSourceName, setCustomSourceName] = useState<string | null>(null);
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>('lakhs');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleSubmitCustomJson = useCallback((rawText: string, sourceName: string) => {
    const result = parseFilingsJsonString(rawText);
    if (!result.ok) {
      return { ok: false as const, error: result.error, detail: result.detail };
    }
    setDataset(result.data);
    setIsCustomData(true);
    setCustomSourceName(sourceName);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return { ok: true as const };
  }, []);

  const handleResetSample = useCallback(() => {
    setDataset(SAMPLE_DATASET);
    setIsCustomData(false);
    setCustomSourceName(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleJumpToAudit = useCallback(() => {
    const el = document.getElementById('data-audit');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const hasZeroFilings = useMemo(
    () => dataset.filings.length === 0,
    [dataset.filings.length]
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        company={dataset.company}
        note={dataset.note}
        isSynthetic={dataset.isSynthetic}
        isCustomData={isCustomData}
        customSourceName={customSourceName}
        displayUnit={displayUnit}
        onDisplayUnitChange={setDisplayUnit}
        onOpenCustomModal={() => setIsModalOpen(true)}
        onResetSample={handleResetSample}
      />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:space-y-10 sm:px-6 sm:py-8">
        {hasZeroFilings ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
              <FileSearch className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              No valid filings found for {dataset.company}
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              The JSON structure is valid, but its <code className="font-mono text-xs">filings</code> array contains zero valid records.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={handleResetSample}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to sample
              </button>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Load another JSON
              </button>
            </div>
          </div>
        ) : (
          <>
            <ExecutiveSummary
              data={dataset}
              displayUnit={displayUnit}
              onJumpToAudit={handleJumpToAudit}
            />

            <FinancialsChart data={dataset} displayUnit={displayUnit} />

            <AuditSection data={dataset} displayUnit={displayUnit} />

            <StoryTimeline filings={dataset.filings} displayUnit={displayUnit} />

            <FilingsLedger
              filings={dataset.filings}
              deduplicatedCount={dataset.sourceStats.deduplicatedCount}
              displayUnit={displayUnit}
            />
          </>
        )}
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-400" />
            <span>
              <strong className="font-semibold text-slate-700">FileSure</strong> — Client-side
              company filings parser. No data leaves your browser.
            </span>
          </div>
          {dataset.note && (
            <span className="text-slate-400">{dataset.note}</span>
          )}
        </div>
      </footer>

      <CustomJsonModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmitJson={handleSubmitCustomJson}
        onResetSample={handleResetSample}
      />
    </div>
  );
}

export default App;
