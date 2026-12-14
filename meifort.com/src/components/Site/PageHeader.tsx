import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  icon: LucideIcon;
  title: string;
  subtitle?: ReactNode;
  /** Knöpfe rechts (z. B. "Hochladen") */
  actions?: ReactNode;
  id?: string;
  className?: string;
}

/** Einheitlicher Seitenkopf der Bereiche Fotoalbum, Musikbox und Filebox. */
export default function PageHeader({ icon: Icon, title, subtitle, actions, id, className = 'mb-8' }: PageHeaderProps) {
  return (
    <header id={id} className={`flex flex-wrap items-center justify-between gap-4 ${className}`}>
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-11 h-11 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5 text-primary" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-text leading-tight">{title}</h1>
          {subtitle && <p className="text-sm text-text-muted truncate">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
}
