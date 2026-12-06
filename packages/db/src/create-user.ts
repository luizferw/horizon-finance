/**
 * Create the owner of a fresh Horizon instance from the command line.
 *
 * Sign-up is closed over HTTP (Horizon has one user), so this is the way in:
 *
 *   HORIZON_USER_EMAIL=you@example.com HORIZON_USER_NAME="You" pnpm user:create
 *
 * The password is read from stdin — typed at the prompt, or piped — so it
 * never sits in shell history or in the environment of a long-lived process.
 * HORIZON_USER_PASSWORD is accepted for non-interactive use and should be avoided
 * otherwise.
 *
 * Refuses when any user already exists: everything that resolves "the user"
 * (the anonymous local MCP mode, for one) assumes exactly one. The account goes
 * through onboarding at its first sign-in, like any other new account.
 */
import { config as loadEnv } from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { hashPassword } from "better-auth/crypto";
import * as schema from "./schema";

const here = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(here, "../../../.env"), quiet: true });

/** Same floor as better-auth's `minPasswordLength` in apps/web/lib/auth.ts. */
const MIN_PASSWORD_LENGTH = 8;

async function readPassword(): Promise<string> {
  const fromEnv = process.env.HORIZON_USER_PASSWORD;
  if (fromEnv) return fromEnv;

  const interactive = process.stdin.isTTY === true;
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: interactive });
  if (interactive) {
    // Echo nothing while the password is typed.
    const output = rl as unknown as { _writeToOutput: (s: string) => void };
    process.stdout.write("Password: ");
    output._writeToOutput = () => undefined;
  }
  const line = await new Promise<string>((done) => rl.once("line", done));
  rl.close();
  if (interactive) process.stdout.write("\n");
  return line;
}

async function main() {
  const email = process.env.HORIZON_USER_EMAIL?.trim().toLowerCase();
  const name = process.env.HORIZON_USER_NAME?.trim() || email?.split("@")[0];
  if (!email || !email.includes("@")) {
    throw new Error("Set HORIZON_USER_EMAIL to the owner's email address.");
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set.");

  const password = await readPassword();
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`The password must have at least ${MIN_PASSWORD_LENGTH} characters.`);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });
  try {
    const existing = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
    if (existing.length > 0) {
      throw new Error("A user already exists on this instance; Horizon has one owner.");
    }

    const userId = randomUUID();
    await db.transaction(async (trx) => {
      await trx.insert(schema.users).values({ id: userId, name: name!, email, emailVerified: true });
      await trx.insert(schema.authAccounts).values({
        id: randomUUID(),
        userId,
        accountId: userId,
        providerId: "credential",
        password: await hashPassword(password),
      });
    });
    console.log(`Created ${email}. Sign in, then turn on two-factor authentication in Settings → Security.`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
