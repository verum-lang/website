---
sidebar_position: 8
title: Absturzdiagnose
description: Wie die Verum-Toolchain Panics und fatale Signale erfasst und wie die erzeugten strukturierten Absturzberichte inspiziert werden.
locale: "de"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/de/docs/tooling/diagnostics"
---

# Absturzdiagnose {#crash-diagnostics}

Das Binary `verum` installiert beim Prozessstart einen Absturzreporter. Jeder
Panic und jedes fatale Signal (`SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`,
`SIGABRT` unter Unix; `SetUnhandledExceptionFilter` unter Windows) erzeugt
einen strukturierten Bericht auf der Festplatte mit:

- dem vom Benutzer ausgeführten Befehl, seinem Arbeitsverzeichnis (`cwd`) sowie
  einer gefilterten Ansicht der Prozessumgebung (Schlüssel, die auf Geheimnisse
  hinweisen, werden geschwärzt);
- der eingefrorenen Build-Identität — `verum`-Version, Git-SHA,
  Build-Profil, Ziel-Triple, `rustc --version`;
- der Compiler-Phase, in der der Fehler aufgetreten ist, über eine von der
  Pipeline gepflegte RAII-**Breadcrumb-Spur**;
- einem Rust-Backtrace, der auf `file:line` aufgelöst wird, sofern das Binary
  mit DWARF-Zeilentabellen ausgeliefert wird (siehe [Profile](#debug-info-profile)).

Die Build-Metadaten stammen von der ausführbaren Datei, die den Reporter
installiert. Die `verum`-CLI und ihr Unterbefehl `lsp` verwenden dieselbe
eingebettete Identität, einschließlich Git-Revision und Dirty-Status,
Ziel- und Build-Host-Triples, Compiler-Version, Build-Profil und Zeitstempel.
Ein Quellarchiv ohne Git-Metadaten meldet `unknown` für Revision und Dirty-Status.

Berichte liegen unter `~/.verum/crashes/` als zusammengehöriges Paar aus
`.log` (menschenlesbar) und `.json` (schemaversioniert). Standardmäßig behält
der Reporter die letzten 50 Berichte und rotiert ältere heraus.

Der Unterbefehl `verum diagnose` ist die benutzerseitige Schnittstelle für den
Berichtsspeicher — Auflisten, Anzeigen, Bereinigen, Bündeln und Einreichen.

## Schnellstart {#quick-start}

Stellen Sie einen strukturierten `PanicReport` mit `Location` und Thread-Metadaten
aus `core.diagnostics` zusammen und prüfen Sie seinen formatierten
`file:line:column`-Kontext:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Berichtsaufbau {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← menschenlesbar
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← strukturiert (Schema v1)
```

Dateinamen sortieren chronologisch (ISO-8601-Datum mit `-` anstelle von `:`
für Dateisystem-Portabilität).

### `.log`-Beispiel {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### `.json`-Beispiel {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## Breadcrumbs {#breadcrumbs}

Die Pipeline instrumentiert ihre Hauptphasen mit RAII-Breadcrumbs — der
Spur aus Phasennamen und phasenspezifischen Details bis zum Absturz.
Typische Phasen:

| Phase | Wann |
|-------|------|
| `compiler.run_native_compilation` | AOT-Build-Treiber |
| `compiler.phase.stdlib_loading` | Eingebettete Standardbibliothek |
| `compiler.phase.project_modules` | Geschwistermodule |
| `compiler.phase.load_source` / `.parse` | Frontend |
| `compiler.phase.type_check` | Typinferenz |
| `compiler.phase.verify` | Verfeinerung / SMT |
| `compiler.phase.cbgr_analysis` | CBGR-Stufenanalyse |
| `compiler.phase.ffi_validation` | FFI-Grenzprüfungen |
| `compiler.phase.rayon_fence` | Auf Rayon-Worker vor LLVM warten |
| `compiler.phase.generate_native` | LLVM-Codegenerierung |
| `compiler.codegen.vbc_to_llvm` | Innere VBC → LLVM-Absenkung |
| `compiler.phase.interpret` | Stufe 0 (VBC-Interpreter) |

Drittanbieter-Code, der `verum_compiler` / `verum_vbc` einbettet, kann eigene
Breadcrumbs ablegen, indem er einen bereichsgebundenen Guard über
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (Rust-Compiler-Crate-API) anfordert. Der Guard
wird beim Verlassen des Gültigkeitsbereichs automatisch entfernt, sodass ein
Breadcrumb niemals länger lebt als die zugehörige Arbeit.

Die Spur ist begrenzt (64 Einträge) und wird in einen threadübergreifenden
Snapshot gespiegelt, sodass der Signal-Handler sie selbst dann einbinden kann,
wenn der Thread-Local-Storage (TLS) des fehlerhaften Threads nicht erreichbar ist.

## Sensible Daten {#sensitive-data}

Der Reporter geht konservativ mit den erfassten Daten um:

- `argv`, `cwd` und die Breadcrumb-Details werden im Bericht auf der Festplatte
  **wortgetreu beibehalten**. Sie sind für den Entwickler bestimmt, der den
  Build ausgeführt hat — der Bericht ist lokal und wird nicht hochgeladen.
- Umgebungsvariablen werden gefiltert. Nur `VERUM_*`, `RUST*`, `CARGO*` sowie
  eine kuratierte Positivliste (`HOME`, `USER`, `LANG`, `TERM`, `TMPDIR`,
  `LLVM_*` usw.) bleiben erhalten. Alles, dessen Name `PASSWORD`, `SECRET`,
  `TOKEN`, `APIKEY`, `PRIVATE`, `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH` oder
  `PASSPHRASE` enthält, wird durch `<redacted>` ersetzt, selbst wenn der Name
  auf der Positivliste steht.

Wenn Sie einen Bericht extern teilen, verwenden Sie `--scrub-paths`, um in der
ausgegebenen Ansicht `$HOME` durch `~` und den aktuellen Benutzernamen durch
`<user>` zu ersetzen. Die Originale auf der Festplatte bleiben unverändert.

## Der Befehl `verum diagnose` {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

Listet aktuelle Berichte in `~/.verum/crashes/` auf, beginnend mit dem
neuesten, jeweils mit einer einzeiligen Zusammenfassung (Art, Meldung, Build,
letzte bekannte Phase).

```bash
verum diagnose list                # letzte 20
verum diagnose list --limit 50     # Fenster vergrößern
```

### `show` {#show}

Gibt den vollständigen Bericht auf `stdout` aus. Standardmäßig den neuesten.

```bash
verum diagnose show                                # neueste .log-Datei
verum diagnose show path/to/report.log
verum diagnose show --json                         # strukturiertes Format
verum diagnose show --scrub-paths                  # weichgespülte Darstellung zum Teilen
```

### `bundle` {#bundle}

Packt aktuelle Berichte (sowohl `.log` als auch `.json`) in eine einzige
`.tar.gz`-Datei, die sich zum Anhängen an ein Issue eignet. Eine README im
Archiv erklärt, wo es hochgeladen werden kann.

```bash
verum diagnose bundle                              # letzte 5 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # jede Datei im Archiv bereinigen
```

`--scrub-paths` schreibt jede gebündelte Datei um — die Originale unter
`~/.verum/crashes` bleiben unangetastet.

### `submit` {#submit}

Öffnet ein neues GitHub-Issue über die `gh`-CLI. Pfade werden vor dem Upload
stets bereinigt; der Pfad zur `.tar.gz`-Datei wird zum manuellen Anhängen
ausgegeben (die `gh`-CLI akzeptiert beim Erstellen eines Issues keine Anhänge).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # gh-Aufruf ausgeben
```

Erfordert `gh auth login`.

### `env` {#env}

Gibt den Build-/Host-Umgebungs-Snapshot aus, den der Reporter bei der
Installation erfasst hat — nützlich zur Diagnose der Frage „Welches `verum`
führe ich aus?“, ohne dass ein Absturz erforderlich ist.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

Löscht sämtliche Berichte in `~/.verum/crashes/`.

```bash
verum diagnose clean          # fragt nach Bestätigung
verum diagnose clean --yes    # ohne Rückfrage
```

## Debug-Info-Profil {#debug-info-profile}

Das primäre `[profile.release]` bleibt zugunsten von Binary-Größe und
Laufzeitstabilität gestrippt (das Beibehalten von DWARF im Release-Build löst
unter macOS erneut ein LLVM-Pass-Registrierungs-Race aus — siehe den Hinweis
unten). Ein eigenes Profil behält Zeilentabellen bei, sodass Backtraces in
Absturzberichten auf `file:line` aufgelöst werden:

```bash
cargo build --profile release-debug-tables --bin verum
```

Dies erzeugt `target/release-debug-tables/verum` sowie ein externes
`.dSYM`- (macOS) bzw. `.dwp`-Bundle (Linux) neben dem Binary. Die Größe des
Haupt-Binarys bleibt unverändert; die zusätzlichen Daten liegen im Bundle, das
die `backtrace`-Crate beim Auflösen von Frames automatisch heranzieht.

Liefern Sie den `debug-tables`-Build an Benutzer aus, die einen gemeldeten
Fehler eingrenzen; behalten Sie auf Produktionspfaden den primären
`release`-Build bei. Übernehmen Sie `debug = "line-tables-only"` **nicht** in
`[profile.release]` — die zusätzlichen DWARF-Emitter-Passes vergrößern die
Lazy-Init-Fläche, die mit den Aufweckpfaden der Rayon-Worker im Wettlauf
steht, und führen zu einer SIGSEGV-Rate von ca. 70 % im Codegen-Schritt
`phase_generate_native`.

## Verkettung eines eigenen Panic-Hooks {#chaining-your-own-panic-hook}

`crash.install` verkettet sich mit jedem zuvor gesetzten Hook. Wenn Sie
zusätzlich zum Absturzbericht eigene Panic-Metriken benötigen, installieren
Sie zuerst Ihren eigenen Hook und rufen dann `verum_error.crash.install(...)`
auf — der Absturzreporter delegiert vor seiner eigenen Arbeit an den zuvor
installierten Hook.

Die Verum-CLI selbst installiert standardmäßig **nicht** den regulären
`PanicLogger` aus `verum_error.panic_handler`. Benchmarks zeigten, dass der
zusätzliche Hook Release-Builds auf dem Codegen-Race-Pfad messbar
destabilisierte; der vom Absturzreporter erzeugte strukturierte Bericht enthält
bereits alles, was `PanicLogger` aufzeichnen würde, zuzüglich Breadcrumb-Spur
und Umgebungs-Snapshot.

## Hinweise zur Signalsicherheit {#signal-safety-caveats}

Der Reporter ist nach bestem Bemühen async-signal-sicher, jedoch nicht strikt.
Er:

- installiert sich auf einem alternativen Signal-Stack (`sigaltstack`), sodass
  auch ein Stack-Überlauf den Handler erreicht;
- legt das Berichtsverzeichnis bereits bei der Installation vorab an;
- nutzt die `backtrace`-Crate zur Erfassung von Frames aus dem Signalpfad
  (pragmatische Wahl — nicht strikt signal-sicher, funktioniert in der Praxis
  für Entwicklerwerkzeuge aber zuverlässig);
- löst nach dem Schreiben des Berichts das ursprüngliche Signal erneut aus,
  damit der Kernel weiterhin einen Core-Dump erzeugt, sofern `ulimit -c` dies
  zulässt.

Ein schwerer Fehler kann den globalen Allokator vergiftet hinterlassen; in
diesem Fall schlägt das Schreiben der JSON-Datei möglicherweise fehl und nur
die kurze `stderr`-Meldung bleibt erhalten. Diese Meldung enthält weiterhin
die Berichts-ID, sodass ein anschließender Lauf beide Ereignisse korrelieren
kann.

## Konfiguration {#configuration}

All dies wird über `verum_error.crash.CrashReporterConfig` gesteuert:

| Feld | Standardwert | Gesteuertes Verhalten |
|-------|---------|------------------|
| `app_name` | `"verum"` | Wortgetreuer Markenstring, der an fünf Stellen erscheint: im Log-Header `=== {Titlecased} crash report ===` (erster Buchstabe automatisch großgeschrieben), in der Zeile `Build: {app_name} {ver} (...)` des menschenlesbaren Berichts, im Feld `app_name` des `environment`-Blocks im JSON-Umschlag, im `stderr`-Präfix `{app_name}: internal compiler error...` sowie im nach einem Absturz angezeigten Hinweis `` run `{app_name} diagnose bundle` ``. Einbetter überschreiben diesen Wert, um jede Oberfläche an einer einzigen Stelle umzubenennen. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | Gespiegelt in `EnvSnapshot.verum_version` (aus Gründen der Schemastabilität unter diesem Namen belassen) und in der Build-Zeile des menschenlesbaren Berichts ausgegeben. |
| `build` | `BuildIdentity::default()` | Profil, Ziel, Build-Host, Compiler-Version, Git-Revision, Dirty-Status und Zeitstempel der einbettenden ausführbaren Datei. Nicht angegebene Felder melden `not supplied`; die CLI übergibt ihre eigene eingebettete Identität. |
| `report_dir` | `None` | Nicht gesetzt bedeutet `default_report_dir()`: `~/.verum/crashes/`, wenn `HOME` (oder `USERPROFILE`) aufgelöst wird, und `$TMPDIR/verum-crashes`, wenn dies nicht der Fall ist — ein Headless-CI-Container trifft den zweiten Pfad. Wird bei der Installation angelegt, damit der Signal-Handler dies nicht tun muss. |
| `retention` | `50` | Ältere Berichte werden nach jedem erfolgreichen Schreibvorgang herausrotiert — der Rotator löscht nach `mtime` die ältesten zuerst. |
| `capture_backtrace` | `true` | Erzwingt außerdem `RUST_BACKTRACE=1`, sodass der Symbolizer Frames auch dann erfasst, wenn der Benutzer die Umgebungsvariable nicht gesetzt hat. |
| `install_signal_handlers` | `true` | Unix: `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` auf einem alternativen Signal-Stack via `sigaltstack`. Windows: `SetUnhandledExceptionFilter`. Auf `false` setzen, falls ein Host-Prozess einen eigenen Handler besitzt. |
| `redact_sensitive_env` | `true` | Bei `true` werden Umgebungsvariablen, deren Name auf `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` (Groß-/Kleinschreibung ignoriert, Teilstring) passt, selbst dann als `<redacted>` dargestellt, wenn sie die Positivliste passieren. Nur in Entwicklungsumgebungen auf `false` setzen, in denen die rohe Umgebung benötigt wird. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Wird wortgetreu unter der Zeile „Please file an issue at:“ bei einem Absturz ausgegeben. Einbetter verweisen hier auf ihren eigenen Tracker. |

Nachgelagerte Werkzeuge, die den Compiler einbetten, sollten mit einem für sie
passenden `app_name` + `issue_tracker_url` installieren, damit ihre
Absturzoberflächen Benutzer an den richtigen Bug-Tracker verweisen. Der
`app_name` fließt durch jede benutzerseitige Ausgabeoberfläche — Log-Header,
Build-Zeile, JSON-Umschlag, `stderr`-Branding, Hinweis zu `diagnose bundle` —,
sodass eine einzige Überschreibung den gesamten Reporter umbenennt, ohne
Render-Code anzufassen:

In der Praxis konstruiert ein Einbetter eine `CrashReporterConfig`, setzt
`app_name` und `issue_tracker_url` auf seine eigenen Bezeichner, übergibt
seine eingebettete `BuildIdentity` über `build` und ruft
`verum_error.crash.install(cfg)` auf. Die Fehlerbehandlungs-Bibliothek leitet
die Identität der Anwendung weder aus ihrer eigenen Kompilierung noch aus
Laufzeit-Umgebungsvariablen ab.

Im Header wird der erste Buchstabe großgeschrieben, sodass `myapp` als `Myapp`
dargestellt wird. Der kleingeschriebene `app_name` wird im `stderr`-Präfix und
im Hinweis `diagnose bundle` wortgetreu verwendet — entsprechend der
Shell-Konvention kleingeschriebener Werkzeugnamen.

## Einstellungen der Render-Konfiguration {#render-configuration-knobs}

Einbetter, die `verum_diagnostics::Renderer` direkt ansteuern, bestimmen die
Ausgabeform über `RenderConfig`. Jedes dokumentierte Feld wird vom Konsumenten
berücksichtigt (keine wirkungslosen Platzhalter):

| Feld                | Standardwert | Gesteuertes Verhalten                                  |
|----------------------|---------|--------------------------------------------------------|
| `colors`             | `true`  | ANSI-Escape-Codes um Schweregrad / Spans. |
| `context_lines`      | `2`     | Zeilen, die ober- und unterhalb jeder markierten Zeile angezeigt werden. |
| `show_line_numbers`  | `true`  | Bei `false` füllt der Rand mit Leerzeichen derselben Breite auf, sodass die Pipe-Ausrichtung für nachgelagerte Parser konsistent bleibt. |
| `max_line_width`     | `120`   | Begrenzt die Quellzeilen-Ausgabe. Zeilen oberhalb des Limits werden mit einem Auslassungs-Suffix gekürzt (UTF-8-sicheres Schneiden nach Zeichenanzahl). `0` deaktiviert die Kürzung. Begrenzt die Diagnosegröße bei minimiertem Quelltext. |
| `show_source`        | `true`  | Hauptschalter für den Dateiausschnitt-Block. |
| `show_suggestions`   | `true`  | Schaltet die Inline-Korrekturvorschläge um. |
| `show_doc_urls`      | `true`  | Schaltet die URL-Fußzeilen `verum-lang.org/errors/<code>` um. |
| `unicode_output`     | `true`  | Rahmenzeichnungs- und Pfeil-Glyphen gegenüber ASCII-Fallback. |
| `terminal_width`     | `80`    | Lesespiegel über `Renderer::terminal_width()`. Der Renderer selbst bricht Zeilen nicht weich um (Terminals erledigen das kostenlos); der Wert ist offengelegt, damit externe Komponisten (LSP-Server mit JSON-RPC-Framing, CI-Pretty-Printer) die konfigurierte Vorgabe abfragen können. |
| `relative_paths`     | `false` | Bei `true` entfernt die Dateiausschnitt-Kopfzeile das CWD-Präfix von absoluten Pfaden. Fällt bei jedem Fehler auf den ursprünglichen Pfad zurück (CWD-Abfragefehler, anderer Dateisystem-Mount, Pfad ist kein Kind von CWD). |

## Siehe auch {#see-also}

- **[Referenz → CLI-Befehle — `verum diagnose`](/de/docs/reference/cli-commands#verum-diagnose)** — vollständige Flag-Referenz.
- **[Leitfäden → Fehlerbehebung](/de/docs/guides/troubleshooting)** — Rezepte für häufige Fehler.
- **[Community → Mitwirken](/de/docs/community/contributing)** — wie man einen Compiler-Fehler meldet.
