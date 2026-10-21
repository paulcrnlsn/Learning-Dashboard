#!/bin/bash
# Beendet das Lerndashboard und meldet den Hintergrunddienst ab.
/bin/bash "$(dirname "$0")/App/scripts/dienst.sh" stop
echo
echo "Dieses Fenster kann geschlossen werden."
