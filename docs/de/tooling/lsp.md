---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — Diagnosen, Vervollständigung, Hover, Verfeinerungs-Gegenbeispiele, CBGR-Hinweise.
locale: "de"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/de/docs/tooling/lsp"
---

# Language Server {#language-server}

`verum lsp` betreibt standardmäßig einen Server nach dem **Language Server
Protocol 3.17** über stdin/stdout und unterstützt außerdem
`--transport socket --port <PORT>` (TCP auf `127.0.0.1`) sowie
`--transport pipe` (Unix-Domain-Socket `/tmp/verum-lsp.sock` oder
Windows-Named-Pipe `\\.\pipe\verum-lsp`). Jeder gängige Editor kann sich damit
verbinden. Der Server teilt sich seine Indexierungs-Infrastruktur mit
[Studio](/de/docs/tooling/studio) und der REPL.

## Schnellstart {#quick-start}

Öffnen Sie diese eigenständige Datei in einem beliebigen LSP-fähigen Editor, um Verfeinerungs-Signaturen im Hover, CBGR-Borrow-Stufen und Live-Diagnosen von `verum lsp` zu inspizieren:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## LSP-Einrichtung in 60 Sekunden überprüfen {#verify-lsp-in-60-seconds}

1. **Prüfen, ob die Server-Binärdatei startet:** Führen Sie `verum lsp --help` aus und vergewissern Sie sich, dass Ihr Editor auf dieselbe ausführbare `verum`-Datei in `PATH` verweist (verwenden Sie `verum doctor`, um die Verfügbarkeit der Stdlib-Metadaten zu prüfen).
2. **Transportmodus prüfen:** Die meisten Editoren starten `verum lsp` über stdio; für Remote-Debugging oder manuelle Inspektion übergeben Sie `--transport socket --port 9257` oder `--transport pipe`.
3. **Live-Analyseumfang inspizieren:** Bewegen Sie den Mauszeiger über ein Präludium-Symbol (`List`, `Maybe`) oder einen `mount core.*`-Import. Wenn Diagnosen fehlende Stdlib-Metadaten in einem eigenständigen Host melden, prüfen Sie, ob das eingebettete `.core_metadata`-Artefakt der Release-Binärdatei intakt ist.
4. **Skript- vs. Modulmodus abgleichen:** Dateien ohne `#!` oder `// /// script`-Frontmatter verwenden standardmäßig Modulsyntax; öffnen Sie Top-Level-Scratch-Skripte mit `languageId: "verum-script"` oder fügen Sie einen Skript-Header hinzu.
5. **Gesamtprojekt-Prüfungen bestätigen:** Der LSP prüft geöffnete Puffer und referenzierte Abhängigkeitsdeklarationen für Feedback mit geringer Latenz; führen Sie `verum check` oder `verum verify` über die CLI aus, um vollständige Projekt-Builds und Vertragsprüfungen abzuschließen.

## Funktionen {#features}

### Diagnosen {#diagnostics}

Geöffnete Dokumente werden geparst und gegen eine erfasste
Projektquell-Generation typgeprüft. Der Dienst teilt sich die
Modulkandidaten-Auflösung, Exportsichtbarkeit, Importauflösung und
Deklarationsvorbereitung mit dem Compiler. Projekttypen, Funktionen, Aliase und
Re-Exporte speisen daher Diagnosen, die Vervollständigung importierter Namen,
Hover und Definitionsnavigation aus derselben Quellen-Registry.

Quelldateien, die mit `#!` (UTF-8-BOM-tolerant) oder einem eingebetteten
`// /// script`-Frontmatter-Block beginnen, werden als Skripte analysiert.
Ihre Top-Level-Anweisungen verwenden den Skript-Gültigkeitsbereich des
Compilers, und Diagnosen behalten die ursprünglichen Quellpositionen bei.
Deklariert ein `// /// script` ... `// ///`-Frontmatter-Block lokale
`path`-Abhängigkeiten — entweder als Tabellen-Array
(`dependencies = [{ name = "helper", path = "./helper" }]`) oder in
Tabellenform (`[dependencies]` / `helper = { path = "./helper" }`) — extrahiert
und löst der Language Server diese lokalen Module automatisch für Diagnosen,
Hover, Vervollständigung und „Gehe zu Definition“ auf, ohne dass eine
`verum.toml` erforderlich ist. Dateien ohne Skript-Header verwenden
standardmäßig Modulsyntax. Clients können einen Eintrag explizit mit
`languageId: "verum-script"` öffnen, um Top-Level-Anweisungen zuzulassen, oder
mit `"verum"`, um Quelldeklarationen beizubehalten. Der Modus gehört zu diesem
Dokument, geht in die Projektrevision ein und bleibt über inkrementelle
Bearbeitungen hinweg erhalten. Er autorisiert keine Skriptsyntax in importierten
Dateien. Um den Modus zu ändern, schließen Sie das Dokument und öffnen es mit
der entsprechenden Language-ID erneut. Studio stellt diese gemeinsame Richtlinie
in seinen Ausführungsoptionen bereit.

