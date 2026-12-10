import React, { useRef, useState } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';
import type { AppState } from '../types';
import { PRIMARY_STORAGE_KEY, normalizeParsedState } from '../utils/storage';
import { countLoggedSeasons } from '../utils/analytics';

interface DataSyncModalProps {
  open: boolean;
  state: AppState;
  sourceKey: string | null;
  onImportState: (imported: AppState) => void;
  onClose: () => void;
}

export const DataSyncModal: React.FC<DataSyncModalProps> = ({
  open,
  state,
  sourceKey,
  onImportState,
  onClose,
}) => {
  const [pasteText, setPasteText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const loggedSeasons = countLoggedSeasons(state);
  const jsonBytes = new Blob([JSON.stringify(state)]).size;
  const formattedSize =
    jsonBytes > 1024 ? `${(jsonBytes / 1024).toFixed(1)} KB` : `${jsonBytes} B`;

  const extractCmd = `copy(localStorage.getItem('${PRIMARY_STORAGE_KEY}'))`;

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vice-city-league-archives-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSuccessMsg('Backup JSON downloaded.');
    setErrorMsg('');
  };

  const applyRawJson = (raw: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const cleaned = raw.trim();
      let parsed: unknown = JSON.parse(cleaned);
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed);
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('JSON must be a Vice City archive state object.');
      }
      const normalized = normalizeParsedState(parsed as Record<string, unknown>);
      onImportState(normalized);
      setPasteText('');
      setSuccessMsg('Archive restored and saved to browser storage.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Invalid JSON format. Please check your backup data.'
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        applyRawJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(extractCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ backgroundColor: 'rgba(12, 8, 22, 0.82)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-sync-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col">
        <div className="flex justify-center -mb-px relative z-10 shrink-0">
          <div className="sw-modal-tab">
            <h2
              id="data-sync-title"
              className="font-display text-sm sm:text-base tracking-wider uppercase sw-text-glow"
              style={{ color: 'var(--sw-bright)' }}
            >
              Vice City Storage &amp; Archive Transfer
            </h2>
          </div>
        </div>

        <div className="sw-panel-elevated sw-holo-stage p-6 overflow-y-auto">
          <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-[var(--sw-dim)]">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--sw-muted)' }}>
              Automatically persisted to browser storage under{' '}
              <span className="font-mono-tech" style={{ color: 'var(--sw-holo)' }}>
                {PRIMARY_STORAGE_KEY}
              </span>
              .
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close storage dialog"
              className="sw-circle-btn w-8 h-8 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

        {/* Storage Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <div className="sw-panel p-3.5">
            <div className="text-[11px] mb-1" style={{ color: 'var(--sw-muted)' }}>
              Active Storage Key
            </div>
            <div className="font-mono-tech text-xs truncate" style={{ color: 'var(--sw-bright)' }}>
              {sourceKey || PRIMARY_STORAGE_KEY}
            </div>
          </div>
          <div className="sw-panel p-3.5">
            <div className="text-[11px] mb-1" style={{ color: 'var(--sw-muted)' }}>
              Records Stored
            </div>
            <div className="font-mono-tech text-xs sw-num">
              {loggedSeasons} seasons · {state.clubsData.length} clubs
            </div>
          </div>
          <div className="sw-panel p-3.5">
            <div className="text-[11px] mb-1" style={{ color: 'var(--sw-muted)' }}>
              Archive Size
            </div>
            <div className="font-mono-tech text-xs sw-num">{formattedSize}</div>
          </div>
        </div>

        {/* Backup & File Upload Row */}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="sw-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download Backup JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="sw-btn inline-flex items-center gap-2 px-4 py-2 text-xs whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Import Backup File
          </button>

          {typeof window !== 'undefined' && window.location.protocol !== 'file:' && (
            <a
              href="/galactic-league-archives.html"
              download="vice-city-league-archives.html"
              className="sw-btn inline-flex items-center gap-2 px-4 py-2 text-xs whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download Standalone .HTML
            </a>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json,text/plain"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Cross-Origin Browser Transfer Helper */}
        <div className="sw-panel p-4 mb-2">
          <div className="text-xs font-bold mb-1.5" style={{ color: 'var(--sw-bright)' }}>
            Transfer saved data from a local HTML file or another browser URL
          </div>
          <p className="text-xs leading-relaxed mb-3" style={{ color: 'var(--sw-muted)' }}>
            Browsers isolate localStorage per URL. To copy your archive from another browser tab or
            standalone HTML file, run this command in DevTools Console and paste it below:
          </p>
          <div className="flex items-center gap-2 mb-3">
            <code className="flex-1 px-3 py-2 rounded bg-[var(--sw-bg)] border border-[var(--sw-border)] font-mono-tech text-xs truncate">
              {extractCmd}
            </code>
            <button
              type="button"
              onClick={handleCopySnippet}
              className="sw-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap"
            >
              {copiedCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCmd ? 'Copied' : 'Copy'}
            </button>
          </div>

          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={4}
            placeholder={`Paste exported JSON or raw ${PRIMARY_STORAGE_KEY} string here...`}
            className="sw-input w-full p-3 font-mono-tech text-xs mb-3"
          />

          <div className="flex items-center justify-between gap-3">
            <div className="text-xs">
              {errorMsg && <span style={{ color: 'var(--sw-danger)' }}>{errorMsg}</span>}
              {successMsg && <span style={{ color: 'var(--sw-promo)' }}>{successMsg}</span>}
            </div>
            <button
              type="button"
              disabled={!pasteText.trim()}
              onClick={() => applyRawJson(pasteText)}
              className="sw-btn-primary px-4 py-2 text-xs disabled:opacity-40 whitespace-nowrap"
            >
              Restore Pasted Data
            </button>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};
