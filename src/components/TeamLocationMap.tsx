import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Navigation, Plus, Crosshair, X } from 'lucide-react';
import { MascotAvatar } from './MascotAvatar';
import type { MemberLocation } from '../types/mavi';

/**
 * Small dependency-free map: OpenStreetMap tiles + team pins with profile popups.
 * Fits all shared locations on screen, supports drag to pan and +/- zoom.
 */

const TILE = 256;
const MIN_Z = 2;
const MAX_Z = 18;
/** Pins are drawn above their point; keep room for them at the top. */
const PIN_LIFT = 70;

function project(lat: number, lng: number, z: number) {
  const scale = TILE * 2 ** z;
  const sin = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

function unproject(x: number, y: number, z: number) {
  const scale = TILE * 2 ** z;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(Math.sinh(n));
  return { lat, lng };
}

function fitZoom(points: Array<{ lat: number; lng: number }>, w: number, h: number): number {
  if (points.length <= 1) return 15;
  for (let z = 17; z >= MIN_Z; z--) {
    const ps = points.map((p) => project(p.lat, p.lng, z));
    const xs = ps.map((p) => p.x);
    const ys = ps.map((p) => p.y);
    if (Math.max(...xs) - Math.min(...xs) < w - 140 && Math.max(...ys) - Math.min(...ys) < h - 150) return z;
  }
  return MIN_Z;
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

interface TeamLocationMapProps {
  locations: MemberLocation[];
  myUid?: string;
  fallbackCenter?: { lat: number; lng: number } | null;
  height?: number;
}

export const TeamLocationMap: React.FC<TeamLocationMapProps> = ({ locations, myUid, fallbackCenter, height = 380 }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [zoomDelta, setZoomDelta] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selected, setSelected] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 640));
    ro.observe(el);
    setWidth(el.clientWidth || 640);
    return () => ro.disconnect();
  }, []);

  // refresh "x min ago" labels
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 30000);
    return () => window.clearInterval(t);
  }, []);

  const pointsKey = locations.map((l) => l.userId).sort().join(',');
  // Re-fit when someone starts/stops sharing (not on every small move).
  useEffect(() => {
    setZoomDelta(0);
    setPan({ x: 0, y: 0 });
  }, [pointsKey]);

  const baseZoom = useMemo(() => {
    if (locations.length === 0) return fallbackCenter ? 12 : 3;
    return fitZoom(locations, width, height);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey, width, height, fallbackCenter?.lat, fallbackCenter?.lng]);

  const z = Math.max(MIN_Z, Math.min(MAX_Z, baseZoom + zoomDelta));

  const baseCenter = useMemo(() => {
    if (locations.length === 0) return fallbackCenter ?? { lat: 20, lng: 78 };
    const ps = locations.map((l) => project(l.lat, l.lng, z));
    const cx = (Math.min(...ps.map((p) => p.x)) + Math.max(...ps.map((p) => p.x))) / 2;
    const cy = (Math.min(...ps.map((p) => p.y)) + Math.max(...ps.map((p) => p.y))) / 2;
    return unproject(cx, cy - PIN_LIFT / 2, z);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey, z, fallbackCenter?.lat, fallbackCenter?.lng, locations.length === 0]);

  const c = project(baseCenter.lat, baseCenter.lng, z);
  const cx = c.x - pan.x;
  const cy = c.y - pan.y;
  const left = cx - width / 2;
  const top = cy - height / 2;

  const n = 2 ** z;
  const tiles: Array<{ key: string; src: string; x: number; y: number }> = [];
  for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
      if (ty < 0 || ty >= n) continue;
      const wx = ((tx % n) + n) % n;
      tiles.push({
        key: `${z}/${tx}/${ty}`,
        src: `https://tile.openstreetmap.org/${z}/${wx}/${ty}.png`,
        x: tx * TILE - left,
        y: ty * TILE - top,
      });
    }
  }

  const selectedLoc = locations.find((l) => l.userId === selected) ?? null;

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-map-ui]')) return;
    dragRef.current = { x: e.clientX, y: e.clientY, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    d.x = e.clientX;
    d.y = e.clientY;
    setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
  };
  const onPointerUp = () => {
    if (dragRef.current && !dragRef.current.moved) setSelected(null);
    dragRef.current = null;
  };

  const zoomBy = (d: number) => {
    // keep the current view centre while zooming
    const centre = unproject(cx, cy, z);
    const nz = Math.max(MIN_Z, Math.min(MAX_Z, z + d));
    const newBase = project(baseCenter.lat, baseCenter.lng, nz);
    const target = project(centre.lat, centre.lng, nz);
    setZoomDelta(nz - baseZoom);
    setPan({ x: newBase.x - target.x, y: newBase.y - target.y });
  };

  return (
    <div
      ref={boxRef}
      className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 select-none touch-none cursor-grab active:cursor-grabbing"
      style={{ height }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role="application"
      aria-label="Team location map"
    >
      {tiles.map((t) => (
        <img
          key={t.key}
          src={t.src}
          alt=""
          draggable={false}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
          }}
          className="absolute pointer-events-none"
          style={{ left: t.x, top: t.y, width: TILE, height: TILE }}
        />
      ))}

      {locations.map((loc) => {
        const p = project(loc.lat, loc.lng, z);
        const x = p.x - left;
        const y = p.y - top;
        const isMe = loc.userId === myUid;
        const stale = Date.now() - new Date(loc.updatedAt).getTime() > 10 * 60 * 1000;
        return (
          <button
            key={loc.userId}
            type="button"
            data-map-ui
            onClick={() => setSelected(loc.userId === selected ? null : loc.userId)}
            className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center cursor-pointer focus:outline-none"
            style={{ left: x, top: y, zIndex: isMe ? 20 : 10 }}
            aria-label={`${isMe ? 'You' : loc.displayName}, updated ${timeAgo(loc.updatedAt)}`}
          >
            <span
              className={`rounded-full bg-white p-0.5 shadow-md ring-2 ${
                isMe ? 'ring-teal-500' : 'ring-orange-400'
              } ${stale ? 'opacity-60 grayscale' : ''}`}
            >
              <MascotAvatar mascotId={loc.mascotId} size="sm" />
            </span>
            <span className="mt-0.5 max-w-[110px] truncate rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {isMe ? 'You' : loc.displayName}
            </span>
            <span className={`h-2 w-2 rounded-full ${isMe ? 'bg-teal-500' : 'bg-orange-500'} ring-2 ring-white`} />
          </button>
        );
      })}

      {selectedLoc && (() => {
        const p = project(selectedLoc.lat, selectedLoc.lng, z);
        const x = Math.max(130, Math.min(width - 130, p.x - left));
        const py = p.y - top;
        // Above the pin if there is room, otherwise below it.
        const y = py - PIN_LIFT - 130 >= 4 ? py - PIN_LIFT - 130 : Math.min(height - 130, py + 14);
        const isMe = selectedLoc.userId === myUid;
        return (
          <div
            data-map-ui
            className="absolute z-30 w-60 -translate-x-1/2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl cursor-default"
            style={{ left: x, top: y }}
          >
            <div className="flex items-start gap-2.5">
              <MascotAvatar mascotId={selectedLoc.mascotId} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {selectedLoc.displayName} {isMe && <span className="text-teal-600">(You)</span>}
                </p>
                <p className="text-[11px] text-slate-500">Updated {timeAgo(selectedLoc.updatedAt)}</p>
                {selectedLoc.accuracyM != null && (
                  <p className="text-[11px] text-slate-500">Accurate to about {Math.round(selectedLoc.accuracyM)} m</p>
                )}
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close" className="rounded p-0.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {!isMe && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedLoc.lat},${selectedLoc.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
              >
                <Navigation className="h-3.5 w-3.5" /> Directions to {selectedLoc.displayName.split(' ')[0]}
              </a>
            )}
          </div>
        );
      })()}

      <div data-map-ui className="absolute right-2 top-2 z-30 flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow">
        <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in" className="p-2 hover:bg-slate-50 cursor-pointer"><Plus className="h-4 w-4" /></button>
        <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out" className="border-t border-slate-200 p-2 hover:bg-slate-50 cursor-pointer"><Minus className="h-4 w-4" /></button>
        <button
          type="button"
          onClick={() => {
            setZoomDelta(0);
            setPan({ x: 0, y: 0 });
          }}
          aria-label="Show everyone"
          title="Show everyone"
          className="border-t border-slate-200 p-2 hover:bg-slate-50 cursor-pointer"
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>

      <div className="absolute bottom-0 right-0 z-20 bg-white/80 px-1.5 py-0.5 text-[10px] text-slate-600">
        ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" data-map-ui className="underline">
          OpenStreetMap
        </a>{' '}
        contributors
      </div>
    </div>
  );
};
