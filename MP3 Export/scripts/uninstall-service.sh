#!/bin/zsh
# Entfernt den MP3-Export-Hintergrunddienst. Exportierte Musik bleibt unberührt.
LABEL="local.mp3export"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null && echo "Dienst gestoppt." || echo "Dienst lief nicht."
rm -f "$HOME/Library/LaunchAgents/$LABEL.plist"
echo "Dienst entfernt."
