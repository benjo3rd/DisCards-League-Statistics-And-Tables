import React, { useEffect, useState } from 'react';
import { Lock, LogIn, Mail, X } from 'lucide-react';
import { OWNER_ADMIN_EMAIL } from '../supabase';

interface OwnerLoginModalProps {
  open: boolean;
  busy: boolean;
  message: string;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onClose: () => void;
}

export const OwnerLoginModal: React.FC<OwnerLoginModalProps> = ({
  open,
  busy,
  message,
  onSignInEmail,
  onSignInGoogle,
  onClose,
}) => {
  const [email, setEmail] = useState(OWNER_ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!open) return;
    setPassword('');
    setLocalError('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    if (!email.trim() || !password) {
      setLocalError('Enter your owner email and password.');
      return;
    }
    try {
      await onSignInEmail(email.trim(), password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ backgroundColor: 'rgba(12, 8, 22, 0.82)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-login-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="w-full max-w-md flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center -mb-px relative z-10">
          <div className="sw-modal-tab">
            <h2
              id="owner-login-title"
              className="font-display text-sm sm:text-base tracking-wider uppercase sw-text-glow"
              style={{ color: 'var(--sw-bright)' }}
            >
              Owner Cloud Sign-In
            </h2>
          </div>
        </div>

        <div className="sw-panel-elevated sw-holo-stage p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--sw-dim)]">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--sw-muted)' }}>
              Sign in with your Supabase owner account to unlock editing and sync changes live to
              your cloud archive.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Close sign-in dialog"
              className="sw-circle-btn w-8 h-8 shrink-0 disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="owner-email-input"
                className="block font-mono-tech text-[11px] uppercase"
                style={{ color: 'var(--sw-muted)' }}
              >
                Email
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none" />
                <input
                  id="owner-email-input"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                  placeholder="you@example.com"
                  className="sw-input w-full pl-9 pr-3 py-2 text-xs font-mono-tech"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="owner-password-input"
                className="block font-mono-tech text-[11px] uppercase"
                style={{ color: 'var(--sw-muted)' }}
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none" />
                <input
                  id="owner-password-input"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  placeholder="Enter password"
                  className="sw-input w-full pl-9 pr-3 py-2 text-xs font-mono-tech"
                />
              </div>
            </div>

            {(localError || message) && (
              <div
                className="text-xs font-mono-tech"
                style={{ color: localError ? 'var(--sw-danger)' : 'var(--sw-promo)' }}
              >
                {localError || message}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="sw-btn-confirm w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs disabled:opacity-55"
            >
              <LogIn className="w-3.5 h-3.5" />
              {busy ? 'Signing In…' : 'Sign In with Email'}
            </button>
          </form>

          <div className="flex items-center gap-2 text-[10px] font-mono-tech uppercase opacity-60">
            <span className="flex-1 h-px bg-white/15" />
            <span>or</span>
            <span className="flex-1 h-px bg-white/15" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void onSignInGoogle()}
            className="sw-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs disabled:opacity-55"
          >
            <LogIn className="w-3.5 h-3.5" />
            Continue with Google
          </button>
        </div>
      </div>
    </div>
  );
};
