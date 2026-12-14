import { useState } from 'react';
import { Link } from 'react-router';
import {
  Briefcase, GraduationCap, MapPin, Phone, Mail, Calendar, Building2, Download,
  Linkedin, Lock, LogIn, Loader2 } from
'lucide-react';
import profilePhoto from '@/assets/uploads/profile-photo.webp';
import { useSectionTracking } from '@/hooks/useSectionTracking';
import SiteFooter from '@/components/Site/SiteFooter';
import {
  usePrivateContact, PUBLIC_CONTACT, formatAddress, mapsUrl, downloadPrivateDocument } from
'@/hooks/usePrivateContact';

interface Experience {
  id: string;
  /** Zeitraum als MM/JJJJ; end = null bedeutet "heute" */
  start: string;
  end: string | null;
  title: string;
  company: string;
  description: string;
  highlights?: string[];
}

// Jede Station hat eine id für die Abschnitts-Statistik (Admin → Statistik)
const experiences: Experience[] = [
{
  id: 'exp-abteilungsleiter-fi-ts',
  start: '10/2019', end: null,
  title: 'Abteilungsleiter Application Services Financial Markets',
  company: 'Finanz Informatik Technologie Service GmbH & Co. KG',
  description: 'Entwicklung, Aufbau, Betrieb, Weiterentwicklung und Standardisierung von Anwendungsservices für Handelsapplikationen',
  highlights: [
  'Fachliche Beratung in Umsetzungsprojekten und Design-/Entwicklungsphase',
  'Konzeption des technischen Lösungsdesigns',
  'Technische Weiterentwicklung der Anwendungsservices',
  'Modernisierung der Application Services hin zu Microservice-Architekturen und containerisiertem Betrieb auf Kubernetes – für skalierbare, automatisiert bereitgestellte und hochverfügbare Handelsapplikationen',
  '2nd & 3rd Level Support bei Störungen']
},
{
  id: 'exp-referent-gf',
  start: '10/2017', end: '09/2019',
  title: 'Referent der Geschäftsführung für Unternehmensentwicklung',
  company: 'Finanz Informatik Technologie Service GmbH & Co. KG',
  description: 'Unterstützung und Beratung der Geschäftsführung bei konzeptionellen, strategischen und operativen Fragestellungen',
  highlights: [
  'Unterstützung und Koordination des Strategieprozesses',
  'Erstellung von Analysen und betriebswirtschaftlichen Auswertungen',
  'Leitung und Durchführung von Kunden- und Sonderprojekten']
},
{
  id: 'exp-bereichsleiter-risk',
  start: '10/2015', end: '09/2017',
  title: 'Bereichsleiter Application Services Financial Markets & Risk Management',
  company: 'Finanz Informatik Technologie Service GmbH & Co. KG',
  description: 'Entwicklung, Aufbau, Betrieb und Standardisierung von Anwendungsservices für Handelsapplikationen und Enterprise Risk Management',
  highlights: [
  'Product Owner und LifeCycle Management für Middleware-Produkte',
  'Entwicklung und Bereitstellung von Standardverfahren',
  'Bereitstellung von betriebsunterstützenden Tools']
},
{
  id: 'exp-bereichsleiter-dc',
  start: '10/2013', end: '09/2015',
  title: 'Bereichsleiter Data Center Customer Services',
  company: 'Finanz Informatik Technologie Service GmbH & Co. KG',
  description: 'Fortführung der Aufgaben nach dem Change of Control nach der Auslagerung der IT der LBBW zur FI-TS'
},
{
  id: 'exp-direktor-lbbw',
  start: '07/2013', end: '09/2013',
  title: 'Direktor Data Center Customer Services',
  company: 'Landesbank Baden-Württemberg',
  description: 'Verantwortlich für Kundenmanagement zu Entwicklungseinheiten, Töchtern und End-User'
},
{
  id: 'exp-stv-direktor-fm',
  start: '01/2010', end: '07/2013',
  title: 'stv. Direktor Application Services Financial Markets',
  company: 'Landesbank Baden-Württemberg',
  description: 'Verantwortlich für das Applikationsmanagement im Financial-Markets-Umfeld'
},
{
  id: 'exp-stv-direktor-oss',
  start: '01/2006', end: '12/2009',
  title: 'stv. Direktor Open System Services',
  company: 'Landesbank Baden-Württemberg',
  description: 'Verantwortlich für den Infrastruktur- und Applikationsbetrieb im Financial-Markets-Umfeld'
},
{
  id: 'exp-gruppenleiter-swlb',
  start: '03/2002', end: '07/2005',
  title: 'Gruppenleiter Open Systems',
  company: 'Südwestdeutsche Landesbank',
  description: 'Plattformverantwortung für Windows, Solaris und DEC Alpha'
},
{
  id: 'exp-consultant-sybase',
  start: '01/2000', end: '06/2001',
  title: 'Consultant',
  company: 'Sybase',
  description: 'Management-Berater im DBMS-Architektur- und Infrastrukturumfeld'
},
{
  id: 'exp-sysadmin-swlb',
  start: '10/1997', end: '12/1999',
  title: 'Systemadministrator',
  company: 'Südwestdeutsche Landesbank',
  description: 'Administrator für Handelssysteme in der Abteilung DV-Systemtechnik'
}];


