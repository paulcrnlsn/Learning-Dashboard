#!/bin/bash
# Lerndashboard als Hintergrunddienst (launchd) starten, stoppen, Status anzeigen.
#   dienst.sh start   – startet (bzw. ersetzt eine alte Version) und öffnet den Browser.
#                       Läuft danach im Hintergrund weiter, auch nach Neustart des Macs, bis „stop“.
#   dienst.sh stop    – beendet den Dienst und meldet ihn ab.
#   dienst.sh status
#   dienst.sh run     – (intern, von launchd) sucht Node bei jedem Start neu und startet den Server
set -u
PORT="${LERNDASHBOARD_PORT:-4747}"
LABEL="de.lerndashboard"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR/.." || exit 1   # Wurzelordner: dort liegt mise.toml
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/Lerndashboard.log"
DOMAIN="gui/$(id -u)"
URL="http://localhost:$PORT"

finde_node() {
  [ -n "${LERNDASHBOARD_NODE:-}" ] && [ -x "$LERNDASHBOARD_NODE" ] && { echo "$LERNDASHBOARD_NODE"; return; }
  if command -v node >/dev/null 2>&1; then command -v node; return; fi
  # Versionsmanager: Doppelklick auf .command lädt deren Shell-Aktivierung nicht
  for m in mise "$HOME/.local/bin/mise" /opt/homebrew/bin/mise; do
    p="$("$m" which node 2>/dev/null)" && [ -x "$p" ] && { echo "$p"; return; }
  done
  for p in "${MISE_DATA_DIR:-$HOME/.local/share/mise}/shims/node" "$HOME/.asdf/shims/node" /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node"; do [ -x "$p" ] && { echo "$p"; return; }; done
  if [ -s "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1; command -v node && return; fi
  return 1
}

laufende_version() { curl -s --max-time 2 "http://127.0.0.1:$PORT/api/version" | sed -n 's/.*"version":"\([^"]*\)".*/\1/p'; }

alte_prozesse_beenden() {
  # Alles, was auf dem Port lauscht und ein Lerndashboard ist (z. B. aus einem alten Terminalfenster)
  for pid in $(lsof -nP -iTCP:$PORT -sTCP:LISTEN -t 2>/dev/null); do
    if ps -o command= -p "$pid" | grep -q "lerndashboard.mjs"; then kill "$pid" 2>/dev/null; fi
  done
  for _ in $(seq 1 20); do lsof -nP -iTCP:$PORT -sTCP:LISTEN -t >/dev/null 2>&1 || return 0; sleep 0.25; done
}

xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

node_pruefen() {
  NODE="$(finde_node)" || { echo "Node.js nicht gefunden. Bitte Node 20 oder neuer installieren (siehe README)."; exit 1; }
  "$NODE" -e 'process.exit(parseInt(process.versions.node) < 20 ? 1 : 0)' 2>/dev/null ||
    { echo "Node.js unter $NODE ist zu alt oder startet nicht ($("$NODE" -v 2>&1)). Bitte Node 20 oder neuer installieren."; exit 1; }
}

run() {
  node_pruefen
  exec "$NODE" "$APP_DIR/dist/lerndashboard.mjs" serve --port "$PORT"
}

start() {
  node_pruefen
  SOLL="$("$NODE" "$APP_DIR/dist/lerndashboard.mjs" --version)"
  [ -n "$SOLL" ] || { echo "Node ($NODE) kann das Dashboard nicht starten."; exit 1; }
  IST="$(laufende_version)"
  if [ "$IST" = "$SOLL" ] && launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then
    echo "Lerndashboard $SOLL läuft bereits im Hintergrund."
    open "$URL"; return 0
  fi
  launchctl bootout "$DOMAIN/$LABEL" >/dev/null 2>&1
  alte_prozesse_beenden
  if lsof -nP -iTCP:$PORT -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo "Port $PORT ist von einem anderen Programm belegt:"; lsof -nP -iTCP:$PORT -sTCP:LISTEN; exit 1
  fi
  mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
  : > "$LOG"   # frisches Protokoll, damit bei Fehlern die aktuelle Ursache oben steht
  cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$(xml "$APP_DIR/scripts/dienst.sh")</string>
    <string>run</string>
  </array>
  <key>WorkingDirectory</key><string>$(xml "$APP_DIR")</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>LERNDASHBOARD_DIENST</key><string>1</string>
    <key>LERNDASHBOARD_PORT</key><string>$PORT</string>
    <key>LERNDASHBOARD_NODE</key><string>$(xml "${LERNDASHBOARD_NODE:-}")</string>
    <key>PATH</key><string>$(xml "$(dirname "$NODE")"):$HOME/.local/bin:$HOME/.local/share/mise/shims:/opt/homebrew/bin:/usr/local/bin:/Library/TeX/texbin:/usr/bin:/bin:/usr/sbin:/sbin</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>StandardOutPath</key><string>$(xml "$LOG")</string>
  <key>StandardErrorPath</key><string>$(xml "$LOG")</string>
</dict>
</plist>
PL
  launchctl bootstrap "$DOMAIN" "$PLIST" || { echo "Start fehlgeschlagen. Protokoll: $LOG"; exit 1; }
  for _ in $(seq 1 120); do   # bis 30 s: der erste Start sucht Claude Code und liest alle Module
    [ "$(laufende_version)" = "$SOLL" ] && { echo "Lerndashboard $SOLL läuft im Hintergrund: $URL"; open "$URL"; return 0; }
    sleep 0.25
  done
  echo "Der Dienst antwortet nicht. Letzte Zeilen aus $LOG:"; tail -n 20 "$LOG"
  echo
  echo "Häufige Ursachen: Ordner liegt unter Schreibtisch/Dokumente/iCloud (macOS sperrt den Zugriff),"
  echo "Node wurde entfernt, oder der Ordner wurde verschoben – dann diese Datei einfach erneut starten."
  exit 1
}

stop() {
  rm -f "$PLIST"   # zuerst, damit nichts neu startet (auch wenn der Dienst selbst „stop“ aufruft)
  launchctl bootout "$DOMAIN/$LABEL" >/dev/null 2>&1
  alte_prozesse_beenden
  echo "Lerndashboard gestoppt."
}

status() {
  V="$(laufende_version)"
  if [ -n "$V" ]; then echo "Läuft (Version $V): $URL"; else echo "Läuft nicht."; fi
  [ -f "$PLIST" ] && echo "Als Hintergrunddienst angemeldet (startet bei der Anmeldung)."
}

case "${1:-start}" in
  start) start ;;
  stop) stop ;;
  run) run ;;
  status) status ;;
  *) echo "Aufruf: dienst.sh start|stop|status|run"; exit 2 ;;
esac
