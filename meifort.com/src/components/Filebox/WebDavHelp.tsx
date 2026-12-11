import { useState } from 'react';
import {
  X,
  Monitor,
  AlertTriangle,
  CheckCircle,
  Copy,
  Check,
  ChevronRight,
  ExternalLink,
  HardDrive,
  Upload,
  FolderSync,
  Info,
  Terminal } from
'lucide-react';

interface WebDavHelpProps {
  onClose: () => void;
  webdavUrl: string;
}

export default function WebDavHelp({ onClose, webdavUrl }: WebDavHelpProps) {
  const [copiedRegistry, setCopiedRegistry] = useState(false);
  const [copiedCommand, setCopiedCommand] = useState(false);
  const [activeSection, setActiveSection] = useState<'setup' | 'usage' | 'limits' | 'troubleshooting'>('setup');

  const copyToClipboard = (text: string, type: 'registry' | 'command') => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);

    if (type === 'registry') {
      setCopiedRegistry(true);
      setTimeout(() => setCopiedRegistry(false), 2000);
    } else {
      setCopiedCommand(true);
      setTimeout(() => setCopiedCommand(false), 2000);
    }
  };

  const registryPath = 'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Services\\WebClient\\Parameters';
  const restartCommand = 'net stop webclient && net start webclient';

  const sections = [
  { id: 'setup', label: 'Einrichtung', icon: Monitor },
  { id: 'usage', label: 'Nutzung', icon: FolderSync },
  { id: 'limits', label: 'Einschränkungen', icon: AlertTriangle },
  { id: 'troubleshooting', label: 'Fehlerbehebung', icon: Info }] as
  const;

  return (
    <div data-ev-id="ev_48f77ceb1d" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div data-ev-id="ev_a12e241fe9" className="bg-surface border border-border rounded-lg w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div data-ev-id="ev_aa31d517c2" className="flex items-center justify-between p-4 border-b border-border">
          <div data-ev-id="ev_985c3dc9f8" className="flex items-center gap-3">
            <div data-ev-id="ev_c42a9a5d74" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
              <Monitor className="w-5 h-5 text-primary" />
            </div>
            <div data-ev-id="ev_110282fcd3">
              <h2 data-ev-id="ev_4fe2007cc3" className="text-lg font-semibold text-text">Windows Explorer & WebDAV</h2>
              <p data-ev-id="ev_acfa51cb0f" className="text-sm text-text-muted">Schritt-für-Schritt Anleitung</p>
            </div>
          </div>
          <button data-ev-id="ev_fba4d3f94d"
          onClick={onClose}
          className="p-2 hover:bg-muted rounded-lg transition-colors">

            <X className="w-5 h-5 text-text-muted" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div data-ev-id="ev_b61a551eca" className="flex border-b border-border">
          {sections.map((section) =>
          <button data-ev-id="ev_5ede9268ef"
          key={section.id}
          onClick={() => setActiveSection(section.id)}
          className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors ${
          activeSection === section.id ?
          'text-primary border-b-2 border-primary bg-primary/5' :
          'text-text-muted hover:text-text hover:bg-muted/50'}`
          }>

              <section.icon className="w-4 h-4" />
              <span data-ev-id="ev_fb75becb2e" className="hidden sm:inline">{section.label}</span>
            </button>
          )}
        </div>

        {/* Content */}
        <div data-ev-id="ev_24b5b6a243" className="flex-1 overflow-y-auto p-4">
          {activeSection === 'setup' &&
          <div data-ev-id="ev_003df23069" className="space-y-6">
              {/* Important Warning */}
              <div data-ev-id="ev_0b4100e659" className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4">
                <div data-ev-id="ev_ba9bc4d7b8" className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <div data-ev-id="ev_228f1c3629">
                    <p data-ev-id="ev_8f8143ff7b" className="font-medium text-amber-600 dark:text-amber-400">Wichtig: Einmalige Konfiguration erforderlich</p>
                    <p data-ev-id="ev_9fc19dab7c" className="text-sm text-text-muted mt-1">
                      Windows blockiert standardmäßig sichere WebDAV-Verbindungen. Folgen Sie diesen Schritten einmalig, um die Verbindung zu ermöglichen.
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 1 */}
              <div data-ev-id="ev_4d0044a0f2" className="space-y-3">
                <div data-ev-id="ev_fb3291e184" className="flex items-center gap-2">
                  <div data-ev-id="ev_58e7c726ec" className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium">1</div>
                  <h3 data-ev-id="ev_3215d85184" className="font-medium text-text">Registry-Editor öffnen</h3>
                </div>
                <div data-ev-id="ev_a25eb480e1" className="ml-8 space-y-2">
                  <p data-ev-id="ev_a249357199" className="text-sm text-text-muted">Drücken Sie <kbd data-ev-id="ev_0d51ba1339" className="px-2 py-0.5 bg-muted rounded text-xs font-mono">Win + R</kbd>, geben Sie <code data-ev-id="ev_8a3b138445" className="px-2 py-0.5 bg-muted rounded text-xs font-mono">regedit</code> ein und drücken Sie Enter.</p>
                  <p data-ev-id="ev_f23227a0aa" className="text-xs text-text-muted">Bestätigen Sie die Benutzerkontensteuerung mit "Ja".</p>
                </div>
              </div>

              {/* Step 2 */}
              <div data-ev-id="ev_854dd6ea06" className="space-y-3">
                <div data-ev-id="ev_830e0d90e4" className="flex items-center gap-2">
                  <div data-ev-id="ev_f44c9be8b4" className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium">2</div>
                  <h3 data-ev-id="ev_10412215c7" className="font-medium text-text">Zum Schlüssel navigieren</h3>
                </div>
                <div data-ev-id="ev_462e895e58" className="ml-8 space-y-2">
                  <p data-ev-id="ev_617d4ca0cd" className="text-sm text-text-muted">Navigieren Sie zu folgendem Pfad:</p>
                  <div data-ev-id="ev_8e5627ec40" className="flex items-center gap-2">
                    <code data-ev-id="ev_e8c759675e" className="flex-1 px-3 py-2 bg-muted rounded-lg text-xs font-mono text-text break-all">
                      {registryPath}
                    </code>
                    <button data-ev-id="ev_9875749392"
                  onClick={() => copyToClipboard(registryPath, 'registry')}
                  className="p-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors shrink-0">

                      {copiedRegistry ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-text" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div data-ev-id="ev_1b8cc2ce3b" className="space-y-3">
                <div data-ev-id="ev_1937a27685" className="flex items-center gap-2">
                  <div data-ev-id="ev_88b633b28f" className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium">3</div>
                  <h3 data-ev-id="ev_c2876e414c" className="font-medium text-text">BasicAuthLevel ändern</h3>
                </div>
                <div data-ev-id="ev_75d2efa960" className="ml-8 space-y-2">
                  <ol data-ev-id="ev_12f1f14b11" className="text-sm text-text-muted space-y-1 list-decimal list-inside">
                    <li data-ev-id="ev_962a554375">Doppelklicken Sie auf <strong data-ev-id="ev_c999546205">BasicAuthLevel</strong></li>
                    <li data-ev-id="ev_15eaaf6baa">Ändern Sie den Wert von <code data-ev-id="ev_4f264000c2" className="px-1 bg-muted rounded">1</code> auf <code data-ev-id="ev_c597156789" className="px-1 bg-muted rounded">2</code></li>
                    <li data-ev-id="ev_a1b205ecad">Klicken Sie auf "OK"</li>
                  </ol>
                </div>
              </div>

              {/* Step 4 */}
              <div data-ev-id="ev_868fdeee59" className="space-y-3">
                <div data-ev-id="ev_d4f4899022" className="flex items-center gap-2">
                  <div data-ev-id="ev_89ac2b86ac" className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium">4</div>
                  <h3 data-ev-id="ev_416bab40c7" className="font-medium text-text">WebClient-Dienst neu starten</h3>
                </div>
                <div data-ev-id="ev_107ffe332a" className="ml-8 space-y-2">
                  <p data-ev-id="ev_6669c89a9a" className="text-sm text-text-muted">Öffnen Sie die Eingabeaufforderung als Administrator und führen Sie aus:</p>
                  <div data-ev-id="ev_96717172f7" className="flex items-center gap-2">
                    <code data-ev-id="ev_31a7d57eeb" className="flex-1 px-3 py-2 bg-muted rounded-lg text-xs font-mono text-text">
                      {restartCommand}
                    </code>
                    <button data-ev-id="ev_fb72a7ebcd"
                  onClick={() => copyToClipboard(restartCommand, 'command')}
                  className="p-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors shrink-0">

                      {copiedCommand ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-text" />}
                    </button>
                  </div>
                  <p data-ev-id="ev_54c20a9836" className="text-xs text-text-muted">Alternativ: PC neu starten.</p>
                </div>
              </div>

              {/* Success */}
              <div data-ev-id="ev_f3f5b684e2" className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
                <div data-ev-id="ev_f5ce1bd06a" className="flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div data-ev-id="ev_b8e60c9751">
                    <p data-ev-id="ev_450b9b6d09" className="font-medium text-emerald-600 dark:text-emerald-400">Fertig!</p>
                    <p data-ev-id="ev_4fa3d7be45" className="text-sm text-text-muted mt-1">
                      Sie können jetzt WebDAV-Verbindungen im Windows Explorer nutzen.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          }

          {activeSection === 'usage' &&
          <div data-ev-id="ev_3c58f7d172" className="space-y-6">
              <div data-ev-id="ev_e8bcedc69c" className="space-y-3">
                <h3 data-ev-id="ev_6f663df3d0" className="font-medium text-text flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-primary" />
                  Netzlaufwerk verbinden
                </h3>
                <ol data-ev-id="ev_cf1c176ccd" className="text-sm text-text-muted space-y-2 list-decimal list-inside ml-2">
                  <li data-ev-id="ev_3a3b65c58f">Öffnen Sie den Windows Explorer</li>
                  <li data-ev-id="ev_0ba5cecab9">Rechtsklick auf <strong data-ev-id="ev_5b234bd2f5">"Dieser PC"</strong></li>
                  <li data-ev-id="ev_5407d3307b">Wählen Sie <strong data-ev-id="ev_c5969c7640">"Netzlaufwerk verbinden..."</strong></li>
                  <li data-ev-id="ev_d4240803b8">Wählen Sie einen Laufwerksbuchstaben (z.B. Z:)</li>
                  <li data-ev-id="ev_c32fbf52f8">Bei "Ordner" geben Sie ein:
                    <code data-ev-id="ev_8cd933d142" className="block mt-1 px-3 py-2 bg-muted rounded-lg text-xs font-mono break-all">
                      {webdavUrl}
                    </code>
                  </li>
                  <li data-ev-id="ev_a61e0edbaf">Aktivieren Sie <strong data-ev-id="ev_1e24662408">"Verbindung bei Anmeldung wiederherstellen"</strong></li>
                  <li data-ev-id="ev_89fe05d8ce">Aktivieren Sie <strong data-ev-id="ev_edd0260f2d">"Verbindung mit anderen Anmeldeinformationen herstellen"</strong></li>
                  <li data-ev-id="ev_957e9ebb90">Klicken Sie auf "Fertig stellen"</li>
                  <li data-ev-id="ev_dd7550783d">Geben Sie Ihre Filebox-Anmeldedaten ein (E-Mail & WebDAV-Token)</li>
                </ol>
              </div>

              <div data-ev-id="ev_9933d92d96" className="bg-muted/50 rounded-lg p-4 space-y-3">
                <h4 data-ev-id="ev_7aeb98563b" className="font-medium text-text flex items-center gap-2">
                  <Upload className="w-4 h-4 text-primary" />
                  Dateien kopieren
                </h4>
                <ul data-ev-id="ev_ffaa7a8137" className="text-sm text-text-muted space-y-1 list-disc list-inside ml-2">
                  <li data-ev-id="ev_9d8b52f072">Ziehen Sie Dateien einfach per Drag & Drop in das Netzlaufwerk</li>
                  <li data-ev-id="ev_d940eff83b">Der Fortschritt wird im Windows Explorer angezeigt</li>
                  <li data-ev-id="ev_8f11a80264">Warten Sie, bis der Upload vollständig abgeschlossen ist</li>
                </ul>
              </div>

              <div data-ev-id="ev_1830af9690" className="bg-primary/5 border border-primary/20 rounded-lg p-4">
                <div data-ev-id="ev_7835ce4fe1" className="flex items-start gap-3">
                  <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div data-ev-id="ev_4537cc2c39">
                    <p data-ev-id="ev_b70fa19f5f" className="font-medium text-text">Upload-Fortschritt</p>
                    <p data-ev-id="ev_103fd1d7ee" className="text-sm text-text-muted mt-1">
                      Der Kopierfortschritt wird direkt im Windows Explorer angezeigt. Nach erfolgreichem Upload erscheinen die Dateien automatisch in der Filebox-Weboberfläche.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          }

          {activeSection === 'limits' &&
          <div data-ev-id="ev_4eed7687b7" className="space-y-6">
              {/* 200MB Limit */}
              <div data-ev-id="ev_3428ddf917" className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4">
                <div data-ev-id="ev_65f01d1577" className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-yellow-500 shrink-0 mt-0.5" />
                  <div data-ev-id="ev_08ca3d65da">
                    <p data-ev-id="ev_fd51baaaaa" className="font-medium text-yellow-500">WebDAV-Maximum: 200 MB pro Datei</p>
                    <p data-ev-id="ev_7b13786f60" className="text-sm text-text-muted mt-2">
                      Uploads über WebDAV sind auf <strong data-ev-id="ev_c79529876d">200 MB pro Datei</strong> begrenzt. Für größere Dateien (bis 1 GB) nutzen Sie die Web-Oberfläche.
                    </p>
                  </div>
                </div>
              </div>

              {/* What happens */}
              <div data-ev-id="ev_bfbf9650c5" className="space-y-3">
                <h3 data-ev-id="ev_70cdd186a4" className="font-medium text-text">Was passiert bei größeren Dateien?</h3>
                <ul data-ev-id="ev_8c2052fdb9" className="text-sm text-text-muted space-y-2 list-disc list-inside ml-2">
                  <li data-ev-id="ev_e105251c6b">Der Upload startet, bricht aber nach einiger Zeit ab</li>
                  <li data-ev-id="ev_c0a4c6574a">Windows zeigt möglicherweise einen Timeout-Fehler</li>
                  <li data-ev-id="ev_6eb38d7f95">Die Datei erscheint nicht in der Filebox</li>
                </ul>
              </div>

              {/* Alternatives */}
              <div data-ev-id="ev_ef9d84b480" className="space-y-3">
                <h3 data-ev-id="ev_e1a2a89892" className="font-medium text-text">Alternativen für große Dateien</h3>
                <div data-ev-id="ev_8c13be4950" className="space-y-3">
                  <div data-ev-id="ev_44eaac819d" className="flex items-start gap-3 p-3 bg-primary/10 rounded-lg border border-primary/20">
                    <Upload className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div data-ev-id="ev_cf3b4e2333">
                      <p data-ev-id="ev_5589c0dada" className="font-medium text-text">Filebox-Weboberfläche (empfohlen)</p>
                      <p data-ev-id="ev_280f9d182e" className="text-sm text-text-muted">Laden Sie große Dateien direkt über diese Seite hoch (Drag & Drop oder Upload-Button). <strong data-ev-id="ev_00ee199ca2">Bis zu 1 GB pro Datei möglich.</strong></p>
                    </div>
                  </div>
                  <div data-ev-id="ev_242c61d30a" className="flex items-start gap-3 p-3 bg-muted/50 rounded-lg">
                    <ChevronRight className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div data-ev-id="ev_6f64be0c62">
                      <p data-ev-id="ev_0166a488c4" className="font-medium text-text">Dateien aufteilen</p>
                      <p data-ev-id="ev_9213ccceba" className="text-sm text-text-muted">Verwenden Sie 7-Zip oder WinRAR, um große Dateien in kleinere Teile (z.B. 80 MB) zu splitten.</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Other limits */}
              <div data-ev-id="ev_bd4a3ca83c" className="space-y-3">
                <h3 data-ev-id="ev_81b2615907" className="font-medium text-text">Weitere Einschränkungen</h3>
                <ul data-ev-id="ev_882bb5c580" className="text-sm text-text-muted space-y-2 list-disc list-inside ml-2">
                  <li data-ev-id="ev_a2289db2cd">Maximale Pfadlänge: 255 Zeichen</li>
                  <li data-ev-id="ev_7fb4707811">Einige Sonderzeichen in Dateinamen können Probleme verursachen</li>
                  <li data-ev-id="ev_c65f693345">Gleichzeitige Uploads können die Geschwindigkeit verringern</li>
                </ul>
              </div>
            </div>
          }

          {activeSection === 'troubleshooting' &&
          <div data-ev-id="ev_19d7cbdbf8" className="space-y-6">
              {/* Common issues */}
              <div data-ev-id="ev_94fab7d902" className="space-y-4">
                <div data-ev-id="ev_ca9a524ec5" className="p-4 border border-border rounded-lg">
                  <h4 data-ev-id="ev_2b278501e2" className="font-medium text-text mb-2">"Netzwerkpfad nicht gefunden"</h4>
                  <ul data-ev-id="ev_5289389513" className="text-sm text-text-muted space-y-1 list-disc list-inside">
                    <li data-ev-id="ev_ffba2bbbc2">Prüfen Sie, ob die Registry-Änderung korrekt durchgeführt wurde</li>
                    <li data-ev-id="ev_740d6aa0af">Starten Sie den WebClient-Dienst neu</li>
                    <li data-ev-id="ev_ca7c71ee79">Stellen Sie sicher, dass Sie online sind</li>
                  </ul>
                </div>

                <div data-ev-id="ev_265d90eebf" className="p-4 border border-border rounded-lg">
                  <h4 data-ev-id="ev_49d569bfde" className="font-medium text-text mb-2">"Zugriff verweigert"</h4>
                  <ul data-ev-id="ev_10cdb1726c" className="text-sm text-text-muted space-y-1 list-disc list-inside">
                    <li data-ev-id="ev_26061ca4c1">Prüfen Sie Ihre Anmeldedaten (E-Mail & WebDAV-Token)</li>
                    <li data-ev-id="ev_4732c10714">Generieren Sie ggf. ein neues Token in der Filebox</li>
                    <li data-ev-id="ev_0844b91cda">Stellen Sie sicher, dass Ihr Account Filebox-Zugriff hat</li>
                  </ul>
                </div>

                <div data-ev-id="ev_592f64a9e9" className="p-4 border border-border rounded-lg">
                  <h4 data-ev-id="ev_509e66b218" className="font-medium text-text mb-2">Upload bricht ab / Timeout</h4>
                  <ul data-ev-id="ev_22b020e3ef" className="text-sm text-text-muted space-y-1 list-disc list-inside">
                    <li data-ev-id="ev_741816af6f">Die Datei ist wahrscheinlich größer als 200 MB (WebDAV-Limit)</li>
                    <li data-ev-id="ev_8a5aad7fb3">Nutzen Sie die Web-Oberfläche für Dateien bis 1 GB</li>
                    <li data-ev-id="ev_a5a1fdbbf3">Prüfen Sie Ihre Internetverbindung</li>
                  </ul>
                </div>

                <div data-ev-id="ev_6e44410c65" className="p-4 border border-border rounded-lg">
                  <h4 data-ev-id="ev_b9861334d7" className="font-medium text-text mb-2">Verbindung ist langsam</h4>
                  <ul data-ev-id="ev_7494002bd4" className="text-sm text-text-muted space-y-1 list-disc list-inside">
                    <li data-ev-id="ev_63274be5e8">WebDAV ist generell langsamer als lokale Dateisysteme</li>
                    <li data-ev-id="ev_dc9c02c48a">Für schnellere Übertragungen nutzen Sie die Web-Oberfläche</li>
                    <li data-ev-id="ev_162d385adb">Vermeiden Sie das Öffnen vieler Dateien gleichzeitig</li>
                  </ul>
                </div>
              </div>

              {/* Alternative clients */}
              <div data-ev-id="ev_1cb582bc90" className="bg-muted/50 rounded-lg p-4">
                <h3 data-ev-id="ev_c651b5a758" className="font-medium text-text mb-3">Alternative WebDAV-Clients</h3>
                <p data-ev-id="ev_753109f041" className="text-sm text-text-muted mb-3">
                  Diese Clients benötigen keine Registry-Änderung und sind oft zuverlässiger:
                </p>
                <div data-ev-id="ev_01e82989b2" className="flex flex-wrap gap-2">
                  <a data-ev-id="ev_0458385b35"
                href="https://cyberduck.io"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text hover:border-primary/30 transition-colors">

                    Cyberduck
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a data-ev-id="ev_307577bf89"
                href="https://winscp.net"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text hover:border-primary/30 transition-colors">

                    WinSCP
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a data-ev-id="ev_786c915331"
                href="https://mountainduck.io"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text hover:border-primary/30 transition-colors">

                    Mountain Duck
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          }
        </div>

        {/* Footer */}
        <div data-ev-id="ev_9915da667f" className="p-4 border-t border-border bg-muted/30">
          <button data-ev-id="ev_7a599c1879"
          onClick={onClose}
          className="w-full py-2 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors">

            Schließen
          </button>
        </div>
      </div>
    </div>);

}