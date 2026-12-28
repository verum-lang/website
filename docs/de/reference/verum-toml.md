---
sidebar_position: 6
title: Verum.toml
description: "Verum-Dokumentation: Verum.toml."
locale: "de"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/de/docs/reference/verum-toml"
---

# `Verum.toml` — Manifest-Referenz {#verum-toml-manifest-reference}

Das kanonische Projektmanifest ist `Verum.toml`. Die CLI liest auch die ältere
Schreibweise `verum.toml`, bevorzugt jedoch die kanonische Datei, wenn beide
vorhanden sind. Das Projekt-Scaffolding schreibt weiterhin die kleingeschriebene
Variante. Behalten Sie pro Projekt ein einziges Manifest bei.

Diese Seite beschreibt das Schema der Host-CLI. Die Verum-seitige
[`core.cog.manifest`-API](/de/docs/stdlib/cog#manifest) besitzt ein separates
Schema und ist nicht der Parser, den die Host-CLI verwendet.

## Schnellstart {#quick-start}

Modellieren Sie Dev- und Release-Profileinstellungen in Verum-Code begleitend zum
`Verum.toml`-Manifest Ihres Projekts:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## Minimalbeispiel {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — Paketidentität {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # erforderlich
version     = "0.1.0"                # erforderlich
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

Der Abschnitt `[cog]` dient ausschließlich Metadaten. `edition`, `profile`,
`rust-min`, `readme`, `documentation` und `verification` sind **keine**
erkannten Felder — die entsprechenden Konzepte befinden sich in den
nachfolgenden Abschnitten.

## `[language]` — Sprachprofil {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Profil | Unsafe | Abhängige Typen | Zielgruppe |
|--------|--------|-----------------|------------|
| `application` (Standard) | ✗ | Opt-in | ~80 % der Nutzenden — kein `unsafe`, Verfeinerungen + Laufzeitprüfungen |
| `systems`                | ✓ | ✓ | Allokatoren, Treiber, OS-Code |
| `research`               | ✗ | ✓ + erforderliche Verifikation | beweisintensiver Code (formale Beweise, kein `unsafe`) |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

Beachten Sie die Schreibweise mit **Unterstrich**: `dev_dependencies`, nicht
`dev-dependencies`.

Detaillierte Abhängigkeitsfelder: `version`, `path`, `git`, `branch`, `tag`,
`rev`, `features`, `optional` und `default-features` (Alias `default_features`).
Unbekannte Felder werden abgewiesen, einschließlich `ipfs`, `registry`, `package`
und `workspace`.

Für die Quellveröffentlichung benötigt jeder Eintrag in `[dependencies]` eine
explizite, gültige Versionsanforderung. Detaillierte Einträge bewahren die
Feature-Liste und beide booleschen Optionen. Quellfelder (`path`, `git`,
`branch`, `tag`, `rev`) werden auch dann abgelehnt, wenn eine Version angegeben
ist; bei der Veröffentlichung werden sie nicht umgeschrieben. Ein explizites
`"*"` wird akzeptiert, während eine fehlende Version ein Fehler ist. Siehe
[Cog-Pakete](/de/docs/tooling/cog-packages#dependencies).

### Versionsanforderungen {#version-requirements}

Die Veröffentlichung akzeptiert die Cargo-Syntax für Versionsanforderungen.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — exakt 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — expliziter Bereich.
- `0` und `^0` erlauben stabile `0.x`-Versionen. `^0.0` erlaubt stabile `0.0.x`-Versionen.

Geben Sie ein einzelnes Platzhalterzeichen (`*`, `x` oder `X`) an oder bis zu 32
durch Kommas getrennte Vergleiche. Alle Vergleiche müssen zutreffen.
ASCII-Leerzeichen sind um Operatoren und Kommas zulässig. Leere Zeichenketten, `||`
und `>=1.4 <2.0` sind ungültig. Siehe
[Regeln für Vorabversionen](/de/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

Die CLI akzeptiert `verum build --features gpu` und `--all-features`. Die
Veröffentlichung bewahrt Feature-Deklarationen und Abhängigkeitsoptionen. Die
Aktivierung optionaler Abhängigkeiten durch Konsumenten, Standard-Features sowie
transitive Feature-Unifizierung sind noch nicht vollständig integriert; die
Deklaration dieser Felder garantiert noch nicht, dass alle Abhängigkeitskanten
korrekt ausgewählt werden.

## `[build]` — grundlegende Build-Einstellungen {#build-basic-build-settings}

```toml
[build]
# Aktive Einstellungen
windows_subsystem = "console"        # console | gui (nur Windows PE; CLI --windows-subsystem überschreibt)
strict_codegen    = false            # stuft fehlerhafte nachsichtige Skips zu harten Fehlern hoch (--strict-codegen überschreibt)

# Zukunftsgerichtete Einstellungen (geparst & validiert, noch nicht in die Build-Pipeline verdrahtet)
target            = "native"         # aktive Steuerung: [llvm].target_triple oder CLI --target
opt_level         = 2                # aktive Steuerung: [profile.<dev|release>].opt_level
incremental       = true             # zukunftsgerichtet
lto               = false            # aktive Steuerung: [linker].lto oder CLI --lto
codegen_units     = 16               # zukunftsgerichtet
panic             = "unwind"         # zukunftsgerichtet (unwind | abort)
```

:::note{title="Aktive vs. zukunftsgerichtete [build]-Felder"}
Unter `[build]` sind nur `windows_subsystem` und `strict_codegen` in die
Build-Pipeline verdrahtet. Die übrigen Felder (`target`, `opt_level`,
`incremental`, `lto`, `codegen_units` und `panic`) werden vom Manifest-Loader
geparst und validiert, der eine Debug-Diagnose ausgibt, wenn sie auf
Nicht-Standardwerte gesetzt sind; die Codegenerierung beeinflussen sie jedoch
noch nicht. Verwenden Sie `[llvm].target_triple` / `--target`,
`[profile.<dev|release>].opt_level` und
`[linker].lto` / `--lto` für die aktive Steuerung.
:::

`windows_subsystem` steuert, ob ausführbare Windows-PE-Dateien beim Start ein
Konsolenfenster allokieren (`/SUBSYSTEM:CONSOLE` vs. `/SUBSYSTEM:WINDOWS`), und
wird auf Nicht-Windows-Zielen ignoriert. Die Rangfolge lautet `--windows-subsystem`,
dann `[build].windows_subsystem`, dann ein quellseitiges Attribut `@gui` /
`@console` auf `fn main`, dann `console`.

`strict_codegen = true` stuft fehlerbedingte nachsichtige Skips beim VBC-Lowering
zu harten Build-Fehlern hoch, während irreduzible Skips weiterhin toleriert
werden. Die Rangfolge lautet `VERUM_STRICT_CODEGEN=1`, dann `--strict-codegen`,
dann `[build].strict_codegen`, dann `false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Überschreibungen pro Profil. Es existieren vier Untertabellen — `[profile.dev]`,
`[profile.release]`, `[profile.test]` und `[profile.bench]` — mit jeweils
denselben zehn optionalen Schlüsseln:

```toml
[profile.release]
tier             = "1"               # "0" Interpreter | "1" AOT (Aliase akzeptiert)
verification     = "certified"       # siehe Tabelle „Verifikationsstufen“ unten
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # weglassen für die Wahl des Compilers
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` akzeptiert die Zeichenketten `"0"`, `"interpreter"`, `"interp"` für den
Interpreter-Modus und `"1"`, `"aot"`, `"release"`, `"native"` für AOT.
`cbgr_checks` verwendet Kebab-Case und entspricht
[dem dreistufigen Referenzmodell](/de/docs/language/cbgr): `optimized` erlaubt
der Escape-Analyse das Weglassen von Prüfungen, die sie als sicher beweisen
kann, `proven` prüft nur das, was nicht bewiesen werden konnte, und
`audit-points` beschränkt Prüfungen auf Grenzpunkte. Jeder Schlüssel und jede
Untertabelle ist optional; ein fehlendes `[profile.release]` fällt auf die
Release-Standardwerte des Compilers zurück.

### Verifikationsstufen — dreizehnstufige Strategieleiter {#verification-levels-fourteen-strategy-ladder}

Das Feld `verification` jeder Untertabelle `[profile.*]` akzeptiert eine von
vierzehn kleingeschriebenen Zeichenketten: die dreizehn von der Grammatik
zugelassenen Verifikationsstrategien zuzüglich des rein werkzeugseitigen
Sentinels `none`. Strategien sind auf einer streng monotonen ν-Ordinal-Leiter
geordnet, sodass Heraufstufungen stets in eine Richtung (lax → strikt) geprüft
werden.

Da `VerificationLevel` mit kleingeschriebenen Variantennamen (ohne
Unterstriche) deserialisiert wird, schreibt `[profile.*].verification` die drei
mehrteiligen Strategien ohne Unterstriche (`complexitytyped`, `coherentstatic`,
`coherentruntime`), während quellseitige `@verify(...)`-Attribute die
Schreibweisen der Grammatik mit Unterstrich verwenden (`complexity_typed`,
`coherent_static`, `coherent_runtime`). `[verify].default_strategy` validiert
gegen die neun Solver-/Verifikationsstrategien (`runtime`, `static`, `formal`,
`proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`) und lehnt
`complexity_typed`, `coherent_static`, `coherent_runtime` sowie `coherent` ab.

| `[profile.*].verification` | `@verify(...)`-Schreibweise | ν-Ordinal | Strategie | Wann wählen |
|----------------------------|-----------------------------|:---------:|-----------|-------------|
| `none` | *(nur werkzeugseitig)* | — | Ungeprüft (rein werkzeugseitiges Sentinel — entspricht keinem `@verify(...)`-Attribut) | Nie automatisch gewählt; nur durch explizite Überschreibung. |
| `runtime` | `runtime` | 0 | Laufzeitzusicherungen; kein formaler Beweis | Standard für das Profil `application`. |
| `static` | `static` | 1 | Datenfluss + CBGR | Trivial entscheidbare Verfeinerungen ohne SMT. |
| `fast` | `fast` | 2 | Capability-Router mit reduziertem Timeout (≤ 100 ms / Ziel) | UNKNOWN-tolerant; iterative Entwicklung. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Verifikation in beschränkter Arithmetik (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); Polynomialzeit; CI ≤ 30 s | Kryptoprotokolle, Echtzeit, Embedded. |
| `formal` | `formal` | ω | Vollständige SMT-Verifikation (Standardstrategie) | Standard-`dev` für das Profil `research`. |
| `proof` | `proof` | ω + 1 | Benutzer-Taktikblock + erneute Kernel-Prüfung (dominiert SMT; lässt Induktion zu) | Theoreme / grundlegende Lemmata. |
| `thorough` | `thorough` | ω · 2 | Portfolio-Wettlauf mit erweitertem Timeout; verpflichtendes `decreases` / `invariant` / `frame` | Findet fehlende Spezifikationen. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + solverübergreifende Übereinstimmung: zwei Adapter müssen beide UNSAT liefern | UNKNOWN bei Uneinigkeit. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + Zertifikatsmaterialisierung + Multiformat-Export | Standard-`release` für das Profil `research`; erforderlich für `.verum-cert`-Export (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Schwache operationale Kohärenz — α-Zertifikat + symbolische ε-Behauptung; polynomiell in `\|P\|·\|φ\|`; CI ≤ 60 s | Produktions-Fallback für Code mit Kohärenzanforderung. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Hybride operationale Kohärenz — α-Zertifikat + Laufzeit-ε-Monitor; Trace-beschränkt; CI ≤ 5 min | Hybride Kohärenz; Laufzeitüberwachung akzeptabel. |
| `coherent` | `coherent` | ω · 2 + 5 | Strikte operationale Kohärenz — bidirektionale α/ε-Prüfung; einfach-exponentiell; CI ≤ 30 min | Sicherheitskritischer Code mit Anforderung an vollständige operationale Kohärenz. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Inverse Beweissuche (Synthese); Lücken gefüllt durch vom Capability-Router zugewiesenen SyGuS-Adapter | Kosten unbeschränkt — nur Opt-in. |

**Richtung** — `@verify(proof)` auf einer Funktion, die unter
`@verify(runtime)` kompiliert wird, wird immer akzeptiert (lax → strikt,
monoton in der ν-Ordinalzahl). Die umgekehrte Richtung erfordert einen erneuten
Beweis und wird vom Stufeninferenz-Pass abgewiesen.

Siehe [Graduelle Verifikation](/de/docs/verification/gradual-verification) für
die vollständige ν-Koordinatenordnung, die Dispatch-Tabelle des
Capability-Routers sowie den Kompromiss zwischen Kosten und Vollständigkeit
pro Strategie.

## `[verify]` — formale Verifikation {#verify-formal-verification}

```toml
[verify]
# Basisverhalten
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # .verum/state/smt-stats.json schreiben
persist_stats         = true
fail_on_divergence    = true              # zukunftsgerichtet: geparst & validiert, noch nicht verdrahtet

# Budget- / Profiling-Regler — siehe `docs/verification/performance.md` und
# `docs/verification/cli-workflow.md` für den Workflow.
total_budget            = "120s"          # Build bei Überschreitung dieser Echtzeit abbrechen
slow_threshold          = "5s"            # Funktionen markieren, die langsamer als dieser Wert sind
profile_slow_functions  = true            # Profiler aktivieren, wenn --profile angegeben wird
profile_threshold       = "1s"            # nur Funktionen oberhalb dieses Schwellenwerts profilieren

# Festplatten-Cache
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # Einträge verwerfen, die älter sind als dieser Wert

# Gemeinsamer CI-Cache — S3 oder Redis, liest + schreibt Beweise über Läufe hinweg.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# Zukunftsgerichtete Überschreibung pro Modul (geparst & validiert, noch nicht in den Dispatch verdrahtet).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Benannte Profile — ausgewählt über `verum verify --verify-profile <name>`.
# Aktive Vererbung: CLI-Flag > Profil > [verify] > Standard.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="Zukunftsgerichtete [verify]-Felder"}
`[verify.modules."<path>"]` und `[verify].fail_on_divergence` werden vom
Manifest-Loader geparst und validiert (wobei ein Debug-Trace ausgegeben wird,
wenn sie gesetzt sind), sind aber noch nicht in die Verifikations-Dispatch-Pipeline
verdrahtet. Benannte Profile unter `[verify.profiles.<name>]`,
`default_strategy`, `solver_timeout_ms`, `enable_telemetry`, `persist_stats`
und `[verify.solver.*]` sind aktiv.
:::

Strategieabhängige Timeout-Multiplikatoren: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

Aktive Rangfolge (höchste → niedrigste):

1. CLI-Flag (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. Aktives `[verify.profiles.<name>]`, wenn `--verify-profile <name>` gesetzt ist.
3. `[verify]` auf oberster Ebene.
4. Eingebauter Standardwert.

*(Reservierte `[verify.modules."module.path"]`-Tabellen werden geparst, beim
Dispatch jedoch noch nicht herangezogen.)*

Menschenlesbare Zeitdauern: Suffixe `s`, `m`, `h`, `d` (oder eine bloße
Ganzzahl = Sekunden).

### `[verify.solver]` — Feinabstimmung der Verifikations-Engine {#verify-solver-verification-engine-tuning}

Solver-agnostische Konfigurationstabellen für die formalen Verifikationssubsysteme
von Verum (Quantorenelimination, Interpolation, statische Schrankenelimination,
Bisimulation, Separationslogik, Unsat-Core-Extraktion, Optimierung, paralleles
Portfolio und buildübergreifender Verifikations-Cache). Siehe
[Architektur → SMT-Integration → Konfigurationsregler](/de/docs/architecture/smt-integration#configuration-knobs)
für die vollständige Matrix und die jeweiligen Parameter-Geltungsbereiche.
Zugrunde liegende Solver-Engines sind Compiler-Interna und werden nicht über
anbieterspezifische Manifestabschnitte konfiguriert.

:::info{title="Ein falsch geschriebener Schlüssel ist hier ein FEHLER, kein Achselzucken"}
`[verify.solver]` und seine Untertabellen deserialisieren mit
`deny_unknown_fields`. Die Angabe von `[verify.solver.sep-logic]` (Bindestrich)
oder `max_unfoldng_depth` lässt das Parsen des Manifests fehlschlagen und
benennt den fehlerhaften Schlüssel, anstatt ihn stillschweigend zu verwerfen.

Zwei Konsequenzen, die man kennen sollte:

* **Eine unvollständige Tabelle ist völlig in Ordnung.** Jedes Feld hat einen
  Standardwert, sodass `[verify.solver.qe] simplify_level = 0` die anderen sechs
  Schlüssel dieser Tabelle — sowie die Geschwistertabellen — exakt so belässt,
  wie sie waren.
* **Die Werte werden einmalig und früh eingelesen.** `verum build` und
  `verum verify` installieren diesen Block, bevor jegliche Verifikationsarbeit
  beginnt; die Verifikationsschicht lehnt eine spätere Installation ab, statt
  zuzulassen, dass eine Komponente mit dem Manifest und eine andere mit den
  Standardwerten läuft.
:::

```toml
[verify.solver]
# Strategie-Dispatch-Modus
backend                 = "auto"          # auto | portfolio | capability (Aliase: capability-based, smart)

# Quantorenelimination
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Interpolation
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # falls false, gibt project_onto_shared die Eingabe unverändert zurück
max_projection_vars     = 100             # MBI bricht ab, wenn die Eliminationsmenge dies überschreitet

# Statische Verifikation (Schrankenelimination)
[verify.solver.static]
timeout_ms              = 30_000          # global
constraint_timeout_ms   = 100             # pro Constraint
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Bisimulation
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Separationslogik
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # auf false setzen, um Residualberechnung zu überspringen (~30 % Encoder-Reduktion)

# Unsat-Core-Extraktion
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Optimierer (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # falls false, sind push/pop No-Ops
max_solutions           = 100             # Pareto-Front-Obergrenze; das Feld ist
                                          # `Maybe<usize>`, daher kann ein negatives
                                          # Sentinel nicht geparst werden — Schlüssel
                                          # für den Standardwert, nämlich 100
                                          # (`unwrap_or(100)`), weglassen, NICHT unbeschränkt
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Paralleles Portfolio
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # übergeordnetes Gate über enable_lemma_exchange
enable_lemma_exchange   = true            # nur wirksam, wenn enable_sharing ebenfalls true ist
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Verifikations-Cache (buildübergreifende Wiederverwendung von Verifikationsergebnissen)
[verify.solver.cache]
max_size                = 2_000           # Einträge
max_size_bytes          = 524_288_000     # Ganzzahl-Bytes (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # std::time::Duration-Tabelle (30 Tage)
statistics_driven       = true            # nur teure Abfragen cachen
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Disziplin beim Parameter-Geltungsbereich der Verifikation"}
Jeder Regler in diesem Abschnitt ist einem bestimmten Geltungsbereich innerhalb
der Verifikationsschicht zugeordnet (prozessglobal, pro Kontext oder pro Abfrage).
Die Zuordnung ist nicht austauschbar — das Zuweisen eines Parameters im falschen
Geltungsbereich kann stillschweigend wirkungslos bleiben. Der Verifier wählt pro
Schlüssel den richtigen Geltungsbereich, und das Betriebshandbuch unter
[Verifikation → Solver-Feinabstimmung → Disziplin beim Parameter-Geltungsbereich](/de/docs/verification/solver-tuning#parameter-scope-discipline)
dokumentiert jeden Regler, den das Manifest bereitstellt.
:::

### Rückblick: Wie das Manifest den Verifier erreicht {#recap-how-the-manifest-reaches-the-verifier}

Die vollständige Kette, wenn Sie einen Wert in `verum.toml` setzen:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← einmalig, vor jeder Verifikationsarbeit
    ↓ (verum_smt::config::effective)
Subsystem-Konstruktoren (QuantifierEliminator::new, StaticVerifier,
                         SeparationLogic::new, SepLogicEncoder::new)
    ↓ (abgefragt durch die Verifier-Methode)
Interne Konfiguration der Verifikations-Engine
    ↓ (pro Aufruf auf jedem neuen Abfragekontext verdrahtet)
Abfragespezifische Verifier-Parameter
```

`Default::default()` wird bewusst NICHT über die installierte Konfiguration
umgeleitet — nur die `new()`-Konstruktoren ziehen sie zu Rate. Ein Test oder ein
Aufrufer, der nach den buchstäblichen Standardwerten fragt, erhält diese
weiterhin, unabhängig davon, was ein Manifest anderswo angibt.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Geben Sie die Basis-URL Ihrer Registry ohne `/api/v1` an; Paketbefehle hängen den
API-Pfad automatisch an. `publish`, `search` und `install` lesen diese
Einstellung aus dem aktiven Manifest. Setzen Sie sie explizit, da sich
projektlose und manifestgestützte Standardwerte unterscheiden. Ein ungültiges
Manifest wird gemeldet, anstatt auf eine Fallback-Registry auszuweichen. Siehe
[Cog-Pakete](/de/docs/tooling/cog-packages#configure-a-registry) für den
Veröffentlichungs-Workflow und seine Grenzen.

## Sprachfeature-Abschnitte {#language-feature-sections}

Neun orthogonale Abschnitte steuern jeweils ein Subsystem. Jedes Feld hat einen
sinnvollen Standardwert; nehmen Sie nur diejenigen auf, die Sie ändern möchten.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # Opt-in; selten & kostspielig
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = Anzahl logischer CPUs
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = OS-Standard
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # MLIR-Pfad für @device(GPU)-Code
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

Bei nativen Builds hat `debug_info` in `[codegen]` Vorrang vor `debug` im gewählten Profil. Fehlt `debug_info`, aktiviert `dev` standardmäßig die Debug-Informationen und `release` deaktiviert sie. `none` deaktiviert sie ausdrücklich. `line` und `full` aktivieren dieselben LLVM-Debug-Informationen. `debug_assertions` ist davon unabhängig.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=Laufzeit, 1=meta fn, 2+=mehrstufig
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

Dateibefehle (`check`, `build`, `run` und `verify`) verwenden das Manifest, zu
dem die Quelldatei gehört, und wenden anschließend explizite
CLI-Überschreibungen an. Sie nutzen dieselbe Projektgrenze wie das Modulladen:
das Verzeichnis des Manifests, seine unmittelbaren Unterverzeichnisse sowie
seinen `src`-Baum. Eine eigenständige, nicht zugehörige Datei verwendet
Standardeinstellungen, selbst wenn der Befehl aus einem Projektverzeichnis
heraus gestartet wird.

`unsafe_allowed = false` gilt auch innerhalb von Closures, verzögerter Arbeit
und verschachtelten Deklarationen. `ffi = false` weist externe Deklarationen ab;
`ffi_boundary = "strict"` gibt eine Warnung für eine externe Deklaration ohne
`unsafe` aus, während `"lenient"` diese Warnung weglässt.

Ein erhöhter `mls_level` aktiviert Klassifizierungsprüfungen auf Deklarationen
und konfigurierten Kontextgrenzen. Dies ist kein Beweis für
Informationsfluss-Sicherheit über den gesamten Aufrufgraphen hinweg; siehe die
[Klassifizierungsgrenzen](/de/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC und LLVM AOT müssen übereinstimmen
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # optionaler 64-Bit-Hex-Replay-Seed (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Debug Adapter Protocol (DAP)-Konfiguration für die IDE-Integration.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = automatische Wahl; verwendet bei --transport socket
show_erased_proofs = false
```

`verum dap` verweigert den Start, wenn `dap_enabled = false`.

## `[linker]` — natives Linken {#linker-native-linking}

Vollständige Linker-Steuerung (geparst durch `verum_compiler`):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # standardmäßig true auf allen Plattformen
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Profilbezogene Überschreibungen:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

LLVM-Backend-Konfiguration und zukunftsgerichtete Native-Build-Abschnitte.
Nur `[llvm]` wird aktiv von der Codegenerierung ausgewertet; `[optimization]`,
`[lto]`, `[pgo]` und `[cross_compile]` werden vom Manifest-Loader geparst und
validiert, sind aber noch nicht in die Build-Pipeline verdrahtet.

```toml
# Aktiv: vom LLVM-Backend ausgewertet
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # Target-Triple für die LLVM-Codegenerierung
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # kommagetrennt, mit `+`/`-`-Präfix

# Zukunftsgerichtet: geparst & validiert, noch nicht in die Codegenerierung verdrahtet
[optimization]
level    = 3           # aktive Steuerung: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # aktive Steuerung: [linker].lto = "thin" | "full" oder --lto
mode    = "thin"

[pgo]
enabled      = true    # noch nicht in das LLVM-/MLIR-Backend verdrahtet
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # aktive Steuerung: [llvm].target_triple oder --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # noch nicht verdrahtet
linker  = "clang"                               # noch nicht verdrahtet
```

:::warning{title="Zukunftsgerichtete Abschnitte: [optimization], [lto], [pgo] und [cross_compile]"}
Der Manifest-Loader parst und validiert `[optimization]`, `[lto]`, `[pgo]` und
`[cross_compile]` (und protokolliert eine Diagnose, wenn Nicht-Standardwerte
vorhanden sind), doch keiner dieser vier Abschnitte speist derzeit Daten in die
Build- oder Linker-Pipeline ein. Verwenden Sie stattdessen die aktiven
Steuerungen:

- **Target-Triple / Cross-Kompilierung:** `[llvm].target_triple` oder
  `--target <TRIPLE>` (siehe
  [Installation → Cross-Kompilierung von Verum-Programmen](/de/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Optimierungsstufe:** `[profile.<dev|release>].opt_level`. Der Standardwert ist `0` für `dev` und `3` für `release`. Ohne explizite Angabe von `debug_assertions` sind Debug-Assertions nur auf Stufe `0` aktiv.
- **LTO:** `[linker].lto = "thin" | "full"` (oder
  `[profile.release.linker].lto`) oder `--lto thin|full`.
- **PGO, eigener Sysroot und eigener Linker-Treiber:** übergeben Sie
  Plattform-Flags über `[linker].extra_flags` oder direkt an Ihren System-Linker.
:::

Aktive Manifest-Regler und ihre CLI-Entsprechungen (zur Build-Zeit):

| Aktives TOML-Feld | CLI-Flag |
|-------------------|----------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` wählt dieses Profil und behält einen expliziten Wert für `opt_level` bei, auch `0`. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| Artefakte ausgeben | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

CLI-Flags **überschreiben aktive Manifest-Regler immer** für den aktuellen
Build; Werte in `Verum.toml` beschreiben die Projekt-Baseline.

## `[lint]` — Linter-Richtlinie {#lint-linter-policy}

Der Abschnitt `[lint]` steuert `verum lint`. Er unterstützt regelbezogene
Schweregrade, Profile, dateibezogene Überschreibungen, benannte
Architekturschichten, Durchsetzung von Namenskonventionen sowie Verfeinerungs-,
Capability-, Kontext-, CBGR-Stufen- und Verifikationsrichtlinien, die
spezifisch für Verum sind.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Vollständiges Schema, jeder Regler, jede Voreinstellung und die Rangfolge:
**[Referenz → Lint-Konfiguration](/de/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # CBGR-Stufen- / Verfeinerungskosten inline anzeigen
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Automatisch erzeugt. Fixiert exakte Versionen aller transitiven
Abhängigkeiten. Für Binärprojekte einchecken; für Bibliotheken optional.

## CLI-Überschreibungen (`-Z`) {#cli-overrides-z}

Jeder Manifestwert lässt sich auf der Kommandozeile überschreiben, ohne die
Datei zu bearbeiten:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Rangfolge (niedrig → hoch):

1. Eingebaute Standardwerte
2. Werte aus `verum.toml`
3. High-Level-CLI-Flags (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. `-Z KEY=VALUE`-Überschreibungen

Ungültige Schlüssel erzeugen eine aussagekräftige Fehlermeldung mit allen
gültigen Präfixen. Tippfehler lösen „Meinten Sie“-Vorschläge mittels
Edit-Distanz aus.

## Inspizieren & Validieren {#inspecting-validating}

```bash
verum config show              # menschenlesbare aufgelöste Feature-Menge
verum config show --json       # maschinenlesbares JSON
verum config validate          # Exit-Code 0 bei gültig, ungleich 0 mit Diagnosen
```

`verum config show` prüft `verum.toml` nach Anwendung der Kommandozeilenoptionen. Der Befehl zeigt den expliziten Wert von `debug_info` einschließlich einer Änderung durch `-Z codegen.debug_info=<MODE>` an. Fehlt der Wert, verwendet er `[profile.dev].debug` und zeigt bei `true` den Wert `line` und bei `false` den Wert `none` an. Das JSON-Feld heißt `features.codegen.debug_info`.

## Siehe auch {#see-also}

- **[Cog-Pakete](/de/docs/tooling/cog-packages)** — Distributionskonzept.
- **[Build-System](/de/docs/tooling/build-system)** — wie das Manifest den
  Compiler steuert.
- **[CLI-Befehle](/de/docs/reference/cli-commands)** — `verum`-Unterbefehle,
  die diese Einstellungen verwenden.
