import { Link, useLocation } from 'react-router';
import { Menu, X, LogIn, LogOut, User, Shield, Home, FileText, Image, Music, Mail, FolderOpen } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const { user, loading, isAdmin, signOut } = useAuth();

  const links = [
    { href: '/', label: 'Start', icon: Home },
    { href: '/lebenslauf', label: 'Lebenslauf', icon: FileText },
    { href: '/fotoalbum', label: 'Fotoalbum', icon: Image },
    { href: '/musikbox', label: 'Musikbox', icon: Music },
    { href: '/filebox', label: 'Filebox', icon: FolderOpen },
    { href: '/kontakt', label: 'Kontakt', icon: Mail }
  ];


  const isActive = (path: string) => location.pathname === path;

  return (
    <nav data-ev-id="ev_0849c90b02" className="fixed top-0 left-0 right-0 z-50 bg-surface/80 backdrop-blur-lg border-b border-border">
			<div data-ev-id="ev_1c4bfcd6f6" className="max-w-6xl mx-auto px-6">
				<div data-ev-id="ev_e23a39621b" className="flex items-center justify-between h-16">
					<Link to="/" className="font-serif text-xl font-semibold text-primary">
						RM
					</Link>

					{/* Desktop Navigation */}
					<div data-ev-id="ev_70dc17e373" className="hidden md:flex items-center gap-6">
						{links.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  to={link.href}
                  className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-1.5 ${
                    isActive(link.href) ? 'text-primary' : 'text-text-muted'
                  }`}>
                  <Icon className="w-4 h-4" />
                  {link.label}
                </Link>
              );
            })}

						{/* Admin Link */}
						{isAdmin &&
            <Link
              to="/admin"
              className={`text-sm font-medium transition-colors hover:text-primary flex items-center gap-1 ${
              isActive('/admin') ? 'text-primary' : 'text-text-muted'}`
              }>

								<Shield className="w-4 h-4" />
								Admin
							</Link>
            }

						{/* Auth Button */}
						{!loading &&
            <>
								{user ?
              <div data-ev-id="ev_4d7d7ddc7d" className="flex items-center gap-4">
										<span data-ev-id="ev_ac444cdf13" className="text-text-muted text-sm flex items-center gap-2">
											<User className="w-4 h-4" />
											{user.email?.split('@')[0]}
										</span>
										<button data-ev-id="ev_ea0228f7b8"
                onClick={signOut}
                className="flex items-center gap-2 text-sm font-medium text-text-muted hover:text-primary transition-colors">

											<LogOut className="w-4 h-4" />
											Abmelden
										</button>
									</div> :

              <Link
                to="/anmelden"
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-lg hover:bg-primary-muted transition-colors">

										<LogIn className="w-4 h-4" />
										Anmelden
									</Link>
              }
							</>
            }
					</div>

					{/* Mobile Menu Button */}
					<button data-ev-id="ev_34e2f281a5"
          className="md:hidden p-2 text-text-muted hover:text-primary transition-colors"
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Menu">

						{isOpen ? <X size={24} /> : <Menu size={24} />}
					</button>
				</div>

				{/* Mobile Navigation */}
				{isOpen &&
        <div data-ev-id="ev_81c6d541e0" className="md:hidden py-4 border-t border-border">
						<div data-ev-id="ev_f33352c3b0" className="flex flex-col gap-4">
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
            <div data-ev-id="ev_352a23d077" className="pt-4 border-t border-border">
									{user ?
              <div data-ev-id="ev_ff7d852c9a" className="flex flex-col gap-2">
											<span data-ev-id="ev_9a6437dc11" className="text-text-muted text-sm">{user.email}</span>
											<button data-ev-id="ev_73063366e8"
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