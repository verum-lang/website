---
id: "page:/de/studio"
slug: "/de/studio"
title: "Verum Studio"
description: "Ein lokaler grafischer Arbeitsbereich für die Bearbeitung von Verum-Quelltext, Live-LSP-Diagnose, Projekt-Lint, quellgebundenes Beweis-Replay, ATS-V-Inspektion und geprüfte Agenten-Zusammenarbeit."
locale: "de"
canonicalId: "page:/studio"
canonicalSha256: "6cd860abd0de6417"
---

# Verum Studio {#verum-studio}

**Verum Studio** ist der lokale, browserbasierte grafische Arbeitsbereich, der direkt in die Verum-Plattform (`verum_workbench`) integriert ist. Er verbindet Quelltextbearbeitung, Live-Language-Server-Diagnose, projektweites Linting, begrenzte Ausführungsbelege, quellgebundenes Beweis-Replay, ATS-V-Architekturinspektion und geprüfte Agentensitzungen auf einer einheitlichen Oberfläche – mit vollständigen **Dark**- und **Light**-Themes und ganz ohne CDN-Abhängigkeiten.

<StudioGallery hydrate="load" locale="de" />

## Warum Studio existiert {#why-studio-exists}

Verum vereint Systemprogrammierung, graduelle Verifikation, Architekturtypen und lokale Agenten-Workflows. Das Lesen einer Compiler-Fehlermeldung, das Ausführen eines Skripts, das Beweis-Replay eines Theoremzertifikats über `verum-source-replay` sowie das Prüfen eines von einem Agenten vorgeschlagenen Diffs hängen allesamt von exakten Quelltextrevisionen ab.

Studio hält Editor-Puffer, Compiler-Analyse, Ausführungsbeleg und Beweisnachweis an denselben SHA-256-Quelltext-Digest und dieselbe Projektrevision gebunden. Das Bearbeiten einer Zeile macht veraltete Pläne ungültig und markiert ältere Belege explizit, anstatt überholte Prüfungen als aktuelle Nachweise auszugeben.

## Kernfunktionen {#core-capabilities}

