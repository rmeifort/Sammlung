import { useState } from 'react';
import { FILEBOX_MAX_FILE_LABEL } from './fileboxOps';
import {
  X,
  Monitor,
  AlertTriangle,
  CheckCircle,
  Copy,
  Check,
  Apple,
  Terminal,
  Info,
  KeyRound } from
'lucide-react';

interface WebDavHelpProps {
  onClose: () => void;
  webdavUrl: string;
}

type Section = 'windows' | 'macos' | 'linux' | 'limits' | 'troubleshooting';

function CopyField({ value }: {value: string;}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex items-center gap-2 mt-1">
      <code className="flex-1 px-3 py-2 bg-muted rounded-lg text-xs font-mono text-text break-all">{value}</code>
      <button onClick={copy} className="p-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors shrink-0" title="Kopieren">
        {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-text" />}
      </button>
    </div>);

}

function Step({ n, title, children }: {n: number;title: string;children: React.ReactNode;}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="w-6 h-6 bg-primary text-primary-foreground rounded-full flex items-center justify-center text-sm font-medium shrink-0">{n}</div>
        <h3 className="font-medium text-text">{title}</h3>
      </div>
      <div className="ml-8 space-y-2 text-sm text-text-muted">{children}</div>
    </div>);

}

function Note({ tone, title, children }: {tone: 'warn' | 'ok' | 'info';title: string;children: React.ReactNode;}) {
  const styles = {
    warn: { box: 'bg-amber-500/10 border-amber-500/30', icon: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />, title: 'text-amber-600 dark:text-amber-400' },
    ok: { box: 'bg-emerald-500/10 border-emerald-500/30', icon: <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />, title: 'text-emerald-600 dark:text-emerald-400' },
    info: { box: 'bg-primary/5 border-primary/20', icon: <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />, title: 'text-text' }
  }[tone];
  return (
    <div className={`border rounded-lg p-4 ${styles.box}`}>
      <div className="flex items-start gap-3">
        {styles.icon}
        <div>
          <p className={`font-medium ${styles.title}`}>{title}</p>
          <div className="text-sm text-text-muted mt-1 space-y-1">{children}</div>
        </div>
      </div>
    </div>);

}

