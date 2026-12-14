import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import SiteFooter from '@/components/Site/SiteFooter';

/** Rahmen für Textseiten wie Impressum und Datenschutzerklärung. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen pt-24 pb-16">
      <div className="max-w-3xl mx-auto px-6">
        <Link to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>
        <h1 className="text-2xl font-semibold text-text mb-8">{title}</h1>
        <div className="space-y-8 text-text-muted text-sm leading-relaxed">{children}</div>
      </div>
      <SiteFooter />
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-text">{title}</h2>
      {children}
    </section>
  );
}
