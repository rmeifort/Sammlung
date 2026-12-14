import { Link, useLocation } from 'react-router';
import { Menu, X, LogIn, LogOut, Shield, Home, FileText, Image, Music, Mail, FolderOpen, KeyRound, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';

/** Initialen aus dem Namen (sonst aus der E-Mail-Adresse) */
function initials(name: string | null, email: string | undefined): string {
  const source = name?.trim() || email?.split('@')[0] || '?';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const { user, loading, isAdmin, fullName, signOut } = useAuth();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const displayName = fullName ?? user?.email?.split('@')[0] ?? '';

  // Menüs beim Seitenwechsel schließen
  useEffect(() => {
    setUserMenuOpen(false);
    setIsOpen(false);
  }, [location.pathname]);

  // Benutzermenü bei Klick daneben oder Escape schließen
  useEffect(() => {
    if (!userMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {if (e.key === 'Escape') setUserMenuOpen(false);};
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [userMenuOpen]);

  const links = [
    { href: '/', label: 'Start', icon: Home },
    { href: '/lebenslauf', label: 'Lebenslauf', icon: FileText },
    { href: '/fotoalbum', label: 'Fotoalbum', icon: Image },
    { href: '/musikbox', label: 'Musikbox', icon: Music },
    { href: '/filebox', label: 'Filebox', icon: FolderOpen },
    { href: '/kontakt', label: 'Kontakt', icon: Mail }
  ];


  const isActive = (path: string) => location.pathname === path;
  const currentLabel =
  links.find((l) => isActive(l.href))?.label ?? (
  isActive('/admin') ? 'Administration' : 'Ralf Meifort');

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-surface/80 backdrop-blur-lg border-b border-border">
			<div className="max-w-6xl mx-auto px-6">
				{/* Dreispaltig: links Seitenname (Handy), Mitte Navigation, rechts Benutzermenü */}
				<div className="grid grid-cols-[1fr_auto_1fr] items-center h-16">
					<div className="min-w-0">
						<span className="lg:hidden text-sm font-medium text-text truncate">{currentLabel}</span>
					</div>

					{/* Desktop-Navigation, mittig */}
					<div className="hidden lg:flex col-start-2 items-center gap-1 bg-muted/30 border border-border/70 rounded-full p-1">
						{links.map((link) => {
              const Icon = link.icon;
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  to={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`text-sm font-medium transition-all flex items-center gap-1.5 px-3.5 py-1.5 rounded-full ${
                  active ? 'bg-primary/15 text-primary' : 'text-text-muted hover:text-text hover:bg-surface/60'}`
                  }>
                  <Icon className="w-4 h-4" />
                  {link.label}
                </Link>);

            })}
					</div>

					<div className="col-start-3 flex items-center justify-end gap-2">
						<div className="hidden lg:block">
						{/* Benutzermenü */}
						{!loading && (user ?
            <div className="relative" ref={userMenuRef}>
                <button
                onClick={() => setUserMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                title={displayName}
                className={`flex items-center gap-1.5 rounded-full pl-0.5 pr-2 py-0.5 border transition-colors ${
                userMenuOpen || isActive('/admin') ? 'border-primary/50' : 'border-border hover:border-primary/40'}`}>
                  <span className="w-8 h-8 rounded-full bg-primary/15 text-primary text-xs font-semibold flex items-center justify-center">
                    {initials(fullName, user.email)}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 text-text-muted transition-transform ${userMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {userMenuOpen &&
              <div role="menu" className="absolute right-0 top-12 w-64 bg-surface border border-border rounded-xl shadow-2xl shadow-black/40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-border">
                      <p className="text-sm font-medium text-text truncate">{displayName}</p>
                      <p className="text-xs text-text-muted truncate">{user.email}</p>
                    </div>
                    <div className="py-1">
                      {isAdmin &&
                  <Link role="menuitem" to="/admin" className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-text-muted hover:text-text hover:bg-muted transition-colors">
                          <Shield className="w-4 h-4" />
                          Administration
                        </Link>
                  }
                      <Link role="menuitem" to="/passwort-aendern" className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-text-muted hover:text-text hover:bg-muted transition-colors">
                        <KeyRound className="w-4 h-4" />
                        Passwort ändern
                      </Link>
                      <button
                    role="menuitem"
                    onClick={() => {setUserMenuOpen(false);signOut();}}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-text-muted hover:text-text hover:bg-muted transition-colors">
                        <LogOut className="w-4 h-4" />
                        Abmelden
                      </button>
                    </div>
                  </div>
              }
              </div> :

            <Link
              to="/anmelden"
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-lg hover:bg-primary-muted transition-colors">
                <LogIn className="w-4 h-4" />
                Anmelden
              </Link>)
            }
						</div>

						{/* Menüknopf (Handy) */}
						<button
            className="lg:hidden p-2 -mr-2 text-text-muted hover:text-primary transition-colors"
            onClick={() => setIsOpen(!isOpen)}
            aria-label="Menü">
							{isOpen ? <X size={24} /> : <Menu size={24} />}
						</button>
					</div>
				</div>

				{/* Mobile Navigation */}
				{isOpen &&
        <div className="lg:hidden py-4 border-t border-border">
						<div className="flex flex-col gap-4">
							{links.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  to={link.href}
                  className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-2 ${
                    isActive(link.href) ? 'text-primary' : 'text-text-muted'
                  }`}
                  onClick={() => setIsOpen(false)}>
                  <Icon className="w-4 h-4" />
                  {link.label}
                </Link>
              );
            })}

							{/* Mobile Admin Link */}
							{isAdmin &&
            <Link
              to="/admin"
              className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-2 ${
              isActive('/admin') ? 'text-primary' : 'text-text-muted'}`
              }
              onClick={() => setIsOpen(false)}>

									<Shield className="w-4 h-4" />
									Administration
								</Link>
            }

							{/* Mobile Auth */}
							{!loading &&
            <div className="pt-4 border-t border-border">
									{user ?
              <div className="flex flex-col gap-2">
											<div className="flex items-center gap-3 mb-2">
												<span className="w-9 h-9 rounded-full bg-primary/15 text-primary text-xs font-semibold flex items-center justify-center shrink-0">
													{initials(fullName, user.email)}
												</span>
												<div className="min-w-0">
													<p className="text-sm font-medium text-text truncate">{displayName}</p>
													<p className="text-xs text-text-muted truncate">{user.email}</p>
												</div>
											</div>
											<Link
                  to="/passwort-aendern"
                  className="flex items-center gap-2 text-sm font-medium text-text-muted hover:text-primary transition-colors"
                  onClick={() => setIsOpen(false)}>
												<KeyRound className="w-4 h-4" />
												Passwort ändern
											</Link>
											<button
                onClick={() => {
                  signOut();
                  setIsOpen(false);
                }}
                className="flex items-center gap-2 text-sm font-medium text-text-muted hover:text-primary transition-colors">

												<LogOut className="w-4 h-4" />
												Abmelden
											</button>
										</div> :

              <Link
                to="/anmelden"
                className="flex items-center gap-2 text-sm font-medium text-primary"
                onClick={() => setIsOpen(false)}>

											<LogIn className="w-4 h-4" />
											Anmelden
										</Link>
              }
								</div>
            }
						</div>
					</div>
        }
			</div>
		</nav>);

}