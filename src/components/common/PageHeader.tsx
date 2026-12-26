import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  backTo?: string;
  backLabel?: string;
}

export function PageHeader({ title, subtitle, actions, backTo, backLabel = "返回" }: PageHeaderProps) {
  return (
    <header className="page-header">
      {backTo && (
        <Link to={backTo} className="icon-btn solid shrink-0" aria-label={backLabel}>
          <ArrowLeft size={20} />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="page-header-title truncate">{title}</h1>
        {subtitle && <p className="page-header-subtitle truncate">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </header>
  );
}
