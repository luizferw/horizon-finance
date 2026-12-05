/**
 * Session policy shared by the server config and the screens that describe it.
 * Kept free of server-only imports so client components can read it.
 */

/** How long a session lives, and how long "trust this device" skips the code. */
export const SESSION_DAYS = 90;
