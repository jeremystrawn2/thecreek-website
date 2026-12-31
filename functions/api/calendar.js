// GET /api/calendar: the member calendar as JSON, for public/calendar/.
// Reads the public Google Calendar feed, keeps the answer for 5 minutes, and
// falls back to the last good answer when Google can't be reached.
import { parseFeed, mountainDay } from '../../lib/calendar-feed.js';

const FEED = 'https://calendar.google.com/calendar/ical/c_6f62e87e245f5b7b6248366484d6bd222cf293d4771d27b4441a179500d2511a%40group.calendar.google.com/public/basic.ics';
const FRESH_SECONDS = 300;
const RETRY_SECONDS = 60;
const LAST_GOOD_SECONDS = 30 * 86400;

const reply = (body, status, maxAge) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
    'X-Content-Type-Options': 'nosniff',
  },
});

// First day of last month to the last day of the month a year ahead.
function windowFor(now) {
  const [y, m] = mountainDay(now).split('-').map(Number);
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  return { from: day(Date.UTC(y, m - 2, 1)), to: day(Date.UTC(y, m + 12, 0)) };
}

export async function loadCalendar({ fetchFeed, cache, origin, now = Date.now() }) {
  const freshKey = new Request(`${origin}/api/calendar?copy=fresh`);
  const goodKey = new Request(`${origin}/api/calendar?copy=last-good`);
  // A cache problem must never take the page down.
  const read = async (key) => { try { const hit = await cache.match(key); return hit ? await hit.json() : null; } catch { return null; } };
  const save = async (key, body, seconds) => { try { await cache.put(key, reply(body, 200, seconds)); } catch (err) { console.warn('Cache write failed:', err.message); } };

  const fresh = await read(freshKey);
  if (fresh) return reply(fresh, 200, fresh.stale ? 0 : 60);

  try {
    const res = await fetchFeed(FEED);
    if (!res.ok) throw new Error(`Feed answered ${res.status}`);
    const range = windowFor(now);
    const body = { updatedAt: new Date(now).toISOString(), stale: false, ...range, events: parseFeed(await res.text(), range.from, range.to) };
    await Promise.all([save(freshKey, body, FRESH_SECONDS), save(goodKey, body, LAST_GOOD_SECONDS)]);
    return reply(body, 200, 60);
  } catch (err) {
    console.error('Calendar feed failed:', err.message);
    const good = await read(goodKey);
    if (!good) return reply({ error: 'unavailable' }, 503, 0);
    const body = { ...good, stale: true };
    await save(freshKey, body, RETRY_SECONDS); // wait a minute before asking Google again
    return reply(body, 200, 0);
  }
}

export const onRequestGet = ({ request }) => loadCalendar({
  fetchFeed: (url) => fetch(url, { signal: AbortSignal.timeout(8000) }),
  cache: caches.default,
  origin: new URL(request.url).origin,
});
