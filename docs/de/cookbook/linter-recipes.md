---
sidebar_position: 36
title: Linter-Rezepte
description: "Verum-Dokumentation: Linter-Rezepte."
locale: "de"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/de/docs/cookbook/linter-recipes"
---

# Linter-Rezepte {#linter-recipes}

Sofort einsetzbare Code-Snippets, um `verum lint` in den täglichen
Entwicklungsablauf zu integrieren. Das `[lint]`-Schema finden Sie unter
**[Referenz → Lint-Konfiguration](/de/docs/reference/lint-configuration)**;
die Semantik einzelner Regeln unter
**[Referenz → Lint-Regeln](/de/docs/reference/lint-rules)**.

## Schnellstart {#quick-start}

Beginnen Sie mit einem lint-sauberen Verum-Modul, das explizite Refinements,
vollständige Verzweigungen und keine ungenutzten Bindings verwendet, bevor Sie
`verum lint` ausführen:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Lokal: „Was ist gerade kaputt?“ {#local-what-s-broken-right-now}

```bash
verum lint                        # Alle eingebauten Regeln mit Standard-Schweregrad ausführen
verum lint --format human         # Spannen-unterstrichen, farbig, menschenlesbar
verum lint --format json | jq .   # NDJSON für Ad-hoc-Analysen
verum lint --explain todo-in-code # Vollständige Dokumentation einer Regel
verum lint --explain todo-in-code --open  # Dokumentationsseite im Browser öffnen
verum lint --list-rules           # Alle dem Binary bekannten Regeln
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # Beim Speichern erneut linten (300 ms Entprellung)
```

Das `--format human`-Format ist aus Rust / Clippy / Ruff vertraut —
Regelcode in eckigen Klammern, Dateipfad mit `--> `,
Caret-unterstrichene Quellzeile und Hilfsvorschlag. Setzen Sie in
CI-Logs `NO_COLOR=1`.

## Strikten Modus schrittweise mit einer Baseline einführen — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Ein strengeres Lint-Preset in einer Codebasis mit 200 vorhandenen
Warnungen einzuschalten, ist das klassische *„Gute Idee, passiert aber
nie“*-Problem. `--write-baseline` erstellt einen Snapshot des aktuellen
Zustands in einer JSON-Datei im Repository; künftige Läufe schlagen nur
noch bei Problemen fehl, die *nicht* in der Baseline stehen.

```bash
# 1. Aktuelle N Probleme als Snapshot sichern. Datei committen.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. Ab jetzt schlägt CI nur bei NEUEN Problemen fehl. Bestehende 200
#    Warnungen werden unterdrückt, bis das Team sie abarbeitet.
verum lint --severity warn --max-warnings 0
```

Wenn jemand eine alte Warnung behebt, schlägt die Regel nicht mehr an,
und der nächste `--write-baseline`-Lauf entfernt sie aus der Baseline
(Einträge, die im aktuellen Lauf nicht mehr auftreten, werden automatisch
bereinigt).

Abgleichsrichtlinie:
- `(rule, file, message_hash)` müssen exakt übereinstimmen.
- Die Zeilenposition darf um ±5 abweichen — das Verschieben eines
  TODO-Kommentars um drei Zeilen nach unten hebt die Unterdrückung nicht
  auf. Bei mehr als ±5 Zeilen wird der Befund als neuer Treffer
  behandelt.

CLI-Flags:

| Flag | Wirkung |
|------|---------|
| `--baseline FILE` | Unterdrückungen aus FILE lesen (Standard: `.verum/lint-baseline.json`, falls vorhanden). |
| `--no-baseline` | Baseline-Abgleich für diesen Lauf deaktivieren. |
| `--write-baseline` | Problemmenge des aktuellen Laufs als Snapshot in FILE schreiben; Exit-Code 0 auch bei Befunden. |

Der Standard-Baseline-Pfad wird automatisch erkannt — existiert
`.verum/lint-baseline.json`, wird sie ohne Flag verwendet. Nach dem
Anlegen einer Baseline verhält sich `verum lint` also bereits
wunschgemäß.

## Pre-Commit-Hook {#pre-commit-hook}

Der schnelle Weg — ein Befehl, ganz ohne Copy-Paste:

```bash
verum hooks install
```

Damit wird `.git/hooks/pre-commit` angelegt und führt
`verum lint --since HEAD --severity error` sowie `verum fmt --check` aus.
Das Skript enthält eine Header-Markierung, sodass `verum hooks uninstall`
nur von uns erzeugte Hooks entfernt — ein manuell geschriebener Hook
wird niemals stillschweigend überschrieben.

```bash
verum hooks status      # Ist der Hook installiert? Stammt er von uns?
verum hooks install --force   # Vorhandenen Hook überschreiben
verum hooks uninstall   # Entfernen (nur wenn er von uns stammt)
```

Wenn Sie einen eigenen Hook benötigen (zusätzliche Prüfungen,
projektspezifische Gates), verwenden Sie dieses manuelle Rezept:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Schnell mit 0 beenden, wenn keine .vr-Dateien geändert wurden
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Schema-Validierung — bei fehlerhafter verum.toml sofort abbrechen
verum lint --validate-config

# 2. Linter nur mit Schweregrad error ausführen — Warnungen / Infos
#    blockieren keine Commits, erscheinen aber im Editor.
verum lint --severity error

# 3. Optional: Warnungsbudget für schrittweises Aufräumen
verum lint --severity warn --max-warnings 50
```

Speichern Sie die Datei als `.git/hooks/pre-commit` und führen Sie
`chmod +x` aus.

## Projekt auf den Modus „strict“ festlegen {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Kleine Auswahl an Ausnahmen für bekannte Muster zulassen.
[lint.severity]
todo-in-code = "warn"        # CI nicht wegen TODOs fehlschlagen lassen

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` stuft jede Sicherheits- und
Verifikationswarnung zu einem Fehler hoch. Die Überschreibungen nehmen
`tests/` und `benches/` aus, damit reine Testmuster den Build nicht
unterbrechen.

## PR-bezogene Problemmeldungen {#pr-only-issue-reporting}

`--since GIT_REF` lintet nur Dateien, die seit REF geändert wurden,
meldet aber *jedes* Problem in diesen Dateien — einschließlich
vorbestehender Mängel. Für Gates nach dem Motto *„diesen PR sauber
halten“* möchten Sie meist nur die NEUEN Probleme, die durch den Diff
eingeführt wurden. Genau dafür ist `--new-only-since` gedacht:

```yaml
# .github/workflows/lint-pr.yml
- name: Nur NEUE Probleme linten
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

So funktioniert es:

1. Linted HEAD (den PR-Branch) → Menge A.
2. Erstellt ein `git worktree add --detach <REF>` in einem temporären
   Verzeichnis und lintet dieses → Menge B.
3. Meldet A − B (abgeglichen über Regel, Datei, Zeile und
   Nachrichten-Hash).
4. Räumt den Worktree wieder auf.

Durch den Worktree-Ansatz bleiben Index und Staging-Area unberührt, und
gleichzeitige Änderungen am aktiven Arbeitsbaum können das Ergebnis
während des Laufs nicht verfälschen. Schließt sich gegenseitig mit
`--since` aus.

## CI-Gate (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Lint-Konfiguration prüfen
  run: verum lint --validate-config

- name: Linter ausführen (Annotationen am PR)
  run: verum lint --format github-actions

- name: SARIF für Code-Scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` gibt `::error file=…,line=N,col=M,title=<rule>::<msg>`-Annotationen
aus, die in der GitHub-Oberfläche *direkt im PR-Diff* erscheinen — ohne
zusätzlichen Reporter-Schritt.

## CI-Gate (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Umfassendes CI-Rezept (Produktion) {#comprehensive-ci-recipe-production}

Diese Pipeline kombiniert alle stabilen Flags in der empfohlenen
Reihenfolge für eine produktive CI-Umgebung:

```yaml
- name: Lint-Konfiguration selbst validieren
  run: verum lint --validate-config

- name: PR-Gate — nur bei NEUEN Problemen fehlschlagen
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Warnungsbudget für die gesamte Codebasis
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF-Upload für Code-Scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

Was jeder Schritt leistet:

- **validate-config** — bricht bei fehlerhafter `verum.toml` sofort ab.
  Kostengünstig.
- **--new-only-since** — lässt den PR nur wegen NEUER Probleme
  fehlschlagen, sodass das Altlasten-Rauschen in der Baseline nicht jede
  Änderung blockiert.
- **--max-warnings + --baseline** — Prüfung der gesamten Codebasis nach
  dem PR-Gate. Die Baseline unterdrückt die 200 Altlasten; das Budget
  stellt sicher, dass keine weiteren hinzukommen.
- **SARIF-Upload** — läuft auch bei Fehlschlägen (`if: always()`), damit
  GitHub Code Scanning unabhängig vom Build-Ergebnis den Bericht erhält.

## Migration einer Legacy-Codebasis {#migrating-a-legacy-codebase}

Schritt 1 — mit `minimal` beginnen, sodass nur harte Fehler gemeldet
werden:

```toml
[lint]
extends = "minimal"
```

Schritt 2 — Regeln einzeln zuschalten:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # aktivieren, wenn Imports bereinigt werden sollen
deprecated-syntax     = "error"       # war in minimal bereits ein Fehler
empty-refinement-bound = "error"      # AST-basiert, keine Fehlalarme
```

Schritt 3 — sobald die Codebasis bereinigt ist, auf `recommended`
umstellen:

```toml
[lint]
extends = "recommended"
```

## Einfache Korrekturen automatisch anwenden {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # Vorschlag jeder korrigierbaren Regel anwenden
verum lint --fix && git diff      # Ergebnis prüfen
```

Beispielsweise kann `--fix` `Vec<T>` durch `List<T>` ersetzen. Bei
einem Rust-Aufruf `Box::new(x)` schlägt die Diagnose `deprecated-syntax`
die manuelle Änderung zu `Heap.new(x)` vor.

## Ein einzelnes Problem unterdrücken {#suppressing-one-issue}

Verwenden Sie `@allow / @deny / @warn` im Quellcode für den
Aufrufstellen-Fall — wenn die Unterdrückung *zu dem Code* gehört, den
sie erklärt, und nicht in eine entfernte Konfigurationsdatei:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

Das erste Argument ist ein **Zeichenkettenliteral** (Regelnamen
verwenden Kebab-Case, was sich nicht als Verum-Bezeichner parsen lässt).
Der Unterdrückungsbereich ist die Quellspanne des Elements; bei
Überlappung gewinnt der spezifischste (kleinste) Treffer; Attribute im
Quellcode haben stets Vorrang vor `[lint.severity]` und CLI-Flags. Siehe
**[Referenz → Attribut-Registry → Lint-Unterdrückung](/de/docs/reference/attribute-registry#lint-suppression-promotion)**.

Sie können eine Regel auch global über die Konfiguration unterdrücken:

```toml
[lint.severity]
unused-import = "off"       # global
```

… oder dateibezogen, wenn sich das Rauschen auf bekannte Pfade
konzentriert (Legacy-Module, generierter Glue-Code, Integrationstests):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Glob-Muster verstehen `**`, `**/`, `/**`, `*` (einzelnes Segment) und
ein allgemeines Teilstring-`*`. Passen mehrere Muster auf dieselbe
Datei, gewinnt das spezifischste (längste).

## Verfeinerungstyp-Fallen abfangen {#catching-refinement-type-traps}

Zwei AST-gestützte Regeln finden Fehler, die kein anderer Linter sieht:

```verum
type Always is Int{ true };                  // Hinweis: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // FEHLER: empty-refinement-bound
//                                              Bereich `101..=49` ist leer
```

`Empty` ist nicht konstruierbar — jede Aufrufstelle, die glaubte, einen
Wert von `Empty` zu besitzen, ist toter Code. Dies bereits zur
Lint-Zeit abzufangen, ist wesentlich günstiger als zur Laufzeit.

## Projektspezifische AST-Regel verfassen {#author-a-project-local-ast-rule}

Sie möchten `.unwrap()` im Produktionscode verbieten, ohne einen eigenen
Rust-Pass zu schreiben? `[lint.custom.ast_match]` beschreibt die
AST-Form deklarativ:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Weitere sofort verfügbare Formen:

```toml
# Jeden direkten `panic(...)`-Aufruf verbieten.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panics belong behind a refinement-checked precondition"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Jedes `@deprecated`-Element melden — nützlich vor einem Release-Cut.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated items must be removed before release"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Jeden `unsafe { ... }`-Block in der Anwendungsschicht verbieten.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe is reserved for the runtime / FFI bridges"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

AST-Musterregeln sind deutlich präziser als Regex-Regeln — sie
durchlaufen das geparste Modul über `verum_ast::visitor::Visitor` und schlagen
daher nicht auf Text innerhalb von Zeichenkettenliteralen oder
Kommentaren an. Beachten Sie, dass `paths` und `exclude` in `[[lint.custom]]`
wörtliche Pfad-Teilzeichenketten (wie `"src/"` oder `"src/legacy/"`) abgleichen,
im Gegensatz zu `[lint.per_file_overrides]`, das Glob-Muster verwendet.
Benutzerdefinierte Regeln nehmen genau wie eingebaute Regeln an
`[lint.severity]`, dateibezogenen Überschreibungen und `@allow(...)` teil.

## Lint-Ausgabe programmatisch auslesen {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # Anzahl der Fehler
```

Das Schema ist über Releases hinweg stabil — siehe den Abschnitt
[Lint-Konfiguration § Ausgabeformate](/de/docs/reference/lint-configuration#severity-output-fix-policy).

## Siehe auch {#see-also}

- **[Referenz → Lint-Konfiguration](/de/docs/reference/lint-configuration)** — vollständiges Schema.
- **[Referenz → Lint-Regeln](/de/docs/reference/lint-rules)** — jede Regel + Beispiel.
- **[Architektur → Lint-Engine](/de/docs/architecture/lint-engine)** — Interna (Text-Scan + AST).
- **[Tooling → CLI](/de/docs/tooling/cli)** — Kurzreferenz zu `verum lint`.
