import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

/**
 * Every button is a pill. `default` is the one white primary action a screen
 * gets; `secondary`/`outline` are the quiet raised pill; `destructive` is
 * danger-coloured text on the quiet pill. Small sizes keep a 48px hit area
 * through an invisible outset, so the drawing can be smaller than the target.
 */
const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-full border border-transparent font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-[var(--duration-micro)] outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:not-aria-[haspopup]:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 aria-invalid:text-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-ink text-black hover:bg-ink/90",
        outline: "bg-raised text-ink hover:bg-soft aria-expanded:bg-soft",
        secondary: "bg-raised text-ink hover:bg-soft aria-expanded:bg-soft",
        ghost: "text-ink-2 hover:bg-raised hover:text-ink aria-expanded:bg-raised aria-expanded:text-ink",
        destructive: "bg-raised text-destructive hover:bg-soft",
        link: "rounded-sm text-ink-2 underline-offset-4 hover:text-ink hover:underline",
      },
      size: {
        default: "h-12 gap-2 px-5 text-[15px]",
        xs: "h-8 gap-1 px-3 text-xs after:absolute after:-inset-2 after:content-['']",
        sm: "h-[42px] gap-1.5 px-4 text-[13px] after:absolute after:-inset-[3px] after:content-['']",
        lg: "h-14 gap-2 px-6 text-base",
        icon: "size-12",
        "icon-xs": "size-8 after:absolute after:-inset-2 after:content-[''] [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-10 after:absolute after:-inset-1 after:content-['']",
        "icon-lg": "size-14 [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
