import { Component, type ReactNode } from "react";

/** Zeigt einen Fehler verständlich an, statt eine leere Seite zu hinterlassen. */
export class Fehlergrenze extends Component<{ children: ReactNode; schluessel?: string }, { fehler: Error | null }> {
  state = { fehler: null as Error | null };
  static getDerivedStateFromError(fehler: Error) {
    return { fehler };
  }
  componentDidUpdate(prev: { schluessel?: string }) {
    if (prev.schluessel !== this.props.schluessel && this.state.fehler) this.setState({ fehler: null });
  }
  render() {
    if (!this.state.fehler) return this.props.children;
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-bad/40 bg-panel p-6">
        <h1 className="text-lg font-semibold">Diese Ansicht konnte nicht geladen werden</h1>
        <p className="mt-2 text-sm text-text-2">
          Oft hilft Neuladen. Bleibt der Fehler, enthält wahrscheinlich eine von Claude geschriebene Datei einen Fehler – „Erneut analysieren“ bzw. „Lernplan aktualisieren“ unter Planung lässt Claude sie korrigieren. Nach einem Update: <b className="text-text">Lerndashboard starten.command</b> erneut ausführen.
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-panel-2 p-3 text-xs text-bad">{this.state.fehler.message}</pre>
        <div className="mt-4 flex gap-2">
          <button onClick={() => location.reload()} className="h-9 rounded-lg bg-accent px-3.5 text-sm font-medium text-on-accent">
            Neu laden
          </button>
          <a href="#/" onClick={() => this.setState({ fehler: null })} className="grid h-9 place-items-center rounded-lg border border-line px-3.5 text-sm">
            Zur Startseite
          </a>
        </div>
      </div>
    );
  }
}
