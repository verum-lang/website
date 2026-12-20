---
id: "page:/de/studio"
slug: "/de/studio"
title: "Verum Studio"
description: "Ein browserbasierter grafischer Arbeitsbereich für lokales und Remote-Node-Editing von Verum, Live-LSP-Diagnose, interaktives VBC-Debugging, Proof Infoview, CBGR-Heraufstufung, Checkpoints und geprüfte Agenten-Zusammenarbeit."
locale: "de"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** ist der browserbasierte grafische Arbeitsbereich, der direkt in die Verum-Plattform (`verum_workbench`) integriert ist — sowohl für lokale Arbeitsstationen als auch für entfernte Entwicklungs- oder Build-Knoten. Er verbindet Multi-Tab-Quelltextbearbeitung, Live-Language-Server-Diagnose, projektweite Suche und Linting, Checkpoints, interaktives VBC-Stufe-0-Debugging, native Testausführung, Proof Infoview und CBGR-Heraufstufung, quellgebundenes Beweis-Replay, ATS-V-Architekturinspektion und geprüfte Agentensitzungen auf einer einheitlichen Oberfläche – mit vollständigen **Dark**- und **Light**-Themes und ganz ohne CDN-Abhängigkeiten.

<StudioGallery hydrate="load" locale="de" />

## Warum Studio existiert {#why-studio-exists}

Verum vereint Systemprogrammierung, graduelle Verifikation, Architekturtypen und lokale Agenten-Workflows. Das Lesen einer Compiler-Fehlermeldung, das Ausführen eines Skripts, das Beweis-Replay eines Theoremzertifikats über `verum-source-replay` sowie das Prüfen eines von einem Agenten vorgeschlagenen Diffs hängen allesamt von exakten Quelltextrevisionen ab.

Studio hält Editor-Puffer, Compiler-Analyse, Ausführungsbeleg und Beweisnachweis an denselben SHA-256-Quelltext-Digest und dieselbe Projektrevision gebunden. Das Bearbeiten einer Zeile macht veraltete Pläne ungültig und markiert ältere Belege explizit, anstatt überholte Prüfungen als aktuelle Nachweise auszugeben.

## Kernfunktionen {#core-capabilities}