Ein `Verum.toml`- oder `verum.toml`-Manifest liefert den Cog-Namen sowie lokale
Pfadabhängigkeiten und wählt `src/` als Quellwurzel, sofern dieses Verzeichnis
existiert. Ohne Manifest bleibt das Workspace-Verzeichnis die Quellwurzel.
Geöffnete Puffer überschreiben erfasste Festplatteninhalte. Änderungen an
effektiven Abhängigkeitsinhalten prüfen geöffnete Konsumenten erneut,
einschließlich Konsumenten, deren Dokumentversion sich nicht geändert hat. Das
Öffnen oder Schließen einer unveränderten gespeicherten Quelle nutzt die
Analyse der anderen Dokumente wieder. Das Schließen einer bearbeiteten
Abhängigkeit im Quell-Layout stellt deren Festplatteninhalte wieder her und
invalidiert Konsumenten, sofern diese Inhalte abweichen. Das Schließen einer
nie gespeicherten Datei entfernt deren Deklarationen aus der Generation. Die
Wiederverwendung basiert auf den tatsächlichen Moduldaten, die der Prüfer
gelesen hat, einschließlich fehlgeschlagener Suchvorgänge und Aliase.
Unabhängige Bearbeitungen können eine abgeschlossene Prüfung beibehalten und
dabei deren Projektgenerations-Quittung fortschreiben. Re-Exporte, beobachtete
Deklarationsänderungen und neu auflösbare Importe invalidieren diese
Wiederverwendung; ein Katalog-Scan hängt konservativ vom gesamten Katalog ab.
Dateiüberwachungs-Benachrichtigungen und Analyseanfragen erkennen ebenfalls
geänderte Festplattenquellen und Manifeste.

Geöffnete Einträge innerhalb des Projekts, aber außerhalb der konfigurierten
Quellwurzel nehmen ebenfalls an der Analyse teil. Ihre projektrelative
Modulzugehörigkeit und exakten Puffer-Bytes gelangen in dieselbe
Quellgeneration; der Dienst muss sie weder zuerst speichern noch zusätzliche
Verzeichnisse durchsuchen. Diese Einträge nehmen teil, solange sie geöffnet
sind. Importe, Typen und Navigation nutzen dieselbe Registry wie reguläre
Projektquellen. Zwei Quelldateien, die dasselbe Modul beanspruchen, werden als
mehrdeutig abgelehnt; keine Datei überschreibt die andere. Der explizite
Skriptmodus umgeht diese Regel nicht und erlaubt keinem Eintrag, ein
installiertes Bibliotheksmodul zu ersetzen. Die Modulzugehörigkeit bleibt
erhalten, wenn der Projektnamensraum konfiguriert ist. Lokale und
Abhängigkeitsmodule mit demselben Suffix behalten getrennte Identitäten; eine
mehrdeutige relative Anfrage muss qualifiziert werden, statt eines nach
Registrierungsreihenfolge auszuwählen.

Jeder veröffentlichte Diagnosesatz enthält seine Dokumentversion;
Snapshot-Anfragen geben zudem einen Projektgenerations-Hash zurück, der aus den
effektiven Quellen, der Projektkonfiguration und der Bibliotheksidentität
abgeleitet wird. Dokumentversionen und Inkarnationen beim erneuten Öffnen
bleiben getrennte Publikationswächter. Veraltete Diagnose-Generationen können
aktuelle Ergebnisse nicht ersetzen. `verum/getProfile` meldet abgeschlossene
Projektprüfungen in `compilationMetrics.projectChecks`, sodass die
Wiederverwendung unveränderter Dokumente beobachtbar ist. Positionen verwenden
LSP-UTF-16-Spalten, einschließlich Nicht-BMP-Zeichen und CRLF-Zeilenenden. Ohne
Workspace-Wurzel bleibt die Analyse modullokal.

Die Release-CLI stellt diesem Dienst ihre eingebetteten
Standardbibliotheks-Typmetadaten zur Verfügung. Bibliotheksimporte nutzen die
Modulexport-Projektion und den Typprüfer des Compilers, einschließlich
Deklarationszugehörigkeit, öffentlicher Sichtbarkeit, Konstanten und
statischer Werte. Snapshots enthalten `library_metadata.sha256`; die
Artefaktidentität geht ebenfalls in den Projektgenerations-Hash ein.
Bibliothekssymbole ohne Quelltext liefern Typinformationen ohne erfundenen
Navigationsort.

