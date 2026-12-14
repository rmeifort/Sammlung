import { Link } from 'react-router';
import { FileText, Camera, Mail, Music, FolderOpen, ArrowRight, User, Lock } from 'lucide-react';
import profilePhoto from '@/assets/uploads/profile-photo.webp';
import { useAuth } from '@/contexts/AuthContext';
import { useSectionTracking } from '@/hooks/useSectionTracking';
import SiteFooter from '@/components/Site/SiteFooter';

// Define trackable sections
const TRACKED_SECTIONS = [
  { id: 'index-profile', name: 'Profilbereich' },
  { id: 'index-areas', name: 'Bereiche-Navigation' },
];

export default function Index() {
  const { user, fullName } = useAuth();
  
  // Track which sections users actually read
  useSectionTracking(TRACKED_SECTIONS);

  const privateLinks = [
  {
    to: '/fotoalbum',
    icon: Camera,
    title: 'Fotoalbum',
    description: 'Persönliche Einblicke & Momente'
  },
  {
    to: '/musikbox',
    icon: Music,
    title: 'Musikbox',
    description: 'Meine Musiksammlung entdecken'
  },
  {
    to: '/filebox',
    icon: FolderOpen,
    title: 'Filebox',
    description: 'Dateien sicher speichern'
  }];


  return (
    <main className="min-h-screen pt-24 pb-16">
      <div className="max-w-4xl mx-auto px-6">
        {/* Profile Section */}
        <header id="index-profile" className="text-center mb-14">
          <img
          src={profilePhoto}
          alt="Ralf Meifort"
          className="w-[9.6rem] h-[9.6rem] rounded-full object-cover object-top border-2 border-primary/40 ring-2 ring-primary/10 shadow-xl shadow-black/40 mx-auto mb-8" />

          
          <h1 className="text-2xl font-semibold text-text mb-3">
            Ralf Meifort
          </h1>
          
          <p className="text-primary font-medium mb-4">
            Abteilungsleiter Application Services — Financial Markets
          </p>
          
          <p className="text-text-muted text-sm max-w-xl mx-auto leading-relaxed mb-8">
            Mit über 25 Jahren Erfahrung in der Finanz-IT gestalte ich die digitale Zukunft 
            des Handelsplatzbetriebs bei der Finanz Informatik Technologie Service.
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-3 justify-center">
            <Link
            to="/lebenslauf"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors">

              <FileText className="w-4 h-4" />
              Lebenslauf ansehen
              <ArrowRight className="w-4 h-4" />
            </Link>
            
            <Link
            to="/kontakt"
            className="inline-flex items-center gap-2 px-6 py-3 text-text-muted hover:text-text border border-border hover:border-primary/30 rounded-lg transition-colors">

              <Mail className="w-4 h-4" />
              Kontakt aufnehmen
            </Link>
          </div>
        </header>

        {/* Private Areas Section */}
        <section id="index-areas">
          <div className="flex items-center gap-4 mb-6">
            <div className="flex-1 h-px bg-border" />
            <span className="text-sm font-medium text-text-muted">
              {user ? 'Ihre Bereiche' : 'Für Familie & Freunde'}
            </span>
            <div className="flex-1 h-px bg-border" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {privateLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                key={link.to}
                to={user ? link.to : '/anmelden'}
                className="group bg-surface border border-border hover:border-primary/30 rounded-xl p-5 transition-colors">

                  <div className="flex flex-col items-center text-center">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center mb-3">
                      <Icon className="w-5 h-5 text-primary" />
                    </div>
                    <h2 className="font-medium text-text mb-1 group-hover:text-primary transition-colors">
                      {link.title}
                    </h2>
                    <p className="text-text-muted text-sm">
                      {link.description}
                    </p>
                    {!user &&
                    <div className="mt-2 flex items-center gap-1 text-xs text-text-subtle">
                        <Lock className="w-3 h-3" />
                        <span>Anmeldung erforderlich</span>
                      </div>
                    }
                  </div>
                </Link>);

            })}
          </div>

          {/* Login Hint */}
          <div className="mt-8 text-center">
            {!user ?
            <p className="text-sm text-text-muted">
                <Lock className="w-3.5 h-3.5 inline mr-1.5 opacity-60" />
                Private Inhalte nur für eingeladene Gäste —{' '}
                <Link to="/anmelden" className="text-primary underline underline-offset-2 hover:text-primary-muted font-medium">
                  Jetzt anmelden
                </Link>
              </p> :

            <p className="inline-flex items-center gap-2 text-sm text-text-muted">
                <User className="w-4 h-4 text-primary" />
                Willkommen zurück, <span className="text-text font-medium">{fullName ?? user.email?.split('@')[0]}</span>
              </p>
            }
          </div>
        </section>
      </div>

      {/* Footer */}
      <SiteFooter />
    </main>);

}