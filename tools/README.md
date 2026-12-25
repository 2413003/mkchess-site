# How the mkchess.co.uk home page is built

This repo **is** the site. GitHub Pages serves it at **mkchess.co.uk** (since 24 Dec 2026; before that the site was on Carrd).
Edit the files directly and push to `main` to publish. Nothing is copied from Carrd any more.

## Editing the home page (`index.html`)

It began as an exact copy of the Carrd page, rebuilt to load fast. Some parts work together, so change them together:

- **Styles** – `<style id="mk-c">` in the page holds the rules the opening section needs. `assets/c/site.*.css` holds every rule and loads after the page has appeared. A rule that is in both must be changed in both.
- **Photos** – each `<img>` lists its files in `srcset` (or `data-srcset` for photos loaded later) with a matching `sizes`. The files are in `assets/i`: AVIF at several widths plus one WebP fallback. A new photo needs its files and the same attributes as its neighbours.
- **Videos** are in `assets/v`, the font in `assets/f`.
- **Loader** – the first `<script>` in `<head>` is a minified copy of `runtime.js` in this folder. It picks the opening section, loads photos, video and the full stylesheet when they are needed, and starts analytics and Klaviyo once the page is usable.
- **Site script** – the Carrd script at the end of the page is unchanged apart from a few small patches, each listed with its reason in `5-build.mjs`.
- **Header, menu and footer** – there is one of each for the whole site, and it is the home page's. Every other page shows a copy. After changing the header, the slide-in menu or the footer in `index.html` (their markup, or the style rules for them), run `node tools/make-header-footer.mjs` and publish what it changes: it rewrites `assets/css/header-footer.css` and the blocks between the `mk:header` and `mk:footer` comments in each other page. `--check` says whether the copies still match the home page. Never edit those blocks or that stylesheet by hand. The tool explains at the top how it keeps the copies exact. The header and footer are measured in rem, so `header-footer.css` also gives those pages the home page's base text size (`html { font-size }`, 8 to 13px depending on the screen): **their own styles must use px, never rem**. One difference is on purpose: between 737 and 768px wide the home page shows no header (its own rules hide both versions there), while the copies show the desktop one.
- **The menu** – how the slide-in menu looks is one block, `<style id="mk-menu">` in the page's `<head>`. It starts from nothing (`all: unset`), so none of the old site-builder rules reach inside the menu, and it is sized in px. `#sidebar` is the desktop version and `#sidebar2` the phone one: each covers the screen and dims the page, and its `.wrapper` is the white panel. The menu is open while it has the class `is-open`. On the home page the script right after that style block sets it (`openSidebar()` and the rest, which the site script calls from the buttons and links) and the script in the footer closes it on a click on the dimmed page; on the other pages `assets/js/header-footer.js` does both. Its icons are the `icon-mk-…` drawings at the end of the icon sheet at the top of `<body>`; the menu button in the header is one of them (`icon-mk-menu`), sized in whole px at the end of that style block so that its lines stay sharp. Run `make-header-footer.mjs` after changing any of this, `header-footer.js` included: the other pages ask for `header-footer.css` and `header-footer.js` with a `?v=` that the tool changes whenever either file does, so a browser never pairs a new page with an old copy of them.
- **Link preview** – `assets/images/share.jpg` (1200×630) is the picture shown when the home page is shared.
- **Dates and cancellations** – nothing in the page holds a date. `assets/js/sessions.js` is the one schedule (also used by the venue pages); `assets/js/home-sessions.js` reads it and fills in the next date on the home cards and on the Learn Chess, Bletchley, Thursday and Adults sections. To cancel one date, add a line to `EXTRA_CANCELLED` in `sessions.js`: the home card shows CANCELLED, the section's date line moves on to the next date that is on with one small line under it ("25 December cancelled · Christmas Day"), and both clear themselves afterwards. Christmas, New Year and bank holidays are already in the rules. The calendar (`mkchess-calendar`) keeps its own copy of the same rules, so a one-off cancellation is entered there too.
- **Calendar feed** – `calendar.ics` (at the top of the site) is what people get when they press “Add to calendar” in the calendar: every session for the next two years, with cancelled ones retitled “Cancelled: …”. It is not edited by hand. `node tools/make-feed.mjs` writes it from `assets/js/sessions.js`, so run that after every change to the schedule and publish the two files together. `node tools/make-feed.mjs --check` says whether the file still matches the schedule and fails once less than a year is left in it. Its address must never change: people's calendars keep reading it.
- **Share buttons and Membership clips** – `assets/js/page-tools.js`. A `<button class="mk-share" data-mk-share>` opens the phone's share sheet (or copies the link) on any session page; the five session pages use the same markup. A `<video data-mk-inview>` plays muted while it is on screen and is only downloaded then; the two on the Membership page use lighter copies made for it (`assets/v/clip-*.mp4`, first frames in `assets/i/clip-*.webp`). Their styles are in `<style id="mk-sx">` in the page.
- **Privacy switch** – `privacy/` has a switch that sets `mk-analytics-off` in the visitor's browser. The loader (home page) and the analytics tag on every other page check it and then load neither Google Analytics nor Klaviyo. A new page must use the same tag as the other pages, not Google's plain snippet. `careers/session-leader/` starts the tag the way the home page does (first scroll, tap or key press, or 4 s after load); copy that version for a new page, because the plain tag on the venue pages holds the page up.
- **Privacy wording** – `privacy/` is kept to what UK law requires and nothing more. It gives no numbers for how long information is kept (the law accepts the rule used to decide) and names no suppliers (types of company are enough). Two exceptions: Google Analytics, because Google’s own terms ask for it by name, and how long the cookies last, which the regulator lists as required. The contact address the law asks for is the footer’s Contact link, so the footer must stay on this page. Galen chose to leave out “ask us for a copy” of the contracts (it would only concern CARTO, the calendar’s map supplier), so don't add it back. Don't cut a line without checking it against the regulator's list (ico.org.uk, “What privacy information should we provide?”).

The other pages (`schools/`, the venue pages, `privacy/`, `careers/session-leader/`, `404.html`) are ordinary separate pages. Their own content is styled by `assets/css/mk.css` and `session.css`. Their header, menu and footer are copies of the home page's (see above); `assets/js/header-footer.js` works the menu on them, as the home page's own script does there, and the font comes from `assets/f` through `header-footer.css`. A new page needs the two comment pairs (`<!-- mk:header --><!-- /mk:header -->` after `<body>`, `<!-- mk:footer --><!-- /mk:footer -->` before `</body>`), `header-footer.css` after its other stylesheets, `header-footer.js`, the font preload, and a line in `PAGES` in the tool. The Session Leader vacancy was moved onto the site from a Google Doc on 24 Dec 2026; its wording is the document's, so change it here from now on.

## The copy tool (switched off)

`sync.mjs` and the numbered steps built the page from the Carrd site. They are kept as a record of how it was done.
`sync.mjs`, `1-capture.mjs` and `5-build.mjs` now stop with a message, because copying the page again would overwrite `index.html` and lose every edit made here since.

| Step | What it did |
|---|---|
| `1-capture.mjs` | Downloaded the Carrd page and every photo/video it used into `tools/.cache/live` (not committed). |
| `2-analyse.mjs` | Opened that copy in Chrome: found the style rules that can never apply, and measured how big each photo is drawn at 27 screen widths. |
| `3-plan.mjs` | Decided which photo widths to generate and wrote each photo's exact `sizes`. |
| `4-encode.mjs` | Made the AVIF photos (plus one WebP fallback each), posters and videos. |
| `5-build.mjs` | Wrote `index.html`. Every change made to the Carrd page is listed there with its reason. |
| `6-verify.mjs` | Compared the Carrd copy and the build section by section: structure, position, computed style and pixels. |
| `7-behaviour.mjs` | Checked loading, deep links, navigation, slideshows, video, fallbacks and menus. |

The two checks compare against the saved copy of the Carrd page in `tools/.cache/live`, which is not in the repo, so they only run where that copy still exists. The menu check in `7-behaviour.mjs` will report a difference from now on: the menu was redesigned here (see below).

## How the page differs from the Carrd original

- **Styles** – the 1.5 MB stylesheet is cut to the rules that can apply. The rules the opening section needs are inline; the rest loads after the page has appeared (or straight away on a deep link such as `#membership`).
- **Photos** – AVIF at the size each screen needs, chosen by the browser; loaded when they are about to be seen instead of all 150 up front. Boxes keep the original proportions to the pixel.
- **Videos / embeds** – fetched when their section opens or play is pressed. The 41 MB clip is re-encoded to 9 MB in the same format.
- **Font** – Sora is served from this site (same files Google serves) instead of 18 separate Google Fonts requests.
- **Analytics + Klaviyo** – unchanged, but loaded once the page is usable (first interaction, or 4 s after load).
- **Maps** – the Lion & Sun and Willen Lake maps shrink to fit their column (they were a fixed 720 px and ran off the edge).
- **Next dates** – worked out from the shared schedule instead of a separate sum in each section (see above).
- **Sections** – only the opening section is laid out at first.
- **E-mail addresses** – Cloudflare's scrambling is decoded (it only works on Cloudflare).
- **Menu** – redesigned on 25 Dec 2026: the same links, opened and closed the same way, with a new look (see “The menu” above). It now dims the page behind it, and its old open/close code, which reported a script error on every use, is replaced.
