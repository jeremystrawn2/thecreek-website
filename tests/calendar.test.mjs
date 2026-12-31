// Run with: node --test tests/*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, toText, labelFor } from '../lib/calendar-feed.js';
import { loadCalendar } from '../functions/api/calendar.js';

const cal = (...events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Google Inc//Google Calendar 70.9054//EN', 'X-WR-TIMEZONE:America/Denver',
  ...events.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n');
const parse = (...events) => parseFeed(cal(...events), '2026-12-01', '2027-12-31');
const days = (list) => list.map((e) => e.firstDay);

test('all-day events end the day before the feed says', () => {
  const [one, week] = parse(
    ['UID:a', 'DTSTART;VALUE=DATE:20270101', 'DTEND;VALUE=DATE:20270102', "SUMMARY:New Year's Day: 9:30 AM class only"],
    ['UID:b', 'DTSTART;VALUE=DATE:20270118', 'DTEND;VALUE=DATE:20270124', 'SUMMARY:Bring a Friend Week']);
  assert.deepEqual([one.firstDay, one.lastDay, one.allDay, one.type], ['2027-01-01', '2027-01-01', true, 'schedule']);
  assert.deepEqual([week.firstDay, week.lastDay, week.type], ['2027-01-18', '2027-01-23', 'event']);
});

test('timed events: UTC, zoned, ending at midnight', () => {
  const list = parse(
    ['UID:a', 'DTSTART:20270123T163000Z', 'DTEND:20270123T173000Z', 'SUMMARY:Partner workout'],
    ['UID:b', 'DTSTART;TZID=America/New_York:20270201T213000', 'DTEND;TZID=America/New_York:20270202T020000', 'SUMMARY:Late']);
  assert.equal(list[0].startsAt, '2027-01-23T16:30:00.000Z');
  assert.deepEqual([list[1].startsAt, list[1].firstDay, list[1].lastDay], ['2027-02-02T02:30:00.000Z', '2027-02-01', '2027-02-01']);
});

test('weekly event stays at 9:30 Mountain across both clock changes', () => {
  const list = parse(['UID:a', 'DTSTART;TZID=America/Denver:20270306T093000', 'DTEND;TZID=America/Denver:20270306T103000', 'RRULE:FREQ=WEEKLY;COUNT=37', 'SUMMARY:Sat']);
  const at = Object.fromEntries(list.map((e) => [e.firstDay, e.startsAt.slice(11, 16)]));
  assert.deepEqual([at['2027-03-06'], at['2027-03-13'], at['2027-03-20'], at['2027-11-06'], at['2027-11-13']], ['16:30', '16:30', '15:30', '15:30', '16:30']);
});

test('repeating event with one date moved, one cancelled, one removed', () => {
  const list = parse(
    ['UID:r', 'DTSTART;TZID=America/Denver:20270302T180000', 'DTEND;TZID=America/Denver:20270302T190000', 'RRULE:FREQ=WEEKLY;UNTIL=20270407T055959Z;BYDAY=TU', 'EXDATE;TZID=America/Denver:20270309T180000', 'SUMMARY:Clinic night'],
    ['UID:r', 'RECURRENCE-ID;TZID=America/Denver:20270316T180000', 'DTSTART;TZID=America/Denver:20270317T190000', 'DTEND;TZID=America/Denver:20270317T200000', 'SUMMARY:Clinic night (moved)'],
    ['UID:r', 'RECURRENCE-ID:20270324T000000Z', 'DTSTART:20270324T000000Z', 'DTEND:20270324T010000Z', 'STATUS:CANCELLED', 'SUMMARY:Clinic night']);
  assert.deepEqual(days(list), ['2027-03-02', '2027-03-17', '2027-03-30', '2027-04-06']);
  assert.equal(list[1].title, 'Clinic night (moved)');
});

test('repeating all-day event with one date moved', () => {
  const list = parse(
    ['UID:r', 'DTSTART;VALUE=DATE:20270105', 'DTEND;VALUE=DATE:20270106', 'RRULE:FREQ=MONTHLY;UNTIL=20270405', 'SUMMARY:Testing day'],
    ['UID:r', 'RECURRENCE-ID;VALUE=DATE:20270205', 'DTSTART;VALUE=DATE:20270208', 'DTEND;VALUE=DATE:20270209', 'SUMMARY:Testing day']);
  assert.deepEqual(days(list), ['2027-01-05', '2027-02-08', '2027-03-05', '2027-04-05']);
});

test('an endless daily event stops at the window', () => {
  const list = parse(['UID:d', 'DTSTART;VALUE=DATE:20200101', 'DTEND;VALUE=DATE:20200102', 'RRULE:FREQ=DAILY', 'SUMMARY:Daily']);
  assert.deepEqual([list.length, list.at(-1).firstDay], [396, '2027-12-31']);
});

test('labels: set by hand, or worked out from the title', () => {
  const type = (t, d = '') => labelFor(t, d).type;
  assert.equal(type('Workshop: Olympic lifting'), 'workshop');
  assert.equal(labelFor('Workshop: Olympic lifting', '').title, 'Olympic lifting');
  assert.equal(type('Gymnastics clinic'), 'workshop');
  assert.equal(type('No evening classes'), 'schedule');
  for (const t of ['January Challenge: baseline test', 'January Challenge: retest', 'CrossFit Open prep starts', 'Training: Engine block']) assert.equal(type(t), 'training', t);
  for (const t of ['The CrossFit Open begins', 'Friday Night Lights: Open workout 27.1', 'Memorial Day Murph']) assert.equal(type(t), 'event', t);
  assert.equal(type('Row test', 'Type: Training'), 'training');
  assert.equal(type('Closed for Thanksgiving'), 'schedule');
  assert.equal(type('Holiday party'), 'event');
  assert.equal(type('Friday Night Lights', 'Bring food\nType: Schedule change'), 'schedule');
});

test('descriptions become text and links; unsafe links are dropped', () => {
  assert.equal(toText('Hi<br>Fun &amp; games <script>x</script>'), 'Hi\nFun & games x');
  const [e] = parse(['UID:l', 'DTSTART;VALUE=DATE:20270210', 'SUMMARY:Workshop: Rowing', 'DESCRIPTION:Learn to row\\, better.<br>Sign up and pay: <a href="https://www.google.com/url?q=https://ralstoncreekcf.pushpress.com/landing/x&amp\\;sa=D">https://ralstoncreekcf.pushpress.com/landing/x</a><br><a href="javascript:alert(1)">Bad</a>']);
  assert.deepEqual(e.links, [{ url: 'https://ralstoncreekcf.pushpress.com/landing/x', label: 'Sign up and pay' }]);
  assert.equal(e.details, 'Learn to row, better.\nBad');
  const [s] = parse(['UID:s', 'DTSTART;VALUE=DATE:20270210', 'SUMMARY:X', 'DESCRIPTION:Bring a mat. See https://example.com/a\\nhttps://ralstoncreekcf.pushpress.com/b']);
  assert.deepEqual([s.details, s.links[0].label, s.links.length], ['Bring a mat. See https://example.com/a', 'Sign up in PushPress', 1]);
});

test('one broken event does not hide the others', () => {
  assert.equal(parse(['UID:x', 'SUMMARY:No date'], ['UID:y', 'DTSTART;VALUE=DATE:20270210', 'SUMMARY:Fine']).length, 1);
});

// The endpoint, with a stand-in cache that honours max-age.
function setup() {
  let now = Date.parse('2027-01-02T03:00:00Z'), feed, calls = 0;
  const store = new Map();
  const cache = {
    async match(req) { const h = store.get(req.url); return h && h.until > now ? new Response(h.body) : undefined; },
    async put(req, res) { store.set(req.url, { until: now + 1000 * res.headers.get('Cache-Control').match(/max-age=(\d+)/)[1], body: await res.text() }); },
  };
  return {
    feed(f) { feed = f; }, wait(s) { now += s * 1000; }, calls: () => calls,
    async get() { const r = await loadCalendar({ cache, now, origin: 'https://t.test', fetchFeed: async () => { calls++; return feed(); } }); return { status: r.status, ...(await r.json()) }; },
  };
}
const good = () => new Response(cal(['UID:a', 'DTSTART;VALUE=DATE:20270118', 'SUMMARY:Week']));

test('answers are cached for 5 minutes', async () => {
  const s = setup(); s.feed(good);
  const first = await s.get();
  assert.deepEqual([first.from, first.to, first.events.length], ['2026-12-01', '2028-01-31', 1]); // still Jan 1 in Arvada
  s.wait(299); await s.get(); assert.equal(s.calls(), 1);
  s.wait(2); await s.get(); assert.equal(s.calls(), 2);
});

for (const [name, bad] of Object.entries({
  'an error': () => new Response('no', { status: 500 }),
  'a timeout': () => { throw new Error('timeout'); },
  'a web page': () => new Response('<html>Sign in</html>'),
  'half a feed': () => new Response('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\n'),
})) {
  test(`feed gives ${name}: last good answer, or 503 without one`, async () => {
    const s = setup(); s.feed(bad);
    assert.equal((await s.get()).status, 503);
    s.feed(good); await s.get(); s.wait(301); s.feed(bad);
    const r = await s.get();
    assert.deepEqual([r.status, r.stale, r.events.length], [200, true, 1]);
    s.wait(61); s.feed(good);
    assert.equal((await s.get()).stale, false);
  });
}

test('an empty calendar is a good answer', async () => {
  const s = setup(); s.feed(() => new Response('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n'));
  assert.deepEqual((await s.get()).events, []);
});
