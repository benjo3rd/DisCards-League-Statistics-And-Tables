import React, { useRef, useState } from 'react';
import {
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  LogIn,
  LogOut,
  Upload,
  X,
} from 'lucide-react';
import type { AppState } from '../types';
import { PRIMARY_STORAGE_KEY, normalizeParsedState } from '../utils/storage';
import { countLoggedSeasons } from '../utils/analytics';

interface DataSyncModalProps {
  open: boolean;
  state: AppState;
  sourceKey: string | null;
  authEmail: string | null;
  isAdmin: boolean;
  cloudConfigured: boolean;
  cloudExists: boolean;
  cloudBusy: boolean;
  cloudMessage: string;
  onOpenOwnerLogin: () => void;
  onSignOutOwner: () => Promise<void>;
  onPushToCloud: () => Promise<void>;
  onPullFromCloud: () => Promise<void>;
  onImportState: (imported: AppState) => void;
  onClose: () => void;
}

export const DataSyncModal: React.FC<DataSyncModalProps> = ({
  open,
  state,
  sourceKey,
  authEmail,
  isAdmin,
  cloudConfigured,
  cloudExists,
  cloudBusy,
  cloudMessage,
  onOpenOwnerLogin,
  onSignOutOwner,
  onPushToCloud,
  onPullFromCloud,
  onImportState,
  onClose,
}) => {
  const [pasteText, setPasteText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const isOfflineFile =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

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
      setSuccessMsg(
        isAdmin && cloudConfigured
          ? 'Archive restored locally and queued for Supabase cloud sync.'
          : 'Archive restored to browser storage.'
      );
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
              Cloud Sync &amp; Archive Backup
            </h2>
          </div>
        </div>

        <div className="sw-panel-elevated sw-holo-stage p-6 overflow-y-auto space-y-5">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--sw-dim)]">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--sw-muted)' }}>
              Public visitors automatically load the live Supabase PostgreSQL archive in read-only
              mode. Sign in with your owner account to publish edits live across devices and Vercel.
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

          {/* Supabase Cloud Sync Panel */}
          {!isOfflineFile && (
            <div className="sw-panel p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-white shrink-0" />
                  <span className="font-display text-sm uppercase tracking-wider text-white">
                    Supabase Cloud Archive
                  </span>
                </div>
                <span
                  className="font-mono-tech text-[11px] font-semibold"
                  style={{
                    color: !cloudConfigured
                      ? 'var(--sw-muted)'
                      : cloudExists
                      ? 'var(--sw-promo)'
                      : 'var(--sw-muted)',
                  }}
                >
                  {!cloudConfigured
                    ? 'Local Storage Mode'
                    : cloudExists
                    ? 'Cloud Archive Live'
                    : 'Not Yet Published to Cloud'}
                </span>
              </div>

              {!cloudConfigured ? (
                <p className="text-xs leading-relaxed" style={{ color: 'var(--sw-muted)' }}>
                  Supabase environment variables (<span className="font-mono-tech text-white">VITE_SUPABASE_URL</span>{' '}
                  and <span className="font-mono-tech text-white">VITE_SUPABASE_ANON_KEY</span>) are
                  not configured on this host yet. Edits are saved in browser storage; add those two
                  variables in Vercel and run <span className="font-mono-tech text-white">supabase-schema.sql</span>{' '}
                  in Supabase to enable live cloud sync.
                </p>
              ) : (
                <>
                  <div className="text-xs font-mono-tech" style={{ color: 'var(--sw-muted)' }}>
                    {isAdmin ? (
                      <span>
                        Owner signed in:{' '}
                        <span className="text-white font-semibold">{authEmail}</span> — edits
                        auto-sync to Supabase.
                      </span>
                    ) : authEmail ? (
                      <span>
                        Signed in as <span className="text-white">{authEmail}</span> (Public
                        Read-Only).
                      </span>
                    ) : (
                      <span>
                        Viewing in Public Read-Only mode. Sign in as owner to save edits to cloud.
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {!authEmail ? (
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={onOpenOwnerLogin}
                        className="sw-btn-confirm inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-55"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        Sign In as Owner
                      </button>
                    ) : (
                      <>
                        {isAdmin && (
                          <button
                            type="button"
                            disabled={cloudBusy}
                            onClick={() => void onPushToCloud()}
                            className="sw-btn-confirm inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-55"
                          >
                            <CloudUpload className="w-3.5 h-3.5" />
                            {cloudBusy ? 'Syncing…' : 'Push Local Archive to Cloud'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={cloudBusy}
                          onClick={() => void onSignOutOwner()}
                          className="sw-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap disabled:opacity-55"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Sign Out
                        </button>
                      </>
                    )}

                    {cloudExists && (
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() => void onPullFromCloud()}
                        className="sw-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap disabled:opacity-55"
                      >
                        <CloudDownload className="w-3.5 h-3.5" />
                        Pull Latest from Cloud
                      </button>
                    )}
                  </div>

                  {cloudMessage && (
                    <div className="text-xs font-mono-tech" style={{ color: 'var(--sw-promo)' }}>
                      {cloudMessage}
                    </div>
                  )}

                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--sw-muted)' }}>
                    Using Google sign-in on Vercel? Add your{' '}
                    <span className="font-mono-tech text-white">https://your-app.vercel.app</span>{' '}
                    URL under Supabase Dashboard → Authentication → URL Configuration → Redirect URLs.
                  </p>
                </>
              )}
            </div>
          )}

          {/* Storage Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sw-panel p-3.5">
              <div className="text-[11px] mb-1" style={{ color: 'var(--sw-muted)' }}>
                Local Cache Key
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
          <div className="flex flex-wrap items-center gap-3">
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

            {!isOfflineFile && (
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
          <div className="sw-panel p-4">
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
