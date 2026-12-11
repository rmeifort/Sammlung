import { ReactNode } from 'react';

interface AdminCardProps {
  children: ReactNode;
  className?: string;
  noPadding?: boolean;
}

export function AdminCard({ children, className = '', noPadding = false }: AdminCardProps) {
  return (
    <div data-ev-id="ev_9356b48c51" className={`bg-surface border border-border rounded-2xl shadow-sm ${
    noPadding ? '' : 'p-6'} ${
    className}`}>
      {children}
    </div>);

}

interface AdminCardHeaderProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function AdminCardHeader({ icon, title, description, action }: AdminCardHeaderProps) {
  return (
    <div data-ev-id="ev_2539417522" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
      <div data-ev-id="ev_13c70f7c0f" className="flex items-center gap-3">
        {icon &&
        <div data-ev-id="ev_4875d7a0c4" className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
            <span data-ev-id="ev_54d7cf3aec" className="text-primary">{icon}</span>
          </div>
        }
        <div data-ev-id="ev_2a189059aa">
          <h2 data-ev-id="ev_bfa049d5d2" className="text-lg font-semibold text-text">{title}</h2>
          {description &&
          <p data-ev-id="ev_26144b221e" className="text-sm text-text-muted mt-0.5">{description}</p>
          }
        </div>
      </div>
      {action && <div data-ev-id="ev_4cd5c2cd5a" className="shrink-0">{action}</div>}
    </div>);

}

interface AdminEmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function AdminEmptyState({ icon, title, description, action }: AdminEmptyStateProps) {
  return (
    <div data-ev-id="ev_03a79a9b83" className="flex flex-col items-center justify-center py-12 text-center">
      <div data-ev-id="ev_442d3cbad6" className="w-16 h-16 bg-muted rounded-2xl flex items-center justify-center mb-4">
        <span data-ev-id="ev_385e38d02e" className="text-text-muted">{icon}</span>
      </div>
      <h3 data-ev-id="ev_9cbc9845db" className="text-lg font-medium text-text mb-1">{title}</h3>
      {description &&
      <p data-ev-id="ev_4ad1fa67e0" className="text-text-muted text-sm max-w-sm">{description}</p>
      }
      {action && <div data-ev-id="ev_bddea44a01" className="mt-4">{action}</div>}
    </div>);

}

interface AdminStatCardProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  subValue?: string;
  trend?: 'up' | 'down' | 'neutral';
  color?: 'default' | 'success' | 'warning' | 'danger';
}

export function AdminStatCard({ icon, label, value, subValue, color = 'default' }: AdminStatCardProps) {
  const colorClasses = {
    default: 'bg-primary/10 text-primary',
    success: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    danger: 'bg-destructive/10 text-destructive'
  };

  return (
    <div data-ev-id="ev_867bd264e6" className="bg-surface border border-border rounded-xl p-4 hover:shadow-md transition-shadow">
      <div data-ev-id="ev_bce97ec6d5" className="flex items-start justify-between mb-3">
        <div data-ev-id="ev_d08b3033f7" className={`w-10 h-10 rounded-lg flex items-center justify-center ${colorClasses[color]}`}>
          {icon}
        </div>
      </div>
      <div data-ev-id="ev_2c3732b784" className="text-2xl font-bold text-text">{value}</div>
      <div data-ev-id="ev_f2c7ac7db1" className="text-sm text-text-muted mt-0.5">{label}</div>
      {subValue &&
      <div data-ev-id="ev_64bb511bb9" className="text-xs text-text-subtle mt-1">{subValue}</div>
      }
    </div>);

}