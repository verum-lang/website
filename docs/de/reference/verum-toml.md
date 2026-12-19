---
sidebar_position: 6
title: Verum.toml
description: "Verum-Dokumentation: Verum.toml."
locale: "de"
canonicalId: "reference/verum-toml"
canonicalSha256: "41db79294b2aa05e"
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
| `application` (Standard) | — | Opt-in | ~80 % der Nutzenden — kein `unsafe`, Verfeinerungen + Laufzeitprüfungen |
| `systems`                | ✓ | ✓ | Allokatoren, Treiber, OS-Code |
| `research`               | ✓ | ✓ + erforderliche Verifikation | beweisintensiver Code |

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

Versionsangaben folgen SemVer:
- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — exakt 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — expliziter Bereich.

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
target        = "native"             # oder ein Target-Triple
opt_level     = 2                    # 0-3
incremental   = true
lto           = false                # hier bool; für Strategien [lto] verwenden
codegen_units = 16
panic         = "unwind"             # unwind | abort
```

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Überschreibungen pro Profil. Jedes Profil enthält:

```toml
[profile.release]
tier             = "1"               # "0" Interpreter | "1" AOT (Aliase akzeptiert)
verification     = "certified"       # siehe Tabelle „Verifikationsstufen“ unten
opt_level        = 3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1
cbgr_checks      = "optimized"       # all | optimized | proven
```

`tier` akzeptiert die Zeichenketten `"0"`, `"interpreter"`, `"interp"` für den
Interpreter-Modus und `"1"`, `"aot"`, `"release"`, `"native"` für AOT.

### Verifikationsstufen — vierzehnstufige Strategieleiter {#verification-levels-fourteen-strategy-ladder}

Das Feld `verification` jedes Profils (sowie `default_strategy` von `[verify]`
unten) akzeptiert eine von fünfzehn kleingeschriebenen Zeichenketten: die
vierzehn von der Grammatik zugelassenen Verifikationsstrategien zuzüglich des
rein werkzeugseitigen Sentinels `none`. Strategien sind auf einer streng
monotonen ν-Ordinal-Leiter geordnet, sodass Heraufstufungen stets in eine
Richtung (lax → strikt) geprüft werden.

| Wert                 | ν-Ordinal      | Strategie                                                                                                  | Wann wählen |
|----------------------|:--------------:|------------------------------------------------------------------------------------------------------------|-------------|
| `none`               | —              | Ungeprüft (rein werkzeugseitiges Sentinel — entspricht keinem `@verify(...)`-Attribut)                     | Nie automatisch gewählt; nur durch explizite Überschreibung. |
| `runtime`            | 0              | Laufzeitzusicherungen; kein formaler Beweis                                                                | Standard für das Profil `application`. |
| `static`             | 1              | Datenfluss + CBGR                                                                                          | Trivial entscheidbare Verfeinerungen ohne SMT. |
| `fast`               | 2              | Capability-Router mit reduziertem Timeout (≤ 100 ms / Ziel)                                                | UNKNOWN-tolerant; iterative Entwicklung. |
| `complexity_typed`   | < ω (n)        | Verifikation in beschränkter Arithmetik (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); Polynomialzeit; CI ≤ 30 s    | Kryptoprotokolle, Echtzeit, Embedded. |
| `formal`             | ω              | Vollständige SMT-Verifikation (Standardstrategie)                                                          | Standard-`dev` für das Profil `research`. |
| `proof`              | ω + 1          | Benutzer-Taktikblock + erneute Kernel-Prüfung (dominiert SMT; lässt Induktion zu)                          | Theoreme / grundlegende Lemmata. |
| `thorough`           | ω · 2          | Portfolio-Wettlauf mit erweitertem Timeout; verpflichtendes `decreases` / `invariant` / `frame`          | Findet fehlende Spezifikationen. |
| `reliable`           | ω · 2 + 1      | `thorough` + solverübergreifende Übereinstimmung: zwei Adapter müssen beide UNSAT liefern                  | UNKNOWN bei Uneinigkeit. |
| `certified`          | ω · 2 + 2      | `reliable` + Zertifikatsmaterialisierung + Multiformat-Export                                              | Standard-`release` für das Profil `research`; erforderlich für `.verum-cert`-Export (Coq / Lean / Dedukti / Metamath). |
| `coherent_static`    | ω · 2 + 3      | Schwache operationale Kohärenz — α-Zertifikat + symbolische ε-Behauptung; polynomiell in `\|P\|·\|φ\|`; CI ≤ 60 s | Produktions-Fallback für Code mit Kohärenzanforderung. |
| `coherent_runtime`   | ω · 2 + 4      | Hybride operationale Kohärenz — α-Zertifikat + Laufzeit-ε-Monitor; Trace-beschränkt; CI ≤ 5 min            | Hybride Kohärenz; Laufzeitüberwachung akzeptabel. |
| `coherent`           | ω · 2 + 5      | Strikte operationale Kohärenz — bidirektionale α/ε-Prüfung; einfach-exponentiell; CI ≤ 30 min              | Sicherheitskritischer Code mit Anforderung an vollständige operationale Kohärenz. |
| `synthesize`         | ≤ ω · 3 + 1    | Inverse Beweissuche (Synthese); Lücken gefüllt durch vom Capability-Router zugewiesenen SyGuS-Adapter       | Kosten unbeschränkt — nur Opt-in. |
| `assume`             | —              | **Es findet keine Verifikation statt** — Notausgang abseits der Leiter                                     | Audit-verfolgt über `verum audit --assumptions`; nur verwenden, wenn die Verpflichtung außerhalb der Verifikations-Pipeline nachgewiesen wird. |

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
default_strategy      = "formal"          # runtime | static | formal | fast |
                                          # thorough | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # .verum/state/smt-stats.json schreiben
persist_stats         = true
fail_on_divergence    = true              # certified + Divergenz zwischen Verifiern = Build-Fehler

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

# Überschreibung pro Modul: engerer Geltungsbereich als [verify] auf oberster Ebene.
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Benannte Profile — ausgewählt über `verum verify --verify-profile <name>`.
# Vererbung: CLI-Flag > Profil > [verify] > Standard.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000
fail_on_divergence      = true

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

Strategieabhängige Timeout-Multiplikatoren: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

Rangfolge (höchste → niedrigste):

1. CLI-Flag (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. Aktives `[verify.profiles.<name>]`, wenn `--verify-profile <name>` gesetzt ist.
3. Überschreibung pro Modul in `[verify.modules."module.path"]` (für Funktionen,
   die in diesem Modul und seinen Untermodulen liegen).
4. `[verify]` auf oberster Ebene.
5. Eingebauter Standardwert.

Menschenlesbare Zeitdauern: Suffixe `s`, `m`, `h`, `d` (oder eine bloße
Ganzzahl = Sekunden).

### `[verify.solver]` — Solver-Feinabstimmung {#verify-solver-solver-tuning}

Direkte Durchreichung an die Backend-Konfigurationen (`Z3Config`, `Cvc5Config`)
sowie die Konfigurationen der Zwischen-Verifier — siehe
[Architektur → SMT-Integration → Konfigurationsregler](/de/docs/architecture/smt-integration#configuration-knobs)
für die vollständige Matrix und auf welchen Parameter-Geltungsbereich des
Solver-Adapters sich jede Einstellung auswirkt.

:::info{title="Ein falsch geschriebener Schlüssel ist hier ein FEHLER, kein Achselzucken"}
`[verify.solver]` und seine Untertabellen deserialisieren mit
`deny_unknown_fields`. Die Angabe von `[verify.solver.sep-logic]` (Bindestrich)
oder `max_unfoldng_depth` lässt das Parsen des Manifests fehlschlagen und
benennt den fehlerhaften Schlüssel, anstatt ihn stillschweigend zu verwerfen.

Zwei Konsequenzen, die man kennen sollte:

* **Eine unvollständige Tabelle ist völlig in Ordnung.** Jedes Feld hat einen
  Standardwert, sodass `[verify.solver.qe] simplify_level = 0` die anderen sechs
  Schlüssel dieser Tabelle — sowie die anderen neun Tabellen — exakt so belässt,
  wie sie waren.
* **Die Werte werden einmalig und früh eingelesen.** `verum build` und
  `verum verify` installieren diesen Block, bevor jegliche Verifikationsarbeit
  beginnt; die Solver-Schicht lehnt eine spätere Installation ab, statt
  zuzulassen, dass eine Komponente mit dem Manifest und eine andere mit den
  Standardwerten läuft.

`[smt]`, `[smt.fallback]`, `[smt.portfolio]` und `[smt.validation]` erscheinen in
den eigenen Rust-Doc-Kommentaren von `verum_smt`. Sie sind KEINE alternative
Schreibweise für ein Projektmanifest: Dieser Loader
(`SmtConfig::from_toml_file`) liest eine eigenständige Datei und wird von einem
einzigen Beispielprogramm aufgerufen. In einer `Verum.toml` ist
`[verify.solver.*]` die maßgebliche Oberfläche.
:::

```toml
[verify.solver]
# Solver-Auswahl
backend                 = "auto"          # auto | auto | portfolio | capability_router

