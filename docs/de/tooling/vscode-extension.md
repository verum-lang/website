---
sidebar_position: 7
title: VS-Code-Erweiterung
description: Verum-Sprachunterstützung für Visual Studio Code — Syntax, LSP, Inlay-Hinweise, Debugger, Profil-Dashboard.
locale: "de"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
slug: "/de/docs/tooling/vscode-extension"
---

# VS-Code-Erweiterung {#vs-code-extension}

Die Erweiterung **Verum for VS Code** ist die primäre IDE-Integration
für Verum. Sie ist ein schlanker VS-Code-Wrapper um `verum lsp` und
`verum dap` — die eigentliche Arbeit (Parsing, Typprüfung, Validierung von
Verfeinerungstypen, CBGR-Analyse, SMT-gestützte Verifikation) erfolgt im
`verum`-Binary. Die Erweiterung stellt die Editor-Oberfläche bereit:
Syntaxhervorhebung, Snippets, Befehle, Inlay-Hinweise, Code-Aktionen, das
Profil-Dashboard und die Debugger-Integration.

## Installation {#install}

### Aus dem Marketplace {#from-the-marketplace}

Installieren Sie [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) über den Marketplace oder führen Sie den folgenden Befehl im Terminal aus. Sie benötigen VS Code 1.150 oder höher.

```bash
code --install-extension MaximSereda.verum-vscode
```

### Aus einer `.vsix`-Datei {#from-a-vsix-file}

Öffnen Sie in der Ansicht „Erweiterungen“ das Menü **…**, wählen Sie „Aus VSIX installieren…“ und öffnen Sie die heruntergeladene Datei `verum-vscode-<version>.vsix`.

Die Erweiterung setzt voraus, dass das `verum`-Binary in `$PATH` liegt (oder
`verum.lsp.serverPath` auf einen absoluten Pfad gesetzt ist). Installieren Sie
die Toolchain gemäß [Installation](/de/docs/getting-started/installation).

## Enthaltene Komponenten {#what-ships-inside}