const education = [
{
  id: 'edu-ba',
  period: '1994 – 1997',
  title: 'Dipl.-Betriebswirt (BA)',
  detail: 'Fachrichtung Wirtschaftsinformatik',
  place: 'Berufsakademie Stuttgart · Ausbildungsbetrieb: Südwestdeutsche Landesbank'
},
{
  id: 'edu-abitur',
  period: '1984 – 1993',
  title: 'Abitur',
  detail: 'Gymnasium in Neuenbürg',
  place: null
}];


const TRACKED_SECTIONS = [
{ id: 'resume-header', name: 'Kopfbereich' },
...experiences.map((exp) => ({ id: exp.id, name: `${exp.title} (${exp.company.split(' ')[0]})` })),
{ id: 'edu-ba', name: 'Ausbildung: Dipl.-Betriebswirt' },
{ id: 'edu-abitur', name: 'Ausbildung: Abitur' }];


// ---------- Zeitraum und Dauer ----------

function toMonths(mmYYYY: string | null): number {
  if (!mmYYYY) {
    const now = new Date();
    return now.getFullYear() * 12 + now.getMonth();
  }
  const [m, y] = mmYYYY.split('/').map(Number);
  return y * 12 + (m - 1);
}

/** Dauer einschließlich Start- und Endmonat, z. B. "7 J. 3 Mon." */
function formatDuration(start: string, end: string | null): string {
  const total = toMonths(end) - toMonths(start) + 1;
  const years = Math.floor(total / 12);
  const months = total % 12;
  const parts = [];
  if (years) parts.push(`${years} J.`);
  if (months) parts.push(`${months} Mon.`);
  return parts.join(' ') || '1 Mon.';
}

const formatPeriod = (start: string, end: string | null) => `${start} – ${end ?? 'heute'}`;

/** Aufeinanderfolgende Stationen beim selben Arbeitgeber zusammenfassen */
function groupByEmployer(list: Experience[]) {
  const groups: {company: string;roles: Experience[];}[] = [];
  for (const exp of list) {
    const last = groups[groups.length - 1];
    if (last && last.company === exp.company) last.roles.push(exp);else
    groups.push({ company: exp.company, roles: [exp] });
  }
  return groups.map((g) => {
    const first = g.roles[g.roles.length - 1];
    const latest = g.roles[0];
    return { ...g, start: first.start, end: latest.end };
  });
}

const employerGroups = groupByEmployer(experiences);

// ---------- Bausteine ----------

function SectionTitle({ icon: Icon, children }: {icon: typeof Briefcase;children: React.ReactNode;}) {
  return (
    <div className="flex items-center gap-3 mb-6">
      <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
        <Icon className="w-5 h-5 text-primary" />
      </div>
      <h2 className="text-2xl font-semibold text-text">{children}</h2>
    </div>);

}

