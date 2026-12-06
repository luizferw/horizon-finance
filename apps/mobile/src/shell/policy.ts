/**
 * Pure rules of the shell, kept out of React so they can be tested.
 */

/** The only site the app shows. Everything else opens in the phone's browser. */
export const ORIGIN = 'https://finance.luizwitt.dev';

/**
 * Cloudflare Access sits in front of ORIGIN (only the owner's email gets in,
 * by a one-time code). Its login page lives on the team domain and must load
 * inside the WebView, or the CF_Authorization cookie lands in the system
 * browser and the app never gets past it.
 */
export const ACCESS_ORIGIN = 'https://polished-snow-8c85.cloudflareaccess.com';

/** The only origins the WebView may show. */
const ALLOWED = [ORIGIN, ACCESS_ORIGIN];

/** Whether a URL is Horizon itself (which pads for the insets), not the Access login. */
export function isSite(url: string): boolean {
  const rest = url.slice(ORIGIN.length);
  return url.toLowerCase().startsWith(ORIGIN) && (rest === '' || /^[/?#]/.test(rest));
}

/** Where the app lands; the server redirects to /login when there is no session. */
export const START_URL = `${ORIGIN}/overview`;

/** Back in the foreground after this long, the app asks for the fingerprint again. */
export const RELOCK_AFTER_MS = 5 * 60 * 1000;

/**
 * Whether a navigation stays inside the WebView. Only https on the exact host,
 * so a look-alike host (finance.luizwitt.dev.evil.com) or a downgrade to http
 * never loads with the session cookie in reach. about:blank and data: are what
 * the WebView itself uses for empty frames.
 */
export function staysInApp(url: string): boolean {
  if (url === 'about:blank') return true;
  // A string check, not `new URL()`: React Native's URL polyfill does not
  // implement `host`/`protocol` on every version, and a throw here would
  // either block the app or, worse, be caught into "allow".
  return ALLOWED.some((origin) => {
    const rest = url.slice(origin.length);
    return url.toLowerCase().startsWith(origin) && (rest === '' || /^[/?#]/.test(rest));
  });
}

/** Whether a link the app refuses may be handed to the system (browser, mail, phone). */
export function canOpenOutside(url: string): boolean {
  return /^(https?|mailto|tel):/i.test(url);
}

/**
 * Script that hands the phone's real insets to the web app. The Android
 * WebView reports 0 for env(safe-area-inset-*), so the page reads
 * --safe-top/--safe-bottom instead (apps/web/app/globals.css). WebView CSS
 * pixels are dp, the same unit the insets come in.
 */
export function insetsScript(insets: { top: number; bottom: number }): string {
  const top = Math.max(0, Math.round(insets.top));
  const bottom = Math.max(0, Math.round(insets.bottom));
  return `(function(){var s=document.documentElement.style;s.setProperty('--safe-top','${top}px');s.setProperty('--safe-bottom','${bottom}px');})();true;`;
}

/** Lock again when the app has been in the background for at least RELOCK_AFTER_MS. */
export function shouldRelock(backgroundSince: number | null, now: number): boolean {
  return backgroundSince !== null && now - backgroundSince >= RELOCK_AFTER_MS;
}
