import { Link } from 'react-router';
import { Briefcase, GraduationCap, MapPin, Phone, Mail, Calendar, Building2, ArrowLeft, Download } from 'lucide-react';
import profilePhoto from '@/assets/uploads/profile-photo.jpg';
import { useSectionTracking } from '@/hooks/useSectionTracking';

interface Experience {
  id: string;
  period: string;
  title: string;
  company: string;
  description: string;
  highlights?: string[];
}

// Build tracked sections from experiences plus static sections
const buildTrackedSections = () => {
  const sections = [
    { id: 'resume-header', name: 'Kopfbereich' },
  ];
  
  // Add each experience as a tracked section
  experiences.forEach((exp) => {
    sections.push({
      id: exp.id,
      name: `${exp.title} (${exp.company.split(' ')[0]})`,
    });
  });
  
  // Add education sections
  sections.push(
    { id: 'edu-ba', name: 'Ausbildung: Dipl.-Betriebswirt' },
    { id: 'edu-abitur', name: 'Ausbildung: Abitur' },
  );
  
  return sections;
};

const experiences: Experience[] = [
// Each experience has an id for granular tracking
{
  id: 'exp-abteilungsleiter-fi-ts',
  period: '10/2019 - heute',
  title: 'Abteilungsleiter Application Services Financial Markets',
  company: 'Finanz Informatik Technologie Service GmbH & Co. KG',
  description: 'Entwicklung, Aufbau, Betrieb, Weiterentwicklung und Standardisierung von Anwendungsservices für Handels Applikationen',
  highlights: [
  'Fachliche Beratung in Umsetzungsprojekten und Design-/Entwicklungsphase',
  'Konzeption des technischen Lösungsdesigns',
  'Technische Weiterentwicklung der Anwendungsservices',
  '2nd & 3rd Level Support bei Störungen']

},
{
  id: 'exp-referent-gf',
  period: '10/2017 - 09/2019',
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
  period: '10/2015 - 09/2017',
  title: 'Bereichsleiter Application Services Financial Markets & Risk Management',
  company: 'Finanz Informatik Technologie Service GmbH & Co. KG',
  description: 'Entwicklung, Aufbau, Betrieb und Standardisierung von Anwendungsservices für Handels Applikationen und Enterprise Risk Management',
  highlights: [
  'Product Owner und LifeCycle Management für Middleware-Produkte',
  'Entwicklung und Bereitstellung von Standardverfahren',
  'Bereitstellung von betriebsunterstützenden Tools']

},
{
  id: 'exp-bereichsleiter-dc',
  period: '10/2013 - 09/2015',
  title: 'Bereichsleiter Data Center Customer Services',
  company: 'Finanz Informatik Technologie Service GmbH & Co. KG',
  description: 'Fortführung der Aufgaben nach dem Change of Control nach der Auslagerung der IT der LBBW zur FI-TS'
},
{
  id: 'exp-direktor-lbbw',
  period: '07/2013 - 09/2013',
  title: 'Direktor Data Center Customer Services',
  company: 'Landesbank Baden-Württemberg',
  description: 'Verantwortlich für Kundenmanagement zu Entwicklungseinheiten, Töchtern und End-User'
},
{
  id: 'exp-stv-direktor-fm',
  period: '01/2010 - 07/2013',
  title: 'stv. Direktor Application Services Financial Markets',
  company: 'Landesbank Baden-Württemberg',
  description: 'Verantwortlich für das Applikationsmanagement im Financial Markets Umfeld'
},
{
  id: 'exp-stv-direktor-oss',
  period: '01/2006 - 12/2009',
  title: 'stv. Direktor Open System Services',
  company: 'Landesbank Baden-Württemberg',
  description: 'Verantwortlich für den Infrastruktur- und Applikationsbetrieb im Financial Markets Umfeld'
},
{
  id: 'exp-gruppenleiter-swlb',
  period: '03/2002 - 07/2005',
  title: 'Gruppenleiter Open Systems',
  company: 'Südwestdeutsche Landesbank',
  description: 'Windows, Solaris und DEC Alpha Plattformverantwortlich'
},
{
  id: 'exp-consultant-sybase',
  period: '01/2000 - 06/2001',
  title: 'Consultant',
  company: 'Sybase',
  description: 'Management Berater im DBMS Architektur- und Infrastrukturumfeld'
},
{
  id: 'exp-sysadmin-swlb',
  period: '10/1997 - 12/1999',
  title: 'Systemadministrator',
  company: 'Südwestdeutsche Landesbank',
  description: 'Administrator für Handelssysteme in der Abteilung DV-Systemtechnik'
}];


export default function Resume() {
  // Track which sections users actually read
  useSectionTracking(buildTrackedSections());

  return (
    <main data-ev-id="ev_060d139c90" className="min-h-screen pt-24 pb-16">
      <div data-ev-id="ev_6a3d141f78" className="max-w-4xl mx-auto px-6">
        <Link data-ev-id="ev_eb8607eaa7" to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>

        {/* Header */}
        <header id="resume-header" data-ev-id="ev_91537bba6b" className="text-center mb-14">
          <img data-ev-id="ev_5a791d3e6d"
          src={profilePhoto}
          alt="Professionelles Porträtfoto von Ralf Meifort"
          className="w-[9.6rem] h-[9.6rem] rounded-full object-cover object-top border-2 border-primary/40 ring-2 ring-primary/10 shadow-xl shadow-black/40 mx-auto mb-8" />

          <h1 data-ev-id="ev_de5c91376b" className="text-2xl font-semibold text-text mb-6">Ralf Meifort</h1>
          
          <div data-ev-id="ev_ca343491f2" className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-text-muted text-sm mb-8">
            <div data-ev-id="ev_1eea89308c" className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-primary" />
              <span data-ev-id="ev_5cce733004">Mozartstr. 9, 71732 Tamm</span>
            </div>
            <div data-ev-id="ev_21fe1112db" className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-primary" />
              <span data-ev-id="ev_2b98aadb36">0173 / 6500755</span>
            </div>
            <div data-ev-id="ev_aa21c1e12f" className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-primary" />
              <span data-ev-id="ev_115a0b14ea">ralf@meifort.com</span>
            </div>
            <div data-ev-id="ev_a6855779b6" className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary" />
              <span data-ev-id="ev_9ef4b6b5de">04. Oktober 1973</span>
            </div>
          </div>
        </header>

				{/* Experience Section */}
				<section id="resume-experience" data-ev-id="ev_24037687fb" className="mb-12">
					<div data-ev-id="ev_081c651e5c" className="flex items-center gap-3 mb-8">
						<div data-ev-id="ev_5155bb9490" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
							<Briefcase className="w-5 h-5 text-primary" />
						</div>
						<h2 data-ev-id="ev_d5395dabd5" className="text-2xl font-semibold text-text">Berufserfahrung</h2>
					</div>

					<div data-ev-id="ev_cba007e531" className="relative">
						{/* Timeline line */}
						<div data-ev-id="ev_31c3d5d395" className="absolute left-4 top-0 bottom-0 w-px bg-border" />

						<div data-ev-id="ev_512073adb9" className="flex flex-col gap-8">
							{experiences.map((exp) =>
              <div id={exp.id} data-ev-id="ev_de63b3ab7c" key={exp.id} className="relative pl-12">
									{/* Timeline dot */}
									<div data-ev-id="ev_9b2a566a10" className="absolute left-2.5 top-1 w-3 h-3 bg-primary rounded-full" />

									<div data-ev-id="ev_80e092c87b" className="bg-surface border border-border rounded-xl p-6 hover:border-primary/30 transition-colors">
										<span data-ev-id="ev_8f772c5b41" className="text-primary text-sm font-medium">{exp.period}</span>
										<h3 data-ev-id="ev_d68f7cb6a7" className="text-text font-semibold text-lg mt-1">{exp.title}</h3>
										<div data-ev-id="ev_887ae95cfa" className="flex items-center gap-2 text-text-muted text-sm mt-1 mb-3">
											<Building2 className="w-4 h-4" />
											<span data-ev-id="ev_ceca103f71">{exp.company}</span>
										</div>
										<p data-ev-id="ev_e4e2dda1f7" className="text-text-muted text-sm">{exp.description}</p>
										{exp.highlights &&
                  <ul data-ev-id="ev_da2ae4c442" className="mt-3 flex flex-col gap-1">
												{exp.highlights.map((highlight, i) =>
                    <li data-ev-id="ev_7c5305293f" key={i} className="text-text-subtle text-sm flex items-start gap-2">
														<span data-ev-id="ev_1d175dc86d" className="text-primary mt-1.5">•</span>
														{highlight}
													</li>
                    )}
											</ul>
                  }
									</div>
								</div>
              )}
						</div>
					</div>
				</section>

				{/* Education Section */}
				<section id="resume-education" data-ev-id="ev_09c54cc97d">
					<div data-ev-id="ev_c1b0433c89" className="flex items-center gap-3 mb-8">
						<div data-ev-id="ev_baaddb5d7e" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
							<GraduationCap className="w-5 h-5 text-primary" />
						</div>
						<h2 data-ev-id="ev_ed4cefc3d1" className="text-2xl font-semibold text-text">Ausbildung</h2>
					</div>

					<div data-ev-id="ev_f9a50f0233" className="flex flex-col gap-4">
						<div id="edu-ba" data-ev-id="ev_3e3d7b57e3" className="bg-surface border border-border rounded-xl p-6">
							<span data-ev-id="ev_910e1161e8" className="text-primary text-sm font-medium">1994 - 1997</span>
							<h3 data-ev-id="ev_7d8697d6f2" className="text-text font-semibold text-lg mt-1">Dipl.-Betriebswirt (BA)</h3>
							<p data-ev-id="ev_e1cf7e345a" className="text-text-muted text-sm">Fachrichtung Wirtschaftsinformatik</p>
							<p data-ev-id="ev_37c3917083" className="text-text-subtle text-sm mt-1">Berufsakademie Stuttgart • Ausbildungsbetrieb: Südwestdeutsche Landesbank</p>
						</div>

						<div id="edu-abitur" data-ev-id="ev_86a6210d06" className="bg-surface border border-border rounded-xl p-6">
							<span data-ev-id="ev_7ca60c3266" className="text-primary text-sm font-medium">1984 - 1993</span>
							<h3 data-ev-id="ev_a0854e21f3" className="text-text font-semibold text-lg mt-1">Abitur</h3>
							<p data-ev-id="ev_1550f6cb87" className="text-text-muted text-sm">Gymnasium in Neuenbürg</p>
						</div>
					</div>
				</section>

				{/* Download Button */}
				<div data-ev-id="ev_72a5fdc24c" className="text-center mt-12">
					<a data-ev-id="ev_97a15fa56d"
          href="/Lebenslauf.pdf"
          download="Lebenslauf_Ralf_Meifort.pdf"
          className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors">
						<Download className="w-4 h-4" />
						Lebenslauf als PDF herunterladen
					</a>
				</div>
			</div>

			{/* Footer */}
			<footer data-ev-id="ev_9abdc36d75" className="mt-16 py-8 border-t border-border">
				<div data-ev-id="ev_72a5fdc24c" className="max-w-6xl mx-auto px-6 text-center text-text-subtle text-sm">
					© {new Date().getFullYear()} Ralf Meifort. Alle Rechte vorbehalten.
				</div>
			</footer>
		</main>);

}