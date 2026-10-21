#!/bin/bash
# Startet das Lerndashboard im Hintergrund und öffnet es im Browser.
# Es läuft weiter, wenn du dieses Fenster schließt – auch nach einem Neustart –, bis du „Lerndashboard stoppen“ ausführst.
/bin/bash "$(dirname "$0")/App/scripts/dienst.sh" start
echo
echo "Dieses Fenster kann geschlossen werden."
