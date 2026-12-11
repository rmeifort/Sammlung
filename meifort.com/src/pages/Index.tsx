import { Link } from 'react-router';
import { FileText, Camera, Mail, Music, FolderOpen, ArrowRight, User, Lock } from 'lucide-react';
import profilePhoto from '@/assets/uploads/profile-photo.jpg';
import { useAuth } from '@/contexts/AuthContext';
import { useSectionTracking } from '@/hooks/useSectionTracking';

// Define trackable sections
const TRACKED_SECTIONS = [
  { id: 'index-profile', name: 'Profilbereich' },
  { id: 'index-areas', name: 'Bereiche-Navigation' },
];

export default function Index() {
  const { user } = useAuth();
  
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
    <main data-ev-id="ev_7b9308214b" className="min-h-screen pt-24 pb-16">
      <div data-ev-id="ev_ade1184a24" className="max-w-4xl mx-auto px-6">
        {/* Profile Section */}
        <header id="index-profile" data-ev-id="ev_f642981333" className="text-center mb-14">
          <img data-ev-id="ev_c86f3e8d12"
          src={profilePhoto}
          alt="Ralf Meifort"
          className="w-[9.6rem] h-[9.6rem] rounded-full object-cover object-top border-2 border-primary/40 ring-2 ring-primary/10 shadow-xl shadow-black/40 mx-auto mb-8" />

          
          <h1 data-ev-id="ev_e9dbea47ed" className="text-2xl font-semibold text-text mb-3">
            Ralf Meifort
          </h1>
          
          <p data-ev-id="ev_955b52cdae" className="text-primary font-medium mb-4">
            Abteilungsleiter Application Services — Financial Markets
          </p>
          
          <p data-ev-id="ev_c895dc7814" className="text-text-muted text-sm max-w-xl mx-auto leading-relaxed mb-8">
            Mit über 25 Jahren Erfahrung in der Finanz-IT gestalte ich die digitale Zukunft 
            des Handelsplatzbetriebs bei der Finanz Informatik Technologie Service.
          </p>

          {/* CTA Buttons */}
          <div data-ev-id="ev_028c9ddee0" className="flex flex-col sm:flex-row items-center gap-3 justify-center">
            <Link data-ev-id="ev_a9b2c32870"
            to="/lebenslauf"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors">

              <FileText className="w-4 h-4" />
              Lebenslauf ansehen
              <ArrowRight className="w-4 h-4" />
            </Link>
            
            <Link data-ev-id="ev_a63a86310b"
            to="/kontakt"
            className="inline-flex items-center gap-2 px-6 py-3 text-text-muted hover:text-text border border-border hover:border-primary/30 rounded-lg transition-colors">

              <Mail className="w-4 h-4" />
              Kontakt aufnehmen
            </Link>
          </div>
        </header>

        {/* Private Areas Section */}
        <section id="index-areas" data-ev-id="ev_d1daded740">
          <div data-ev-id="ev_8696054deb" className="flex items-center gap-4 mb-6">
            <div data-ev-id="ev_bfa8d6aa86" className="flex-1 h-px bg-border" />
            <span data-ev-id="ev_43698cb8c0" className="text-sm font-medium text-text-muted">
              {user ? 'Ihre Bereiche' : 'Für Familie & Freunde'}
            </span>
            <div data-ev-id="ev_5415aee56c" className="flex-1 h-px bg-border" />
          </div>

          <div data-ev-id="ev_9deffefbf5" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {privateLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link data-ev-id="ev_c1ec15edc9"
                key={link.to}
                to={user ? link.to : '/anmelden'}
                className="group bg-surface border border-border hover:border-primary/30 rounded-xl p-5 transition-colors">

                  <div data-ev-id="ev_0706c3e498" className="flex flex-col items-center text-center">
                    <div data-ev-id="ev_d68c416950" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center mb-3">
                      <Icon className="w-5 h-5 text-primary" />
                    </div>
                    <h2 data-ev-id="ev_5e4b14b9e3" className="font-medium text-text mb-1 group-hover:text-primary transition-colors">
                      {link.title}
                    </h2>
                    <p data-ev-id="ev_25af735483" className="text-text-muted text-sm">
                      {link.description}
                    </p>
                    {!user &&
                    <div data-ev-id="ev_e048fdc280" className="mt-2 flex items-center gap-1 text-xs text-text-subtle">
                        <Lock className="w-3 h-3" />
                        <span data-ev-id="ev_a09bde26c1">Anmeldung erforderlich</span>
                      </div>
                    }
                  </div>
                </Link>);

            })}
          </div>

          {/* Login Hint */}
          <div data-ev-id="ev_a2e6731c4e" className="mt-8 text-center">
            {!user ?
            <p data-ev-id="ev_1e82c75713" className="text-sm text-text-muted">
                <Lock className="w-3.5 h-3.5 inline mr-1.5 opacity-60" />
                Private Inhalte nur für eingeladene Gäste —{' '}
                <Link data-ev-id="ev_d311086429" to="/anmelden" className="text-primary hover:underline font-medium">
                  Jetzt anmelden
                </Link>
              </p> :

            <p data-ev-id="ev_a11c7c0fb2" className="inline-flex items-center gap-2 text-sm text-text-muted">
                <User className="w-4 h-4 text-primary" />
                Willkommen zurück, <span data-ev-id="ev_950bc31349" className="text-text font-medium">{user.email?.split('@')[0]}</span>
              </p>
            }
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer data-ev-id="ev_daf4289422" className="mt-16 py-8 border-t border-border">
        <div data-ev-id="ev_a456e6663a" className="max-w-6xl mx-auto px-6 text-center text-text-subtle text-sm">
          © {new Date().getFullYear()} Ralf Meifort. Alle Rechte vorbehalten.
        </div>
      </footer>
    </main>);

}