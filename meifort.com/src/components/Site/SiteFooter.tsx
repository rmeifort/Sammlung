import { Link } from 'react-router';

/** Gemeinsame Fußzeile aller Seiten – mit den Pflichtlinks Impressum und Datenschutz. */
export default function SiteFooter({ className = 'border-border' }: { className?: string }) {
  return (
    <footer className={`mt-16 py-8 border-t ${className}`}>
      <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-center gap-x-6 gap-y-2 text-text-subtle text-sm">
        <span>© {new Date().getFullYear()} Ralf Meifort. Alle Rechte vorbehalten.</span>
        <nav className="flex gap-4" aria-label="Rechtliches">
          <Link to="/impressum" className="hover:text-text transition-colors">Impressum</Link>
          <Link to="/datenschutz" className="hover:text-text transition-colors">Datenschutz</Link>
        </nav>
      </div>
    </footer>
  );
}
