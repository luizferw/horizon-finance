"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { renderSVG } from "uqr";
import { authClient, twoFactor } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

/**
 * Two-factor authentication (TOTP) for the settings screen.
 *
 * Deliberately plain and self-contained: the web UI is about to be redesigned,
 * and everything about 2FA lives here so it can be restyled without touching
 * the flows. Every step goes through better-auth's twoFactor endpoints:
 *
 * - enable: password → secret + QR → a correct code turns it on (the plugin
 *   keeps it off until then) → backup codes, shown once → other sessions are
 *   signed out, so a device that never saw a code does not stay in.
 * - disable: password and a current code (or a backup code); the server
 *   enforces the code too, not just this form.
 * - new backup codes: password; the old ones stop working.
 */
export function TwoFactorSettings({ enabled }: { enabled: boolean }) {
  return enabled ? <EnabledPanel /> : <EnrolPanel />;
}

type EnrolStep =
  | { kind: "idle" }
  | { kind: "scan"; totpURI: string; backupCodes: string[] }
  | { kind: "done"; backupCodes: string[] };

function EnrolPanel() {
  const router = useRouter();
  const [step, setStep] = useState<EnrolStep>({ kind: "idle" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error: failed } = await twoFactor.enable({ password });
    setBusy(false);
    setPassword("");
    if (failed || !data) {
      setError(messageFor(failed?.status, "Wrong password."));
      return;
    }
    setStep({ kind: "scan", totpURI: data.totpURI, backupCodes: data.backupCodes });
  }

  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    if (step.kind !== "scan") return;
    setBusy(true);
    setError(null);
    const { error: failed } = await twoFactor.verifyTotp({ code: code.trim() });
    if (failed) {
      setBusy(false);
      setError(messageFor(failed.status, "That code did not match. Check the time on your phone and try again."));
      return;
    }
    // Every other device signed in before 2FA existed would otherwise keep its
    // session for up to 90 days without ever having shown a code.
    await authClient.revokeOtherSessions();
    setBusy(false);
    setCode("");
    setStep({ kind: "done", backupCodes: step.backupCodes });
  }

  if (step.kind === "done") {
    return (
      <div className="flex flex-col gap-5">
        <p className="text-base text-ink-2">
          Two-factor authentication is on. Other devices were signed out.
        </p>
        <BackupCodes codes={step.backupCodes} />
        <Button size="sm" className="self-start" onClick={() => router.refresh()}>
          I saved my backup codes
        </Button>
      </div>
    );
  }

  if (step.kind === "scan") {
    const secret = secretOf(step.totpURI);
    return (
      <form onSubmit={confirm} className="flex flex-col gap-5">
        <p className="text-base text-ink-2">
          Scan this with your authenticator app (1Password, Google Authenticator,
          Aegis…), then enter the code it shows.
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL, nothing to optimise */}
        <img
          src={`data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(step.totpURI))}`}
          alt="QR code for your authenticator app"
          className="size-48 rounded-[24px] bg-white p-3"
        />
        {secret && (
          <p className="text-base text-ink-2">
            Can&apos;t scan? Enter this key by hand:{" "}
            <code className="font-amount break-all select-all">{secret}</code>
          </p>
        )}
        <div className="max-w-xs space-y-2">
          <Label htmlFor="two-factor-confirm">Code from the app</Label>
          <Input
            id="two-factor-confirm"
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
        {error && <ErrorLine>{error}</ErrorLine>}
        <div className="flex gap-2">
          <Button type="submit" size="sm" className="self-start" disabled={busy || code.trim().length !== 6}>
            {busy && <Spinner />} Turn on
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setStep({ kind: "idle" });
              setError(null);
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={start} className="flex flex-col gap-5">
      <p className="text-base text-ink-2">
        Off. Sign-in asks only for your password.
      </p>
      <PasswordField id="two-factor-enable-password" value={password} onChange={setPassword} />
      {error && <ErrorLine>{error}</ErrorLine>}
      <Button type="submit" size="sm" className="self-start" disabled={busy || !password}>
        {busy && <Spinner />} Set up two-factor authentication
      </Button>
    </form>
  );
}

function EnabledPanel() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codesPassword, setCodesPassword] = useState("");
  const [freshCodes, setFreshCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function disable(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    // `code` is not in the plugin's own body type: the server hook in
    // lib/auth.ts requires it before the plugin runs.
    const { error: failed } = await twoFactor.disable({
      password,
      code: code.trim(),
    } as { password: string });
    setBusy(false);
    if (failed) {
      setError(messageFor(failed.status, "Wrong password or code."));
      return;
    }
    setPassword("");
    setCode("");
    router.refresh();
  }

  async function regenerate(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error: failed } = await twoFactor.generateBackupCodes({
      password: codesPassword,
    });
    setBusy(false);
    setCodesPassword("");
    if (failed || !data) {
      setError(messageFor(failed?.status, "Wrong password."));
      return;
    }
    setFreshCodes(data.backupCodes);
  }

  return (
    <div className="flex flex-col gap-8">
      <p className="text-base text-ink-2">
        On. Sign-in asks for a code from your authenticator app after the password.
      </p>

      <form onSubmit={regenerate} className="flex flex-col gap-4">
        <h3 className="text-heading text-ink">New backup codes</h3>
        <p className="text-base text-ink-2">
          Replaces your backup codes; the old ones stop working.
        </p>
        {freshCodes ? (
          <BackupCodes codes={freshCodes} />
        ) : (
          <>
            <PasswordField
              id="two-factor-codes-password"
              value={codesPassword}
              onChange={setCodesPassword}
            />
            <Button type="submit" size="sm" className="self-start" variant="outline" disabled={busy || !codesPassword}>
              Generate new backup codes
            </Button>
          </>
        )}
      </form>

      <form onSubmit={disable} className="flex flex-col gap-4">
        <h3 className="text-heading text-ink">Turn off</h3>
        <PasswordField id="two-factor-disable-password" value={password} onChange={setPassword} />
        <div className="max-w-xs space-y-2">
          <Label htmlFor="two-factor-disable-code">Authenticator code or backup code</Label>
          <Input
            id="two-factor-disable-code"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
        <Button
          type="submit"
          size="sm"
          variant="destructive"
          disabled={busy || !password || !code.trim()}
        >
          {busy && <Spinner />} Turn off two-factor authentication
        </Button>
      </form>

      {error && <ErrorLine>{error}</ErrorLine>}
    </div>
  );
}

function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className="space-y-2">
      <p className="text-base text-ink-2">
        Backup codes, shown only now. Each one signs you in once if you lose your
        phone. Keep them somewhere safe, away from this device.
      </p>
      <ul className="grid max-w-sm grid-cols-2 gap-2 rounded-[24px] bg-raised p-[18px] font-mono text-base tracking-wide text-ink select-all">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

function PasswordField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="max-w-xs space-y-2">
      <Label htmlFor={id}>Password</Label>
      <Input
        id={id}
        type="password"
        autoComplete="current-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function ErrorLine({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-[13px] font-medium text-destructive">
      {children}
    </p>
  );
}

function messageFor(status: number | undefined, fallback: string): string {
  if (status === 429) return "Too many attempts. Wait a minute and try again.";
  // Sensitive changes need a recent sign-in (better-auth's freshAge, one day).
  if (status === 403) return "For this change, sign out and sign in again first.";
  return fallback;
}

/** The base32 key inside an otpauth:// URI, for entering it by hand. */
function secretOf(totpURI: string): string | null {
  try {
    return new URL(totpURI).searchParams.get("secret");
  } catch {
    return null;
  }
}
