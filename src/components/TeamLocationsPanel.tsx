import React, { useEffect, useState } from 'react';
import { Check, Copy, LocateFixed, LocateOff, ShieldCheck, Users } from 'lucide-react';
import { useMavi } from '../context/MaviContext';
import { useLocationSharing } from '../context/LocationSharingContext';
import { subscribeMemberLocations } from '../lib/maviService';
import { MascotAvatar } from './MascotAvatar';
import { TeamLocationMap, timeAgo } from './TeamLocationMap';
import type { MemberLocation } from '../types/mavi';

interface TeamLocationsPanelProps {
  fallbackCenter?: { lat: number; lng: number } | null;
  offline: boolean;
}

/** "Team Live Locations": opt-in sharing switch, live map with profile pins, and who is / isn't sharing. */
export const TeamLocationsPanel: React.FC<TeamLocationsPanelProps> = ({ fallbackCenter, offline }) => {
  const { profile, activeTrip, members } = useMavi();
  const sharing = useLocationSharing();
  const [locations, setLocations] = useState<MemberLocation[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const tripId = activeTrip?.tripId;
  useEffect(() => {
    if (!tripId) return;
    setLocations([]);
    setLoadError(null);
    return subscribeMemberLocations(
      tripId,
      (locs) => {
        setLocations(locs);
        setLoadError(null);
      },
      (msg) => setLoadError(msg)
    );
  }, [tripId]);

  if (!activeTrip || !profile) return null;

  const isSharingHere = sharing.sharingTripId === activeTrip.tripId && (sharing.status === 'on' || sharing.status === 'starting');

  // Show my own pin immediately from the device, even before the server round-trip finishes.
  const shown: MemberLocation[] = [...locations];
  if (isSharingHere && sharing.myPosition && !shown.some((l) => l.userId === profile.uid)) {
    shown.push({
      tripId: activeTrip.tripId,
      userId: profile.uid,
      displayName: profile.displayName,
      mascotId: profile.mascotId,
      lat: sharing.myPosition.lat,
      lng: sharing.myPosition.lng,
      accuracyM: sharing.myPosition.accuracyM,
      updatedAt: new Date().toISOString(),
    });
  }

  const sharingIds = new Set(shown.map((l) => l.userId));
  const appUsers = members.filter((m) => m.userId);
  const nameOnly = members.filter((m) => !m.userId);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeTrip.joinCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked: the code is visible on screen anyway
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Users className="h-5 w-5 text-teal-600" /> Team Live Locations
          </h2>
          <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Only members of this trip can see these pins. Nobody is shared until they switch it on.
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          {isSharingHere ? (
            <button
              type="button"
              onClick={() => sharing.stopSharing()}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <LocateOff className="h-4 w-4" /> Stop sharing my location
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={offline}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
            >
              <LocateFixed className="h-4 w-4" /> Share my location
            </button>
          )}
          <p className="text-[11px] text-slate-500">
            {isSharingHere
              ? sharing.status === 'starting'
                ? 'Finding your position…'
                : `Live · last sent ${sharing.lastSentAt ? timeAgo(sharing.lastSentAt) : 'just now'}`
              : offline
                ? 'Needs internet to share'
                : 'Off'}
          </p>
        </div>
      </div>

      {confirming && !isSharingHere && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 p-4 text-sm text-slate-700 space-y-3">
          <p>
            Your live location, name and mascot will be visible to the <strong>{appUsers.length || 1} member(s) of “{activeTrip.title}”</strong>.
            It updates about every 15 seconds while RoamTally is open, and keeps going until you press <strong>Stop sharing</strong>.
            Stopping removes your pin for everyone.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                sharing.startSharing();
              }}
              className="rounded-lg bg-teal-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-700 cursor-pointer"
            >
              Yes, share my location
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer">
              Not now
            </button>
          </div>
        </div>
      )}

      {(sharing.error || loadError) && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{sharing.error || loadError}</p>
      )}

      <TeamLocationMap locations={shown} myUid={profile.uid} fallbackCenter={fallbackCenter} />
      {offline && <p className="text-xs text-slate-500">You are offline: map tiles and teammates' pins will refresh when you reconnect.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Trip members on RoamTally</p>
          <ul className="mt-2 space-y-1.5">
            {appUsers.length === 0 && <li className="text-xs text-slate-500">Only you so far.</li>}
            {appUsers.map((m) => {
              const loc = shown.find((l) => l.userId === m.userId);
              const isMe = m.userId === profile.uid;
              return (
                <li key={m.memberId} className="flex items-center gap-2.5 rounded-lg border border-slate-100 px-2.5 py-1.5">
                  <MascotAvatar mascotId={m.mascotId} size="sm" />
                  <span className="flex-1 truncate text-sm text-slate-800">
                    {m.displayName} {isMe && <span className="text-teal-600">(You)</span>}
                  </span>
                  {sharingIds.has(m.userId!) ? (
                    <span className="text-[11px] font-semibold text-emerald-700">● {loc ? timeAgo(loc.updatedAt) : 'Live'}</span>
                  ) : (
                    <span className="text-[11px] text-slate-400">Not sharing</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 space-y-2">
          <p className="font-semibold text-slate-800">Invite your team</p>
          <p>Each teammate signs in to RoamTally, presses <strong>Join Trip</strong> at the top, and types this code:</p>
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono-num text-sm font-bold tracking-widest text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            {activeTrip.joinCode}
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-slate-400" />}
          </button>
          {nameOnly.length > 0 && (
            <p>
              Added by name only (can't share a location until they join with the code):{' '}
              <span className="text-slate-800">{nameOnly.map((m) => m.displayName).join(', ')}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
