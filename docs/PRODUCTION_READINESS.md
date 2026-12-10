# Production readiness (Phase 014)

## Performance baseline
Measured 2026-12-10 with `scripts/perf-a11y-browser-check.mjs`: live OES build, Chromium, 390×844, cold load with the service worker blocked, gzip as on Cloudflare, Lighthouse-style mobile throttling (150 ms round trip, 1.6 Mbps, 4× CPU slowdown), and a bounded fictional fixture (3 days, 75 sessions, 60 speakers, 250 directory listings, 20 announcements). Supabase responses are local, so real network latency to Supabase (US West) adds to these figures.

Bundle (live, OES brand): main JavaScript 771,959 bytes (219,408 gzip), administration chunk 183,899 (52,520 gzip, loaded only under `/admin`), CSS 36,808 (8,268 gzip), Inter Latin font 48 KB. The main chunk is React DOM, React Router and supabase-js (about 80% of source size); application code is about 20%.

| Page | First contentful paint | Largest contentful paint | App transfer | Supabase requests | DOM nodes |
|---|---|---|---|---|---|
| Home | 1.65 s | 2.0 s | 271 KB | 14 | 333 |
| Schedule (75 sessions) | 1.62 s | 2.1 s | 271 KB | 14 | 1,002 |
| Session detail | 1.63 s | 1.9 s | 271 KB | 14 | 222 |
| Speakers (60) | 1.69 s | 2.1 s | 271 KB | 14 | 577 |
| My Agenda (signed in) | 1.65 s | 2.2 s | 271 KB | 20 | 489 |
| Attendees (250, signed in) | 1.62 s | 2.3 s | 271 KB | 23 | 2,432 |
| Administrator sign-in | 2.13 s | 2.2 s | 324 KB | 0 | 38 |

After the first visit, the service worker serves the whole shell from cache, so repeat launches do not download JavaScript.

**Optimization tried and reverted:** loading the signed-in pages (Attendees, profile, My Presentations) as a separate chunk cut the main bundle by 38 KB (9.6 KB gzip) but measured public pages within noise (30 to 90 ms faster) and signed-in pages 200 to 500 ms slower on a cold load (an extra round trip). Not worth the change; kept the single shell. No other optimization was justified by the measurements: all pages paint in under 2.5 s on throttled mobile with the event-sized fixture, and 250 directory listings render without virtualization (2,432 DOM nodes).

**Recommendations for Phase 015:** measure again on the hosted production domain (real Supabase latency, Brotli); keep the 500 kB chunk warning as a signal, not a target.
