/* The Creek analytics loader.
   OFF until an ID is filled in below, and it only ever runs on the live domain
   (never in the Claude preview or on the pages.dev test address).

   Option A (recommended): paste a Google Tag Manager ID and leave the others empty.
     GA4, Google Ads and the Meta pixel are then set up inside GTM.
   Option B: no GTM. Paste the GA4 ID and/or Meta pixel ID directly.

   Conversions: the thank-you page calls creekTrack("free_week_lead").
   The Sports Teams thank-you page calls creekTrack("sports_team_lead").
   With GTM, add a Custom Event trigger for each name.
   Without GTM, this file sends GA4 "generate_lead" and Meta "Lead" for it. */
(function () {
  var GTM_ID = "GTM-WK6XZ7H7"; // The Creek container (GA4 G-3DBQ7DQ9ES is set up inside it)
  var GA4_ID = "";        // e.g. "G-ABC123XYZ9" (only if not using GTM)
  var META_PIXEL_ID = ""; // e.g. "123456789012345" (only if not using GTM)
  var LIVE_HOSTS = ["thecreek.fit", "www.thecreek.fit"];

  window.dataLayer = window.dataLayer || [];
  var live = LIVE_HOSTS.indexOf(location.hostname) !== -1;
  var direct = !GTM_ID;

  window.creekTrack = function (name, params) {
    params = params || {};
    var evt = { event: name };
    for (var k in params) evt[k] = params[k];
    window.dataLayer.push(evt);
    if (!live || !direct) return;
    if (name === "free_week_lead" || name === "contact_lead" || name === "sports_team_lead") {
      if (window.gtag && GA4_ID) window.gtag("event", "generate_lead", params);
      if (window.fbq && META_PIXEL_ID) window.fbq("track", "Lead");
    }
  };

  if (!live) return;

  function load(src) { var s = document.createElement("script"); s.async = true; s.src = src; document.head.appendChild(s); }

  if (GTM_ID) {
    window.dataLayer.push({ "gtm.start": new Date().getTime(), event: "gtm.js" });
    load("https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(GTM_ID));
    return;
  }
  if (GA4_ID) {
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", GA4_ID);
    load("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA4_ID));
  }
  if (META_PIXEL_ID) {
    var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
    load("https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", META_PIXEL_ID);
    window.fbq("track", "PageView");
  }
})();
