import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';

/** Knopf mit aufklappendem Menü (schließt bei Klick daneben, Escape oder Auswahl). */
export function ToolbarMenu({ button, label, align = 'left', children, buttonClassName }: {
  button: ReactNode;
  label: string;
  align?: 'left' | 'right';
  buttonClassName: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {if (e.key === 'Escape') setOpen(false);};
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        className={buttonClassName}>
        {button}
      </button>
      {open &&
      <div
        role="menu"
        className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-2 w-60 bg-surface border border-border rounded-xl shadow-2xl shadow-black/40 py-1.5 z-40`}>
          {children(() => setOpen(false))}
        </div>
      }
    </div>);

}

export function MenuHeading({ children }: {children: ReactNode;}) {
  return <p className="px-3 pt-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-text-subtle">{children}</p>;
}

export function MenuItem({ icon, children, onClick, active = false, hint, disabled = false }: {
  icon?: ReactNode;
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors disabled:opacity-50 ${
      active ? 'text-primary' : 'text-text hover:bg-muted'}`}>
      <span className="w-4 h-4 flex items-center justify-center text-text-muted shrink-0">{icon}</span>
      <span className="flex-1 min-w-0">
        {children}
        {hint && <span className="block text-xs text-text-subtle">{hint}</span>}
      </span>
      {active && <Check className="w-4 h-4 shrink-0" />}
    </button>);

}

export function MenuDivider() {
  return <div className="my-1.5 border-t border-border" />;
}