function Bullet({ children }: {children: React.ReactNode;}) {
  return (
    <li className="text-text-subtle text-sm flex items-start gap-2.5">
      <span className="w-1.5 h-1.5 rounded-full bg-primary/80 mt-[0.45rem] shrink-0" aria-hidden />
      <span>{children}</span>
    </li>);

}

function PdfButton({ isLoggedIn, variant = 'primary' }: {isLoggedIn: boolean;variant?: 'primary' | 'secondary';}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = 'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors';
  const style = variant === 'primary' ?
  'bg-primary text-primary-foreground hover:bg-primary-muted' :
  'bg-surface border border-border text-text hover:border-primary/40';

  if (!isLoggedIn) {
    return (
      <Link to="/anmelden" className={`${base} ${style}`} title="Der PDF-Lebenslauf ist nur nach Anmeldung verfügbar">
        <Lock className="w-4 h-4" />
        PDF nach Anmeldung
      </Link>);

  }

  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await downloadPrivateDocument('Lebenslauf.pdf', 'Lebenslauf_Ralf_Meifort.pdf');
          } catch {
            setError('Die PDF konnte nicht geladen werden.');
          } finally {
            setBusy(false);
          }
        }}
        disabled={busy}
        className={`${base} ${style} disabled:opacity-60`}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
        Lebenslauf als PDF
      </button>
      {error && <span className="text-xs text-destructive-text">{error}</span>}
    </span>);

}

// ---------- Seite ----------

