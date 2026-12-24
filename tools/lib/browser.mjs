// Headless Chrome helpers (Playwright). CHROME_PATH picks an installed Chrome; HTTPS_PROXY is honoured.
import { chromium } from 'playwright-core';
export const UA_MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
// A real browser UA matters: Google Fonts serves different files to an unrecognised (headless) UA.
export const UA_DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export async function launch() {
  const opts = { args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb', '--font-render-hinting=none'] };
  if (process.env.CHROME_PATH) opts.executablePath = process.env.CHROME_PATH; else opts.channel = 'chrome';
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy; if (proxy) opts.proxy = { server: proxy, bypass: '127.0.0.1,localhost' };
  return chromium.launch(opts);
}
export async function ctxFor(browser, w, h, opts = {}) {
  const mobile = w <= 480;
  return browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: opts.dpr || 1, isMobile: mobile, hasTouch: mobile, userAgent: mobile ? UA_MOBILE : UA_DESKTOP, ...opts.ctx });
}
