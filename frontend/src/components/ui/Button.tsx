import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-brand-forest text-white hover:bg-[#0F4022] shadow-sm active:scale-[0.99]",
        secondary:
          "bg-brand-green text-white hover:bg-[#138A3E] shadow-sm active:scale-[0.99]",
        accent:
          "bg-brand-lime text-brand-text hover:bg-[#93D826] shadow-sm active:scale-[0.99]",
        outline:
          "border border-[#CBD6CE] bg-white text-brand-text hover:bg-brand-cream hover:border-brand-forest/40",
        ghost: "text-brand-text hover:bg-brand-forest/5",
        danger: "bg-brand-danger text-white hover:bg-red-700 shadow-sm",
      },
      size: {
        sm: "h-9 px-3.5 text-xs",
        md: "h-10 px-4 py-2",
        lg: "h-12 px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";
