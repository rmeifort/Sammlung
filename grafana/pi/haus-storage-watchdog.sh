#!/bin/bash
# Prueft jede Minute den USB-Stick fuer die Historie und bringt VictoriaMetrics
# nach Ab-/Umstecken des Sticks oder I/O-Fehlern automatisch wieder hoch.
MNT=/mnt/hausdaten
DEV=$(blkid -L hausdaten 2>/dev/null)
log() { logger -t haus-storage-watchdog "$*"; }

healthy() { mountpoint -q "$MNT" && ls "$MNT/victoriametrics" >/dev/null 2>&1; }

if ! healthy; then
  if [ -z "$DEV" ]; then log "Stick 'hausdaten' nicht gefunden – warte"; exit 0; fi
  log "Speicher nicht gesund – haenge $DEV neu ein"
  systemctl stop victoriametrics
  mountpoint -q "$MNT" && umount -l "$MNT"
  fsck.ext4 -p "$DEV" >/dev/null 2>&1
  mount "$MNT" || { log "mount fehlgeschlagen"; exit 1; }
  systemctl reset-failed victoriametrics
  systemctl start victoriametrics && log "VictoriaMetrics neu gestartet"
  exit 0
fi

if ! systemctl is-active -q victoriametrics; then
  log "VictoriaMetrics nicht aktiv – starte"
  systemctl reset-failed victoriametrics
  systemctl start victoriametrics
fi
