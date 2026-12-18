import { Slot } from "radix-ui";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
const styles = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors",
  {
    variants: { variant: { default: "primary", outline: "outline-btn" } },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  asChild = false,
  variant,
  className,
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "default" | "outline";
}) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp className={twMerge(styles({ variant }), className)} {...props} />
  );
}
