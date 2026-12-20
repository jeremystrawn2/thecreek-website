/* Ask The Creek chat bubble (from the Website Chat Bot Playbook). Loaded on every page with <script src=".../chat/widget.js" defer>. */
(function () {
  var WORKER_URL = "https://ask-the-creek.jeremy-3cb.workers.dev"; // the Cloudflare Worker (no slash at the end). Empty = preview mode, no real answers.
  var TITLE = "Ask The Creek";
  var SUBTITLE = "Quick answers about classes, memberships and more";
  var GREETING = "Hi! I can answer questions about The Creek: classes, memberships, the free week and more. What would you like to know?";
  var CONTACT_PATH = "/visit/"; // the page people go to when the bot can't help
  var SUGGESTIONS = ["How does the free week work?", "I'm new to CrossFit. Is this for me?", "What does membership cost?"];
  // Site root, worked out from this script's own address (chat/widget.js), so links work on the live site and in previews.
  var BASE = (function () { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/chat\/widget\.js(\?.*)?$/, "") : "/"; })();
  function sitePath(p) { p = p.replace(/^\//, ""); if (p === "" || /\/$/.test(p)) p += "index.html"; return BASE + p; }

  if (document.getElementById("sc-chat-root")) return;

  var store = {
    get: function (k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function uid() { return (crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2))).replace(/[^A-Za-z0-9-]/g, ""); }
  var conversationId = store.get("sc-chat-id") || uid(); store.set("sc-chat-id", conversationId);
  var history = store.get("sc-chat-history") || []; // [{role, content, messageId?}]
  var busy = false;

  var css = ""
    + "#sc-chat-root{--sc-gold:#0133FF;--sc-ink:#111111 /* brand colors: accent, dark */;--sc-bg:#fff;--sc-soft:#F2F4F8;position:fixed;right:20px;bottom:20px;z-index:2147482000;font-family:inherit;font-size:15px;line-height:1.45;color:var(--sc-ink)}"
    + "#sc-chat-root *{box-sizing:border-box}"
    + "#sc-chat-btn{display:flex;align-items:center;gap:8px;background:var(--sc-ink);color:#fff;border:0;border-radius:999px;padding:12px 18px;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25);font:inherit;font-weight:600;letter-spacing:.02em}"
    + "#sc-chat-btn svg{width:20px;height:20px;fill:var(--sc-gold)}"
    + "#sc-chat-panel{position:absolute;right:0;bottom:0;width:370px;max-width:calc(100vw - 32px);height:560px;max-height:calc(100vh - 40px);background:var(--sc-bg);border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.28);display:flex;flex-direction:column;overflow:hidden}"
    + "#sc-chat-panel[hidden]{display:none}"
    + ".sc-head{background:var(--sc-ink);color:#fff;padding:14px 16px;display:flex;align-items:center;justify-content:space-between}"
    + ".sc-head b{font-size:16px;letter-spacing:.03em}.sc-head small{display:block;opacity:.7;font-size:12px}"
    + ".sc-x{background:none;border:0;color:#fff;font-size:26px;line-height:1;cursor:pointer;padding:0 4px}"
    + ".sc-log{flex:1;overflow-y:auto;padding:14px;background:var(--sc-soft);display:flex;flex-direction:column;gap:10px}"
    + ".sc-msg{max-width:88%;padding:10px 12px;border-radius:12px;white-space:pre-wrap;word-wrap:break-word}"
    + ".sc-bot{background:#fff;align-self:flex-start;border-top-left-radius:4px}"
    + ".sc-user{background:var(--sc-ink);color:#fff;align-self:flex-end;border-top-right-radius:4px}"
    + ".sc-msg a{color:#0024B8;font-weight:600;text-decoration:underline}.sc-user a{color:#fff}"
    + ".sc-rate{display:flex;gap:6px;margin-top:6px}.sc-rate button{background:none;border:1px solid #ddd;border-radius:6px;cursor:pointer;font-size:13px;padding:2px 8px;color:inherit}"
    + ".sc-rate button[aria-pressed=true]{background:#E3E8FF;border-color:var(--sc-gold)}"
    + ".sc-sugg{display:flex;flex-wrap:wrap;gap:6px}.sc-sugg button{background:#fff;border:1px solid var(--sc-gold);border-radius:999px;padding:6px 10px;font:inherit;font-size:13px;cursor:pointer;color:inherit}"
    + ".sc-form{display:flex;gap:8px;padding:10px;border-top:1px solid #eee;background:#fff}"
    + ".sc-form textarea{flex:1;resize:none;border:1px solid #ccc;border-radius:10px;padding:9px 10px;font:inherit;font-size:15px;height:42px;max-height:110px;color:inherit;background:#fff}"
    + ".sc-form button{background:var(--sc-gold);color:#fff;border:0;border-radius:10px;padding:0 14px;font:inherit;font-weight:700;cursor:pointer}"
    + ".sc-form button:disabled{opacity:.5;cursor:default}"
    + ".sc-note{font-size:11px;opacity:.65;text-align:center;padding:0 10px 8px;background:#fff}"
    + ".sc-typing{opacity:.6;font-style:italic}"
    + "@media (max-width:600px){#sc-chat-root{right:12px;bottom:12px}#sc-chat-panel{position:fixed;right:8px;left:8px;bottom:8px;width:auto;max-width:none;height:calc(100vh - 16px);height:calc(100dvh - 16px);max-height:none}#sc-chat-btn span{display:none}#sc-chat-btn{padding:14px}}";

  var style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);
  var root = document.createElement("div"); root.id = "sc-chat-root";
  root.innerHTML = ''
    + '<button id="sc-chat-btn" type="button" aria-expanded="false" aria-controls="sc-chat-panel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></svg><span>' + TITLE + '</span></button>'
    + '<div id="sc-chat-panel" role="dialog" aria-label="' + TITLE + ' chat" hidden>'
    + '  <div class="sc-head"><div><b>' + TITLE + '</b><small>' + SUBTITLE + '</small></div><button class="sc-x" type="button" aria-label="Close chat">&times;</button></div>'
    + '  <div class="sc-log" aria-live="polite"></div>'
    + '  <form class="sc-form"><textarea rows="1" maxlength="600" placeholder="Ask a question\u2026" aria-label="Your question"></textarea><button type="submit">Send</button></form>'
    + '  <div class="sc-note">Automated answers. Chats are saved to help us improve. Please don\'t share personal info.</div>'
    + '</div>';
  document.body.appendChild(root);

  var btn = root.querySelector("#sc-chat-btn"), panel = root.querySelector("#sc-chat-panel"),
      log = root.querySelector(".sc-log"), form = root.querySelector(".sc-form"),
      input = form.querySelector("textarea"), send = form.querySelector("button");

  function esc(s) { return s.replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function render(text) {
    var h = esc(text);
    h = h.replace(/\[([^\]]+)\]\(((?:\/|mailto:|tel:)[^)\s]*)\)/g, function (m, label, href) {
      return '<a href="' + (href.charAt(0) === "/" ? esc(sitePath(href)) : href) + '">' + label + '</a>';
    });
    h = h.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    return h;
  }
  function scroll() { log.scrollTop = log.scrollHeight; }

  function addBubble(role, text, messageId) {
    var div = document.createElement("div");
    div.className = "sc-msg " + (role === "user" ? "sc-user" : "sc-bot");
    div.innerHTML = render(text);
    if (role === "assistant" && messageId) {
      var rate = document.createElement("div"); rate.className = "sc-rate";
      rate.innerHTML = '<button type="button" data-r="up" aria-pressed="false" aria-label="Helpful">&#128077;</button><button type="button" data-r="down" aria-pressed="false" aria-label="Not helpful">&#128078;</button>';
      rate.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        rate.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        fetch(WORKER_URL + "/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messageId: messageId, rating: b.getAttribute("data-r") }) }).catch(function () {});
      });
      div.appendChild(rate);
    }
    log.appendChild(div); scroll(); return div;
  }

  function showSuggestions() {
    var wrap = document.createElement("div"); wrap.className = "sc-sugg";
    SUGGESTIONS.forEach(function (s) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = s;
      b.addEventListener("click", function () { wrap.remove(); ask(s); });
      wrap.appendChild(b);
    });
    log.appendChild(wrap); scroll();
  }

  function init() {
    log.innerHTML = "";
    addBubble("assistant", GREETING);
    if (!history.length) showSuggestions();
    history.forEach(function (m) { addBubble(m.role, m.content, m.messageId); });
  }

  function ask(text) {
    text = (text || "").trim(); if (!text || busy) return;
    busy = true; send.disabled = true;
    var sugg = log.querySelector(".sc-sugg"); if (sugg) sugg.remove();
    history.push({ role: "user", content: text }); store.set("sc-chat-history", history);
    addBubble("user", text);
    var typing = addBubble("assistant", "Typing\u2026"); typing.classList.add("sc-typing");
    if (!WORKER_URL) { // preview mode: the bot is not connected yet
      setTimeout(function () { typing.remove(); history.pop(); store.set("sc-chat-history", history);
        addBubble("assistant", "Preview only: the chat isn't connected yet, so I can't answer for real. Once it's live I'll answer from The Creek's approved info. For now, see [Visit and contact](" + CONTACT_PATH + ").");
        busy = false; send.disabled = false; }, 600);
      return;
    }
    fetch(WORKER_URL + "/chat", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversationId: conversationId, page: location.pathname, messages: history.map(function (m) { return { role: m.role, content: m.content }; }) })
    }).then(function (r) { return r.json(); }).then(function (data) {
      typing.remove();
      var answer = data.answer || "Sorry, something went wrong. Our team is happy to help on the [Visit and contact](" + CONTACT_PATH + ") page!";
      history.push({ role: "assistant", content: answer, messageId: data.messageId }); store.set("sc-chat-history", history);
      addBubble("assistant", answer, data.messageId);
    }).catch(function () {
      typing.remove();
      history.pop(); store.set("sc-chat-history", history);
      addBubble("assistant", "I couldn't connect just now. Please try again, or reach our team on the [Visit and contact](" + CONTACT_PATH + ") page.");
    }).then(function () { busy = false; send.disabled = false; input.focus(); });
  }

  function open(o) {
    panel.hidden = !o; btn.hidden = o; btn.setAttribute("aria-expanded", o ? "true" : "false");
    store.set("sc-chat-open", o);
    if (o) { if (!log.childNodes.length) init(); setTimeout(function () { input.focus(); scroll(); }, 50); }
  }
  btn.addEventListener("click", function () { open(true); });
  root.querySelector(".sc-x").addEventListener("click", function () { open(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) open(false); });
  form.addEventListener("submit", function (e) { e.preventDefault(); var t = input.value; input.value = ""; ask(t); });
  input.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit")); } });

  if (store.get("sc-chat-open")) open(true);
})();