export default function WebDavHelp({ onClose, webdavUrl }: WebDavHelpProps) {
  const [active, setActive] = useState<Section>('windows');
  const insecure = webdavUrl.startsWith('http:');
  const url = new URL(webdavUrl);
  const isLocalhost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const lanExample = `${url.protocol}//192.168.x.y${url.port ? `:${url.port}` : ''}${url.pathname}`;
  const linuxUrl = webdavUrl.replace(/^https:/, 'davs:').replace(/^http:/, 'dav:');
  // UNC-Schreibweise für "net use", z. B. \\localhost@8080\webdav bzw. \\host@SSL\webdav
  const uncPath = `\\\\${url.hostname}${url.protocol === 'https:' ? '@SSL' : ''}${url.port ? `@${url.port}` : ''}${url.pathname.replace(/\//g, '\\')}`;

  const regKey = 'HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Services\\WebClient\\Parameters';
  const regCommands = [
  ...(insecure ? [`reg add "${regKey}" /v BasicAuthLevel /t REG_DWORD /d 2 /f`] : []),
  `reg add "${regKey}" /v FileSizeLimitInBytes /t REG_DWORD /d 4294967295 /f`,
  'net stop webclient && net start webclient'].
  join('\n');

  const sections: {id: Section;label: string;icon: typeof Monitor;}[] = [
  { id: 'windows', label: 'Windows', icon: Monitor },
  { id: 'macos', label: 'macOS', icon: Apple },
  { id: 'linux', label: 'Linux', icon: Terminal },
  { id: 'limits', label: 'Grenzen', icon: AlertTriangle },
  { id: 'troubleshooting', label: 'Hilfe', icon: Info }];


  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="bg-surface border border-border rounded-lg w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
              <Monitor className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-text">Filebox als Netzlaufwerk</h2>
              <p className="text-sm text-text-muted">WebDAV einrichten – Schritt für Schritt</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-muted rounded-lg transition-colors">
            <X className="w-5 h-5 text-text-muted" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border">
          {sections.map((section) =>
          <button
            key={section.id}
            onClick={() => setActive(section.id)}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-3 text-sm font-medium transition-colors ${
            active === section.id ?
            'text-primary border-b-2 border-primary bg-primary/5' :
            'text-text-muted hover:text-text hover:bg-muted/50'}`
            }>

              <section.icon className="w-4 h-4" />
              <span className="hidden sm:inline">{section.label}</span>
            </button>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {/* Zugangsdaten – für alle Systeme gleich */}
          {active !== 'limits' && active !== 'troubleshooting' &&
          <div className="bg-muted/50 rounded-lg p-4 text-sm">
              <p className="font-medium text-text flex items-center gap-2 mb-2"><KeyRound className="w-4 h-4 text-primary" /> Ihre Zugangsdaten</p>
              <p className="text-text-muted">Server-URL:</p>
              <CopyField value={webdavUrl} />
              <p className="text-text-muted mt-2">
                Benutzername: <strong className="text-text">Ihre E-Mail-Adresse</strong> · Passwort: <strong className="text-text">das WebDAV-Token</strong> aus dem WebDAV-Dialog (nicht Ihr Login-Passwort)
              </p>
            </div>
          }

          {isLocalhost && active !== 'limits' && active !== 'troubleshooting' &&
          <Note tone="info" title="Lokale Installation: Adresse gilt nur auf diesem Computer">
              <p>
                „{url.hostname}“ funktioniert nur auf dem Rechner, auf dem die Filebox läuft. Von anderen Geräten im
                Heimnetz (Laptop, zweiter PC) stattdessen die IP-Adresse dieses Rechners verwenden, z. B.{' '}
                <code className="px-1 bg-muted rounded break-all">{lanExample}</code>.
              </p>
              <p>
                IP-Adresse herausfinden – macOS: Terminal → <code className="px-1 bg-muted rounded">ipconfig getifaddr en0</code>;
                Windows: Eingabeaufforderung → <code className="px-1 bg-muted rounded">ipconfig</code> („IPv4-Adresse“).
                Von unterwegs (außerhalb des Heimnetzes) ist die lokale Filebox nicht erreichbar.
              </p>
            </Note>
          }

          {active === 'windows' &&
          <>
              {insecure ?
            <Note tone="warn" title="Einmalige Einstellung nötig (unverschlüsselte Verbindung)">
                  <p>
                    Die Filebox wird hier über <strong>http</strong> (ohne SSL) angeboten. Windows sendet Benutzername und
                    Passwort standardmäßig nur über https. Mit <code className="px-1 bg-muted rounded">BasicAuthLevel = 2</code> erlauben
                    Sie die Anmeldung auch über http. Nutzen Sie das nur im eigenen Netzwerk.
                  </p>
                </Note> :

            <Note tone="ok" title="Verschlüsselte Verbindung (https)">
                  <p>Für die Anmeldung ist keine Registry-Änderung nötig. Empfohlen ist nur die Erhöhung der Download-Grenze (Schritt 1).</p>
                </Note>
            }

              <Step n={1} title="Windows-Einstellungen anpassen">
                <p>
                  Eingabeaufforderung <strong>als Administrator</strong> öffnen (Start → „cmd“ → Rechtsklick → „Als Administrator ausführen“)
                  und folgende Befehle einfügen:
                </p>
                <CopyField value={regCommands} />
                <ul className="list-disc list-inside text-xs space-y-1">
                  {insecure && <li><strong>BasicAuthLevel = 2</strong>: Anmeldung über http erlauben</li>}
                  <li><strong>FileSizeLimitInBytes</strong>: Windows bricht Downloads sonst ab ca. 47 MB ab (Standard 50.000.000 Bytes, neuer Wert ≈ 4 GB)</li>
                  <li>Der Neustart des Dienstes „WebClient“ übernimmt die Werte (alternativ PC neu starten)</li>
                </ul>
                <p className="text-xs">
                  Alternativ von Hand im Registrierungs-Editor (<code className="px-1 bg-muted rounded">regedit</code>) unter{' '}
                  <code className="px-1 bg-muted rounded break-all">{regKey}</code>.
                </p>
              </Step>

              <Step n={2} title="Netzlaufwerk verbinden">
                <ol className="list-decimal list-inside space-y-1">
                  <li>Explorer öffnen → Rechtsklick auf <strong>„Dieser PC“</strong> → <strong>„Netzlaufwerk verbinden…“</strong></li>
                  <li>Laufwerksbuchstaben wählen (z. B. Z:)</li>
                  <li>Bei „Ordner“ die Server-URL eingeben: <code className="px-1 bg-muted rounded break-all">{webdavUrl}</code></li>
                  <li>„Verbindung bei Anmeldung wiederherstellen“ und „Verbindung mit anderen Anmeldeinformationen herstellen“ aktivieren</li>
                  <li>„Fertig stellen“ → E-Mail und WebDAV-Token eingeben → „Anmeldedaten speichern“</li>
                </ol>
                <p>Alternativ in der Eingabeaufforderung:</p>
                <CopyField value={`net use Z: ${uncPath} /user:IHRE-EMAIL * /persistent:yes`} />
              </Step>
            </>
          }

          {active === 'macos' &&
          <>
              <Step n={1} title="Mit Server verbinden">
                <ol className="list-decimal list-inside space-y-1">
                  <li>Im Finder: Menü <strong>Gehe zu → Mit Server verbinden…</strong> (⌘K)</li>
                  <li>Server-URL eingeben: <code className="px-1 bg-muted rounded break-all">{webdavUrl}</code></li>
                  <li>Optional auf <strong>+</strong> klicken, um die Adresse als Favorit zu speichern</li>
                  <li>„Verbinden“ → <strong>„Registrierter Benutzer“</strong> → E-Mail und WebDAV-Token eingeben</li>
                  <li>„Passwort im Schlüsselbund sichern“ aktivieren</li>
                </ol>
                {insecure &&
              <p className="text-xs">macOS weist darauf hin, dass die Verbindung nicht verschlüsselt ist – mit „Verbinden“ bestätigen.</p>
              }
              </Step>
              <Note tone="info" title="Hinweis zu ._-Dateien">
                <p>
                  Der Finder legt beim Kopieren versteckte Hilfsdateien an (<code className="px-1 bg-muted rounded">._Name</code>,{' '}
                  <code className="px-1 bg-muted rounded">.DS_Store</code>). Diese erscheinen auch in der Weboberfläche und können
                  dort gelöscht werden. Abhilfe im Terminal:{' '}
                  <code className="px-1 bg-muted rounded">defaults write com.apple.desktopservices DSDontWriteNetworkStores -bool true</code>
                </p>
              </Note>
            </>
          }

          {active === 'linux' &&
          <>
              <Step n={1} title="Dateimanager (GNOME Dateien, Nautilus, Dolphin, Nemo)">
                <p>„Andere Orte“ bzw. „Mit Server verbinden“ wählen und eingeben:</p>
                <CopyField value={linuxUrl} />
                <p>Anschließend E-Mail und WebDAV-Token eingeben.{insecure ? ' (dav:// = unverschlüsselt, davs:// = https)' : ''}</p>
              </Step>
              <Step n={2} title="Dauerhaft einhängen mit davfs2 (optional)">
                <CopyField value={`sudo apt install davfs2\nsudo mkdir -p /mnt/filebox\nsudo mount -t davfs ${webdavUrl} /mnt/filebox -o uid=$(id -u),gid=$(id -g)`} />
              </Step>
              <Step n={3} title="Kommandozeile mit rclone (optional)">
                <CopyField value={`rclone config create filebox webdav url=${webdavUrl} vendor=other user=IHRE-EMAIL pass=$(rclone obscure WEBDAV-TOKEN)\nrclone ls filebox:`} />
              </Step>
            </>
          }

          {active === 'limits' &&
          <>
              <Note tone="warn" title={`Max. ${FILEBOX_MAX_FILE_LABEL} pro Datei`}>
                <p>Die Grenze gilt für WebDAV und die Weboberfläche gleichermaßen. Größere Dateien vorher verkleinern (z. B. Videos in geringerer Auflösung exportieren, PDFs komprimieren) oder aufteilen.</p>
              </Note>
              <div className="space-y-2 text-sm text-text-muted">
                <h3 className="font-medium text-text">Gut zu wissen</h3>
                <ul className="list-disc list-inside space-y-1">
                  <li>Windows lädt ohne die Einstellung <strong>FileSizeLimitInBytes</strong> nur Dateien bis ca. 47 MB herunter (50.000.000 Bytes).</li>
                  <li>Gelöschte Dateien landen im <strong>Papierkorb</strong> der Filebox und können dort wiederhergestellt werden.</li>
                  <li>Nicht erlaubt in Namen: <code className="px-1 bg-muted rounded">{'\\ / : * ? " < > |'}</code></li>
                  <li>Über WebDAV sehen Sie nur Ihre eigenen Dateien; Freigaben anderer finden Sie unter „Geteilt mit mir“ im Browser.</li>
                  <li>WebDAV ist langsamer als ein lokales Laufwerk; viele kleine Dateien kopieren dauert spürbar länger.</li>
                </ul>
              </div>
            </>
          }

          {active === 'troubleshooting' &&
          <div className="space-y-4">
              {[
            {
              title: 'Anmeldung schlägt fehl / „Zugriff verweigert“',
              items: [
              'Benutzername ist die E-Mail-Adresse, Passwort das WebDAV-Token – nicht das Login-Passwort',
              'Im WebDAV-Dialog ggf. „Neues Token“ erzeugen und erneut verbinden',
              'Ihr Konto braucht Filebox-Zugang (wird vom Administrator vergeben)',
              ...(insecure ? ['Windows: BasicAuthLevel = 2 gesetzt und Dienst „WebClient“ neu gestartet?'] : [])]

            },
            {
              title: 'Windows: „Netzwerkpfad nicht gefunden“ / Fehler 0x80070043',
              items: [
              'Dienst „WebClient“ läuft? (services.msc → WebClient → Starttyp „Automatisch“)',
              'URL exakt wie angegeben eingeben, inklusive Port',
              ...(isLocalhost ? ['Von einem anderen Gerät: statt „localhost“ die IP-Adresse des Filebox-Rechners verwenden; dessen Firewall muss den Port freigeben'] : []),
              'Alternativ die „net use“-Variante aus der Windows-Anleitung verwenden']

            },
            {
              title: 'Windows: Datei „überschreitet die zulässige Größe“',
              items: ['FileSizeLimitInBytes setzen (Windows-Anleitung, Schritt 1) und WebClient neu starten']
            },
            {
              title: 'Upload bricht ab',
              items: [`Die Datei ist größer als ${FILEBOX_MAX_FILE_LABEL} – vorher verkleinern oder aufteilen`, 'Verbindung prüfen und erneut versuchen']
            },
            {
              title: 'Änderungen erscheinen nicht',
              items: ['Weboberfläche neu laden; im Finder/Explorer mit F5 bzw. ⌘R aktualisieren']
            }].
            map((block) =>
            <div key={block.title} className="p-4 border border-border rounded-lg">
                  <h4 className="font-medium text-text mb-2">{block.title}</h4>
                  <ul className="text-sm text-text-muted space-y-1 list-disc list-inside">
                    {block.items.map((i) => <li key={i}>{i}</li>)}
                  </ul>
                </div>
            )}
              <div className="bg-muted/50 rounded-lg p-4 text-sm text-text-muted">
                <p className="font-medium text-text mb-1">Alternative Programme</p>
                <p>
                  <a href="https://cyberduck.io" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:text-primary-muted">Cyberduck</a>,{' '}
                  <a href="https://mountainduck.io" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:text-primary-muted">Mountain Duck</a>,{' '}
                  <a href="https://winscp.net" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:text-primary-muted">WinSCP</a> – Verbindungstyp
                  „WebDAV ({insecure ? 'HTTP' : 'HTTPS'})“, Server-URL und Zugangsdaten wie oben. Diese Programme benötigen keine Registry-Änderung.
                </p>
              </div>
            </div>
          }
        </div>

        <div className="p-4 border-t border-border bg-muted/30">
          <button onClick={onClose} className="w-full py-2 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors">
            Schließen
          </button>
        </div>
      </div>
    </div>);

}
