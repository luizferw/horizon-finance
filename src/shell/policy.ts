/**
 * Pure rules of the shell, kept out of React so they can be tested.
 */

/** The only site the app shows. Everything else opens in the phone's browser. */
export const ORIGIN = 'https://finance.luizwitt.dev';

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
  const rest = url.slice(ORIGIN.length);
  return url.toLowerCase().startsWith(ORIGIN) && (rest === '' || /^[/?#]/.test(rest));
}

/** Whether a link the app refuses may be handed to the system (browser, mail, phone). */
export function canOpenOutside(url: string): boolean {
  return /^(https?|mailto|tel):/i.test(url);
}

/** Lock again when the app has been in the background for at least RELOCK_AFTER_MS. */
export function shouldRelock(backgroundSince: number | null, now: number): boolean {
  return backgroundSince !== null && now - backgroundSince >= RELOCK_AFTER_MS;
}
