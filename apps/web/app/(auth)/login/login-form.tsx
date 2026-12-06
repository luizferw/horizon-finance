"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { signIn } from "@/lib/auth-client";
import { SESSION_DAYS } from "@/lib/auth-policy";
import { BRAND_SHORT } from "@/lib/brand";
import { TwoFactorChallenge } from "@/components/auth/two-factor-challenge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import {
  AuthError,
  AuthHeader,
  AuthInput,
  AuthLabel,
  PasswordInput,
} from "@/components/auth/auth-ui";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});

type FormValues = z.infer<typeof schema>;

export function LoginForm({ showDemo = false }: { showDemo?: boolean }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [needsCode, setNeedsCode] = useState(false);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    const { data, error } = await signIn.email({
      email: values.email,
      password: values.password,
    });
    if (error) {
      setServerError(
        error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : "Could not sign in. Check your email and password.",
      );
      return;
    }
    // Two-factor accounts get no session from the password alone: the server
    // answers with a redirect flag and the code step takes over.
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
      setNeedsCode(true);
      return;
    }
    enter();
  });

  function enter() {
    router.push("/overview");
    router.refresh();
  }

  if (needsCode) {
    return (
      <TwoFactorChallenge
        trustDays={SESSION_DAYS}
        onVerified={enter}
        onCancel={() => {
          setNeedsCode(false);
          form.reset({ email: form.getValues("email"), password: "" });
        }}
      />
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col">
      <div className="flex flex-col gap-6">
        <AuthHeader
          title={BRAND_SHORT}
          description="Your money, as the bank sees it, with the next 30 days worked out."
        />
        <FieldGroup className="gap-6">
          <Field data-invalid={!!errors.email} className="gap-2">
            <AuthLabel htmlFor="email">Email</AuthLabel>
            <AuthInput
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@email.com"
              aria-invalid={!!errors.email}
              {...form.register("email")}
            />
            {errors.email && <FieldError>{errors.email.message}</FieldError>}
          </Field>

          <Field data-invalid={!!errors.password} className="gap-2">
            <AuthLabel htmlFor="password">Password</AuthLabel>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              {...form.register("password")}
            />
            {errors.password && <FieldError>{errors.password.message}</FieldError>}
          </Field>

          {serverError && <AuthError>{serverError}</AuthError>}
        </FieldGroup>
        {showDemo && (
          <p className="text-[13px] font-medium text-ink-3">
            Demo: <span className="text-ink-2">demo@horizon.local</span> / <span className="text-ink-2">demo1234</span>
          </p>
        )}
      </div>

      <div className="mt-auto pt-16 sm:mt-0 sm:pt-12">
        <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          Sign in
        </Button>
      </div>
    </form>
  );
}