Eigenständige Hosts können das passende Release-Artefakt `.core_metadata`
bereitstellen. Ohne dieses meldet `analysis_scope` eine Analyse mit Builtins.
Über die Registry installierte binäre Cogs werden vom Editor-Dienst nicht
geladen. Das Seeding reiner Quell-Blanket-Protokolle bleibt Aufgabe des
Compilers. Eine leere Diagnoseliste deckt die geöffneten Modulrümpfe und
verfügbaren Abhängigkeitsdeklarationen ab, nicht jeden Abhängigkeitsrumpf oder
gesamtprojektweite Verträge. Verwenden Sie den Projektprüfer der CLI für die
Build-Abnahme. Ein optionaler Festplatten-Lint läuft nur, wenn die
gespeicherte Quelle mit dem Puffer übereinstimmt; die
Cursor-Verfeinerungsvalidierung ist eine separate Anfrage.

Diagnosebereiche gehören zu der Datei und Quellrevision, die sie erzeugt haben.
Fehler, die beim Importieren einer Abhängigkeit entdeckt werden, werden für
diese Abhängigkeit veröffentlicht, einschließlich geschlossener Dateien;
Antworten auf Diagnose-Pulls enthalten sie als verknüpfte Dokumentberichte.
Dokument-Snapshots legen sie in `dependency_diagnostics` mit Quell-URI und
SHA-256 getrennt von Diagnosen für den aktuellen Puffer offen. Unicode-Spalten
verwenden LSP-UTF-16-Koordinaten.

Die Anfragen `verum/documentSnapshot` und `verum/projectSnapshot` stellen
dieselben Deklarationen, aufgelösten Bindungen, Quell-Hashes, die
Projektrevision und Erfassungsprobleme Studio, der Architekturansicht von VS
Code und geprüften Agenten-Tools bereit. Die Quellerfassung ist auf 4.096
Dateien, 512 KiB pro Datei und 64 MiB insgesamt begrenzt; das Überschreiten eines
Limits meldet eine nicht verfügbare Analyse, anstatt eine ältere Generation
beizubehalten. Explizite Quellbibliotheks-Verzeichnisse können beim Start über
die Zuordnung `initializationOptions.libraryRoots` von Cog-Name auf die
absolute Quellwurzel übergeben werden. Benutzerdefinierte Build-Feature-Auswahl,
dateirelative Mounts und das Laden binärer Archive bleiben Aufgaben des
Compiler-Builds.

### Verlustfreier IDE-Syntaxbaum {#lossless-ide-syntax-tree}

Geöffnete Dokumente werden durch die verlustfreie, inkrementelle
Syntaxbaum-Pipeline (`LosslessParser` / `EventBasedParser` mit `AstSink`)
geparst und bewahren den exakten Quelltext für verlustfreies Round-Tripping
neben dem semantischen AST für Diagnosen, Navigation und Refactoring.

Protokolldeklarationen in jeder Oberflächenschreibweise — `protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol` und
`unsafe type ... is protocol` — delegieren direkt an die kanonische
Compiler-Grammatik statt an einen separaten reduzierten Parser. Sowohl der
verlustfreie konkrete Syntaxbaum als auch der abgesenkte kanonische
`TypeDecl`-Protokollträger behalten die exakte `FileId`-Identität,
bytegenaue Spans, zusammenhängende vorangestellte äußere Attribute (wie
`@cfg` und `@deprecated`), Sichtbarkeitsmodifikatoren (einschließlich
eingeschränktem `public(in ...)`), generische Parameter, `extends`-Schranken,
`where`- und `where meta`-Klauseln, assoziierte Typen und Konstanten sowie
Kontextmethoden-Signaturen bei. Greift die Syntaxwiederherstellung innerhalb
einer fehlerhaften Protokolldeklaration, wird jede wiederhergestellte
Parser-Diagnose exakt an dem Span des fehlerhaften Tokens ausgegeben.

### Codenavigation {#code-navigation}

- **Gehe zu Definition / Deklaration / Typdefinition / Implementierung.**
- **Referenzen suchen** — einschließlich Protokollmethoden-Dispatches.
  Bei einer per `mount` eingebundenen Funktion verfolgt der Server die
  Deklaration über geöffnete Dateien hinweg, einschließlich Aufrufen über einen
  Import-Alias. Eine lokale Bindung mit demselben Namen gehört zu einer anderen
  Deklaration.
- **Dokumentsymbole** — einklappbarer Baum der Top-Level-Einträge.
- **Workspace-Symbole** — Fuzzy-Suche über Cogs hinweg.
- **Dokument-Hervorhebungen & Links** — Hervorhebung desselben Symbols und
  anklickbare `mount`-Links.
