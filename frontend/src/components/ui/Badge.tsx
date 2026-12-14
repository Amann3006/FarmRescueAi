import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-tight transition-colors",
  {
    variants: {
      variant: {
        default: "bg-brand-forest/10 text-brand-forest",
        green: "bg-emerald-100 text-emerald-800",
        lime: "bg-brand-lime/40 text-brand-forest",
        warning: "bg-amber-100 text-amber-800",
        danger: "bg-red-100 text-red-800",
        neutral: "bg-stone-100 text-stone-700",
        info: "bg-sky-100 text-sky-800",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, className }))} {...props} />
  );
}
