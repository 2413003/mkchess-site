# Fast copy of mkchess.co.uk

`index.html` in this repo is the page served at **mkchess.co.uk**, rebuilt so it loads fast.
It is generated: don't edit `index.html`, `assets/i`, `assets/v`, `assets/f` or `assets/c` by hand.
Change the source site, then re-run the sync below.

## Re-sync after the source site changes

```
cd tools
npm install        # first time only
node sync.mjs      # capture → analyse → plan → encode → build → verify   (about 30 min the first time, 15–20 min after)
git add -A .. && git commit -m "Sync with mkchess.co.uk" && git push
```

`node sync.mjs --quick --no-verify` takes about a minute when only wording changed (it reuses the last analysis).

Needs Node 22+, Google Chrome (`CHROME_PATH=/path/to/chrome` if it isn't found) and `ffmpeg`/`curl` on the PATH.
`MK_SITE=https://…` mirrors a different address (for example the site's carrd.co address once the domain points here).

## What each step does

| Step | Does |
|---|---|
| `1-capture.mjs` | Downloads the page and every photo/video it uses into `tools/.cache/live` (not committed). |
| `2-analyse.mjs` | Opens the capture in Chrome: finds the style rules that can never apply, and measures how big each photo is drawn at 27 screen widths. |
| `3-plan.mjs` | Decides which photo widths to generate and writes each photo's exact `sizes`. |
| `4-encode.mjs` | Makes the AVIF photos (plus one WebP fallback each), posters and videos. |
| `5-build.mjs` | Writes `index.html`. Every change to the page is listed there with its reason. |
| `6-verify.mjs` | Opens the capture and the build side by side, section by section, and fails unless structure, position, computed style and pixels match. A row marked `*` differed by a few pixels only because the source page shifts while its pictures load; it is checked again with that shift removed and must then match exactly. |
| `7-behaviour.mjs` | Checks loading, deep links, navigation, slideshows, video, fallbacks and menus. |

## What is different from the source page (and nothing else)

- **Styles** – the 1.5 MB stylesheet is cut to the rules that can apply. The rules the opening section needs are inline; the rest loads after the page has appeared (or straight away on a deep link such as `#membership`).
- **Photos** – AVIF at the size each screen needs, chosen by the browser; loaded when they are about to be seen instead of all 150 up front. Boxes keep the original proportions to the pixel.
- **Videos / embeds** – fetched when their section opens or play is pressed. The 41 MB clip is re-encoded to 9 MB in the same format.
- **Font** – Sora is served from this site (same files Google serves) instead of 18 separate Google Fonts requests.
- **Analytics + Klaviyo** – unchanged, but loaded once the page is usable (first interaction, or 4 s after load).
- **Sections** – only the opening section is laid out at first; the site's own script is untouched apart from a handful of small patches in `5-build.mjs`.
- **E-mail addresses** – Cloudflare's scrambling is decoded at build time (it only works on Cloudflare).

`runtime.js` is the small loader that goes first in the page's `<head>`.