- **Auswahl- & Faltbereiche** — syntaxbewusstes Erweitern/Verkleinern der
  Auswahl und Code-Faltung.
- **Aufrufhierarchie** — wer diese Funktion aufruft und wen sie aufruft.
- **Typhierarchie** — wer dieses Protokoll implementiert und wer es erweitert.
- **CodeLens & Inline-Debug-Werte** — ausführbare Einstiegspunkte und
  Wertinspektion im Debugger.

### Bearbeitung {#editing}

- **Vervollständigung** — kontextbewusst, Protokollmethoden nach `.`,
  Mustervervollständigungen in `match`, Moduleinträge nach `mount`.
  Attributargumente mit einer endlichen Menge zulässiger Werte geben
  LSP-Auswahl-Snippets aus: Die Eingabe von `@inline(` bietet inline `always |
  never | hint | release` an; `@repr(` bietet `C | packed | transparent |
  cache_optimal`; `@optimize(` bietet `none | size | speed | balanced`;
  `@device(` bietet `cpu | gpu`.
- **Signaturhilfe** — Live-Argumenthinweise während des Tippens eines Aufrufs.
- **Hover** — vollständiger Typ, Verfeinerungen, Verträge, Attribute,
  Dok-Kommentare sowie berechnete **effektive** Eigenschaften (z. B.
  „promoted to `&checked`“).
- **Inlay-Hints**:
  - Inferierte Typen bei `let`-Bindungen.
  - CBGR-Stufe (`&T` → `&checked T` nach Hochstufung).
  - Capability-Bits (`Database with [Read]`).
  - `using [...]`-Kontextklauseln (wenn implizit).
  - Verfeinerungsprädikate (wenn inferiert).
- **Umbenennen** — symbolbewusst, berücksichtigt Sichtbarkeit.
  Bei per `mount` eingebundenen Funktionen öffnen Sie die importierenden
  Dateien, bevor Sie die Deklaration umbenennen. Erkennt der Projektgraph einen
  geschlossenen Importeur, lehnt der Server die Umbenennung ab, um eine
  unvollständige Bearbeitung zu vermeiden. Ebenso lehnt er mehrdeutige
  Bearbeitungen und Änderungen ab, die einen lokalen Import-Alias
  überschreiben würden.
- **Code-Aktionen**:
  - Auto-Import.
  - Fehlende Protokollmethoden ableiten.
  - `@verify(...)`-Annotation hinzufügen.
  - `match`-Zweige aufteilen / zusammenführen.
  - Zu `&checked` hochstufen, wo der Beweis gelingt.
  - `if let` in `match` umwandeln.
  - Makros inline expandieren.
  - „Funktion extrahieren“ mit automatischer `using [...]`-Propagierung.

### Formatierung {#formatting}

- **Vollständige Datei-, Bereichs- und On-Type-Formatierung** (ausgelöst bei
  `}`, `;`, `\n` sowie `>` für `|>`-Pipelines) über `verum fmt` (mit
  In-LSP-Fallback, wenn `fmt.enabled` auf `false` steht).