| Komponente | Funktion | Basis |
|------------|----------|-------|
| **TextMate-Grammatik** | Offline-Syntaxhervorhebung, grammatikvollständig gegenüber der [EBNF-Spezifikation](../reference/grammar-ebnf.md) — Schlüsselwörter, Verfeinerungsprädikate, mehrzeilige Raw-Strings, getaggte Literale, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Semantische Hervorhebung** | LSP-gestützte Ergänzungen auf TextMate-Basis: Verfeinerungs- vs. reguläre Typen, CBGR-Referenzstufen (Capability-basierte Generationenreferenzen), Beweisbezeichner, Kontext-Anbieter / -Konsumenten. | `verum lsp` → `textDocument/semanticTokens` |
| **Snippets** | Präfixgestützte Vorlagen für `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, Verfeinerungsformen, getaggte Literale, Beweisblöcke. | `snippets/verum.json` |
| **Diagnosen** | Versionierte Compiler-Diagnosen für geöffnete Puffer; explizite Cursor-Verfeinerungsergebnisse besitzen einen separaten Beweisstatus. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Code-Aktionen** | `&T` → `&checked T` hochstufen, Laufzeitprüfungs-Fallback einfügen, Verfeinerung abschwächen, in Sigma-Typ umwandeln. | `textDocument/codeAction` |
| **Inlay-Hinweise** | Inferierte Verfeinerungstypen, inferierte generische Parameter, CBGR-Stufenhinweise. | `textDocument/inlayHint` |
| **Profil-Dashboard** | Webview zur Anzeige von Verifikations-, CBGR- und Kompilierungsmetriken sowie Hotspot-Navigation. | Benutzerdefinierte Anfrage `verum/getProfile` |
| **Debug-Adapter** | Starten / Einzelschritte / Haltepunkte über `verum dap` per DAP über stdio. | `verum dap --transport stdio` |
| **Task-Provider** | `build` / `run` / `test` / `check` an `verum` angebunden mit dem Problem-Matcher `$verum`. | VS-Code-Task-API |
| **Terminal-Links** | `file.vr:42:10` wird in jedem Terminal zu einem anklickbaren Link. | VS-Code-Terminal-Link-API |

## Aktivierung {#activation}

Die Erweiterung wird aktiviert bei:

- Öffnen einer `.vr`-Datei (`onLanguage:verum`).
- Öffnen eines Arbeitsbereichs, der `verum.toml` oder mindestens eine `.vr`-Datei enthält.
- Starten einer Debug-Sitzung vom Typ `type: verum`.

Bei der Aktivierung startet die Erweiterung:

```
${verum.lsp.serverPath} lsp --transport stdio
```

und hält den Client über die gesamte Lebensdauer des Fensters aktiv. Die erste
geöffnete `.vr`-Datei wird als Modul analysiert. Spätere Bearbeitungen erzeugen
versionierte Analysen; importierte Typen und gesamtprojektweite Verträge
erfordern eine Projektprüfung.

## Architektur erkunden {#explore-architecture}

Öffnen Sie **Verum: Show Architecture**, um die Deklarationen, expliziten
Kontextanforderungen, Importe und Diagnosen der aktiven Datei zu untersuchen.
Die Baumansicht verwendet dieselbe `verum/documentSnapshot`-Antwort wie
[Studio](./studio.md), ohne zweiten Parser in der Erweiterung. Die Auswahl
eines Elements navigiert zu seinem Quellbereich.

Ein Snapshot muss mit URI, Version und Quell-Hash des geöffneten Puffers
übereinstimmen. Durch Bearbeiten, Schließen oder Wechseln von Dokumenten werden
veraltete Einträge verworfen; verspätete Antworten können sie nicht
wiederherstellen. Dies ist eine Ansicht von Architektur als Typ auf
Quelltextebene, kein Beweis des Laufzeitverhaltens und keine vollständige
modulübergreifende Analyse. Aktualisieren Sie das `verum`-Binary zusammen mit
der Erweiterung, um dieses Protokoll bereitzustellen.

Cursor-Verfeinerungsaktionen sind explizit und erfordern gespeicherten
Quelltext. Ergebnisse und vorgeschlagene Änderungen werden vor Anzeige oder
Anwendung gegen die Dokumentrevision geprüft. Die vier Validierungsresultate
sind **valid**, **invalid**, **unknown** und **not applicable**; eine leere
Diagnoseliste wird niemals als verifiziert gekennzeichnet. Siehe
[Verifikationsergebnisse](./lsp.md#analysis-revisions-and-verification-outcomes)
für die genaue Abgrenzung.

## Befehle {#commands}

Alle Befehle befinden sich in der Kategorie **`Verum`** (Ctrl/Cmd-Shift-P):

| Befehl | Standard-Tastenkürzel | Wirkung |
|--------|-----------------------|---------|
| `Verum: Run Current File` | `Cmd+Shift+R` | `verum run <file>` in einem Editor-Terminal. |
| `Verum: Run Test` | — | `verum test <file> --filter <fn>` am Cursor. |
| `Verum: Verify Function Contracts` | — | Funktionsweite Vertragsverifikation wird vom Sprachserver nicht bereitgestellt; verwenden Sie den Beweis-Workflow des Compilers. |
| `Verum: Show Escape Analysis` | — | Zeigt den CBGR-Escape-Analyse-Bericht für das `&`-Sigil am Cursor. Leitet erneut an `editor.action.showHover` weiter; die Hover-Blase enthält bereits das strukturierte Markdown (Stufe, Mutabilität, Escape-Urteil, Verfügbarkeit der Hochstufung). Wird von der LSP-Code-Aktion „View escape analysis details“ ausgelöst. |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Fordert den Server auf, `&T` → `&checked T` mit Beweiskommentar hochzustufen. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Kapselt in einen Laufzeit-Fallback, wenn die Escape-Analyse fehlschlägt. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Fragt den Server nach einem Verfeinerungsvorschlag für das Symbol am Cursor. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | Einmalige SMT-Validierung der Verfeinerung am Cursor. |
| `Verum: Profile Current File` | — | Führt Profiling aus; die Ergebnisse füllen das Dashboard. |
| `Verum: Open Profile Dashboard` | — | Fokussiert die Webview im Explorer-Bereich. |
| `Verum: Restart Language Server` | — | Beendet `verum lsp` und startet den Prozess neu. |
| `Verum: Show Language Server Status` | — | Aktueller Zustand + Absturzanzahl. |
| `Verum: Format Document` | `Cmd+Shift+F` | Delegiert an den LSP-Formatierer. |

Die unterstützten `verum/*`-JSON-RPC-Methoden für die Sprachinspektion werden
mit Studio geteilt; der Server leitet sie über
`LspService.build(...).custom_method(...)` weiter. Die SMT-Schicht ist hinter
einem dedizierten OS-Thread `verum-smt-worker` isoliert, sodass die
Handler-Futures `Send` sind — siehe
[LSP → Benutzerdefinierte `verum/*`-JSON-RPC-Methoden — Architektur](/de/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)
für den vollständigen Aufrufpfad.

## Konfiguration {#configuration}

Die Erweiterung liest Einstellungen unter `verum.*`. Die Standardwerte
entsprechen den Empfehlungen in [CLI](/de/docs/tooling/cli) und
[LSP](/de/docs/tooling/lsp).

### LSP {#lsp}

| Einstellung | Standard | Bedeutung |
|-------------|----------|-----------|
| `verum.lsp.enable` | `true` | Hauptschalter. |
| `verum.lsp.serverPath` | `"verum"` | Pfad zum `verum`-Binary. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (100 ms Frist) / `thorough` (1 s) / `complete` (konfiguriertes Timeout). |
| `verum.lsp.enableRefinementValidation` | `true` | Explizite Cursor-Verfeinerungsvalidierung aktivieren; Standard-Compiler-Diagnosen bleiben unabhängig. |
| `verum.lsp.showCounterexamples` | `true` | Konkrete Zeugenwerte an Verfeinerungsfehler anhängen. |
| `verum.lsp.showInlayHints` | `true` | Inferierte Typen und CBGR-Stufen inline anzeigen. |
| `verum.lsp.diagnosticDelay` | `200` ms | Entprellzeit für die Aktualisierung der Architekturansicht nach einer Bearbeitung. |
| `verum.lsp.verificationEngine` | `"auto"` | Solver-agnostischer Verifikationsmodus (`auto` / `fast` / `balanced` / `thorough` / `disabled`). Zugrunde liegende Verifikations-Engines sind Compiler-Interna. |
| `verum.lsp.verificationTimeout` | `50` ms | Verifikations-Timeout pro Verifikationsverpflichtung für Live-Cursor-Validierung (Build-Zeit-Timeout ist separat; siehe `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Cursor-Ergebnisse nach Quelltextinhalt, Position, Modus und Konfiguration zwischenspeichern. |
| `verum.lsp.cacheTtlSeconds` | `300` | Lebensdauer (TTL) der Cache-Einträge. Der Server übernimmt Kapazität/TTL im laufenden Betrieb bei `workspace/didChangeConfiguration` — kein Neustart nötig. |
| `verum.lsp.cacheMaxEntries` | `1000` | Cache-Kapazität. Bei Verkleinerung werden älteste Einträge verdrängt. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Maximale Anzahl an Ausführungs-Trace-Schritten, die an ein Gegenbeispiel angehängt werden. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` protokolliert den LSP-Datenverkehr im Ausgabekanal. |

### CBGR {#cbgr}

| Einstellung | Standard | Bedeutung |
|-------------|----------|-----------|
| `verum.cbgr.enableProfiling` | `false` | CBGR-Profiling pro Dereferenzierung aktivieren (Ziel `< 15 ns` pro Prüfung). |
| `verum.cbgr.showOptimizationHints` | `false` | Optionale Inlay-Hinweise an jeder `&`-Referenz — kompakte Plaketten (`0ns` für hochstufbare Referenzen, `~1.5ns` für CBGR-Stufe 0, nichts bei `&checked` / `&unsafe`). In Typpositionen (`fn f(p: &T)`) übersprungen. Standardmäßig deaktiviert; die Hover-Blase zeigt diese Information bereits bei Bedarf. |

### Verifikation {#verification}

| Einstellung | Standard | Bedeutung |
|-------------|----------|-----------|
| `verum.verification.showCostWarnings` | `true` | Warnen, wenn eine einzelne Verpflichtung den Langsamkeits-Schwellenwert überschreitet. |
| `verum.verification.slowThresholdMs` | `5000` | Schwellenwert für langsame Verifikation. |

### Lint- und Formatierungsintegration {#lint-and-formatting-integration}

| Einstellung | Standard | Bedeutung |
|-------------|----------|-----------|
| `verum.lint.enabled` | `true` | `verum lint` bei der Veröffentlichung von Diagnosen für gespeicherte Puffer ausführen. |
| `verum.lint.profile` | `null` | Optionales `--profile NAME`, das an `verum lint` weitergereicht wird. |
| `verum.lint.binary` | `null` | Pfad zur `verum`-Binärdatei für das Linting (`null` löst über `PATH` auf). |
| `verum.fmt.enabled` | `true` | `verum fmt` als maßgebliche Quelle für `textDocument/formatting` nutzen (`false` fällt auf den In-LSP-Formatierer zurück). |
| `verum.fmt.binary` | `null` | Pfad zur `verum`-Binärdatei für die Formatierung (`null` löst über `PATH` auf). |

### Code-Lens / Formatierung / Debugging {#code-lens-formatting-debug}

| Einstellung | Standard | Bedeutung |
|-------------|----------|-----------|
| `verum.codeLens.enable` | `true` | Alle Code-Lenses ein-/ausschalten. |
| `verum.codeLens.showRunButton` | `true` | „▶ Run“ über `fn main`. |
| `verum.codeLens.showTestButton` | `true` | „▶ Test“ über `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Referenzanzahl über jedem Top-Level-Symbol. |
| `verum.formatting.enable` | `true` | Beim Speichern formatieren. |
| `verum.semanticHighlighting.enable` | `true` | LSP-Semantik-Tokens zusätzlich zu TextMate verwenden. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, vollständige Schritt-/Haltepunkt-Unterstützung) oder `aot` (LLVM, eingeschränkt). |
| `verum.debug.dapServerPath` | `""` | DAP-Server-Pfad überschreiben; leer fällt auf `verum.lsp.serverPath` zurück. |

Einstellungsänderungen werden live über `workspace/didChangeConfiguration`
weitergeleitet — für keine davon ist ein Neustart erforderlich.

## Modell der Syntaxhervorhebung {#syntax-highlighting-model}

Die Grammatik ist **grammatikgetrieben**: Jedes Schlüsselwort, jede
Literalform und jede Attributform in der
[EBNF-Spezifikation](../reference/grammar-ebnf.md) besitzt ein entsprechendes
TextMate-Muster. Wichtige Punkte:

- **Schlüsselwörter**. Alle vier Ebenen — reserviert (`let` / `fn` / `is`),
  primär (`type` / `where` / `using`), Kontrollfluss, Async, Beweise — werden
  vollständig erkannt. Rust-artige Schlüsselwörter wie `struct` / `enum` /
  `trait` / `impl` / `ref` / `move` / `drop` sind **keine** Verum-Syntax und
  werden nicht hervorgehoben.
- **Zeichenketten**. Dreifache Anführungszeichen `"""..."""` (immer raw, immer
  mehrzeilig), Byte-Strings `b"..."`, interpolierte Strings `f"..."` /
  `f"""..."""` (mit `{expr:format}`-Formatspezifikations-Scope im Inneren),
  Zeichenliterale `'x'`.
- **Getaggte Literale**. `sql#"""..."""` und rund 40 Format-Tag-Varianten
  (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`, `rx`, `url`, `d`,
  `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`, `asm`, …) mit
  sprachspezifischen eingebetteten Scopes, wo es sinnvoll ist, sowie
  `${expr}`-Interpolation.
- **Verfeinerungsprädikate**. Die Form `{ self > 0 && self <= 100 }` nach
  einer Typreferenz wird heuristisch erkannt und erhält den Scope
  `meta.refinement.verum`, wobei `self` als Sprachvariable hervorgehoben wird.
- **Attribute**. `@derive(A, B)` hebt jede Ableitung hervor;
  `@verify(formal)` prüft gegen die 13 Strategien in der Grammatik;
  `@name(args)` erhält generische Parameter-/Werte-Scopes.
- **Kein `#[...]`**. Verum verwendet ausschließlich `@`; es gibt keine
  Rust-artigen Hash-Attribute.
- **Keine `name!`-Makros**. Verum kennt keine Makro-Ausrufezeichen-Syntax —
  Kompilierzeitkonstrukte verwenden alle `@` (`@derive`, `@const`, `@cfg`,
  `@sql_query`, benutzerdefinierte `@my_macro`).

## Snippets-Kurzübersicht {#snippets-cheatsheet}

Die gebräuchlichsten Präfixe:

| Präfix | Wird erweitert zu |
|--------|-------------------|
| `fn` | Funktionsdefinition |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Funktion mit typisierter Fehlergrenze |
| `fn-using` | Funktion mit `using [Context]`-Klausel |
| `type` | Typalias |
| `type-refined` | Verfeinerungstyp (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Record- / Summentyp |
| `type-newtype` | Opaker Wrapper (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | `implement [Proto] for Type`-Formen |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Modulimporte |
| `match-maybe` / `match-result` | Pattern-Matching auf `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Fehlerbehandlungsblöcke |
| `defer` / `errdefer` | Bereichsgebundene Bereinigung |
| `async-fn` / `spawn` / `nursery` / `select` | Async / strukturierte Nebenläufigkeit |
| `ref-checked` / `ref-unsafe` | CBGR-Stufen-Sigils |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Beweiskonstrukte |
| `sql` / `rx` / `json` / `html` / `url` / `date` | Vorlagen für getaggte Literale |
| `fstring` / `fstring-multi` / `raw-string` | Zeichenkettenliteral-Formen |

## Debugging {#debugging}

Die Erweiterung liefert den VS-Code-Debug-Konfigurationstyp `verum` mit.
Drücken Sie F5 in einer beliebigen `.vr`-Datei, um die Standardkonfiguration zu
starten:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` führt das Programm über den VBC-Interpreter (Verum Bytecode)
mit voller DAP-Unterstützung aus (Step-Into, Step-Over, Haltepunkte,
Variableninspektion). `tier: "aot"` linkt nativ und bietet einen reduzierten
Haltepunkt-Satz. Die Auswahlpalette für Erstkonfigurationen stellt drei
Vorlagen bereit: *Debug Current File*, *Debug with Arguments*, *Debug (Stop on
Entry)*.

## Tasks {#tasks}

Die Erweiterung registriert einen Task-Typ `verum`. In `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

Der Problem-Matcher `$verum` parst Ausgaben im Format `error[V####]: …` /
`--> file.vr:L:C` und stellt sie als Diagnosen im Probleme-Panel dar.

## Fehlerbehebung {#troubleshooting}

### Statusleiste zeigt `Verum: Error` {#status-bar-shows-verum-error}

Der LSP-Server konnte nicht gestartet werden. Prüfen Sie den Ausgabekanal
*Verum Language Server* auf die tatsächliche `stderr`-Ausgabe. Häufigste
Ursachen:

- `verum` nicht in `$PATH` — korrigieren Sie `verum.lsp.serverPath`.
- `verum`-Version zu alt für die Grammatik in Ihrer Datei — laden Sie das Binary
  erneut von [GitHub Releases](https://github.com/verum-lang/verum/releases)
  herunter und ersetzen Sie `/usr/local/bin/verum`.
- Firmen-VPN schreibt Zertifikate um — ohne Belang; LSP nutzt stdio.

### `verum.lsp.verificationEngine` auf `fast` oder `disabled` gesetzt überspringt komplexe Verfeinerungen {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Erwartetes Verhalten — `fast` verwendet ein reduziertes Verifikationsbudget für
interaktive Latenz, während `disabled` Cursor-Verfeinerungsabfragen deaktiviert
(und `unknown` zurückgibt). Verwenden Sie `auto` oder `balanced` für die
tägliche Verfeinerungsprüfung oder `thorough`, wenn Sie aktiv anspruchsvollere
Verpflichtungen beweisen. Siehe
[Verifikation / SMT-Routing](/de/docs/verification/smt-routing).

### `@verify(formal)`-Verpflichtungen laufen während der Eingabe in einen Timeout {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` ist standardmäßig auf `quick` (≤ 100 ms Budget)
eingestellt. Für aktiv bewiesene Dateien erhöhen Sie auf `thorough` — dies
akzeptiert eine Obergrenze von 1 s und versucht es erneut mit einer anderen
Taktik. Für volle Solver-Budgets verifizieren Sie zur Build-Zeit über
`verum check` statt bei der Eingabe.

### „Cannot promote: escape analysis could not prove safety“ {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` weist den Compiler an, eine
CBGR-Referenz auf die kostenfreie Stufe hochzustufen. Wenn die Escape-Analyse
nicht beweisen kann, dass die Referenz stack-lokal ist, wird die Hochstufung
abgelehnt. Verwenden Sie stattdessen `Verum: Add Runtime Check (Result<T, E>)`,
das die Dereferenzierung in ein fehlbares Ergebnis kapselt.

## Siehe auch {#see-also}

- **[LSP](/de/docs/tooling/lsp)** — der Protokoll-Funktionsumfang, den die
  Erweiterung zugänglich macht.
- **[CLI](/de/docs/tooling/cli)** — die Befehle, die von Task-, Run-, Test-
  und Debug-Aktionen aufgerufen werden.
- **[Installation](/de/docs/getting-started/installation)** — Installation des
  `verum`-Binaries, das die Erweiterung steuert.
- **[Studio](/de/docs/tooling/studio)** — grafischer Arbeitsbereich auf Basis
  desselben Sprachdienstes.
