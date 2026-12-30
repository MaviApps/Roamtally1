import React from 'react';
import { BadgeCheck, Mail, Phone, UserRound, X } from 'lucide-react';
import { MascotAvatar } from './MascotAvatar';
import { MASCOT_OPTIONS, paymentMethodLabel } from '../types/mavi';
import type { ExpenseItem, TripMember } from '../types/mavi';
import type { MemberBalanceSummary } from '../lib/splitwise';

interface MemberProfileModalProps {
  member: TripMember | null;
  summary: MemberBalanceSummary | null;
  members: TripMember[];
  expenses: ExpenseItem[];
  currency: string;
  isMe: boolean;
  onClose: () => void;
}

/** Profile details for one trip member, opened by clicking them in Individual Member Budgets. */
export const MemberProfileModal: React.FC<MemberProfileModalProps> = ({
  member,
  summary,
  members,
  expenses,
  currency,
  isMe,
  onClose,
}) => {
  if (!member) return null;

  const mascot = MASCOT_OPTIONS.find((m) => m.id === member.mascotId) || MASCOT_OPTIONS[0];
  const nameOf = (id: string) => members.find((m) => m.memberId === id)?.displayName || 'Traveler';
  const money = (n: number) => `${currency} ${n.toFixed(2)}`;

  const paidExpenses = expenses.filter((e) => e.splitMethod !== 'settlement' && e.paidByMemberId === member.memberId);
  const settlements = expenses.filter(
    (e) => e.splitMethod === 'settlement' && (e.paidByMemberId === member.memberId || e.shares.some((s) => s.memberId === member.memberId))
  );

  const net = summary?.netBalance ?? 0;
  const balanceText =
    Math.abs(net) < 0.005 ? 'All settled' : net > 0 ? `Gets back ${money(net)}` : `Owes ${money(Math.abs(net))}`;
  const balanceClass = Math.abs(net) < 0.005 ? 'text-slate-700' : net > 0 ? 'text-teal-700' : 'text-orange-700';

  const rows: Array<[string, React.ReactNode]> = [
    ['Role', member.role === 'organizer' ? 'Organizer' : 'Traveler'],
    [
      'Mobile',
      member.phone ? (
        <a href={`tel:${member.phone}`} className="inline-flex items-center gap-1.5 font-mono-num text-teal-700 hover:underline">
          <Phone className="h-3.5 w-3.5" />
          {member.phone}
        </a>
      ) : (
        <span className="text-slate-400">Not added</span>
      ),
    ],
    [
      'Email',
      member.email ? (
        <a href={`mailto:${member.email}`} className="inline-flex items-center gap-1.5 break-all text-teal-700 hover:underline">
          <Mail className="h-3.5 w-3.5 shrink-0" />
          {member.email}
        </a>
      ) : (
        <span className="text-slate-400">Not added</span>
      ),
    ],
    ['Mascot', mascot.name],
    ['Budget cap', money(member.budgetLimit)],
    ['Paid so far', money(summary?.paid ?? 0)],
    ['Fair share', money(summary?.shareTotal ?? 0)],
    ['Budget used', `${summary?.budgetUsedPct ?? 0}%`],
    ['Balance', <span className={`font-semibold ${balanceClass}`}>{balanceText}</span>],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="member-profile-title">
      <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative bg-gradient-to-br from-teal-600 to-teal-700 px-6 pt-6 pb-14 text-white rounded-t-2xl">
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 rounded-lg p-1.5 text-white/80 hover:bg-white/10 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
          <p className="text-xs font-semibold uppercase tracking-wide text-white/70">Traveler Profile</p>
        </div>

        <div className="relative -mt-10 px-6 pb-6">
          <div className="flex items-end gap-4">
            <span className="rounded-2xl bg-white p-1 shadow-md">
              <MascotAvatar mascotId={member.mascotId} size="lg" />
            </span>
            <div className="min-w-0 pb-1">
              <h2 id="member-profile-title" className="text-lg font-bold text-white truncate drop-shadow-sm">
                {member.displayName} {isMe && <span className="text-white/80">(You)</span>}
              </h2>
              <p className="mt-3 flex items-center gap-1 text-xs text-slate-500">
                {member.userId ? (
                  <>
                    <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" /> On RoamTally
                  </>
                ) : (
                  <>
                    <UserRound className="h-3.5 w-3.5" /> Added by name (not signed in)
                  </>
                )}
              </p>
            </div>
          </div>

          <dl className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 px-4 py-2.5 text-sm">
                <dt className="text-slate-500 shrink-0">{label}</dt>
                <dd className="text-right text-slate-800 min-w-0 font-mono-num">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Expenses paid ({paidExpenses.length})</p>
            {paidExpenses.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-500">No expenses paid yet.</p>
            ) : (
              <ul className="mt-1.5 space-y-1">
                {paidExpenses.slice(0, 6).map((e) => (
                  <li key={e.expenseId} className="flex justify-between gap-3 text-sm">
                    <span className="truncate text-slate-700">{e.title}</span>
                    <span className="font-mono-num text-slate-900 shrink-0">{money(e.amount)}</span>
                  </li>
                ))}
                {paidExpenses.length > 6 && <li className="text-xs text-slate-500">+ {paidExpenses.length - 6} more in the Splitwise Ledger</li>}
              </ul>
            )}
          </div>

          {settlements.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Settlements ({settlements.length})</p>
              <ul className="mt-1.5 space-y-1">
                {settlements.slice(0, 6).map((e) => {
                  const paidHere = e.paidByMemberId === member.memberId;
                  const other = paidHere ? nameOf(e.shares[0]?.memberId || '') : nameOf(e.paidByMemberId);
                  return (
                    <li key={e.expenseId} className="flex justify-between gap-3 text-sm">
                      <span className="truncate text-slate-700">
                        {paidHere ? `Paid ${other}` : `Received from ${other}`}
                        {e.paymentMethod && <span className="text-xs text-slate-500"> · {paymentMethodLabel(e.paymentMethod)}</span>}
                      </span>
                      <span className="font-mono-num text-slate-900 shrink-0">{money(e.amount)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
