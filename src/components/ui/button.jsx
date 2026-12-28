import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-[transform,color,background-color,border-color,box-shadow,opacity] duration-150 active:scale-[0.975] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-0 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm",
        destructive:
          "bg-destructive/12 text-destructive border border-destructive/25 hover:bg-destructive/18",
        outline:
          "border border-border bg-card/60 text-foreground backdrop-blur-sm hover:bg-muted hover:border-border",
        secondary:
          "bg-muted text-foreground hover:bg-muted/70",
        ghost: "text-muted-foreground hover:bg-muted hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-lg px-3 text-[13px]",
        lg: "h-12 rounded-2xl px-6 text-[15px]",
        icon: "h-9 w-9 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Button = React.forwardRef(
  /**
   * @param {React.ComponentPropsWithoutRef<"button"> & {
   *   variant?: import("class-variance-authority").VariantProps<typeof buttonVariants>["variant"],
   *   size?: import("class-variance-authority").VariantProps<typeof buttonVariants>["size"],
   *   asChild?: boolean
   * }} props
   * @param {React.ForwardedRef<HTMLButtonElement>} ref
   */
  ({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return (
    (<Comp
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      {...props} />)
  );
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }