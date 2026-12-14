import { Link } from 'react-router';
import { LegalPage, Section } from '@/components/Site/LegalPage';

const linkClass = 'text-primary underline underline-offset-2 hover:text-primary-muted';

export default function Datenschutz() {
  return (
    <LegalPage title="Datenschutzerklärung">
      <p className="text-text-subtle">Stand: Dezember 2026</p>

      <Section title="1. Verantwortlicher">
        <p>
          Ralf Meifort, Mozartstr. 9, 71732 Tamm, Deutschland<br />
          E-Mail: <a href="mailto:ralf@meifort.com" className={linkClass}>ralf@meifort.com</a>, Telefon: +49 173 6500755
        </p>
        <p>
          Diese Website ist ein privates Portfolio. Personenbezogene Daten verarbeite ich nur, soweit es für den
          Betrieb der Website, die Beantwortung von Anfragen und die geschützten Bereiche nötig ist.
        </p>
      </Section>

      <Section title="2. Hosting und Auslieferung (Cloudflare)">
        <p>
          Die Website wird über Cloudflare Workers der Cloudflare, Inc., 101 Townsend St., San Francisco, CA 94107,
          USA, ausgeliefert. Beim Aufruf verarbeitet Cloudflare technisch notwendige Verbindungsdaten wie
          IP-Adresse, Zeitpunkt, aufgerufene Adresse, Browser-Kennung und Herkunftsland, um die Seiten
          auszuliefern, Angriffe abzuwehren und zusammengefasste Zugriffsstatistiken (ohne Cookies) zu erstellen.
          Rechtsgrundlage ist mein berechtigtes Interesse an einem sicheren und schnellen Betrieb
          (Art. 6 Abs. 1 lit. f DSGVO). Cloudflare ist unter dem EU-US Data Privacy Framework zertifiziert; zusätzlich
          gelten die Standardvertragsklauseln der EU-Kommission.
        </p>
      </Section>

      <Section title="3. Datenbank, Anmeldung und Dateien (Supabase)">
        <p>
          Datenbank, Benutzerkonten und hochgeladene Dateien liegen bei Supabase (Supabase, Inc., USA) in einem
          Rechenzentrum in Frankfurt am Main. Supabase verarbeitet dabei auch IP-Adressen in technischen
          Protokollen. Mit Supabase besteht ein Auftragsverarbeitungsvertrag mit Standardvertragsklauseln
          (Art. 28 und Art. 46 DSGVO).
        </p>
      </Section>

      <Section title="4. Kontaktformular und E-Mail">
        <p>
          Wenn Sie das Kontaktformular nutzen, werden Name, E-Mail-Adresse, Betreff und Nachricht gespeichert und
          mir per E-Mail zugestellt, um Ihre Anfrage zu beantworten (Art. 6 Abs. 1 lit. b bzw. f DSGVO). Die
          E-Mails werden über meinen E-Mail-Anbieter Network Solutions (Open-Xchange) versendet und empfangen.
          Anfragen lösche ich, sobald sie erledigt sind und keine Aufbewahrungspflichten bestehen.
        </p>
        <p>
          Zum Schutz vor automatisierten Einsendungen verwendet das Formular Cloudflare Turnstile. Turnstile wird
          nur auf der Kontaktseite geladen und prüft anhand technischer Merkmale Ihres Browsers (u. a.
          IP-Adresse), ob eine echte Person das Formular nutzt (Art. 6 Abs. 1 lit. f DSGVO). Es werden keine
          Werbe- oder Tracking-Cookies gesetzt.
        </p>
      </Section>

      <Section title="5. Eigene Besuchsstatistik">
        <p>
          Um zu sehen, welche Seiten gelesen werden, speichere ich beim Aufruf einer Seite: die Seitenadresse, die
          verweisende Seite, die Browser-Kennung, ein aus Zeitzone und Browsersprache geschätztes Land sowie eine
          zufällige Besuchs-Kennung. Diese Kennung wird <strong>nicht</strong> in Ihrem Browser gespeichert (keine
          Cookies, kein Local Storage) und gilt nur, solange der Tab geöffnet ist. IP-Adressen werden dafür nicht
          erfasst, externe Analysedienste nicht genutzt. Rechtsgrundlage ist mein berechtigtes Interesse an der
          Verbesserung der Website (Art. 6 Abs. 1 lit. f DSGVO). Die Statistikdaten werden nach 24 Monaten
          automatisch gelöscht.
        </p>
        <p>
          Tritt beim Anzeigen der Website ein technischer Fehler auf, speichere ich die Fehlermeldung, die
          betroffene Seitenadresse und die Browser-Kennung (bei angemeldeten Nutzern zusätzlich die Konto-Kennung),
          um den Fehler beheben zu können – ebenfalls ohne IP-Adresse (Art. 6 Abs. 1 lit. f DSGVO). Diese
          Fehlerdaten werden nach 90 Tagen automatisch gelöscht.
        </p>
      </Section>

      <Section title="6. Benutzerkonto und geschützte Bereiche">
        <p>
          Für Fotoalbum, Musikbox und Filebox ist ein Konto nötig. Dafür speichere ich E-Mail-Adresse, Name, ein
          verschlüsseltes Passwort, Zugriffsanfragen und -rechte sowie die von Ihnen hochgeladenen Dateien
          (Art. 6 Abs. 1 lit. b DSGVO). Damit Sie angemeldet bleiben, legt die Anmeldung technisch notwendige
          Daten (Sitzungs-Token, letzter Aktivitätszeitpunkt) im Local Storage Ihres Browsers ab; diese sind für
          den von Ihnen gewünschten Dienst unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG) und werden beim
          Abmelden entfernt. Sie können die Löschung Ihres Kontos jederzeit per E-Mail verlangen.
        </p>
      </Section>

      <Section title="7. Schriften und externe Links">
        <p>
          Alle Schriftarten werden von dieser Website selbst ausgeliefert; es besteht keine Verbindung zu Google
          Fonts. Links zu anderen Angeboten (z. B. LinkedIn) werden erst beim Anklicken geöffnet; dann gelten die
          Datenschutzbestimmungen des jeweiligen Anbieters.
        </p>
      </Section>

      <Section title="8. Ihre Rechte">
        <p>
          Sie haben das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17),
          Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch gegen
          Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21 DSGVO). Eine formlose E-Mail an{' '}
          <a href="mailto:ralf@meifort.com" className={linkClass}>ralf@meifort.com</a> genügt.
        </p>
        <p>
          Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim
          Landesbeauftragten für den Datenschutz und die Informationsfreiheit Baden-Württemberg, Lautenschlagerstraße
          20, 70173 Stuttgart.
        </p>
      </Section>

      <p>
        Siehe auch das <Link to="/impressum" className={linkClass}>Impressum</Link>.
      </p>
    </LegalPage>
  );
}
