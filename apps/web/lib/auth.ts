import "server-only";
import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { db, users, sessions, authAccounts, verifications, twoFactors } from "@horizon/db";
import { SESSION_DAYS } from "./auth-policy";
import { BRAND_NAME } from "./brand";
import { env } from "./env";

const DAY = 60 * 60 * 24;


/** A TOTP code is six digits; anything else is treated as a backup code. */
const TOTP_CODE = /^\d{6}$/;

export const auth = betterAuth({
  appName: BRAND_NAME,
  baseURL: env().APP_URL,
  secret: env().BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: authAccounts,
      verification: verifications,
      twoFactor: twoFactors,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // Horizon has exactly one user. The public sign-up endpoint stays closed
    // unless a dev/test run opens it by name (production refuses that in
    // env.ts); the first user of a fresh instance comes from `pnpm user:create`.
    disableSignUp: !env().HORIZON_ALLOW_SIGN_UP,
  },
  // better-auth enables rate limiting in production by default (off in dev, so
  // tests/scripts aren't throttled). Tighten the credential endpoints against
  // brute force. in-memory store is fine for a single instance; use
  // database storage if this is ever run multi-replica.
  rateLimit: {
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 5 },
      // A six-digit code is guessable only by volume, so the second factor
      // gets the same budget as the password.
      "/two-factor/verify-totp": { window: 60, max: 5 },
      "/two-factor/verify-backup-code": { window: 60, max: 5 },
      "/two-factor/verify-otp": { window: 60, max: 5 },
      "/two-factor/enable": { window: 60, max: 5 },
      "/two-factor/disable": { window: 60, max: 5 },
      "/two-factor/generate-backup-codes": { window: 60, max: 5 },
    },
  },
  session: {
    // A single owner on their own devices: signing in every few days buys
    // nothing, and the phone shell adds its own biometric lock. Refreshed at
    // most once a day, so an active session keeps sliding forward.
    expiresIn: SESSION_DAYS * DAY,
    updateAge: DAY,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
  advanced: {
    database: {
      generateId: () => randomUUID(),
    },
  },
  hooks: {
    // The plugin's disable endpoint asks for the password only. Turning off the
    // second factor should need the second factor, so the code is required too
    // — on the HTTP endpoint itself, not just in the settings screen.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/two-factor/disable") return;
      const code = typeof ctx.body?.code === "string" ? ctx.body.code.trim() : "";
      if (!code) {
        throw new APIError("BAD_REQUEST", {
          message: "Enter a code from your authenticator app or a backup code.",
          code: "TWO_FACTOR_CODE_REQUIRED",
        });
      }
      if (!(await secondFactorIsValid(ctx.headers, code))) {
        throw new APIError("UNAUTHORIZED", {
          message: "Invalid code.",
          code: "INVALID_CODE",
        });
      }
    }),
  },
  plugins: [
    twoFactor({
      issuer: BRAND_NAME,
      trustDeviceMaxAge: SESSION_DAYS * DAY,
    }),
    // nextCookies must stay last so set-cookie headers propagate from
    // server actions.
    nextCookies(),
  ],
});

/**
 * Check a code against the signed-in user's authenticator or backup codes,
 * using the plugin's own endpoints so the secret is never handled here. A
 * backup code is spent by this check, as it would be at sign-in.
 */
async function secondFactorIsValid(
  headers: Headers | undefined,
  code: string,
): Promise<boolean> {
  if (!headers) return false;
  try {
    if (TOTP_CODE.test(code)) {
      await auth.api.verifyTOTP({ body: { code }, headers });
    } else {
      await auth.api.verifyBackupCode({ body: { code, disableSession: true }, headers });
    }
    return true;
  } catch {
    return false;
  }
}

export type Session = typeof auth.$Infer.Session;
