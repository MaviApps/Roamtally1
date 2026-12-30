import React, { useState } from 'react';
import { Check, Copy, LogOut, Mail, Pencil, X } from 'lucide-react';
import { useMavi } from '../context/MaviContext';
import { MascotAvatar } from './MascotAvatar';
import { MASCOT_OPTIONS } from '../types/mavi';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEdit: () => void;
  onOpenPlans: () => void;
}

function formatDate(value: unknown): string {
  if (!value) return '—';
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const PLAN_LABEL: Record<string, string> = { group5: '5-Member Plan', solo: 'Solo Plan' };

/** "My Profile": the signed-in user's details, opened from the profile card in the sidebar / mobile menu. */
export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose, onEdit, onOpenPlans }) => {
  const { authUser, profile, billing, trips, logout } = useMavi();
  const [copied, setCopied] = useState(false);

  if (!isOpen || !profile) return null;

  const mascot = MASCOT_OPTIONS.find((m) => m.id === profile.mascotId) || MASCOT_OPTIONS[0];
  const organized = trips.filter((t) => t.ownerId === profile.uid).length;
  const joined = trips.length - organized;
  const plan = PLAN_LABEL[profile.licenseTier] ?? 'Starter (Free)';

  const copyReferral = async () => {
    try {
      await navigator.clipboard.writeText(profile.referralCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked: the code is visible anyway
    }
  };

  const rows: Array<[string, React.ReactNode]> = [
    ['Email', <span className="inline-flex items-center gap-1.5 break-all"><Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />{authUser?.email || '—'}</span>],
    ['Mascot', mascot.name],
    ['Plan', <button type="button" onClick={onOpenPlans} className="font-semibold text-teal-700 hover:underline cursor-pointer">{plan}</button>],
    ['Travel Wallet', billing?.lifetimeVaultUnlocked ? 'Lifetime Vault unlocked' : 'Standard'],
    ['Trips', `${trips.length} total · ${organized} organized · ${joined} joined`],
    ['Friends invited', String(profile.referralCount || 0)],
    ['Member since', formatDate(profile.createdAt)],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="profile-title">
      <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative bg-gradient-to-br from-teal-600 to-teal-700 px-6 pt-6 pb-14 text-white rounded-t-2xl">
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 rounded-lg p-1.5 text-white/80 hover:bg-white/10 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
          <p className="text-xs font-semibold uppercase tracking-wide text-white/70">My Profile</p>
        </div>

        <div className="relative -mt-10 px-6 pb-6">
          <div className="flex items-end gap-4">
            <span className="rounded-2xl bg-white p-1 shadow-md">
              <MascotAvatar mascotId={profile.mascotId} size="lg" />
            </span>
            <div className="min-w-0 pb-1">
              <h2 id="profile-title" className="text-lg font-bold text-white truncate drop-shadow-sm">{profile.displayName}</h2>
              <p className="mt-3 text-xs text-slate-500">RoamTally traveler · Mavi Solution</p>
            </div>
          </div>

          <dl className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 px-4 py-2.5 text-sm">
                <dt className="text-slate-500 shrink-0">{label}</dt>
                <dd className="text-right text-slate-800 min-w-0">{value}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
              <dt className="text-slate-500">Referral code</dt>
              <dd>
                <button type="button" onClick={copyReferral} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2 py-0.5 font-mono-num text-xs font-bold tracking-wider text-slate-900 hover:bg-slate-50 cursor-pointer">
                  {profile.referralCode}
                  {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3 text-slate-400" />}
                </button>
              </dd>
            </div>
          </dl>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 cursor-pointer"
            >
              <Pencil className="h-4 w-4" /> Edit Profile
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                logout();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