export default function Resume() {
  useSectionTracking(TRACKED_SECTIONS);
  const { contact, isLoggedIn } = usePrivateContact();
  const address = formatAddress(contact);
  const mapLink = mapsUrl(contact);

  const chip = 'flex items-center gap-2 hover:text-primary transition-colors';

  return (
    <main className="min-h-screen pt-24 pb-16">
      <div className="max-w-4xl mx-auto px-6">
        {/* Kopfbereich */}
        <header id="resume-header" className="text-center mb-12 pt-4">
          <img
            src={profilePhoto}
            alt="Porträtfoto von Ralf Meifort"
            className="w-32 h-32 sm:w-[9.6rem] sm:h-[9.6rem] rounded-full object-cover object-top border-2 border-primary/40 ring-4 ring-primary/10 shadow-xl shadow-black/40 mx-auto mb-6" />

          {/* Gleicher Wortlaut wie auf der Startseite (src/pages/Index.tsx) */}
          <h1 className="text-2xl font-semibold text-text">{PUBLIC_CONTACT.name}</h1>
          <p className="text-primary font-medium mt-3">{PUBLIC_CONTACT.position}</p>
          <p className="text-text-muted text-sm max-w-xl mx-auto leading-relaxed mt-4">
            Mit über 25 Jahren Erfahrung in der Finanz-IT gestalte ich die digitale Zukunft
            des Handelsplatzbetriebs bei der Finanz Informatik Technologie Service.
          </p>

          {/* Kontaktzeile */}
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-text-muted text-sm mt-7">
            {address && mapLink ?
            <a href={mapLink} target="_blank" rel="noopener noreferrer" className={chip}>
                <MapPin className="w-4 h-4 text-primary shrink-0" />
                {address}
              </a> :

            <span className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-primary shrink-0" />
                {PUBLIC_CONTACT.city}
              </span>
            }
            {contact?.phone_intl &&
            <a href={`tel:${contact.phone_intl}`} className={chip}>
                <Phone className="w-4 h-4 text-primary shrink-0" />
                {contact.phone_display}
              </a>
            }
            <a href={`mailto:${PUBLIC_CONTACT.email}`} className={chip}>
              <Mail className="w-4 h-4 text-primary shrink-0" />
              {PUBLIC_CONTACT.email}
            </a>
            {contact?.birth_date &&
            <span className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary shrink-0" />
                {contact.birth_date}
              </span>
            }
            <a href={PUBLIC_CONTACT.linkedin} target="_blank" rel="noopener noreferrer" className={chip}>
              <Linkedin className="w-4 h-4 text-primary shrink-0" />
              LinkedIn
            </a>
          </div>

          <div className="flex flex-wrap justify-center gap-3 mt-7">
            <PdfButton isLoggedIn={isLoggedIn} />
            <Link
              to="/kontakt"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-surface border border-border text-text hover:border-primary/40 transition-colors">
              <Mail className="w-4 h-4" />
              Kontakt aufnehmen
            </Link>
          </div>

          {!isLoggedIn &&
          <p className="text-xs text-text-subtle mt-4 max-w-sm mx-auto">
              <LogIn className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
              Adresse, Telefon und PDF-Lebenslauf sind nach der{' '}
              <Link to="/anmelden" className="text-primary hover:underline underline-offset-2">Anmeldung</Link>{' '}
              sichtbar.
            </p>
          }
        </header>

        {/* Berufserfahrung, nach Arbeitgeber gruppiert */}
        <section id="resume-experience" className="mb-14">
          <SectionTitle icon={Briefcase}>Berufserfahrung</SectionTitle>

          <div className="flex flex-col gap-5">
            {employerGroups.map((group) =>
            <article key={`${group.company}-${group.start}`} className="bg-surface border border-border rounded-xl p-5 sm:p-6">
                {/* Arbeitgeber */}
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 mb-5">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-text font-semibold leading-snug">{group.company}</h3>
                      <p className="text-text-subtle text-xs mt-0.5">
                        {formatPeriod(group.start, group.end)} · {formatDuration(group.start, group.end)}
                        {group.roles.length > 1 && ` · ${group.roles.length} Positionen`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Positionen */}
                <ol className="relative flex flex-col gap-6 border-l border-border ml-[1.1rem] pl-6 sm:pl-7">
                  {group.roles.map((exp, i) =>
                <li id={exp.id} key={exp.id} className="relative">
                      <span
                    className={`absolute -left-[1.85rem] sm:-left-[2.1rem] top-1 w-3 h-3 rounded-full border-2 border-surface ${
                    i === 0 && exp.end === null ? 'bg-primary ring-4 ring-primary/20' : 'bg-primary/70'}`}
                    aria-hidden />
                      <p className="text-primary text-sm font-medium">
                        {formatPeriod(exp.start, exp.end)}
                        <span className="text-text-subtle font-normal"> · {formatDuration(exp.start, exp.end)}</span>
                      </p>
                      <h4 className="text-text font-semibold text-[17px] leading-snug mt-1">{exp.title}</h4>
                      <p className="text-text-muted text-sm mt-2 leading-relaxed">{exp.description}</p>
                      {exp.highlights &&
                  <ul className="mt-3 flex flex-col gap-1.5">
                          {exp.highlights.map((h) => <Bullet key={h}>{h}</Bullet>)}
                        </ul>
                  }
                    </li>
                )}
                </ol>
              </article>
            )}
          </div>
        </section>

        {/* Ausbildung */}
        <section id="resume-education">
          <SectionTitle icon={GraduationCap}>Ausbildung</SectionTitle>
          <div className="grid sm:grid-cols-2 gap-4">
            {education.map((edu) =>
            <div id={edu.id} key={edu.id} className="bg-surface border border-border rounded-xl p-5 sm:p-6">
                <span className="text-primary text-sm font-medium">{edu.period}</span>
                <h3 className="text-text font-semibold text-[17px] mt-1">{edu.title}</h3>
                <p className="text-text-muted text-sm mt-1">{edu.detail}</p>
                {edu.place && <p className="text-text-subtle text-sm mt-1">{edu.place}</p>}
              </div>
            )}
          </div>
        </section>

        <div className="text-center mt-12">
          <PdfButton isLoggedIn={isLoggedIn} />
        </div>
      </div>

      <SiteFooter />
    </main>);

}