- Konfigurierbar über `[fmt]` (oder `[format]`) in `verum.toml` oder `.verum.toml`:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Refactoring {#refactoring}

- **Funktion / Variable extrahieren.**
- **Funktion / Variable inlinen.**
- **Verfeinerungsform umwandeln** — inline ↔ Typebene ↔ reine
  `requires`-Klausel.
- **Anheben / Absenken** — eine Bindung in der Blockstruktur nach oben oder
  unten verschieben.
- **Entzuckern** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Semantische Tokens {#semantic-tokens}

Feingranulare Syntaxhervorhebung auf Basis statischer Analyse:

- Unterscheidet **ungenutzte** / mutierte / verschobene Variablen.
- Färbt **Capability-tragende Referenzen** unterschiedlich ein.
- Kennzeichnet **verifizierte** gegenüber unverifizierten Codepfaden.
- Unterschiedliche Farbgebung für **reine** gegenüber kontextnutzenden oder
  seiteneffektbehafteten Funktionen.

## Konfiguration {#configuration}

Der Server berücksichtigt jede Konfigurationsoption, die der Client über
`initializationOptions` (beim Start) **und** über
`workspace/didChangeConfiguration` (im laufenden Betrieb, ohne Neustart)
sendet. Verschachtelte Objekte der Form
`{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`,
die über `workspace/didChangeConfiguration` gesendet werden, werden auf
dieselben unten gezeigten `LspConfig`-Schlüssel verflacht.

### Schlüssel für `initializationOptions` {#initializationoptions-keys}

| Schlüssel | Typ | Standardwert | Zweck |
|-----|------|---------|---------|
| `enableRefinementValidation` | bool | `true` | Hauptschalter für Verfeinerungs-Diagnosen. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Frist pro Aufruf: 100 ms, 1 s oder das konfigurierte `verificationTimeout`. |
| `showCounterexamples` | bool | `true` | Konkrete Gegenbeispiele in Diagnosen aufnehmen. |
| `maxCounterexampleTraces` | int | `5` | Obergrenze für Ausführungsspur-Schritte in einem Gegenbeispiel. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | Solver-agnostische Verifikationsstrategie für die Cursor-Verfeinerungsvalidierung (`"disabled"` deaktiviert Worker-Abfragen und liefert `unknown`). |
| `verificationTimeout` | int (ms) | `50` | Verifikationszeitlimit pro Abfrage für die Live-Cursor-Validierung (akzeptiert auch das Alias `smtTimeout`). |
| `cacheValidationResults` | bool | `true` | Verifikationsabfragen zwischenspeichern, damit unveränderte Verfeinerungen nicht erneut ausgeführt werden. |
| `cacheTtlSeconds` | int | `300` | Gültigkeitsdauer (TTL) eines Cache-Eintrags. |
| `cacheMaxEntries` | int | `1000` | Cache-Kapazität. Bei Verkleinerung werden die ältesten Einträge verdrängt. |
| `cbgrEnableProfiling` | bool | `false` | CBGR-Laufzeit-Profiling-Instrumentierung aktivieren. |
| `cbgrShowOptimizationHints` | bool | `false` | Opt-in-CBGR-Inlay-Hints (`0ns`- / `~1.5ns`-Badges). |
| `verificationShowCostWarnings` | bool | `true` | Diagnosen veröffentlichen, wenn die Verifikation einer Funktion langsam ist. |
| `verificationSlowThresholdMs` | int | `5000` | Schwellenwert, ab dem eine Funktion als „langsam“ gilt. |
| `lint.enabled` | bool | `true` | `verum lint` beim Veröffentlichen von Diagnosen auf gespeicherten Dokumenten ausführen (flaches Alias: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | Optionales `--profile NAME`, das an `verum lint` weitergereicht wird (flaches Alias: `lintProfile`). |
| `lint.binary` | string \| null | `null` | Expliziter Pfad zur `verum`-Binärdatei für das Linting (`null` nutzt `PATH`; flaches Alias: `lintBinary`). |
| `fmt.enabled` | bool | `true` | `textDocument/formatting` über `verum fmt` leiten (`false` fällt auf den In-LSP-Formatierer zurück; flaches Alias: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Expliziter Pfad zur `verum`-Binärdatei für die Formatierung (`null` nutzt `PATH`; flaches Alias: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Optionale Startzuordnung von Cog-Name auf das absolute Quellwurzelverzeichnis für Quellbibliotheken. |

Der Server wendet diese Schlüssel einmal zur `initialize`-Zeit an und erneut,
sobald er `workspace/didChangeConfiguration` empfängt. Der Cache wird direkt
im Speicher angepasst (`resize`) — warme Einträge bleiben erhalten, sofern
die neue Kapazität dies zulässt. Beachten Sie, dass `verum_lsp` seine
Konfiguration aus den LSP-`initializationOptions` und
`workspace/didChangeConfiguration` liest, nicht aus einem `[lsp]`-Abschnitt in
`verum.toml`.

### Editorseitige Überschreibungen (VS Code) {#editor-side-overrides-vs-code}

Die VS-Code-Erweiterung stellt diese `verum.*`-Einstellungen in
`settings.json` bereit und leitet ihre serverseitigen Schlüssel beim Start
sowie bei Konfigurationsänderungen im laufenden Betrieb weiter:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="VS-Code-Schema vs. vollständige LSP-Initialisierungsoptionen"}
`verum.lsp.smtTimeout` wird als `smtTimeout` weitergereicht (das `verum lsp`
neben `verificationTimeout` akzeptiert). Die zusätzlichen serverseitigen
Schlüssel `verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*` und
`libraryRoots` werden von `verum lsp` direkt über LSP-`initializationOptions`
akzeptiert (z. B. in Neovim oder eigenen LSP-Clients), statt im Manifest der
VS-Code-Erweiterung als Einstellungen deklariert zu sein.
:::

### Benutzerdefinierte `verum/*`-JSON-RPC-Methoden — Architektur {#custom-verum-json-rpc-methods-architecture}

Die unterstützten `verum/*`-Methoden sind unter
[Benutzerdefinierte LSP-Erweiterungen](#custom-lsp-extensions) aufgeführt. Ihr
Aufrufpfad ist:

1. Der Client sendet `verum/validateRefinement` (oder ähnlich) über den
   stdio- / TCP- / Pipe-Transport.
2. Der LSP-Router verteilt an die passende asynchrone `handle_*`-Methode,
   registriert über die Standard-Kette für benutzerdefinierte Methoden.
3. Verfeinerungs-Handler erfassen das geöffnete Dokument und analysieren genau
   diesen Quelltext. Die Validierung sendet SMT-Arbeit an einen dedizierten
   Thread `verum-smt-worker`. Eine Antwort wird abgelehnt, falls das Dokument
   während der Analyse geändert, geschlossen oder erneut geöffnet wurde.
4. Der Worker-Thread besitzt den Solver-Adapter-Kontext exklusiv; er liefert
   `SmtCheckResult` über einen `tokio.sync.oneshot` zurück. Nur `Send`-Typen
   überschreiten die `await`-Grenze.
5. `getEscapeAnalysis` und `getProfile` berühren die SMT-Schicht nicht — sie
   laufen direkt im asynchronen Kontext des Handlers.

Ergänzende clientseitige Oberflächen:

- `verum.showEscapeAnalysis` (VS-Code-Befehl) positioniert den Cursor neu und
  ruft `editor.action.showHover` auf — die Hover-Blase enthält bereits das
  vollständige vom Server gelieferte CBGR-Markdown.
- Quick-Fixes / Hochstufung zu `&checked` stehen ebenfalls über das reguläre
  `textDocument/codeAction` bereit, das der LSP bereits weiterleitet.
- Die CLI-Befehle `verum profile` / `verum verify --profile` bleiben die
  nicht-interaktiven Einstiegspunkte.

## Editor-Integration {#editor-integration}

### VS Code {#vs-code}

Installieren Sie [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) über den Marketplace oder führen Sie den folgenden Befehl im Terminal aus. Sie benötigen VS Code 1.150 oder höher.

```bash
code --install-extension MaximSereda.verum-vscode
```

Funktionen speziell in der VS-Code-Erweiterung:

- Inline-Gegenbeispiel-Explorer.
- CodeLens „Test am Cursor ausführen“.
- Explizite Cursor-Verfeinerungsvalidierung mit unterscheidbaren nicht
  schlüssigen Ergebnissen.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### JetBrains-IDEs {#jetbrains-ides}

Installieren Sie das **Verum**-Plugin aus dem Marketplace. Es registriert
einen nativen LSP-Client und stellt die Verum-spezifischen Quick-Fixes im
IntelliJ-Intention-Menü bereit.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / jeder LSP-fähige Editor {#kate-sublime-any-lsp-capable-editor}

Generisches LSP-Setup: Befehl `verum lsp`, Wurzelmarkierung `verum.toml`,
Dateityp `.vr`.

## Benutzerdefinierte LSP-Erweiterungen {#custom-lsp-extensions}

Über das Standard-LSP 3.17 hinaus bedient der Verum-Server diese
JSON-RPC-Methoden:

| Methode                      | Zweck                                                                                                                                           |
|------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | Liefert den eingebetteten Standardbibliotheks-Quelltext für einen `core.*`-Modul-URI (verwendet für „Gehe zu Definition“ in die Stdlib). |
| `verum/validateRefinement`   | Validiert die Verfeinerung an einer Cursor-Position; liefert `{ status, valid, diagnostics, performance_ms }` samt Gegenbeispielen und Quick-Fix-Edits. |
| `verum/promoteToChecked`     | Stuft `&T` → `&checked T` mit Beweiskommentar hoch; liefert die anzuwendenden `TextEdit`s.                                                     |
| `verum/inferRefinement`      | Inferiert den engsten Verfeinerungstyp für ein Symbol aus seinen Verwendungen; liefert `{ inferred_type, confidence, usages, edits }`.          |
| `verum/getEscapeAnalysis`    | CBGR-Escape-Analysebericht für das Referenz-Sigil unter dem Cursor; liefert `{ markdown, range, sigil, tier, derefCostNs, promotable }`.       |
| `verum/getProfile`           | Liefert die zwischengespeicherte Kompilierungs- / CBGR-Profiling-Zusammenfassung pro Dokument für das Dashboard-Webview.                        |
| `verum/documentSnapshot`     | Liefert `verum-document-analysis/1` für ein geöffnetes Dokument (Quell-Hash, Version, Diagnosen, Deklarationen, Kontexte, Mounts, Abhängigkeitsdiagnosen). |
| `verum/documentEvidence`     | Liefert strukturierte Verifikations- und Analyseevidenz für einen Snapshot eines geöffneten Dokuments.                                          |
| `verum/projectSnapshot`      | Liefert `verum-project-analysis/1` über geöffnete Dokumente und Quellabhängigkeiten hinweg (`coverage: "open-documents-and-source-dependencies"`), einschließlich Importtopologie und Bibliotheksmetadaten. |
| `verum/checkSnapshot`        | Prüft ein geöffnetes Dokument (Warm-Pfad) oder einen temporären alternativen Quelltextentwurf und stellt den geöffneten Puffer bei Rückkehr wieder her. |

Diese Methoden sind über die Kette für benutzerdefinierte Methoden des
LSP-Dienstes registriert. Die SMT-Adapter-Sitzung, welche die
Verfeinerungsmethoden antreibt, läuft auf einem eigenen Betriebssystem-Thread
(`verum-smt-worker`), isoliert von der asynchronen Laufzeit, sodass Futures,
die die `Send`-Grenze überschreiten, niemals nicht-`Send`-fähige
Adapter-Bindungstypen erfassen.

## Analyserevisionen und Verifikationsergebnisse {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` akzeptiert `{ textDocument: { uri }, version }` und
gibt `verum-document-analysis/1` zurück: den exakten Quell-Hash, die Version,
Compiler-Diagnosen, Deklarationsbereiche, Kontextanforderungen und Mounts. Eine
abweichende Version wird mit `ContentModified` abgelehnt.
`verum/documentEvidence` prüft strukturierte Evidenz für einen Snapshot eines
geöffneten Dokuments, und `verum/checkSnapshot` prüft entweder den warmen
geöffneten Puffer oder einen temporären Quelltextentwurf und stellt den
geöffneten Puffer beim Verlassen wieder her. `verum/projectSnapshot` liefert
`verum-project-analysis/1` über geöffnete Dokumente und Quellabhängigkeiten
hinweg mit `coverage: "open-documents-and-source-dependencies"`; dies ist kein
gesamtprojektweiter Beweis. [Studio](./studio.md) und die
[VS-Code-Erweiterung](./vscode-extension.md) nutzen diese gemeinsamen
Projektionen.

Die Verfeinerungsmethoden verwenden Felder in `snake_case`: `text_document`,
`include_proof`, `inferred_type` und `performance_ms`. Das Dokument muss in
der LSP-Sitzung geöffnet sein. `verum/validateRefinement` meldet einen der
folgenden Statuswerte:

| Status | Bedeutung |
|--------|---------|
| `valid` | Die ausgewählte Verfeinerungsverpflichtung wurde entladen. |
| `invalid` | Für diese Verpflichtung wurde ein Gegenbeispiel gefunden. |
| `unknown` | Die Validierung war deaktiviert, vom gewählten Worker nicht unterstützt, lief in ein Zeitlimit oder war nicht schlüssig. |
| `not_applicable` | Am Cursor wurde keine unterstützte Verfeinerungsverpflichtung gefunden. |

Das Kompatibilitätsfeld `valid` ist nur beim Status `valid` wahr. Eine
fehlende Verpflichtung, ein fehlendes Ergebnis oder ein Zeitlimit darf niemals
als Beweis dargestellt werden. Validierungs-Caches sind an Quelltextinhalt, Cursor-Position, Modus und
Konfiguration gebunden. Nicht schlüssige Ergebnisse werden nicht
zwischengespeichert. Das Setzen von `verificationEngine` auf `"disabled"`
liefert `unknown`, statt Gültigkeit zu behaupten. Diese Cursor-Operation
begründet weder Funktions- noch Gesamtprojekt-Korrektheit; verwenden Sie für
diese Verpflichtungen die Verifikationsbefehle.

## Leistung {#performance}

Der Language Server kombiniert drei inkrementelle Mechanismen, damit das
Bearbeiten auch in großen Arbeitsbereichen reaktionsschnell bleibt:

- **Deklarations-vs.-Rumpf-Schnittstellen-Fingerprinting**: Jedes Modul
  berechnet einen span-unabhängigen Hash seiner exportierten Deklarationen
  getrennt von den Funktionsrümpfen. Reine Rumpfänderungen in einer
  Abhängigkeit verwenden zwischengespeicherte Typprüfungsergebnisse für
  unveränderte Konsumenten wieder und aktualisieren Definitions-Spans direkt
  an Ort und Stelle, ohne abhängige Module erneut typzuprüfen; Änderungen an
  Signaturen oder Exporten lösen eine erneute Prüfung betroffener Konsumenten
  aus.
- **Verzögerter Verifikations-Worker**: Der dedizierte Hintergrund-Thread für
  die Verifikation wird erst bei der ersten Verfeinerungsvalidierungs-Anfrage
  verzögert gestartet und nicht bereits beim Serverstart, was die
  Kaltstartzeit beim regulären Bearbeiten gering hält. Verfeinerungsabfragen
  beachten Fristen pro Aufruf und verwenden zwischengespeicherte Ergebnisse
  bei identischem Quelltext und identischen Einstellungen wieder; eine
  Zeitüberschreitung zählt niemals als Verifikationserfolg.
- **Geshardeter `VRMETA2`-`CoreMetadataIndex`**: Typmetadaten der
  Standardbibliothek werden aus einem geshardeten `VRMETA2`-Sidecar geladen,
  das vorab nur das Modulverzeichnis dekodiert (Zero-Copy für eingebettete
  Release-Metadaten) und einzelne Stdlib-Modul-Shards erst bei Bedarf dekodiert,
  sobald Importe darauf verweisen.

## Protokollierung und Diagnose {#logging-and-diagnostics}

Da `stdout` und `stderr` im stdio-Modus den LSP-JSON-RPC-Datenstrom tragen,
hängt `verum lsp` Server-Tracing-Protokolle an `/tmp/verum-lsp.log` an:

```bash
tail -f /tmp/verum-lsp.log
```

Sie können zudem den LSP-`trace`-Level Ihres Editors auf `"verbose"` setzen,
um JSON-RPC-Nachrichten, Anfrage-Laufzeiten, Cache-Trefferquoten und
Entscheidungen des Verifikations-Workers direkt im Ausgabebereich Ihres Editors
zu untersuchen.

## Robustheit gegenüber fehlerhaften Eingaben {#robustness-against-adversarial-input}

Der LSP läuft im Prozess des Editors oder als langlebiger Server-Subprozess;
ein Panic in einem beliebigen Anfrage-Handler beendet die
Language-Server-Verbindung und erzwingt einen manuellen Neustart. Verums LSP
hält einen strikten **Kein-Panic-bei-beliebiger-Eingabe**-Vertrag ein: Jeder
Einstiegspunkt, der beliebigen Dokumenttext und eine Cursor-Position
entgegennimmt, muss ohne Absturz terminieren — selbst bei:

- **Multi-Byte-UTF-8-Cursorn** — kombinierenden Akzenten (`U+0301`),
  4-Byte-Codepoints aus den Zusatzebenen (`U+1F980`), CJK-Bezeichnern
  (`测试`, `函数`), griechischen / kyrillischen / hebräischen / arabischen
  Buchstaben in Bezeichner- oder Kommentarposition. Die über LSP übertragene Cursor-Position kann innerhalb
  einer Multi-Byte-Sequenz landen (UTF-16 ↔ UTF-8-Spaltenrundung); der Server
  klemmt auf die nächstvorhergehende Zeichengrenze, statt beim Slicing zu
  paniken.
- **Unbalancierten Begrenzern** (z. B. `((((((`, `}}}}}}`, verschachteltes
  `({[<({[<({[<`).
- **Abgeschnittenen Tokens** — jedes Schlüsselwort und jede Strukturform
  mitten im Wort abgeschnitten.
- **Pathologischen strukturellen Eingaben** — 256-fach tief verschachtelte
  Generics, `match` mit 1000 Zweigen, 1000-stufige Methodenkette, 256-fach
  gestapelte `@inline`-Attribute, 64-KB-Einzeiler, Dokumente mit 100.000
  Leerzeilen.
- **Fehlerhaften Escape-Sequenzen** in Zeichenketten- und Zeichenliteralen,
  einschließlich nicht abgeschlossener Formen.
- **NUL-Bytes** mitten im Quelltext.

Die UTF-8-sicheren Text-Primitive des Servers liegen in
`verum_common::text_utf8` und werden gemeinsam über LSP, REPL, Diagnosen und den
Bytecode-Disassembler genutzt:

- `clamp_to_char_boundary(text, byte_offset)` — rundet einen Byte-Offset
  ABWÄRTS auf die nächstvorhergehende Zeichengrenze.
- `safe_prefix(text, byte_offset)` — UTF-8-sicherer Ersatz für `&text[..n]`.
- `truncate_chars(text, max_chars)` — Kürzung nach Zeichenanzahl (für
  Diagnose-Vorschauausschnitte).
- `find_word_bounds(text, byte_offset, is_word_char)` — liefert Start- und
  End-Bytegrenzen eines Wortes an Zeichengrenzen; verwendet von
  `prepare_rename`, `word_at_position`, `complete_at_position`.

Die Primitive arbeiten auf dem Hot Path allokationsfrei, nutzen nur die
Standardbibliothek (`is_char_boundary` / `char_indices`) und laufen in
`O(prefix-length)` — derselben Schranke wie der fehlerhafte Ad-hoc-Code, den
sie ersetzen.

## Siehe auch {#see-also}

- **[CLI](/de/docs/tooling/cli)** — Unterbefehl `verum lsp`.
- **[Studio](/de/docs/tooling/studio)** — grafischer Workspace, der denselben
  Sprachdienst nutzt.
- **[REPL](/de/docs/tooling/repl)** — zeilenorientierter interaktiver Modus.
- **[Installation](/de/docs/getting-started/installation)** — Editor-Einrichtung.
