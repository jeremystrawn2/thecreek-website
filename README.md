# The Creek website (thecreek.fit)

Static site for The Creek Performance and Health Hub, home of Ralston Creek CrossFit.
Hosted on **Cloudflare Pages**. No build step.

## Layout

| Path | What it is |
|---|---|
| `public/` | The whole website. Cloudflare Pages serves this folder as is. |
| `public/_headers` | Security headers and image caching for Pages. |
| `public/_redirects` | Path redirects (old site paths can be added at launch). |
| `public/assets/analytics.js` | Analytics loader. **Off** until a GTM (or GA4 / Meta) ID is pasted in. Only runs on thecreek.fit. |
| `public/chat/widget.js` | "Ask The Creek" chat bubble. Preview mode until `WORKER_URL` is set. |
| `public/sitemap.xml`, `public/robots.txt` | Search engine files. |
| `public/calendar/` | Member events and calendar page. Reads `/api/calendar`. When you change `assets/calendar.js` or `.css`, change the `?v=` on its link here too, or browsers keep the old copy for hours. |
| `functions/api/calendar.js` | Cloudflare Pages Function: reads the Google Calendar feed, returns JSON, caches for 5 minutes, keeps the last good answer. |
| `lib/` | Feed reader (`calendar-feed.js`) and a copy of [ical.js](https://github.com/kewisch/ical.js) 2.2.1 (MPL 2.0). |
| `tests/` | `node --test tests/*.mjs` |
| `chatbot/` | The chat bot's Cloudflare Worker (`worker.js`), D1 schema and instructions. Deployed separately from the site. |

## Cloudflare Pages settings

- Framework preset: **None**
- Build command: *(leave empty)*
- Build output directory: **`public`**
- Production branch: `main`

Every push to `main` deploys to production; other branches get their own preview URL.

## Going live checklist (needs Jeremy's OK)

1. Test on the `*.pages.dev` address.
2. Pages project, Custom domains: add `thecreek.fit` and `www.thecreek.fit`.
3. Remove the temporary Cloudflare Redirect Rule that sends thecreek.fit to ralstoncreekcf.com.
4. Add a Redirect Rule: `www.thecreek.fit/*` to `https://thecreek.fit/${1}` (301).
5. In GoHighLevel, switch the Free Week form's on-submit to redirect to `https://thecreek.fit/thank-you/`.
6. Paste the GTM ID into `public/assets/analytics.js`.
7. Put the chat Worker URL into `public/chat/widget.js`.
8. Later: 301 ralstoncreekcf.com to thecreek.fit (web records only; leave Google Workspace MX/TXT alone).

## Where the content came from

This folder was rebuilt from the Claude preview artifact "The Creek website preview" (Dec 20, 2026).
Differences from the preview: internal links point to clean URLs (`/programs/` rather than
`/programs/index.html`), and the preview-only `claude:search` meta tag is removed.
The original Astro source is not in this repo; edit the HTML in `public/` directly.
