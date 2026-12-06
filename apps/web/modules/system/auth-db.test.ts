import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { authAccounts, db, users } from "@horizon/db";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";

/**
 * Sign-up, two-factor sign-in and trusted devices, through better-auth's real
 * HTTP handler against the database — the same path the login screen and the
 * phone shell use. Rate limiting is off outside production, so the attempts
 * here are not throttled.
 */
const stamp = randomUUID().slice(0, 8);
const email = `two-factor-${stamp}@horizon.test`;
const password = "correct horse battery";
let userId: string;

/** A cookie jar per simulated browser. */
class Browser {
  private cookies = new Map<string, string>();
  private maxAges = new Map<string, number>();

  async post(path: string, body: unknown): Promise<Response> {
    const response = await auth.handler(
      new Request(`${env().APP_URL}/api/auth${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: new URL(env().APP_URL).origin,
          cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        },
        body: JSON.stringify(body),
      }),
    );
    for (const raw of response.headers.getSetCookie()) {
      const [pair, ...attributes] = raw.split(";");
      const [name, ...rest] = pair!.split("=");
      const value = rest.join("=");
      const expired = attributes.some((a) => /max-age=0\b/i.test(a.trim())) || value === "";
      if (expired) this.cookies.delete(name!.trim());
      else this.cookies.set(name!.trim(), value);
      const maxAge = attributes.map((a) => a.trim()).find((a) => /^max-age=/i.test(a));
      if (maxAge) this.maxAges.set(name!.trim(), Number(maxAge.split("=")[1]));
    }
    return response;
  }

  has(fragment: string): boolean {
    return [...this.cookies.keys()].some((name) => name.includes(fragment));
  }

  maxAgeOf(fragment: string): number | undefined {
    for (const [name, age] of this.maxAges) if (name.includes(fragment)) return age;
    return undefined;
  }

  forget(fragment: string): void {
    for (const name of [...this.cookies.keys()]) if (name.includes(fragment)) this.cookies.delete(name);
  }

  /** Carry one cookie over, as a trusted device keeps its own between visits. */
  adopt(other: Browser, fragment: string): void {
    for (const [name, value] of other.cookies) if (name.includes(fragment)) this.cookies.set(name, value);
  }
}

/** RFC 4648 base32 → the raw secret better-auth generates codes from. */
function fromBase32(input: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of input.replace(/=+$/, "").toUpperCase()) {
    bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes).toString("utf8");
}

let rawSecret = "";
async function currentCode(): Promise<string> {
  const { code } = await auth.api.generateTOTP({ body: { secret: rawSecret } });
  return code;
}

beforeAll(async () => {
  userId = randomUUID();
  await db.insert(users).values({ id: userId, name: "Two-factor probe", email, emailVerified: true });
  await db.insert(authAccounts).values({
    id: randomUUID(),
    userId,
    accountId: userId,
    providerId: "credential",
    password: await hashPassword(password),
  });
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, userId));
});

describe("sign-up", () => {
  it("is refused over HTTP: Horizon has one owner", async () => {
    const response = await new Browser().post("/sign-up/email", {
      email: `intruder-${stamp}@horizon.test`,
      password: "long enough password",
      name: "Intruder",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "EMAIL_PASSWORD_SIGN_UP_DISABLED" });
    const [created] = await db.select().from(users).where(eq(users.email, `intruder-${stamp}@horizon.test`));
    expect(created).toBeUndefined();
  });
});

describe("two-factor authentication", () => {
  const phone = new Browser();

  it("signs in with the password alone before enrolment", async () => {
    const response = await phone.post("/sign-in/email", { email, password });
    expect(response.status).toBe(200);
    expect(phone.has("session_token")).toBe(true);
  });

  it("stays off until a code from the app is verified", async () => {
    const enabled = await phone.post("/two-factor/enable", { password });
    expect(enabled.status).toBe(200);
    const { totpURI, backupCodes } = (await enabled.json()) as { totpURI: string; backupCodes: string[] };
    expect(totpURI).toMatch(/^otpauth:\/\/totp\/Horizon%20Finance:/);
    expect(backupCodes.length).toBeGreaterThan(0);
    rawSecret = fromBase32(new URL(totpURI).searchParams.get("secret")!);

    let [row] = await db.select({ on: users.twoFactorEnabled }).from(users).where(eq(users.id, userId));
    expect(row!.on).toBe(false);

    const verified = await phone.post("/two-factor/verify-totp", { code: await currentCode() });
    expect(verified.status).toBe(200);
    [row] = await db.select({ on: users.twoFactorEnabled }).from(users).where(eq(users.id, userId));
    expect(row!.on).toBe(true);
  });

  it("asks for the code after the password, and gives no session until then", async () => {
    const laptop = new Browser();
    const response = await laptop.post("/sign-in/email", { email, password });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    expect(laptop.has("session_token")).toBe(false);

    const wrong = await laptop.post("/two-factor/verify-totp", { code: "000000" });
    expect(wrong.status).toBe(401);
    expect(laptop.has("session_token")).toBe(false);

    const right = await laptop.post("/two-factor/verify-totp", { code: await currentCode() });
    expect(right.status).toBe(200);
    expect(laptop.has("session_token")).toBe(true);
  });

  it("skips the code on a trusted device, and only there", async () => {
    const first = new Browser();
    await first.post("/sign-in/email", { email, password });
    const verified = await first.post("/two-factor/verify-totp", {
      code: await currentCode(),
      trustDevice: true,
    });
    expect(verified.status).toBe(200);
    expect(first.has("trust_device")).toBe(true);
    // Trusted for as long as a session lasts: 90 days.
    expect(first.maxAgeOf("trust_device")).toBe(90 * 86_400);

    // The same device, later, with its session gone but its trust cookie kept.
    const sameDevice = new Browser();
    sameDevice.adopt(first, "trust_device");
    const again = await sameDevice.post("/sign-in/email", { email, password });
    expect(await again.json()).not.toHaveProperty("twoFactorRedirect");
    expect(sameDevice.has("session_token")).toBe(true);

    // Any other device still has to show a code.
    const otherDevice = new Browser();
    const other = await otherDevice.post("/sign-in/email", { email, password });
    expect(await other.json()).toMatchObject({ twoFactorRedirect: true });
    expect(otherDevice.has("session_token")).toBe(false);
  });

  it("accepts a backup code once", async () => {
    const enabled = await phone.post("/two-factor/generate-backup-codes", { password });
    const { backupCodes } = (await enabled.json()) as { backupCodes: string[] };
    const code = backupCodes[0]!;

    const lostPhone = new Browser();
    await lostPhone.post("/sign-in/email", { email, password });
    expect((await lostPhone.post("/two-factor/verify-backup-code", { code })).status).toBe(200);
    expect(lostPhone.has("session_token")).toBe(true);

    const reuse = new Browser();
    await reuse.post("/sign-in/email", { email, password });
    expect((await reuse.post("/two-factor/verify-backup-code", { code })).status).toBe(401);
  });

  it("needs the password and a code to turn it off", async () => {
    const noCode = await phone.post("/two-factor/disable", { password });
    expect(noCode.status).toBe(400);
    expect(await noCode.json()).toMatchObject({ code: "TWO_FACTOR_CODE_REQUIRED" });

    const wrongCode = await phone.post("/two-factor/disable", { password, code: "000000" });
    expect(wrongCode.status).toBe(401);

    const wrongPassword = await phone.post("/two-factor/disable", {
      password: "not the password",
      code: await currentCode(),
    });
    expect(wrongPassword.status).toBe(400);

    let [row] = await db.select({ on: users.twoFactorEnabled }).from(users).where(eq(users.id, userId));
    expect(row!.on).toBe(true);

    const ok = await phone.post("/two-factor/disable", { password, code: await currentCode() });
    expect(ok.status).toBe(200);
    [row] = await db.select({ on: users.twoFactorEnabled }).from(users).where(eq(users.id, userId));
    expect(row!.on).toBe(false);
  });
});

describe("server-only two-factor endpoints", () => {
  it("are not reachable over HTTP", async () => {
    // Both take a user id or a raw secret in the body; the plugin defines them
    // without a path so only server code can call them. Pin that.
    const browser = new Browser();
    expect((await browser.post("/two-factor/view-backup-codes", { userId })).status).toBe(404);
    expect((await browser.post("/two-factor/generate-totp", { secret: "x" })).status).toBe(404);
  });
});

describe("session lifetime", () => {
  it("lasts 90 days", async () => {
    const browser = new Browser();
    const response = await browser.post("/sign-in/email", { email, password });
    const { token } = (await response.json()) as { token: string };
    const [session] = await db.query.sessions.findMany({
      where: (s, { eq: eqOp }) => eqOp(s.token, token),
    });
    const days = (session!.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(89.9);
    expect(days).toBeLessThanOrEqual(90);
  });
});
