import type { ReactNode } from "react";
import type { SeverityLabel } from "@shared/types";
import { severityStyles } from "@/lib/format";

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export function Card({
  children,
  className,
  as: Tag = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "article" | "div";
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn("rounded-xl border border-border bg-card text-card-foreground", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHeader({
  icon,
  title,
  meta,
  id,
}: {
  icon?: ReactNode;
  title: string;
  meta?: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        {icon && <span className="shrink-0 text-primary">{icon}</span>}
        <h2 id={id} className="min-w-0 font-serif text-lg font-semibold tracking-tight text-balance break-words">
          {title}
        </h2>
      </div>
      {meta && <div className="flex flex-wrap items-center gap-2">{meta}</div>}
    </div>
  );
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold uppercase tracking-wide",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SeverityBadge({ label, children }: { label: SeverityLabel; children?: ReactNode }) {
  return <Badge className={severityStyles[label]}>{children ?? label}</Badge>;
}

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "outline" | "ghost" | "danger";
}) {
  const variants = {
    primary: "bg-primary text-primary-foreground border-primary hover:opacity-90",
    outline: "bg-card text-foreground border-border hover:bg-muted",
    ghost: "bg-transparent text-foreground border-transparent hover:bg-muted",
    danger: "bg-sev-critical text-primary-foreground border-sev-critical hover:opacity-90",
  };
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
