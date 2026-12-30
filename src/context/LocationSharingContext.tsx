import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useMavi } from './MaviContext';
import { shareMyLocation, stopSharingMyLocation } from '../lib/maviService';

/**
 * Live location sharing for the active trip.
 * - Opt-in only: nothing is sent until the user presses "Share my location".
 * - While on, the position is sent at most every 15 s (or sooner after moving ~30 m).
 * - "Stop sharing" stops the GPS watch AND deletes the user's row, so teammates no longer see them.
 * - The choice is remembered per trip on this device until the user switches it off.
 */

type SharingStatus = 'off' | 'starting' | 'on' | 'error';

interface LocationSharingValue {
  status: SharingStatus;
  sharingTripId: string | null;
  error: string | null;
  lastSentAt: string | null;
  myPosition: { lat: number; lng: number; accuracyM?: number } | null;
  startSharing: () => void;
  stopSharing: () => Promise<void>;
}

const LocationSharingContext = createContext<LocationSharingValue | null>(null);

const storageKey = (tripId: string) => `rt-share-location:${tripId}`;
function readPref(tripId: string): boolean {
  try {
    return localStorage.getItem(storageKey(tripId)) === 'on';
  } catch {
    return false;
  }
}
function writePref(tripId: string, on: boolean) {
  try {
    if (on) localStorage.setItem(storageKey(tripId), 'on');
    else localStorage.removeItem(storageKey(tripId));
  } catch {
    // storage unavailable: sharing still works for this visit
  }
}

function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const MIN_INTERVAL_MS = 15000;
const MIN_MOVE_M = 30;

export const LocationSharingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, activeTrip } = useMavi();
  const [status, setStatus] = useState<SharingStatus>('off');
  const [sharingTripId, setSharingTripId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSentAt, setLastSentAt] = useState<string | null>(null);
  const [myPosition, setMyPosition] = useState<LocationSharingValue['myPosition']>(null);

  const watchIdRef = useRef<number | null>(null);
  const lastSentRef = useRef<{ at: number; lat: number; lng: number } | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const clearWatch = () => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
    lastSentRef.current = null;
  };

  const beginWatch = useCallback((tripId: string) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('error');
      setError('This browser cannot share location.');
      return;
    }
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setStatus('error');
      setError('Location only works on https:// or localhost.');
      return;
    }
    clearWatch();
    setSharingTripId(tripId);
    setStatus('starting');
    setError(null);

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const point = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: pos.coords.accuracy };
        setMyPosition(point);
        const now = Date.now();
        const last = lastSentRef.current;
        if (last && now - last.at < MIN_INTERVAL_MS && distanceM(last, point) < MIN_MOVE_M) return;
        const user = profileRef.current;
        if (!user) return;
        lastSentRef.current = { at: now, lat: point.lat, lng: point.lng };
        try {
          await shareMyLocation({ tripId, user, ...point });
          setStatus('on');
          setError(null);
          setLastSentAt(new Date().toISOString());
        } catch (err) {
          lastSentRef.current = null;
          setStatus('error');
          setError(err instanceof Error ? err.message : 'Could not send your location.');
        }
      },
      (geoErr) => {
        setStatus('error');
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError('Location permission was blocked. Allow it from the lock icon in the address bar, then try again.');
          clearWatch();
          writePref(tripId, false);
        } else {
          setError('Could not get your position yet. Move to an open area or check GPS.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 }
    );
  }, []);

  const startSharing = useCallback(() => {
    if (!activeTrip) return;
    writePref(activeTrip.tripId, true);
    beginWatch(activeTrip.tripId);
  }, [activeTrip, beginWatch]);

  const stopSharing = useCallback(async () => {
    const tripId = sharingTripId;
    clearWatch();
    setStatus('off');
    setError(null);
    setMyPosition(null);
    setLastSentAt(null);
    setSharingTripId(null);
    if (tripId) {
      writePref(tripId, false);
      if (profileRef.current) {
        try {
          await stopSharingMyLocation(tripId, profileRef.current.uid);
        } catch (err) {
          setError(err instanceof Error ? `Stopped on this device, but could not remove your pin: ${err.message}` : null);
        }
      }
    }
  }, [sharingTripId]);

  // Switching trips stops the watch for the old trip; resume on the new trip only if the user had switched it on there.
  useEffect(() => {
    const tripId = activeTrip?.tripId ?? null;
    if (!profile || !tripId) {
      clearWatch();
      setStatus('off');
      setSharingTripId(null);
      return;
    }
    if (sharingTripId && sharingTripId !== tripId) {
      clearWatch();
      setStatus('off');
      setSharingTripId(null);
      setMyPosition(null);
    }
    if (readPref(tripId) && watchIdRef.current === null) beginWatch(tripId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrip?.tripId, profile?.uid]);

  useEffect(() => () => clearWatch(), []);

  return (
    <LocationSharingContext.Provider value={{ status, sharingTripId, error, lastSentAt, myPosition, startSharing, stopSharing }}>
      {children}
    </LocationSharingContext.Provider>
  );
};

export function useLocationSharing(): LocationSharingValue {
  const ctx = useContext(LocationSharingContext);
  if (!ctx) throw new Error('useLocationSharing must be used inside LocationSharingProvider');
  return ctx;
}
