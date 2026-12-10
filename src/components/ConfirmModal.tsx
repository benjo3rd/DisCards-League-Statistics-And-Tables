import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  promptMode?: boolean;
  initialValue?: string;
  inputPlaceholder?: string;
  onConfirm: (value?: string) => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  promptMode = false,
  initialValue = '',
  inputPlaceholder = '',
  onConfirm,
  onCancel,
}) => {
  const [inputVal, setInputVal] = useState(initialValue);

  useEffect(() => {
    if (open) setInputVal(initialValue);
  }, [open, initialValue]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      style={{ backgroundColor: 'rgba(12, 8, 22, 0.80)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md">
        <div className="flex justify-center -mb-px relative z-10">
          <div className="sw-modal-tab">
            {destructive && (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sw-danger)' }} />
            )}
            <h2
              id="confirm-modal-title"
              className="font-display text-sm tracking-wider uppercase sw-text-glow"
              style={{ color: 'var(--sw-bright)' }}
            >
              {title}
            </h2>
          </div>
        </div>

        <div className="sw-panel-elevated sw-holo-stage p-6">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="sw-circle-btn w-7 h-7 absolute top-3 right-3"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          <p className="text-sm leading-relaxed mb-5 pr-6" style={{ color: 'var(--sw-bright)' }}>
            {description}
          </p>

          {promptMode && (
            <div className="mb-5">
              <input
                type="text"
                autoFocus
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onConfirm(inputVal);
                }}
                placeholder={inputPlaceholder}
                className="sw-input w-full px-3 py-2.5 font-mono-tech text-sm uppercase"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[var(--sw-dim)]">
            <button
              type="button"
              onClick={onCancel}
              className="sw-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" style={{ color: 'var(--sw-danger)' }} />
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={() => onConfirm(promptMode ? inputVal : undefined)}
              className={`inline-flex items-center gap-1.5 px-5 py-2 text-xs whitespace-nowrap ${
                destructive ? 'sw-btn-danger' : 'sw-btn-confirm'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
