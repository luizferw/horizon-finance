"use client";

import * as React from "react";
import { twoFactor } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { AuthError, AuthHeader, AuthInput, AuthLabel } from "@/components/auth/auth-ui";

const DIGITS = 6;

/**
 * The second step of sign-in (frame 15), shown after a correct password when
 * the account has two-factor authentication on. Self-contained on purpose: the
 * sign-in screen only decides when to show it.
 *
 * The password step left a short-lived signed `two_factor` cookie; the code is
 * checked against it, and only then is a session created.
 */
export function TwoFactorChallenge({
  trustDays,
  onVerified,
  onCancel,
}: {
  trustDays: number;
  onVerified: () => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = React.useState<"totp" | "backup">("totp");
  const [code, setCode] = React.useState("");
  // Off until asked for, as before: trusting a device is a choice, not a default.
  const [trustDevice, setTrustDevice] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [focused, setFocused] = React.useState(true);
  // Only ever rendered in the browser, after the password step, so the user
  // agent is there to read. The Android app identifies itself; there, it's a phone.
  const [device] = React.useState(() =>
    typeof navigator !== "undefined" && /HorizonApp\/|Android|iPhone/.test(navigator.userAgent) ? "phone" : "device",
  );
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = code.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    const { error: failed } =
      mode === "totp"
        ? await twoFactor.verifyTotp({ code: value, trustDevice })
        : await twoFactor.verifyBackupCode({ code: value, trustDevice });
    setBusy(false);
    if (failed) {
      setError(
        failed.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : "That code didn’t work. Check the app and try again.",
      );
      return;
    }
    onVerified();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
      <div className="flex flex-col gap-6">
        <AuthHeader
          markSize={40}
          title={mode === "totp" ? "Enter code" : "Backup code"}
          description={
            mode === "totp"
              ? "Open your authenticator app and type the 6-digit code for Horizon."
              : "Type one of the backup codes you saved. Each one works once."
          }
        />

        {mode === "totp" ? (
          <div className="relative">
            <label htmlFor="two-factor-code" className="sr-only">
              Authenticator code
            </label>
            {/* One real input carries the value; the six boxes only draw it. */}
            <input
              ref={inputRef}
              id="two-factor-code"
              autoFocus
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={DIGITS}
              value={code}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, DIGITS))}
              aria-invalid={!!error}
              className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
            />
            <div aria-hidden className="flex justify-between gap-2">
              {Array.from({ length: DIGITS }).map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "flex h-14 w-11 items-center justify-center rounded-[14px] bg-raised text-[22px] font-semibold text-ink tnum sm:w-12",
                    focused && i === Math.min(code.length, DIGITS - 1) && "outline-1 outline-ink",
                    error && "outline-1 outline-destructive",
                  )}
                >
                  {code[i] ?? ""}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <AuthLabel htmlFor="two-factor-backup">Backup code</AuthLabel>
            <AuthInput
              id="two-factor-backup"
              autoFocus
              autoComplete="one-time-code"
              maxLength={32}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-invalid={!!error}
            />
          </div>
        )}

        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base text-ink-2">
          <Checkbox checked={trustDevice} onCheckedChange={(v) => setTrustDevice(v === true)} />
          Trust this {device} for {trustDays} days
        </label>

        {error && <AuthError>{error}</AuthError>}

        <div className="flex flex-col items-start gap-1">
          <button
            type="button"
            className="min-h-12 rounded-full text-[13px] font-medium text-ink-3 hover:text-ink"
            onClick={() => {
              setMode(mode === "totp" ? "backup" : "totp");
              setCode("");
              setError(null);
            }}
          >
            {mode === "totp" ? "Lost your phone? Use a backup code." : "Use the authenticator app instead."}
          </button>
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-2 pt-16 sm:mt-0 sm:pt-12">
        <Button type="submit" size="lg" className="w-full" disabled={busy || !code.trim()}>
          {busy && <Spinner />}
          Verify
        </Button>
        <button type="button" onClick={onCancel} className="min-h-12 rounded-full text-base font-medium text-ink-2 hover:text-ink">
          Back to sign in
        </button>
      </div>
    </form>
  );
}
