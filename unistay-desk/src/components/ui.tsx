import Link from "next/link";
import type { ReactNode } from "react";
import { Building2, ArrowUpRight, Inbox } from "lucide-react";
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/desk" className="brand" aria-label="UniStay Desk home">
      <span className="brand-mark">
        <Building2 size={21} strokeWidth={1.85} />
      </span>
      <span className="brand-text">
        <span className="brand-name">
          UniStay<span className="brand-light"> Desk</span>
        </span>
        {!compact && <small>RESIDENT OPERATIONS</small>}
      </span>
    </Link>
  );
}
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow ?? "UNISTAY BOYS PG"}</p>
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {action}
    </header>
  );
}
export function Panel({
  title,
  description,
  children,
  action,
  className = "",
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="panel-heading">
          <div>
            <h2>{title}</h2>
            {description && <p className="muted small">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Inbox size={26} />
      </span>
      <h3>{title}</h3>
      <p className="muted">{description}</p>
      {action}
    </div>
  );
}
export function Badge({ value }: { value: string | null }) {
  const display: Record<string, string> = {
    active: "Active",
    on_notice: "On notice",
    moved_out: "Moved out",
    notice_period: "On notice",
    vacant: "Vacant",
    occupied: "Occupied",
    unconfigured: "Unconfigured",
    available: "Available",
    full: "Full",
    admin: "Owner",
    warden: "Warden",
  };
  return (
    <span className={`badge ${value ?? ""}`}>
      {display[value ?? ""] ?? value ?? "—"}
    </span>
  );
}
export function TextLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="text-link">
      {children}
      <ArrowUpRight size={15} />
    </Link>
  );
}
export function Field({
  label,
  name,
  children,
  hint,
  required = false,
}: {
  label: string;
  name: string;
  children: ReactNode;
  hint?: string;
  required?: boolean;
}) {
  return (
    <div className="field">
      <label htmlFor={name}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
