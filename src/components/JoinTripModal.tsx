import React, { useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';

interface JoinTripModalProps {
  isOpen: boolean;
  onClose: () => void;
  onJoin: (code: string) => Promise<void>;
}

/** Lets a signed-in user join a friend's trip by typing its join code (e.g. RTAB12C). */
export const JoinTripModal: React.FC<JoinTripModalProps> = ({ isOpen, onClose, onJoin }) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCode('');
      setError(null);
      setBusy(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,12}$/.test(clean)) {
      setError('Enter the trip code your organizer shared, e.g. RTAB12C.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onJoin(clean);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join this trip.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" aria-labelledby="join-trip-title">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="join-trip-title" className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-teal-600" /> Join a Trip
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Ask the trip organizer for the Join Code shown on their Overview page.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Trip Join Code</span>
          <input
            autoFocus
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12));
              setError(null);
            }}
            placeholder="RTAB12C"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono-num text-sm tracking-widest uppercase focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-100"
          />
        </label>

        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Joining…' : 'Join Trip'}
          </button>
        </div>
      </form>
    </div>
  );
};