# Z3-Kontext-Feinabstimmung — `verum_smt::z3_backend::Z3Config`
[verify.solver.z3]
enable_proofs           = true
minimize_cores          = true
enable_interpolation    = false
global_timeout_ms       = 30_000          # Obergrenze auf Kontextebene (Config::set_timeout_msec)
memory_limit_mb         = 8_192           # prozessweit (set_global_param)
enable_mbqi             = true
enable_patterns         = true
random_seed             = 42              # Reproduzierbarkeit (smt.random_seed)
auto_tactics            = true            # Parameter auto_config in Config

# cvc5-Adapter-Feinabstimmung — `verum_smt::cvc5_backend::Cvc5Config`
# (hier stand früher erneut die Überschrift `[verify.solver.smt-backend]` von oben,
#  was ein Fehler wegen doppelter Schlüssel ist: zwei Backends mit unterschiedlichen Feldern
#  können sich keine gemeinsame Tabelle teilen)
[verify.solver.cvc5]
logic                   = "ALL"           # ALL | QF_LIA | QF_LRA | QF_BV |
                                          # QF_NIA | QF_NRA | QF_AX |
                                          # QF_UFLIA | QF_AUFLIA
timeout_ms              = 30_000          # tlimit-per
incremental             = true
produce_models          = true
produce_proofs          = true
produce_unsat_cores     = true
preprocessing           = true            # preprocess-only=false
quantifier_mode         = "auto"          # none | ematching | cegqi | mbqi | auto
random_seed             = 42
verbosity               = 0               # 0–5, sättigt bei 5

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
strength                = "balanced"      # weakest | balanced | strongest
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
infinite_strategy       = "bounded_unfolding"  # coinduction | up_to | bounded_unfolding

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
method                  = "lexicographic" # lexicographic | pareto | independent | box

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

