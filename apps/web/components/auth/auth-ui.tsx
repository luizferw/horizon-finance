"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ViewIcon, ViewOffSlashIcon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/ui/field";
import { HorizonMark } from "@/components/horizon/kit";

/** The mark, a 32px title and one sentence — the top of frames 01 and 15. */
export function AuthHeader({
  title,
  description,
  markSize = 64,
}: {
  title: string;
  description: string;
  markSize?: 40 | 64;
}) {
  return (
    <div className="flex flex-col gap-6">
      <HorizonMark size={markSize} />
      <div className="flex flex-col gap-2">
        <h1 className="text-title text-ink">{title}</h1>
        <p className="text-base text-ink-2">{description}</p>
      </div>
    </div>
  );
}

export function AuthLabel(props: React.ComponentProps<typeof FieldLabel>) {
  return <FieldLabel {...props} className={cn("text-[13px] font-medium text-ink-3", props.className)} />;
}

export const AuthInput = React.forwardRef<HTMLInputElement, React.ComponentProps<typeof Input>>(
  function AuthInput({ className, ...props }, ref) {
    return <Input ref={ref} className={className} {...props} />;
  },
);

export const PasswordInput = React.forwardRef<HTMLInputElement, React.ComponentProps<typeof Input>>(
  function PasswordInput({ className, ...props }, ref) {
    const [show, setShow] = React.useState(false);
    return (
      <div className="relative">
        <AuthInput ref={ref} type={show ? "text" : "password"} className={cn("pr-14", className)} {...props} />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-[14px] text-ink-3 outline-none hover:text-ink focus-visible:text-ink"
        >
          <HugeiconsIcon icon={show ? ViewOffSlashIcon : ViewIcon} className="size-5" />
        </button>
      </div>
    );
  },
);

/** An inline error: danger text, nothing else. */
export function AuthError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-[13px] font-medium text-destructive">
      {children}
    </p>
  );
}
