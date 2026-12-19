#!/bin/bash
# Installiert das Haus-Monitoring nativ auf dem Homebridge-Raspberry-Pi (Raspbian 11, armhf).
# Erwartet die Projektdateien in /tmp/haus-monitoring (vom Mac kopiert). Mehrfach ausführbar.
set -euo pipefail
SRC=/tmp/haus-monitoring
DEV=${STICK_DEVICE:-/dev/sda1}
MNT=/mnt/hausdaten
log() { echo "==> $*"; }

# ---------- 1. USB-Stick (ext4, Label hausdaten) ----------
if ! blkid -L hausdaten >/dev/null 2>&1; then
  FSTYPE=$(blkid -o value -s TYPE "$DEV" || true)
  mkdir -p /mnt/stickcheck
  mount -o ro "$DEV" /mnt/stickcheck
  COUNT=$(find /mnt/stickcheck -mindepth 1 -not -name 'System Volume Information' | head -1 | wc -l)
  umount /mnt/stickcheck; rmdir /mnt/stickcheck
  if [ "$COUNT" != "0" ]; then echo "Abbruch: $DEV ($FSTYPE) ist nicht leer."; exit 1; fi
  log "Formatiere leeren Stick $DEV ($FSTYPE) als ext4 (Label hausdaten)"
  mkfs.ext4 -F -L hausdaten -m 1 "$DEV"
fi
UUID=$(blkid -o value -s UUID "$(blkid -L hausdaten)")
mkdir -p "$MNT"
if ! grep -q "$UUID" /etc/fstab; then
  log "Trage Stick in /etc/fstab ein"
  echo "UUID=$UUID $MNT ext4 defaults,noatime,commit=60,nofail,x-systemd.device-timeout=15s 0 2" >> /etc/fstab
fi
systemctl daemon-reload
mountpoint -q "$MNT" || mount "$MNT"

# ---------- 2. Benutzer und Verzeichnisse ----------
id hausmon >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin hausmon
mkdir -p /opt/haus-monitoring /etc/haus-monitoring "$MNT/victoriametrics"
chown hausmon:hausmon "$MNT/victoriametrics"
rsync -a --delete "$SRC/collector/" /opt/haus-monitoring/collector/
rsync -a --delete "$SRC/dashboards/" /opt/haus-monitoring/dashboards/
rsync -a "$SRC/config/" /opt/haus-monitoring/config/
install -m 644 "$SRC/pi/scrape.yml" /opt/haus-monitoring/scrape.yml
install -m 644 "$SRC/pi/go2rtc.yaml" /opt/haus-monitoring/go2rtc.yaml
for f in collector.env go2rtc.env cloudflared.env; do
  [ -f "$SRC/secrets/$f" ] && install -m 600 -o hausmon -g hausmon "$SRC/secrets/$f" /etc/haus-monitoring/$f
done
chown root:root /etc/haus-monitoring/cloudflared.env 2>/dev/null || true

# ---------- 3. Programme ----------
gh_asset() { # repo, regex -> Download-URL der neuesten Version
  curl -fsSL "https://api.github.com/repos/$1/releases/latest" | grep -oE "\"browser_download_url\": *\"[^\"]*$2\"" | head -1 | cut -d'"' -f4
}
if [ ! -x /usr/local/bin/victoria-metrics ]; then
  log "Lade VictoriaMetrics (arm)"
  URL=$(gh_asset VictoriaMetrics/VictoriaMetrics 'victoria-metrics-linux-arm-v[0-9.]+\.tar\.gz')
  curl -fsSL "$URL" | tar -xz -C /tmp victoria-metrics-prod
  install -m 755 /tmp/victoria-metrics-prod /usr/local/bin/victoria-metrics
fi
if [ ! -x /usr/local/bin/go2rtc ]; then
  log "Lade go2rtc (arm)"
  curl -fsSL -o /tmp/go2rtc "$(gh_asset AlexxIT/go2rtc 'go2rtc_linux_arm')"
  install -m 755 /tmp/go2rtc /usr/local/bin/go2rtc
fi
if [ ! -x /usr/local/bin/cloudflared ]; then
  log "Lade cloudflared (arm)"
  curl -fsSL -o /tmp/cloudflared "$(gh_asset cloudflare/cloudflared 'cloudflared-linux-arm')"
  install -m 755 /tmp/cloudflared /usr/local/bin/cloudflared
fi
if ! dpkg -s grafana >/dev/null 2>&1; then
  log "Installiere Grafana aus apt.grafana.com"
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://apt.grafana.com/gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/grafana.gpg
  echo "deb [signed-by=/etc/apt/keyrings/grafana.gpg] https://apt.grafana.com stable main" > /etc/apt/sources.list.d/grafana.list
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq grafana
fi

# ---------- 4. Grafana-Konfiguration ----------
mkdir -p /etc/systemd/system/grafana-server.service.d
install -m 644 "$SRC/pi/grafana-override.conf" /etc/systemd/system/grafana-server.service.d/haus.conf
install -m 644 "$SRC/pi/provisioning/datasources/victoriametrics.yml" /etc/grafana/provisioning/datasources/victoriametrics.yml
install -m 644 "$SRC/pi/provisioning/dashboards/dashboards.yml" /etc/grafana/provisioning/dashboards/haus.yml
if [ -f "$SRC/secrets/grafana.db" ] && [ ! -f /var/lib/grafana/.haus-migriert ]; then
  log "Übernehme Grafana-Datenbank (Benutzer, Einstellungen) vom Mac"
  systemctl stop grafana-server || true
  install -m 640 -o grafana -g grafana "$SRC/secrets/grafana.db" /var/lib/grafana/grafana.db
  touch /var/lib/grafana/.haus-migriert
fi

# ---------- 5. Dienste ----------
install -m 644 "$SRC/pi/victoriametrics.service" /etc/systemd/system/victoriametrics.service
install -m 644 "$SRC/pi/haus-collector.service" /etc/systemd/system/haus-collector.service
install -m 644 "$SRC/pi/go2rtc.service" /etc/systemd/system/go2rtc.service
install -m 644 "$SRC/pi/cloudflared-haus.service" /etc/systemd/system/cloudflared-haus.service
install -m 755 "$SRC/pi/haus-storage-watchdog.sh" /usr/local/bin/haus-storage-watchdog.sh
install -m 644 "$SRC/pi/haus-storage-watchdog.service" /etc/systemd/system/haus-storage-watchdog.service
install -m 644 "$SRC/pi/haus-storage-watchdog.timer" /etc/systemd/system/haus-storage-watchdog.timer
install -m 644 "$SRC/pi/nginx-haus.conf" /etc/nginx/sites-available/haus-monitoring
ln -sf /etc/nginx/sites-available/haus-monitoring /etc/nginx/sites-enabled/haus-monitoring
nginx -t
systemctl daemon-reload
systemctl enable --now victoriametrics haus-collector go2rtc grafana-server
systemctl restart victoriametrics haus-collector go2rtc grafana-server
systemctl reload nginx
systemctl enable --now haus-storage-watchdog.timer
log "Fertig. cloudflared-haus wird separat gestartet (Umschaltung vom Mac)."
