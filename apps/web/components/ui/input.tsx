import * as React from "react"

import { cn } from "@/lib/utils"

/** A 52px raised field, radius 14, no border; focus draws an ink outline. */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-[52px] w-full min-w-0 px-4 transition-[outline-color] outline-none file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-ink disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 [color-scheme:dark] rounded-[14px] border-0 bg-raised text-base text-ink placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ink aria-invalid:outline-2 aria-invalid:outline-destructive [&::-webkit-date-and-time-value]:m-0 [&::-webkit-date-and-time-value]:min-h-0 [&::-webkit-date-and-time-value]:text-left [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:p-0",
        className
      )}
      {...props}
    />
  )
}

export { Input }