| Arbeitsbereichsfläche | Was inspiziert und ausgeführt wird | Referenz |
| --- | --- | --- |
| **Explorer & Git-Review** | Nach Bedarf geladener Verzeichnisbaum, Pfadfilter (`Cmd/Ctrl+P`), Git-Index-/Arbeitsbaum-Badges (`M`, `A`, `D`, `R`, `??`) sowie schreibgeschützte Prüfung von vorgemerkten und Arbeits-Diffs | [Projekt navigieren](/de/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Gemeinsamer LSP-Editor** | Integrierter Editor auf Basis desselben `verum lsp`-Workers: Live-Diagnose ungespeicherter Puffer, Hover-Signaturen, Vervollständigung, Formatierung, Gehe zu Definition (`F12`), Schnellkorrekturen (`Cmd/Ctrl+.`) und Symbolumbenennung (`F2`) | [Sprachanalyse](/de/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Projekt-Lint & Diagnose** | Arbeitsbereichsweiter Linter mit exakter Phrasensuche, Schweregradfiltern, kopierbaren Diagnoseberichten und in einem Schritt rückgängig machbaren Bearbeitungsvorschauen | [Projekt-Lint prüfen](/de/docs/tooling/studio#review-project-lint) |
| **Beweis- & CBGR-Inspektor** | Live-Proof-Infoview, Redlichkeitsprüfungen und CBGR-Referenz-Heatmap mit sicherer Ein-Klick-Heraufstufung (`&T → &checked T`) | [Beweisnachweise inspizieren](/de/docs/tooling/studio#inspect-proof-evidence) |
| **Interaktiver VBC-Debugger** | Gutter-Haltepunkte, Step-over-/Step-into-/Step-out-Ausführung, Live-Aufrufstapel, Variablen & Register sowie CBGR-Telemetrieleiste | [Skript erkunden](/de/docs/tooling/studio#explore-a-script) |
| **Quellgebundenes Beweis-Replay** | Führt `verum-source-replay` für logische Theoreme (`verum-source-pi-id/1`) und endliche Funktionsverträge aus und zeigt Verpflichtungsbereiche sowie Prüfer-Bündel an | [Beweisnachweise inspizieren](/de/docs/tooling/studio#inspect-proof-evidence) |
| **Struktur & ATS-V** | AST-Deklarationsbaum mit `using`-Kontexten, `requires`/`ensures`-Klauseln, `@arch_module`-Kernel-Interpretationen & Standardwerten sowie maschinenlesbaren Dokument-Nachweispaketen | [Projektstruktur](/de/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Ausführung & Laufzeitdiagnose** | Führt Skripte und Module über die CLI mit konfigurierbaren Echtzeit-Budgets, Berechtigungsmodi, `verum.runtime-report/2`-Methoden-Dispatch-/CBGR-/Task-Snapshots und persistierten `.verum-studio/runs/`-Belegen aus | [Laufzeitdiagnose](/de/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Geprüfte Agenten-Zusammenarbeit** | Verbindet lokale Codex- oder Antigravity-(`agy acp`)-Provider mit getrennten Author-/Reviewer-Rollen, expliziter Planinspektion vor dem Versand, Mailbox-Übergaben und verifizierten Aktionsreihenfolge-Traces | [Mit einem Agenten arbeiten](/de/docs/tooling/studio#work-with-an-agent) |
| **Tastaturzentriert & zwei Themes** | Befehlspalette (`Cmd/Ctrl+Shift+P`), neu belegbare Tastenkürzel-Registrierung (`F1`), System- / Light- / Dark-Themes sowie Live-Umschaltung der Oberfläche zwischen Englisch und Russisch ohne Verwerfen von Entwürfen | [Tastaturbefehle](/de/docs/tooling/studio#keyboard-commands) |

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

Öffnen Sie die ausgegebene Loopback-URL in Ihrem Browser. Die Start-URL enthält ein sitzungsspezifisches Zugangsmerkmal, das im aktuellen Browser-Tab gespeichert und bei jedem API-Aufruf verifiziert wird. CLI-Builds, die Studio enthalten, stellen außerdem `verum studio DIRECTORY` (und `verum playground`) bereit.

:::note{title="Sicherheits- und Ausführungsgrenze"}
Verum Studio bindet ausschließlich an die Loopback-Schnittstelle (`127.0.0.1`) für die lokale Einzelbenutzer-Entwicklung. Übermittelte Verum-Programme laufen mit den Berechtigungen Ihres lokalen Betriebssystemkontos; Echtzeit- und Stream-Budgets sind Ressourcenbegrenzungen und keine Betriebssystem-Sandbox. Öffnen und führen Sie nur Code aus, dem Sie vertrauen.
:::

## Parität von Light- und Dark-Theme {#light-and-dark-theme-parity}

Jedes Panel in Verum Studio – Explorer, CodeMirror-Editor, Diagnose, Beweisnachweise, Struktur, Diff-Review, Befehlspalette und Einstellungen – basiert auf einer einzigen semantischen CSS-Token-Tabelle für die Modi **System**, **Light** und **Dark**. Verwenden Sie die Schaltfläche **Compare both** in der Live-Aufnahmegalerie oben, um die Light- und Dark-Parität nebeneinander zu prüfen, oder klicken Sie auf eine beliebige Aufnahme, um sie im Vollbild zu untersuchen.

## Weiterführende Lektüre {#continue-reading}

- [Vollständiges Verum Studio-Referenzhandbuch](/de/docs/tooling/studio) – Tastenkürzel, Verträge für das Beweis-Replay, Laufzeitdiagnose, Agentenrollen und Stdlib-Build-Vergleiche
- [Natives Beweis-Replay (`verum-native/1`)](/de/docs/tooling/native-proof-replay) – exakte duale Substitutions- + NbE-Kernelregeln, die vom Beweisworker verwendet werden
- [Language Server Protocol (`verum lsp`)](/de/docs/tooling/lsp) – gemeinsamer Compiler-Analysedienst
- [CLI & Tooling](/de/docs/tooling/cli) – Befehlszeilen-Workflows für Build, Check, Verify und Stufenparität
