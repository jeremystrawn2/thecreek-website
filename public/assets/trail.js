// Draws the trail lines as you scroll. Styles are in trail.css.
(function () {
  if (!window.CSS || !CSS.supports('clip-path', 'inset(0 0 0 0)')) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wide = matchMedia('(min-width: 1000px)');
  var NS = 'http://www.w3.org/2000/svg';

  // Position from layout, so fade-in transforms do not shift it.
  function top(el) { var y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; }

  var trails = [].map.call(document.querySelectorAll('[data-trail]'), function (el) {
    return { el: el, items: [].slice.call(el.children), kind: el.getAttribute('data-trail'), p: 0, line: null };
  });

  // The HYROX course turns back on itself, so it gets a drawn path instead of a straight line.
  function course(t) {
    var el = t.el;
    if (!wide.matches) return;
    var w = el.clientWidth, y2 = t.items[4].offsetTop, key = w + 'x' + y2;
    if (t.key === key) return;
    t.key = key;
    var r = 60, x0 = 20, d = 'M' + x0 + ' 1.5 H' + (w - r) + ' A' + r + ' ' + r + ' 0 0 1 ' + w + ' ' + (r + 1.5) + ' V' + (y2 + 1.5 - r) + ' A' + r + ' ' + r + ' 0 0 1 ' + (w - r) + ' ' + (y2 + 1.5) + ' H' + x0;
    if (!t.line) {
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'course-line');
      svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = '<defs><mask id="course-mask" maskUnits="userSpaceOnUse" x="-10" y="-10" width="3000" height="3000"><path fill="none" stroke="#fff" stroke-width="14"/></mask></defs><path fill="none" stroke="#9DB0FF" stroke-width="3" stroke-dasharray="9 7" opacity=".3"/><path fill="none" stroke="#9DB0FF" stroke-width="3" stroke-dasharray="9 7" mask="url(#course-mask)"/>';
      el.parentNode.insertBefore(svg, el);
      t.line = svg;
      t.mask = svg.querySelector('mask path');
      el.classList.add('has-line');
    }
    [].forEach.call(t.line.querySelectorAll('path'), function (p) { p.setAttribute('d', d); });
    t.len = t.mask.getTotalLength();
    t.at = t.items.map(function (li, i) { return i < 4 ? li.offsetLeft : t.len - li.offsetLeft; });
    t.mask.style.strokeDasharray = t.len;
  }

  function light(t, drawn, at) { t.items.forEach(function (li, i) { if (at[i] <= drawn + 1) li.classList.add('lit'); }); }

  function draw() {
    queued = false;
    var vh = innerHeight, y = pageYOffset;
    trails.forEach(function (t) {
      var el = t.el, isCourse = t.kind === 'course';
      if (isCourse) course(t);
      if (still) return;
      var a = top(el) - y;
      if (wide.matches) {
        var run = isCourse ? vh * .3 + t.items[4].offsetTop : vh * .4;
        t.p = Math.max(t.p, Math.min(1, (vh * .85 - a) / run));
        if (isCourse) {
          var c = t.len * Math.max(0, t.p);
          t.mask.style.strokeDashoffset = t.len - c;
          if (t.p > 0) light(t, c, t.at);
        } else {
          var last = t.items[t.items.length - 1];
          var w = (t.kind === 'flag' ? last.offsetLeft : el.clientWidth) * Math.max(0, t.p);
          el.style.setProperty('--drawn', w + 'px');
          if (t.p > 0) light(t, w, t.items.map(function (li) { return li.offsetLeft; }));
        }
        if (t.p === 1) el.classList.add('done');
      } else {
        var end = t.kind === 'peak' ? el.offsetHeight : t.items[t.items.length - 1].offsetTop;
        t.down = Math.max(t.down || 0, Math.min(end, vh * .62 - a));
        if (t.p === 1) t.down = end;
        el.style.setProperty('--drawn', t.down + 'px');
        if (a < vh * .8) t.items[0].classList.add('lit');
        light(t, t.down, t.items.map(function (li) { return li.offsetTop || 1; }));
        if (t.down >= end) { t.p = 1; el.classList.add('done'); }
      }
    });
  }
  var queued = false;
  function queue() { if (!queued) { queued = true; requestAnimationFrame(draw); } }
  if (trails.length) {
    if (!still) trails.forEach(function (t) { t.el.classList.add('draws'); });
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    addEventListener('load', queue);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
    draw();
  }

  // Coach levels: Level 1 to Level 4 climb into place.
  var levels = document.querySelector('.levels');
  if (levels && !still && 'IntersectionObserver' in window) {
    var cards = [].slice.call(levels.children), row = matchMedia('(min-width: 1080px)');
    levels.classList.add('climbs');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        if (e.target !== levels) { e.target.classList.add('up'); return; }
        if (!row.matches) return;
        cards.forEach(function (c, i) { setTimeout(function () { c.classList.add('up'); }, [0, 220, 440, 760][i]); });
      });
    }, { threshold: 0, rootMargin: row.matches ? '0px 0px -22% 0px' : '0px 0px -6% 0px' });
    if (row.matches) io.observe(levels); else cards.forEach(function (c) { io.observe(c); });
    // Never leave a card hidden after the window changes size.
    row.addEventListener('change', function () { cards.forEach(function (c) { c.classList.add('up'); }); });
  }
})();