| Arbeitsbereichsfläche | Was inspiziert und ausgeführt wird | Referenz |
| --- | --- | --- |
| **Explorer, Suche & Git** | Nach Bedarf geladener Verzeichnisbaum mit Datei-CRUD, Pfadfilter (`Cmd/Ctrl+P`), andockbare Arbeitsbereichssuche (`Cmd/Ctrl+Shift+F`, Regex-/Ganzwort-/Groß-Kleinschreibung-/Pfadfilter), Git-Badges (`M`, `A`, `D`, `R`, `??`), Diff-Review, Staging, Unstaging und Committen | [Projekt navigieren](/de/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Gemeinsamer LSP-Editor** | Multi-Tab-Editor auf Basis von `verum lsp` mit priorisierten Fast-/Slow-Warteschlangen, semantischer Hervorhebung (`&checked`/`&unsafe`/`deprecated`/`async`), Code-Faltung, Inlay-Hinweisen, Signaturhilfe, Aufruf-/Typhierarchie, Symbolen, Referenzen, Schnellkorrekturen (`Cmd/Ctrl+.`) und atomarer dateiübergreifender Umbenennung (`F2`) | [Sprachanalyse](/de/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Checkpoints & Live-Push** | Arbeitsbereichs-Checkpoints (`.verum-studio/checkpoints/`) mit Diff-Vorschau, Multi-Tab-Wiederherstellung und automatischen Schnappschüssen vor dem Anwenden sowie authentifizierte Live-Updates über SSE (`GET /events`) | [Checkpoints und Arbeitsbereichssuche](/de/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Projekt-Lint & native Tests** | Arbeitsbereichsweiter Linter mit Phrasensuche, Schweregradfiltern und in einem Schritt rückgängig machbaren Bearbeitungsvorschauen sowie ein integrierter nativer Test-Runner | [Projekt-Lint prüfen](/de/docs/tooling/studio#review-project-lint) |
| **Proof Infoview & CBGR-Heatmap** | Interaktiver Proof Infoview (`Alt+Shift+P`) mit solver-agnostischen Taktikvorschlägen, Inline-Taktik-REPL und Axiom-/Abhängigkeitswarnungen sowie CBGR-Referenz-Heatmap (`Alt+Shift+E`) mit sicherer Ein-Klick-Heraufstufung (`&T → &checked T`, `Alt+Shift+C`) | [Proof Infoview und CBGR-Heatmap](/de/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Interaktiver VBC-Debugger** | Stufe-0-Debugger mit Gutter-Haltepunkten (`F9`), Einzelschritt-Steuerung (`F5`/`F10`/`F11`/`Shift+F11`), Live-Aufrufstapel, Variablen und Registern mit CBGR-Referenz-Pills, Ausdrucksauswerter, erfasster Konsole und CBGR-Telemetrie | [Interaktiver VBC-Debugger](/de/docs/tooling/studio#interactive-vbc-debugger) |
| **Quellgebundenes Beweis-Replay** | Führt `verum-source-replay` für logische Theoreme (`verum-source-pi-id/1`) und endliche Funktionsverträge aus und zeigt Verpflichtungsbereiche sowie Prüfer-Bündel an | [Beweisnachweise inspizieren](/de/docs/tooling/studio#inspect-proof-evidence) |
| **Struktur & ATS-V** | AST-Deklarationsbaum mit `using`-Kontexten, `requires`/`ensures`-Klauseln, `@arch_module`-Kernel-Interpretationen & Standardwerten, synchronem Verify-Gate sowie maschinenlesbaren Dokument-Nachweispaketen | [Projektstruktur](/de/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Ausführung & Laufzeitdiagnose** | Führt Skripte und Module über die CLI mit konfigurierbaren Echtzeit-Budgets, Berechtigungsmodi, `verum.runtime-report/2`-Methoden-Dispatch-/CBGR-/Task-Snapshots und persistierten `.verum-studio/runs/`-Belegen aus | [Laufzeitdiagnose](/de/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Geprüfte Agenten-Zusammenarbeit** | Verbindet Codex- oder Antigravity-(`agy acp`)-Provider mit getrennten Author-/Reviewer-Rollen, synchroner Vorschlagsverifikation, expliziter Planinspektion vor dem Versand, Mailbox-Übergaben und verifizierten Aktionsreihenfolge-Traces | [Mit einem Agenten arbeiten](/de/docs/tooling/studio#work-with-an-agent) |
| **Lokales & Remote-Node-Hosting** | Sichere `127.0.0.1`-Loopback-Vorgabe mit SSH-Tunneling, direktes LAN-/Tailscale-/WireGuard-Binding (`--host`, `--port`), Origin-Pinning hinter HTTPS-Reverse-Proxys (`--public-origin`) und verpflichtende zeitkonstante Bearer-Token-Authentifizierung (`--token`) | [Lokales und Remote-Node-Hosting](/de/docs/tooling/studio#local-and-remote-node-hosting) |
| **Tastaturzentriert & zwei Themes** | Befehlspalette (`Cmd/Ctrl+Shift+P`), neu belegbare Tastenkürzel-Registrierung (`F1`), Steuerung für Schriftgröße und Ligaturen, System- / Light- / Dark-Themes sowie Live-Umschaltung der Oberfläche zwischen Englisch und Russisch ohne Verwerfen von Entwürfen | [Tastaturbefehle](/de/docs/tooling/studio#keyboard-commands) |

## Schnellstart {#quick-start}

Erstellen Sie den eigenständigen Studio-Host und den nativen Quelltext-Beweisworker aus dem Verum-Repository:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Öffnen Sie die ausgegebene URL in Ihrem Browser. Standardmäßig bindet Studio an `127.0.0.1` mit einem frischen 256-Bit-CSPRNG-Sitzungstoken, das bei jeder `/api`- und `/events`-Anfrage geprüft wird. CLI-Builds, die Studio enthalten, stellen außerdem `verum studio [WORKSPACE]` (Alias `verum playground`) bereit.

Sowohl `verum studio` als auch das eigenständige `verum-studio` unterstützen zudem das Hosting auf entfernten Entwicklungs-, Build- oder GPU-Knoten über `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) und `--token` (`VERUM_STUDIO_TOKEN`, mindestens 24 Zeichen):

```bash
# Hinter einem HTTPS-Reverse-Proxy auf einem entfernten Knoten
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

Siehe [Lokales und Remote-Node-Hosting](/de/docs/tooling/studio#local-and-remote-node-hosting) für SSH-Portweiterleitung, direktes WireGuard-/Tailscale-Binding und Reverse-Proxy-Konfiguration.

:::note{title="Sicherheits- und Ausführungsgrenze"}
Verum Studio bindet standardmäßig an `127.0.0.1` mit striktem DNS-Rebinding-Schutz, verlangt zeitkonstante Bearer-Token-Authentifizierung für jede `/api`- und `/events`-Anfrage und weist Cross-Origin-CSRF-Anfragen zurück. Beenden Sie beim Hosting auf einem entfernten Knoten die Transportverschlüsselung stets über einen HTTPS-Reverse-Proxy, WireGuard, Tailscale oder einen SSH-Tunnel. Übermittelte Verum-Programme laufen mit den Berechtigungen des Betriebssystemkontos auf dem Host; Echtzeit- und Stream-Budgets sind Ressourcenbegrenzungen und keine Betriebssystem-Sandbox. Öffnen und führen Sie nur Code aus, dem Sie vertrauen.
:::

## Parität von Light- und Dark-Theme {#light-and-dark-theme-parity}

Jedes Panel in Verum Studio – Explorer, CodeMirror-Editor, Diagnose, Beweisnachweise, Struktur, Diff-Review, Befehlspalette und Einstellungen – basiert auf einer einzigen semantischen CSS-Token-Tabelle für die Modi **System**, **Light** und **Dark**. Verwenden Sie die Schaltfläche **Compare both** in der Live-Aufnahmegalerie oben, um die Light- und Dark-Parität nebeneinander zu prüfen, oder klicken Sie auf eine beliebige Aufnahme, um sie im Vollbild zu untersuchen.

## Weiterführende Lektüre {#continue-reading}

- [Vollständiges Verum Studio-Referenzhandbuch](/de/docs/tooling/studio) – Tastenkürzel, Verträge für das Beweis-Replay, Laufzeitdiagnose, Agentenrollen und Stdlib-Build-Vergleiche
- [Natives Beweis-Replay (`verum-native/1`)](/de/docs/tooling/native-proof-replay) – exakte duale Substitutions- + NbE-Kernelregeln, die vom Beweisworker verwendet werden
- [Language Server Protocol (`verum lsp`)](/de/docs/tooling/lsp) – gemeinsamer Compiler-Analysedienst
- [CLI & Tooling](/de/docs/tooling/cli) – Befehlszeilen-Workflows für Build, Check, Verify und Stufenparität
