import { useEffect, useState } from 'react';

export interface CitySuggestion {
  label: string; // "Chennai, Tamil Nadu, India"
  city: string;
  country: string;
}

/**
 * Live city search (Open-Meteo geocoding: free, no API key).
 * Starts after 2 letters and waits 250 ms after typing stops.
 */
export function useCitySuggestions(query: string): CitySuggestion[] {
  const [results, setResults] = useState<CitySuggestion[]>([]);

  useEffect(() => {
    const q = query.split(',')[0].trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json`,
        { signal: controller.signal }
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { results?: Array<{ name: string; admin1?: string; country?: string }> } | null) => {
          const seen = new Set<string>();
          const list: CitySuggestion[] = [];
          for (const r of data?.results ?? []) {
            const label = [r.name, r.admin1, r.country].filter(Boolean).join(', ');
            if (seen.has(label)) continue;
            seen.add(label);
            list.push({ label, city: r.name, country: r.country ?? '' });
          }
          setResults(list);
        })
        .catch(() => {
          // Offline or aborted: keep free typing.
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return results;
}
