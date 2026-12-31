// Turns the text of a Google Calendar feed (.ics) into a plain list of events.
// Used by functions/api/calendar.js. All days and times are Mountain time.
import ICAL from './ical.min.js';

export const ZONE = 'America/Denver';
const DAY = 86400000;
const MAX_REPEATS = 20000;

const formatters = new Map();
function formatterFor(zone) {
  if (!formatters.has(zone)) {
    formatters.set(zone, new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    }));
  }
  return formatters.get(zone);
}

// The clock reading in a zone at an instant, as if that reading were UTC.
function wallClock(ms, zone) {
  const p = {};
  for (const part of formatterFor(zone).formatToParts(ms)) p[part.type] = Number(part.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

// The instant at which a zone's clock shows `wall`.
function instantOf(wall, zone) {
  const guess = wall - (wallClock(wall, zone) - wall);
  return wall - (wallClock(guess, zone) - guess);
}

const wallOf = (t) => Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
const isUtc = (t) => Boolean(t.zone && t.zone.tzid === 'UTC');
export const dayString = (wall) => new Date(wall).toISOString().slice(0, 10);
export const mountainDay = (ms) => dayString(wallClock(ms, ZONE));

function validZone(name) {
  try { formatterFor(name); return name; } catch { return ZONE; }
}

// Reads a date property. For all-day dates `ms` is midnight UTC of that day.
function readTime(prop, value = prop.getFirstValue()) {
  const zone = isUtc(value) ? 'UTC' : validZone(prop.getParameter('tzid') || ZONE);
  const wall = wallOf(value);
  return { allDay: value.isDate, zone, value, ms: value.isDate ? wall : instantOf(wall, zone) };
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
  if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
  const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
});

function cleanUrl(raw) {
  try {
    let url = new URL(raw);
    if (/^(www\.)?google\.com$/.test(url.hostname) && url.pathname === '/url') {
      url = new URL(url.searchParams.get('q') || url.searchParams.get('url'));
    }
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch { return ''; }
}

// Google sends descriptions typed in its editor as HTML. Reduce them to text.
export function toText(html) {
  return decode(String(html || '')
    .replace(/<a\b[^>]*?href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, inner) => {
      const label = inner.replace(/<[^>]*>/g, '').trim();
      const url = cleanUrl(decode(href));
      if (!url) return label;
      return !label || /^(https?:\/\/|www\.)/i.test(label) ? url : `${label}: ${url}`;
    })
    .replace(/<br\s*\/?>|<\/(p|div|li|ul|ol|h\d)>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, ''))
    .replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// A line that is only "Label: link" becomes a button. Other links stay in the text.
function splitDetails(text) {
  const links = [];
  const lines = text.split('\n').filter((line) => {
    const m = line.match(/^(.*?)[\s:–-]*(https?:\/\/\S+?)[.,)]*$/i);
    const url = m && cleanUrl(m[2]);
    if (!url || m[1].length > 60 || /[.!?]/.test(m[1]) || /https?:\/\//i.test(m[1])) return true;
    const pushpress = /(^|\.)pushpress\.com$/.test(new URL(url).hostname);
    links.push({ url, label: m[1].trim() || (pushpress ? 'Sign up in PushPress' : 'Details and sign-up') });
    return false;
  });
  return { details: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), links };
}

const TYPE_NAMES = { event: 'event', workshop: 'workshop', training: 'training', 'schedule change': 'schedule', 'holiday hours': 'schedule' };
const TYPE_LINE = /^(?:type|label)\s*:\s*(event|workshop|training|schedule change)\s*$/im;
const TITLE_PREFIX = /^\[?(event|workshop|training|schedule change|holiday hours)\]?\s*:\s*|^\[(event|workshop|training|schedule change|holiday hours)\]\s*/i;
const SCHEDULE_WORDS = /\b(class(es)? only|no (\w+ )?class(es)?|closed|closing|closure|cancell?ed|holiday (hours|schedule)|schedule change|(class|time) change|modified (hours|schedule)|open gym only|opens? (late|early)|close early)\b/i;
const WORKSHOP_WORDS = /\b(workshop|seminar|clinic|masterclass)\b/i;
const TRAINING_WORDS = /\b(challenge|baseline|retest|open prep|programming|training (block|cycle|phase|plan))\b/i;

// A label set by hand wins. Otherwise it is worked out from the title.
export function labelFor(title, details) {
  const line = details.match(TYPE_LINE);
  const prefix = title.match(TITLE_PREFIX);
  const cleanTitle = (prefix && title.slice(prefix[0].length).trim()) || title;
  const chosen = line ? line[1] : prefix && (prefix[1] || prefix[2]);
  const type = chosen ? TYPE_NAMES[chosen.toLowerCase()]
    : SCHEDULE_WORDS.test(title) ? 'schedule'
    : WORKSHOP_WORDS.test(title) ? 'workshop'
    : TRAINING_WORDS.test(title) ? 'training' : 'event';
  return { type, title: cleanTitle, details: line ? details.replace(TYPE_LINE, '').trim() : details };
}

function readEvent(comp) {
  const start = readTime(comp.getFirstProperty('dtstart'));
  const endProp = comp.getFirstProperty('dtend');
  const duration = comp.getFirstPropertyValue('duration');
  let length = start.allDay ? DAY : 0;
  if (endProp) length = readTime(endProp).ms - start.ms;
  else if (duration) length = duration.toSeconds() * 1000;
  if (start.allDay) length = Math.max(length, DAY);
  const text = (name) => String(comp.getFirstPropertyValue(name) || '');
  const label = labelFor(text('summary').trim() || 'Event', toText(text('description')));
  const recurrence = comp.getFirstProperty('recurrence-id');
  return {
    uid: text('uid'), start, length: Math.max(length, 0),
    cancelled: text('status').toUpperCase() === 'CANCELLED',
    replaces: recurrence ? readTime(recurrence).ms : null,
    fields: { title: label.title, type: label.type, ...splitDetails(label.details), location: text('location').trim() },
  };
}

function occurrence(ev, ms) {
  const { allDay } = ev.start;
  const end = ms + ev.length;
  const lastMoment = Math.max(ms, end - 1); // an end time belongs to the day before it at midnight
  return {
    id: `${ev.uid}-${ms}`,
    ...ev.fields,
    allDay,
    firstDay: allDay ? dayString(ms) : mountainDay(ms),
    lastDay: allDay ? dayString(lastMoment) : mountainDay(lastMoment),
    startsAt: allDay ? null : new Date(ms).toISOString(),
    endsAt: allDay ? null : new Date(end).toISOString(),
  };
}

// Start instants of every repeat, up to the end of the window.
function* startsOf(comp, ev, untilMs) {
  yield ev.start.ms;
  for (const prop of comp.getAllProperties('rdate')) {
    for (const v of prop.getValues()) if (v.icaltype !== 'period') yield readTime(prop, v).ms;
  }
  for (const prop of comp.getAllProperties('rrule')) {
    const rule = prop.getFirstValue();
    const toMs = (t) => (ev.start.allDay ? wallOf(t) : instantOf(wallOf(t), ev.start.zone));
    // UNTIL is usually in UTC, so compare it here instead of against local clock times.
    let last = untilMs;
    if (rule.until) {
      const u = rule.until;
      const until = u.isDate ? (ev.start.allDay ? wallOf(u) : instantOf(wallOf(u) + DAY, ev.start.zone) - 1)
        : isUtc(u) ? wallOf(u) : toMs(u);
      last = Math.min(last, until);
      rule.until = null;
    }
    const dt = ev.start.value;
    const first = new ICAL.Time({ year: dt.year, month: dt.month, day: dt.day, hour: dt.hour, minute: dt.minute, second: dt.second, isDate: dt.isDate });
    const it = rule.iterator(first);
    for (let i = 0; i < MAX_REPEATS; i++) {
      const next = it.next();
      if (!next) break;
      const ms = toMs(next);
      if (ms > last) break;
      yield ms;
    }
  }
}

// Returns the events that touch the days from `from` to `to` ('YYYY-MM-DD').
// Throws if the text is not a complete calendar. One bad event is skipped.
export function parseFeed(text, from, to) {
  if (!/^\uFEFF?BEGIN:VCALENDAR/.test(text) || !/END:VCALENDAR\s*$/.test(text)) throw new Error('Not a complete calendar feed');
  const calendar = new ICAL.Component(ICAL.parse(text));
  const items = [];
  for (const comp of calendar.getAllSubcomponents('vevent')) {
    try { items.push({ comp, ev: readEvent(comp) }); } catch (err) { console.warn('Skipped a calendar event:', err.message); }
  }
  const key = (uid, ms) => `${uid}|${ms}`;
  const replaced = new Set(items.filter((i) => i.ev.replaces !== null).map((i) => key(i.ev.uid, i.ev.replaces)));
  const untilMs = Date.parse(`${to}T00:00:00Z`) + 2 * DAY;
  const found = new Map();
  const add = (ev, ms) => {
    const o = occurrence(ev, ms);
    if (o.lastDay >= from && o.firstDay <= to) found.set(o.id, o);
  };
  for (const { comp, ev } of items) {
    if (ev.cancelled) continue;
    if (ev.fields.title === 'Busy' && !ev.fields.details) continue; // a private event
    if (ev.replaces !== null) { add(ev, ev.start.ms); continue; }
    try {
      const skip = new Set();
      for (const prop of comp.getAllProperties('exdate')) for (const v of prop.getValues()) skip.add(readTime(prop, v).ms);
      for (const ms of startsOf(comp, ev, untilMs)) {
        if (!skip.has(ms) && !replaced.has(key(ev.uid, ms))) add(ev, ms);
      }
    } catch (err) { console.warn('Skipped a repeating event:', err.message); }
  }
  const order = (e) => `${e.firstDay}|${e.startsAt || ''}|${e.title}`;
  return [...found.values()].sort((a, b) => (order(a) < order(b) ? -1 : 1));
}
