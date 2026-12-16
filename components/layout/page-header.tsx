import type { ReactNode } from "react";
import type { AuthRole } from "../../features/auth/types";

type PageHeaderProps = {
  role: AuthRole;
  variant: "admin" | "workspace";
  title: string;
  description: string;
  headingId?: string;
  actions?: ReactNode;
  children?: ReactNode;
};

export function PageHeader({ role, variant, title, description, headingId, actions, children }: PageHeaderProps) {
  const className = variant === "admin" ? "admin-header" : "workspace-intro";

  return (
    <header className={className} data-role={role}>
      <div>
        <h1 id={headingId}>{title}</h1>
        <p>{description}</p>
        {children}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}
