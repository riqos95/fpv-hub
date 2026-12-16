import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const styles = {
  info: { box: "border-accent/30 bg-accent-soft text-foreground", icon: Info, iconClass: "text-accent" },
  success: { box: "border-success/30 bg-success/10 text-foreground", icon: CheckCircle2, iconClass: "text-success" },
  warning: { box: "border-warning/30 bg-warning/10 text-foreground", icon: AlertTriangle, iconClass: "text-warning" },
  danger: { box: "border-danger/30 bg-danger/10 text-foreground", icon: AlertTriangle, iconClass: "text-danger" },
} as const;

export function Alert({
  variant = "info",
  className,
  children,
  ...props
}: ComponentProps<"div"> & { variant?: keyof typeof styles }) {
  const s = styles[variant];
  const Icon = s.icon;
  return (
    <div
      role={variant === "danger" || variant === "warning" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-md border p-3 text-sm", s.box, className)}
      {...props}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", s.iconClass)} aria-hidden />
      <div className="space-y-1">{children}</div>
    </div>
  );
}
