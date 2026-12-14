import { LegalPage, Section } from '@/components/Site/LegalPage';

export default function Impressum() {
  return (
    <LegalPage title="Impressum">
      <Section title="Angaben gemäß § 5 DDG">
        <p>
          Ralf Meifort<br />
          Mozartstr. 9<br />
          71732 Tamm<br />
          Deutschland
        </p>
      </Section>

      <Section title="Kontakt">
        <p>
          Telefon: <a href="tel:+491736500755" className="text-primary underline underline-offset-2 hover:text-primary-muted">+49 173 6500755</a><br />
          E-Mail: <a href="mailto:ralf@meifort.com" className="text-primary underline underline-offset-2 hover:text-primary-muted">ralf@meifort.com</a>
        </p>
      </Section>

      <Section title="Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV">
        <p>Ralf Meifort, Anschrift wie oben</p>
      </Section>

      <Section title="Haftung für Inhalte">
        <p>
          Die Inhalte dieser Website wurden mit Sorgfalt erstellt. Für die Richtigkeit, Vollständigkeit und
          Aktualität der Inhalte wird jedoch keine Gewähr übernommen. Als Diensteanbieter bin ich nach den
          allgemeinen Gesetzen für eigene Inhalte verantwortlich, nicht jedoch verpflichtet, übermittelte oder
          gespeicherte fremde Informationen zu überwachen. Sobald mir eine Rechtsverletzung bekannt wird,
          entferne ich die betreffenden Inhalte umgehend.
        </p>
      </Section>

      <Section title="Haftung für Links">
        <p>
          Diese Website enthält Links zu externen Websites Dritter, auf deren Inhalte ich keinen Einfluss habe.
          Für diese fremden Inhalte ist stets der jeweilige Anbieter oder Betreiber verantwortlich. Bei
          Bekanntwerden von Rechtsverletzungen werden derartige Links umgehend entfernt.
        </p>
      </Section>

      <Section title="Urheberrecht">
        <p>
          Die Inhalte und Werke auf dieser Website, insbesondere Texte und Fotos, unterliegen dem deutschen
          Urheberrecht. Vervielfältigung, Bearbeitung, Verbreitung und jede Art der Verwertung außerhalb der
          Grenzen des Urheberrechts bedürfen der schriftlichen Zustimmung.
        </p>
      </Section>
    </LegalPage>
  );
}