# Verifikations-Cache (buildübergreifende Wiederverwendung von SMT-Ergebnissen)
[verify.solver.cache]
max_size                = 2_000           # Einträge
max_size_bytes          = "500MB"
ttl                     = "30d"
statistics_driven       = true            # nur teure Abfragen cachen
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Disziplin beim Parameter-Geltungsbereich des Solvers"}
Jeder Regler in diesem Abschnitt ist einem bestimmten Geltungsbereich innerhalb
der SMT-Schicht zugeordnet (prozessglobal, pro Kontext oder pro Abfrage). Die
Zuordnung ist nicht austauschbar — das Zuweisen eines Parameters im falschen
Geltungsbereich kann stillschweigend wirkungslos bleiben. Der Verifier wählt pro
Schlüssel den richtigen Geltungsbereich, und das Betriebshandbuch unter
[Verifikation → Solver-Feinabstimmung → Disziplin beim Parameter-Geltungsbereich](/de/docs/verification/solver-tuning#parameter-scope-discipline)
dokumentiert jeden Regler, den das Manifest bereitstellt.
:::

### Rückblick: Wie das Manifest den Solver erreicht {#recap-how-the-manifest-reaches-the-solver}

Die vollständige Kette, wenn Sie einen Wert in `verum.toml` setzen:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← einmalig, vor jeder Verifikationsarbeit
    ↓ (verum_smt::config::effective)
Subsystem-Konstruktoren (QuantifierEliminator::new, StaticVerifier,
                         SeparationLogic::new, SepLogicEncoder::new)
    ↓ (abgefragt durch die Verifier-Methode)
Backend-Konfiguration (verum_smt::z3_backend::Z3Config,
                       verum_smt::cvc5_backend::Cvc5Config)
    ↓ (pro Aufruf auf jedem neuen Solver verdrahtet)
Adapter-Parameter / SMT-LIB-Optionen
```

`Default::default()` wird bewusst NICHT über die installierte Konfiguration
umgeleitet — nur die `new()`-Konstruktoren ziehen sie zu Rate. Ein Test oder ein
Aufrufer, der nach den buchstäblichen Standardwerten fragt, erhält diese
weiterhin, unabhängig davon, was ein Manifest anderswo angibt.

Eine frühere Überarbeitung dieser Seite behauptete, jedes Feld in der Kette sei
auf „gesetzt, aber nie gelesen“ geprüft worden. Diese Prüfung maß jedoch nur die
Pfeile unterhalb des ersten und nicht den ersten selbst — der genau der Pfeil
war, der gar nicht existierte.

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
use_lld           = true             # standardmäßig true unter Linux, sonst false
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

Feinabstimmung des LLVM-Backends. Mit diesen Abschnitten steuern Sie den
nativen Codegenerator über das hinaus, was `[build]` bereitstellt.

```toml
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # überschreibt `[build].target` für LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # kommagetrennt, mit `+`/`-`-Präfix

[optimization]
level    = 3           # 0–3, orthogonal zu `[build].opt_level`, wenn Sie
size_opt = false       # vom Debug/Release-Mapping der CLI abweichen müssen
inline   = true

[lto]
enabled = true
mode    = "thin"       # "thin" (schnell, moderate Gewinne) | "full" (langsam, maximale Gewinne)

[pgo]
enabled      = true
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"
sysroot = "/opt/xcode-sdks/MacOSX.sdk"
linker  = "clang"
```

**`[cross_compile]` wird geparst und validiert, aber noch nichts leitet
`target` / `sysroot` / `linker` in den Toolchain-Aufruf weiter** — das Setzen
wird zwar beobachtet (ein Build gibt eine Debug-Logzeile mit den Werten aus),
hat darüber hinaus jedoch keine Wirkung. Der aktive Cross-Compile-Pfad ist
`[llvm].target_triple` oder das CLI-Flag `--target`; `sysroot` und `linker`
haben noch keine funktionsfähige Manifest-Entsprechung — übergeben Sie sie
Ihrem System-Linker genauso, wie Sie es bei jeder anderen
Cross-Compile-Toolchain tun würden (siehe
[Installation → Cross-Kompilierung von Verum-Programmen](/de/docs/getting-started/installation#cross-compiling-verum-programs)).

CLI-Entsprechungen (zur Build-Zeit):

| TOML-Feld | CLI-Flag |
|-----------|----------|
| `[build].target`, `[llvm].target_triple` | `--target TRIPLE` |
| `[optimization].level`, `[build].opt_level` | `--release` (= 3) |
| `[lto].enabled` + `[lto].mode` | `--lto thin\|full` |
| `[build].incremental` | `--timings` löst Bericht aus, wenn aktiviert |
| statisches Linken | `--static-link` |
| Stripping | `--strip` / `--strip-debug` |
| Artefakte ausgeben | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

CLI-Flags **überschreiben das Manifest immer** für den aktuellen Build; Werte
in `verum.toml` beschreiben die Projekt-Baseline. `[cross_compile]` bildet die
Ausnahme — gemäß dem obigen Hinweis erreicht es den Build derzeit überhaupt
nicht.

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

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core", "std"] }
domain = { allow_imports = ["core", "std", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Vollständiges Schema, jeder Regler, jede Voreinstellung und die Rangfolge:
**[Referenz → Lint-Konfiguration](/de/docs/reference/lint-configuration)**.

## `[profile]` — Kompilierungseinstellungen pro Build-Art {#profile-per-build-kind-compilation-settings}

Vier Untertabellen, eine pro Build-Art: `[profile.dev]`, `[profile.release]`,
`[profile.test]`, `[profile.bench]`. Jede enthält dieselben zehn Schlüssel.

```toml
[profile.release]
tier              = "1"          # "0" (Interpreter) | "1" (AOT)
verification      = "static"     # none | runtime | static | fast
opt_level         = 3            # 0..3
debug             = false
debug_assertions  = false
overflow_checks   = false
lto               = true
incremental       = false
codegen_units     = 1            # weglassen für die Wahl des Compilers
cbgr_checks       = "optimized"  # all | optimized | proven | audit-points
```

`tier` wird als Zeichenkette `"0"` oder `"1"` geschrieben; `"interpreter"`,
`"interp"`, `"aot"`, `"release"` und `"native"` sind akzeptierte Aliase.
`verification` ist kleingeschrieben; `cbgr_checks` verwendet Kebab-Case und
entspricht [dem dreistufigen Referenzmodell](/de/docs/language/cbgr) —
`optimized` erlaubt der Escape-Analyse das Weglassen dessen, was sie beweisen
kann, `proven` prüft nur das, was sie nicht beweisen konnte, und `audit-points`
beschränkt Prüfungen auf Grenzpunkte.

Jeder Schlüssel ist optional und jede Untertabelle ist optional: Ein fehlendes
`[profile.release]` erhält die Compiler-Standardwerte, welche heute von
`verum build --release` verwendet werden.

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

`verum config show` zeigt den effektiven Wert jedes Flags nach Anwendung aller
Überschreibungen an, sodass Sie überprüfen können, ob Ihre `-Z`-Flags und
`verum.toml` die erwartete Konfiguration ergeben.

## Siehe auch {#see-also}

- **[Cog-Pakete](/de/docs/tooling/cog-packages)** — Distributionskonzept.
- **[Build-System](/de/docs/tooling/build-system)** — wie das Manifest den
  Compiler steuert.
- **[CLI-Befehle](/de/docs/reference/cli-commands)** — `verum`-Unterbefehle,
  die diese Einstellungen verwenden.
