"use client";

import { useState } from "react";
import { twoFactor } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { AuthError, AuthHeader, AuthInput, AuthLabel } from "@/components/auth/auth-ui";

/**
 * The second step of sign-in, shown after a correct password when the account
 * has two-factor authentication on. Self-contained on purpose: the sign-in
 * screen only decides when to show it, so a redesign can restyle it alone.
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
  const [mode, setMode] = useState<"totp" | "backup">("totp");
  const [code, setCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
          : "That code did not work. Sign in again if this keeps happening.",
      );
      return;
    }
    onVerified();
  }

  return (
    <div className="space-y-8">
      <AuthHeader
        title="Two-factor code"
        description={
          mode === "totp"
            ? "Enter the six-digit code from your authenticator app."
            : "Enter one of your backup codes. Each one works once."
        }
      />
      <form onSubmit={submit} noValidate>
        <FieldGroup>
          <Field>
            <AuthLabel htmlFor="two-factor-code">
              {mode === "totp" ? "Authenticator code" : "Backup code"}
            </AuthLabel>
            <AuthInput
              id="two-factor-code"
              autoFocus
              autoComplete="one-time-code"
              inputMode={mode === "totp" ? "numeric" : "text"}
              maxLength={mode === "totp" ? 6 : 32}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>

          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={trustDevice}
              onChange={(e) => setTrustDevice(e.target.checked)}
            />
            Trust this device for {trustDays} days
          </label>

          {error && <AuthError>{error}</AuthError>}

          <Button type="submit" className="h-11 w-full text-sm" disabled={busy || !code.trim()}>
            {busy && <Spinner />}
            Verify
          </Button>
        </FieldGroup>
      </form>

      <div className="flex flex-wrap justify-between gap-3 text-sm text-muted-foreground">
        <button
          type="button"
          className="underline-offset-4 hover:text-foreground hover:underline"
          onClick={() => {
            setMode(mode === "totp" ? "backup" : "totp");
            setCode("");
            setError(null);
          }}
        >
          {mode === "totp" ? "Use a backup code" : "Use the authenticator app"}
        </button>
        <button
          type="button"
          className="underline-offset-4 hover:text-foreground hover:underline"
          onClick={onCancel}
        >
          Back to sign in
        </button>
      </div>
    </div>
  );
}
