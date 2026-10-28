interface StatusBadgeProps {
  label: string;
  variant?: "success" | "accent" | "warning" | "error" | "neutral";
  size?: "xs" | "sm";
}

const VARIANT_CLASSES: Record<
  NonNullable<StatusBadgeProps["variant"]>,
  { wrapper: string; dot: string }
> = {
  success: {
    wrapper: "bg-raven-success/12 text-raven-success border-raven-success/25",
    dot: "bg-raven-success",
  },
  accent: {
    wrapper: "bg-raven-accent/15 text-raven-accent border-raven-accent/30",
    dot: "bg-raven-accent",
  },
  warning: {
    wrapper: "bg-raven-warning/15 text-raven-warning border-raven-warning/30",
    dot: "bg-raven-warning",
  },
  error: {
    wrapper: "bg-raven-error/15 text-raven-error border-raven-error/30",
    dot: "bg-raven-error",
  },
  neutral: {
    wrapper: "bg-raven-elevated text-raven-muted border-raven-border",
    dot: "bg-raven-muted",
  },
};

export function StatusBadge({
  label,
  variant = "success",
  size = "xs",
}: StatusBadgeProps) {
  const styles = VARIANT_CLASSES[variant];
  const sizeClass =
    size === "xs"
      ? "px-2 py-0.5 text-[10px] gap-1.5"
      : "px-2.5 py-0.5 text-[11px] gap-1.5";

  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium leading-none ${styles.wrapper} ${sizeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} />
      <span>{label}</span>
    </span>
  );
}
