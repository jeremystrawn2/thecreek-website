/* Member calendar page. Reads /api/calendar and draws the list and the month.
   Event text is always inserted as text, never as HTML. Times are Mountain time. */
(function () {
  var ZONE = 'America/Denver', LIST_SIZE = 8;
  var LABELS = { event: 'Event', workshop: 'Workshop', training: 'Training', schedule: 'Schedule change' };
  var PLURALS = { event: 'events', workshop: 'workshops', training: 'training', schedule: 'schedule changes' };
  var $ = function (id) { return document.getElementById(id); };
  var data = null, showAll = false, month = null, picked = null, off = readOff();

  // Categories the visitor turned off. Remembered on this device only.
  function readOff() {
    try { return (JSON.parse(localStorage.getItem('calendar-off')) || []).filter(function (t) { return LABELS[t]; }); } catch (e) { return []; }
  }
  function setOff(list) {
    off = list;
    try { localStorage.setItem('calendar-off', JSON.stringify(off)); } catch (e) { /* private browsing: works until the page closes */ }
    showAll = false;
    drawFilters(); drawList(); drawMonth();
  }
  function shown(e) { return off.indexOf(e.type) < 0; }
  function drawFilters() {
    document.querySelectorAll('.cal-filter').forEach(function (b) { b.setAttribute('aria-pressed', String(off.indexOf(b.dataset.type) < 0)); });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fmt(options, zone) {
    var f = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: zone || 'UTC' }, options));
    return function (d) { return f.format(typeof d === 'string' && d.length === 10 ? new Date(d + 'T12:00:00Z') : new Date(d)); };
  }
  var clock = fmt({ hour: 'numeric', minute: '2-digit' }, ZONE);
  var stamp = fmt({ month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, ZONE);
  var shortMonth = fmt({ month: 'short' }), weekday = fmt({ weekday: 'short' });
  var fullDay = fmt({ weekday: 'long', month: 'long', day: 'numeric' });
  var dayMonth = fmt({ weekday: 'short', month: 'short', day: 'numeric' });
  var monthName = fmt({ month: 'long', year: 'numeric' });
  function today() {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }
  function addMonths(m, n) { var p = m.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1 + n, 1)).toISOString().slice(0, 7); }

  function when(e) {
    var multi = e.firstDay !== e.lastDay;
    if (e.allDay) return multi ? dayMonth(e.firstDay) + ' to ' + dayMonth(e.lastDay) : fullDay(e.firstDay);
    var same = e.startsAt === e.endsAt;
    if (multi) return dayMonth(e.firstDay) + ', ' + clock(e.startsAt) + ' to ' + dayMonth(e.lastDay) + ', ' + clock(e.endsAt);
    return clock(e.startsAt) + (same ? '' : ' to ' + clock(e.endsAt));
  }
  function isOver(e) { return e.allDay ? e.lastDay < today() : new Date(e.endsAt) < new Date(); }
  function isOn(e) { return !isOver(e) && (e.allDay ? e.firstDay <= today() : new Date(e.startsAt) <= new Date()); }

  function safeUrl(u) { return /^https?:\/\//i.test(u) ? u : null; }
  function detailText(text) {
    var p = el('p');
    text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/i).forEach(function (part, i) {
      var href = i % 2 ? safeUrl(part) || 'mailto:' + part : null;
      if (href) { var a = el('a', '', part); a.href = href; p.appendChild(a); }
      else p.appendChild(document.createTextNode(part));
    });
    return p;
  }
  function card(e, tag) {
    var li = el(tag || 'li', 'cal-event'), date = el('div', 'cal-date'), body = el('div', 'cal-body');
    var multi = e.firstDay !== e.lastDay, sameMonth = e.firstDay.slice(0, 7) === e.lastDay.slice(0, 7);
    var num = function (d) { return String(Number(d.slice(8))); };
    date.setAttribute('aria-hidden', 'true');
    date.appendChild(el('span', 'mo', shortMonth(e.firstDay)));
    date.appendChild(el('b', '', num(e.firstDay) + (multi && sameMonth ? '–' + num(e.lastDay) : '')));
    if (!multi) date.appendChild(el('span', 'wk', weekday(e.firstDay)));
    else if (!sameMonth) date.appendChild(el('span', '', 'to ' + shortMonth(e.lastDay) + ' ' + num(e.lastDay)));
    var tags = el('div', 'cal-tags');
    tags.appendChild(el('span', 'cal-label ' + e.type, LABELS[e.type]));
    if (isOn(e)) tags.appendChild(el('span', 'cal-label now', e.allDay && !multi ? 'Today' : 'Happening now'));
    body.appendChild(tags);
    body.appendChild(el('h3', '', e.title));
    var w = el('p', 'cal-when');
    if (!multi && !e.allDay) w.appendChild(el('span', 'sr', fullDay(e.firstDay) + ', '));
    w.appendChild(document.createTextNode(when(e)));
    body.appendChild(w);
    if (e.location && !/6945 Indiana/i.test(e.location)) body.appendChild(el('p', '', 'Where: ' + e.location));
    if (e.details) body.appendChild(detailText(e.details));
    if (e.links.length) {
      var row = el('div', 'btn-row');
      e.links.forEach(function (l) {
        if (!safeUrl(l.url)) return;
        var a = el('a', 'btn btn-primary', l.label);
        a.href = l.url;
        a.appendChild(el('span', 'sr', ', ' + e.title));
        row.appendChild(a);
      });
      body.appendChild(row);
    }
    li.appendChild(date); li.appendChild(body);
    return li;
  }

  function message(title, text, label, action) {
    var box = el('div', 'cal-status');
    box.appendChild(el('h3', '', title));
    box.appendChild(el('p', '', text));
    if (label) {
      var b = el('button', 'btn btn-outline', label);
      b.type = 'button'; b.addEventListener('click', action);
      box.appendChild(b);
    }
    $('cal-coming').replaceChildren(box);
  }

  function drawList() {
    var all = data.events.filter(function (e) { return !isOver(e); }), coming = all.filter(shown);
    if (all.length && !coming.length) {
      var on = Object.keys(PLURALS).filter(function (t) { return off.indexOf(t) < 0; }).map(function (t) { return PLURALS[t]; });
      message(on.length ? 'No ' + on.join(' or ') + ' coming up' : 'Everything is turned off',
        on.length ? 'Other things are on the calendar. Turn a category back on to see them.' : 'Turn on at least one category to see what\'s coming up.',
        'Show everything', function () { setOff([]); document.querySelector('.cal-filter').focus(); });
    }
    else if (!coming.length) { message('Nothing coming up', 'There are no events or schedule changes on the calendar right now. Book your classes in the PushPress app.'); }
    else {
      var ul = el('ul', 'cal-list');
      coming.slice(0, showAll ? coming.length : LIST_SIZE).forEach(function (e) { ul.appendChild(card(e)); });
      $('cal-coming').replaceChildren(ul);
      if (!showAll && coming.length > LIST_SIZE) {
        var more = el('button', 'btn btn-outline cal-more', 'Show all ' + coming.length);
        more.type = 'button';
        more.addEventListener('click', function () {
          showAll = true; drawList();
          var next = document.querySelectorAll('#cal-coming .cal-event')[LIST_SIZE];
          next.tabIndex = -1; next.focus();
        });
        $('cal-coming').appendChild(more);
      }
    }
    if (data.stale) {
      $('cal-coming').prepend(el('p', 'cal-note', 'We can\'t reach the calendar right now. This is how it looked on ' + stamp(data.updatedAt) + ', so a recent change may be missing.'));
    }
  }

  function onDay(day) { return data.events.filter(function (e) { return shown(e) && e.firstDay <= day && e.lastDay >= day; }); }

  function drawMonth() {
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5)), count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), now = today(), body = $('cal-days'), row;
    $('cal-month').textContent = monthName(month + '-01');
    $('cal-prev').disabled = month <= data.from.slice(0, 7);
    $('cal-next').disabled = month >= data.to.slice(0, 7);
    body.replaceChildren();
    for (var i = 0; i < Math.ceil((lead + count) / 7) * 7; i++) {
      if (i % 7 === 0) { row = el('tr'); body.appendChild(row); }
      var n = i - lead + 1, td = el('td');
      row.appendChild(td);
      if (n < 1 || n > count) { td.className = 'out'; continue; }
      (function (day) {
        var list = onDay(day), cell = el(list.length ? 'button' : 'div', 'cal-day');
        if (day === now) { td.className = 'today'; td.setAttribute('aria-current', 'date'); }
        cell.appendChild(el('span', 'cal-num', String(n)));
        if (list.length) {
          cell.type = 'button';
          cell.dataset.day = day;
          cell.setAttribute('aria-pressed', String(day === picked));
          cell.setAttribute('aria-label', fullDay(day) + ': ' + list.map(function (e) { return LABELS[e.type] + ', ' + e.title; }).join('; '));
          var chips = el('span', 'cal-chips');
          list.slice(0, list.length > 3 ? 2 : 3).forEach(function (e) { chips.appendChild(el('span', 'cal-chip ' + e.type, e.title)); });
          cell.appendChild(chips);
          if (list.length > 3) cell.appendChild(el('span', 'cal-extra', '+' + (list.length - 2) + ' more'));
          cell.addEventListener('click', function () {
            picked = picked === day ? null : day;
            drawMonth();
            body.querySelector('[data-day="' + day + '"]').focus();
          });
        }
        td.appendChild(cell);
      })(month + '-' + String(n).padStart(2, '0'));
    }
    if (picked && !onDay(picked).length) picked = null;
    var box = $('cal-picked');
    box.replaceChildren();
    if (picked) {
      box.appendChild(el('h3', '', fullDay(picked)));
      var ul = el('ul', 'cal-list');
      onDay(picked).forEach(function (e) { ul.appendChild(card(e)); });
      box.appendChild(ul);
    }
  }
  function move(n) { month = addMonths(month, n); picked = null; drawMonth(); }

  function load() {
    $('cal-coming').replaceChildren(el('p', 'muted', 'Loading the calendar…'));
    $('cal-month-section').hidden = $('cal-filters').hidden = true;
    fetch('/api/calendar').then(function (r) {
      if (!r.ok) throw new Error('calendar ' + r.status);
      return r.json();
    }).then(function (json) {
      if (!Array.isArray(json.events)) throw new Error('calendar format');
      data = json;
      // Open on this month, or on the month of the next event if this month has nothing left.
      var next = data.events.filter(function (e) { return !isOver(e); })[0];
      month = today().slice(0, 7);
      if (next && next.firstDay.slice(0, 7) > month) month = next.firstDay.slice(0, 7);
      if (month < data.from.slice(0, 7) || month > data.to.slice(0, 7)) month = data.from.slice(0, 7);
      picked = null;
      drawFilters(); drawList(); drawMonth();
      $('cal-month-section').hidden = $('cal-filters').hidden = false;
    }).catch(function (err) {
      console.error(err);
      message('We can\'t load the calendar right now', 'Try again in a few minutes. Class times are in the PushPress app, or call us at 720-669-6607.', 'Try again', load);
    });
  }

  $('cal-prev').addEventListener('click', function () { move(-1); });
  $('cal-next').addEventListener('click', function () { move(1); });
  document.querySelectorAll('.cal-filter').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.dataset.type;
      setOff(off.indexOf(t) < 0 ? off.concat(t) : off.filter(function (x) { return x !== t; }));
    });
  });
  load();
})();
