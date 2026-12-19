---
sidebar_position: 7
title: SMT-Integration
description: "Verum-Dokumentation: SMT-Integration."
locale: "de"
canonicalId: "architecture/smt-integration"
canonicalSha256: "e5c5aba492cc8732"
slug: "/de/docs/architecture/smt-integration"
---

# SMT-Integration {#smt-integration}

`verum_smt` ist die Brücke zwischen dem Type-Checker und dem SMT-Subsystem.
Es läuft während **Phase 3a** (Vertragsverifikation) und im Teilschritt für
Verfeinerungs-/abhängige Verifikation von **Phase 4** (semantische Analyse) —
siehe die **[Verifikationspipeline](/de/docs/architecture/verification-pipeline)**
für die subsystem-internen Stufen (5.1–5.7 unten sind die eigene Nummerierung
des SMT-Subsystems, keine öffentlichen Kompilierungsphasen).

:::note{title="Zur Wahl des Solvers"}
Verums Verifikationsschicht ist auf Sprachebene **Backend-agnostisch**. Die
aktuelle Version liefert ein Portfolio von Solver-Adaptern hinter einem
Fähigkeits-Router aus; ein im Repository integrierter Verum-nativer SMT-Solver
steht auf der Roadmap und wird sich in dasselbe Adapter-Trait einhängen. Überall,
wo unten auf einen bestimmten externen Solver Bezug genommen wird, lesen Sie dies
als *die aktuelle Implementierung* — tragend ist der Vertrag des Subsystems mit
dem Rest des Compilers, nicht der konkrete Solver.
:::

## Architektur {#architecture}

```mermaid
flowchart TD
    IN[["Verpflichtung (typisierte IR)"]]
    ES["expr_to_smtlib<br/><i>typisierte IR → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>reflektierte Definitionen injizieren</i>"]
    CR["capability_router<br/><i>Theorie klassifizieren → Adapter wählen</i>"]
    A1[["Adapter A"]]
    A2[["Adapter B"]]
    PF["portfolio_executor"]
    CACHE[["Cache + Telemetrie"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

Jeder Kasten oberhalb von `CACHE` liegt in `verum_smt`. Die Grenze zum Rest
des Compilers ist das `SmtBackend`-Adapter-Trait (`solver_adapters.rs` +
`solver_capability.rs`); konkrete Adapter liegen hinter Feature-Flags, sodass
dieselbe Kompilierungspipeline gegen eine andere Solver-Menge gelinkt werden
kann, ohne den Verifizierer anzufassen.

## Übersetzung {#translation}

`expr_to_smtlib.rs` durchläuft einen Verfeinerungs- / Vertragsausdruck und
gibt SMT-LIB aus:

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Datentypen, Generics und Verfeinerungstypen werden über die abstrakte
Adapter-API im nativen Datentyp- / Sortensystem des Solvers kodiert — der
Verifizierer bettet niemals adapterspezifische Syntax in seinen eigenen Code ein.

## Verfeinerungsreflexion {#refinement-reflection}

Eine reflektierte Funktion wird zu einer Deklaration plus einem definierenden
Axiom:

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Das bedeutet, dass reflektierte Definitionen in der Verpflichtungssprache
erstklassig sind — Verfeinerungsprädikate können sie aufrufen, und der
SMT-Adapter sieht dieselbe Rekursionsstruktur wie der Verifizierer.

## Fähigkeitsgesteuertes Routing {#capability-routing}

`capability_router.rs` klassifiziert jede Verpflichtung nach den Theorien, die
sie berührt (lineare / nichtlineare Arithmetik, Bitvektoren, Arrays,
Zeichenketten, endliche Modelle, rekursive Datentypen, Quantorenalternierung,
…). Die Klassifikation ist mechanisch: Der Router durchläuft den SMT-LIB-Baum,
markiert jeden Knoten mit seinem Theoriebeitrag, vereinigt die Markierungen bis
zur Signatur der Verpflichtung und schlägt die Signatur in einer
Fähigkeitstabelle nach, die weiß, welche Adapter was beweisen können.

Die Ausgabe des Routers ist eine geordnete Adapterliste pro Verpflichtung, keine
einzelne Auswahl — der Executor (unten) entscheidet, ob nur der oberste Adapter
ausgeführt wird, zwei Adapter gegeneinander antreten oder ein Portfolio läuft.

## Backend-Switcher {#backend-switcher}

`backend_switcher.rs` implementiert vier Executor-Strategien auf Basis des
Router-Rankings:

- **Manual** — ein fester Adapter unter Ignorierung des Rankings.
- **Auto** — der bestplatzierte Adapter; Standard für günstige Verpflichtungen.
- **Fallback** — den obersten Adapter versuchen; bei Timeout / `unknown` über
  das Ranking zurückfallen.
- **Portfolio** — mehrere Adapter parallel gegeneinander laufen lassen.

## Portfolio {#portfolio}

`portfolio_executor.rs`:

1. Jeden verfügbaren Adapter auf derselben Verpflichtung starten.
2. Auf das erste schlüssige Ergebnis oder auf das Timeout warten.
3. Kreuzvalidieren:
   - alle Adapter liefern `unsat` → akzeptiert.
   - alle liefern `sat` (Gegenbeispiel) → abgelehnt, dem Benutzer wird ein
     Gegenbeispiel gezeigt.
   - Adapter widersprechen sich (einer `unsat`, ein anderer `sat`) →
     **Widerspruch (Disagreement)** wird als harter Fehler markiert und niemals
     stillschweigend aufgelöst.
   - Timeouts werden gemäß Richtlinie behandelt (siehe *Konfiguration* unten).

Wird für `@verify(thorough)` und `@verify(certified)` verwendet. Ein Widerspruch
wird als Fehler in der SMT-Schicht behandelt, nicht als Verifikationsurteil —
die Verpflichtung schreitet nicht fort.

## Caching {#caching}

Jede Verpflichtung besitzt einen nach SMT-LIB kanonisierten Fingerabdruck
(SHA-256). Beweisergebnisse werden pro Projekt unter `target/smt-cache/`
zwischengespeichert. Invalidierungsregeln:

- **Cache-Treffer**: Das gespeicherte Ergebnis wird gegen den aktuellen
  Verpflichtungs-Fingerabdruck erneut validiert; bei Übereinstimmung wird die
  Verpflichtung abgekürzt und das Ergebnis wiederverwendet.
- **Adapter-Upgrade**: Fingerabdrücke enthalten die Adapterversion, sodass ein
  Adapter-Upgrade einzelne Einträge invalidiert, während alle Verpflichtungen
  erhalten bleiben, deren Adapter nicht hochgestuft wurde.
- **Compiler-Upgrade**: `config_hash` fließt in den Fingerabdruck ein, sodass
  ein Versionssprung des Compilers den Cache als Nebeneffekt bereinigt.

## Telemetrie & Routing-Statistiken {#telemetry-routing-statistics}

Jeder `check()`-Aufruf eines Adapters erfasst Routing-Entscheidung, Ergebnis
(SAT / UNSAT / unknown), verstrichene Zeit und Theorieklasse in einem
geteilten `Arc<RoutingStats>` auf der `Session`. Die CLI legt diese Daten offen:

```bash
verum build --smt-stats      # Statistiken in .verum/state/smt-stats.json speichern
verum smt-stats              # menschenlesbaren Bericht ausgeben
verum smt-stats --json       # maschinenlesbares JSON
verum smt-stats --reset      # nach der Ausgabe zurücksetzen
```

Der `Context` der Session (`verum_smt/context.rs`) zeichnet bei jedem
`check()`-Aufruf automatisch auf, wenn über `context.with_routing_stats(arc)`
ein Routing-Statistiksammler installiert ist. Sowohl die Vertragsverifikationsphase
als auch der Verfeinerungsverifizierer verdrahten den Sammler der Session
automatisch.

## Beweissuche {#proof-search}

`proof_search.rs` implementiert die Taktik-Primitive:

- `auto` — Adapteraufruf mit Standardkonfiguration.
- `omega` — lineares Ganzzahlfragment (Presburger).
- `ring` — Umschreibung nach Ringaxiomen.
- `simp [rules]` — vereinfachende Termumschreibung.
- `induction` — strukturelle Induktion.
- `cases` — Fallunterscheidung.

Taktiken setzen sich über die Kombinatorsprache in `tactics.rs` zusammen;
Benutzer skripten sie über das `@verify`-Attribut und die Beweis-DSL-Oberfläche,
die unter **[Verifikation → Beweise](/de/docs/verification/proofs)** dokumentiert
ist.

## Beweisextraktion {#proof-extraction}

`proof_extraction.rs` extrahiert aus einer `unsat`-Antwort einen Beweisterm.
Jeder Adapter gibt ein Beweisprotokoll aus; der Übersetzer normalisiert
adapterspezifische Protokolle in Verums Beweisterm-Repräsentation, die der
**[vertrauenswürdige Kernel](/de/docs/architecture/trusted-kernel)** dann
unabhängig nachprüfen kann. Genau dadurch wird der SMT-Solver aus der
Trusted Computing Base entfernt.

## Kubische Taktik {#cubical-tactic}

`cubical_tactic.rs` behandelt kubische / HoTT-Verpflichtungen, die gewöhnliches
SMT nicht entladen kann:

- Pfadreduktion.
- HIT-Kohärenz.
- Transportnormalisierung.
- Glue-/Unglue-Vereinfachung.
- Kategorientheoretische Umschreibungen (Assoziativität, Identitätsgesetze, …).

Sie zerlegt Verpflichtungen in kleinere Fragmente, leitet die entscheidbaren
an die SMT-Schicht weiter und wendet für den Rest das kubische
Umschreibungssystem an.

## Leistung {#performance}

Typischer Verpflichtungsmix, gemessen an einem Verum-Projekt mit 50 KLOC:

| Theorie         | Anzahl | Ø-Zeit (ms) |  p95 |
|-----------------|-------:|------------:|-----:|
| Nur LIA         |  2 100 |           8 |   35 |
| LIA + Bitvektor |    940 |          14 |   60 |
| LIA + String    |    110 |          45 |  180 |
| Nichtlinear     |     42 |         320 | 1800 |
| Kubisch         |     18 |         120 |  400 |

Insgesamt: Rund **92 %** der Verpflichtungen werden in unter 50 ms entladen.

## Konfigurationsschalter {#configuration-knobs}

Der Verifizierer stellt seine Stellschrauben über typisierte
Konfigurationsstrukturen bereit, jede mit einem `Default`, das den
Spezifikationsvorgaben entspricht. Die unten beschriebenen Felder sind die
Schalter auf **Sprachebene** — sie beschreiben Verhalten, das ein
Verum-Projektautor sinnvollerweise konfigurieren kann, keine adapterinternen
Solver-Parameter. Adapterspezifisches Tuning gehört in die eigene
Konfigurationsoberfläche des Adapters.

### `RefinementConfig` — Verifikation von Verfeinerungstypen {#refinementconfig-refinement-type-verification}

Wird von `RefinementChecker::check_with_smt` und
`verify_refinement_with_assumptions` für Subtyping-Anfragen an
Verfeinerungstypen (`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`) verwendet.

| Feld             | Standard | Wirkung |
|------------------|---------:|---------|
| `enable_smt`     | `true`   | Steuert den SMT-Pfad; bei `false` Rückfall auf rein syntaktische Subsumption. |
| `timeout_ms`     |   `100`  | Budget pro Anfrage. |
| `enable_cache`   | `true`   | Verifikationsbedingungen anhand des SHA-256-Fingerabdrucks cachen. |
| `max_cache_size` | `10 000` | Obergrenze für die Größe der Cache-Map; älteste Einträge werden bei Überlauf verdrängt. |

Das Timeout erreicht die SMT-Schicht über den typisierten Timeout-Setter des
Adapter-Traits, nicht durch Schreiben solverspezifischer Parameterschlüssel aus
dem Verifizierer heraus.

### `QEConfig` — Quantorenelimination {#qeconfig-quantifier-elimination}

Wird von `QuantifierEliminator` für Invariantensynthese, Berechnung schwächster
Vorbedingungen und Verfeinerungsprojektion verwendet.

| Feld                   | Standard | Wirkung |
|------------------------|---------:|---------|
| `timeout_ms`           | `5 000`  | Budget pro Anfrage. |
| `use_qe_lite`          | `true`   | Schnellpfad-QE für lineare Arithmetik. |
| `use_qe_sat`           | `true`   | SAT-vorverarbeitete QE für boolesch-lastige Formeln. |
| `use_model_projection` | `true`   | Modellbasierte Projektion für nichtlineare Fälle. |
| `use_skolemization`    | `true`   | Skolemisierungs-Fallback. |
| `simplify_level`       |     `2`  | Eskalierende Vereinfachungskette (`0` überspringen, `1` vereinfachen, `2` vereinfachen + propagieren, `3+` zusätzlich Kontextvereinfachung). |

### `InterpolationConfig` — Craig-Interpolation {#interpolationconfig-craig-interpolation}

Wird von `InterpolationEngine` für kompositionelle Verifikation und
Synthese induktiver Invarianten verwendet.

| Feld                     | Standard     | Wirkung |
|--------------------------|--------------|---------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`       | Einen Interpolanten-Vereinfacher auf das Ergebnis anwenden. |
| `timeout_ms`             | `5 000`      | Budget pro Anfrage. |
| `quantifier_elimination` | `true`       | Bei `false` überspringt die Projektion QE — McMillans Hälfte `A ⇒ I` bleibt korrekt; die Hälfte `I ∧ B ⇒ ⊥` verliert an Präzision. |
| `max_projection_vars`    | `100`        | MBI-Projektion ablehnen, wenn die Eliminationsmenge dies überschreitet — in manchen Theorien exponentiell in der Variablenanzahl. |

### `StaticVerificationConfig` — Grenzen- / Sicherheitsverifikation {#staticverificationconfig-bounds-safety-verification}

Wird von `StaticVerifier` zur Kompilierzeit-Eliminierung von Laufzeitprüfungen
verwendet.

| Feld                   | Standard | Wirkung |
|------------------------|---------:|---------|
| `timeout_ms`           | `30 000` | Globale Echtzeit-Obergrenze für den Verifizierer. |
| `constraint_timeout_ms`|    `100` | Budget pro Constraint. |
| `enable_proofs`        |  `true`  | Beweiserzeugung anfordern. |
| `enable_unsat_cores`   |  `true`  | Minimale Unsat-Cores extrahieren. |
| `minimize_cores`       |  `true`  | Iterieren, um einen minimalen Core zu finden. |
| `enable_caching`       |  `true`  | Beweis-Cache-Abfragen. |
| `max_cache_size`       | `10 000` | Obergrenze für Einträge im Beweis-Cache. |
| `auto_tactics`         |  `true`  | Die automatische Taktikauswahl des Adapters nutzen. |
| `memory_limit_mb`      |  `4096`  | Prozessweite Speicherobergrenze. |

### `SubsumptionConfig` — Verfeinerungs-Subtyping {#subsumptionconfig-refinement-subtyping}

Intern verwendet von `SubsumptionChecker`.

| Feld             | Standard | Wirkung |
|------------------|---------:|---------|
| `cache_size`     | `10 000` | LRU-Grenze für den Subsumptions-Ergebniscache. |
| `smt_timeout_ms` |    `100` | Budget pro Anfrage; wird dynamisch aktualisiert, sodass jede Änderung an `RefinementConfig.timeout_ms` sofort greift. |

### `BisimulationConfig` — koinduktive Bisimulation {#bisimulationconfig-coinductive-bisimulation}

Verwendet von `BisimulationChecker` für endliche Beobachtungsprüfungen. Ein
Entfaltungslimit oder ein unaufgelöster rekursiver Abschluss liefert `Unknown`.
Typschemata begründen keine Greatest-Fixed-Point- oder Produktivitätsbeweise.
Für explizite typisierte Modelle siehe
[modellbasierte Koinduktion](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Feld                        | Standard           | Wirkung |
|-----------------------------|--------------------|---------|
| `max_depth`                 |              `100` | Harte Obergrenze für die Entfaltung rekursiver Destruktoren. |
| `timeout_ms`                |           `30 000` | Budget pro Anfrage. |
| `generate_counterexamples`  |             `true` | Lässt bei `false` den Gegenbeispiel-Slot leer, um Formatierungsarbeit zu sparen. |
| `infinite_strategy`         | `BoundedUnfolding` | Eines von `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — Trennungslogik {#seplogicconfig-separation-logic}

Verwendet von `SepLogicEncoder` zur Verifikation von Heap-Formen.

| Feld                      | Standard | Wirkung |
|---------------------------|---------:|---------|
| `entailment_timeout_ms`   |  `5 000` | Budget pro Entailment. |
| `max_unfolding_depth`     |     `10` | Grenze für die Entfaltung rekursiver Prädikate. |
| `enable_frame_inference`  |   `true` | Steuert `infer_frame`; liefert bei `false` einen typisierten Fehlschlag, sodass Aufrufer, die nur die Entailment-Gültigkeit benötigen, die Restberechnung überspringen. |

### `UnsatCoreConfig` — Extraktion minimaler Unsat-Cores {#unsatcoreconfig-minimal-unsat-core-extraction}

Verwendet von `UnsatCoreExtractor`.

| Feld               | Standard | Wirkung |
|--------------------|---------:|---------|
| `minimize`         |   `true` | Iterieren, um einen minimalen Core zu finden. |
| `quick_extraction` |  `false` | Minimalität gegen Geschwindigkeit eintauschen. |
| `max_iterations`   |    `100` | Grenze für die Anzahl der Minimierungsiterationen. |
| `timeout_ms`       | `10 000` | Budget pro Extraktion. |
| `proof_based`      |  `false` | Die Beweis-API des Adapters statt Annahmenverfolgung verwenden. |

### `ParallelConfig` — Portfolio + Cube-and-Conquer {#parallelconfig-portfolio-cube-and-conquer}

Verwendet von `ParallelSolver` für Multi-Strategie- / Multi-Thread-Lösung.

| Feld                        | Standard               | Wirkung |
|-----------------------------|------------------------|---------|
| `num_workers`               | `cpus()`               | Anzahl der Threads. |
| `strategies`                | `default_strategies()` | Strategieliste pro Worker. |
| `timeout_ms`                | `30 000`               | Globales Timeout. |
| `enable_sharing`            | `true`                 | Hauptschalter für jeden workerübergreifenden Austausch. |
| `enable_lemma_exchange`     | `true`                 | Feature-Schalter; wirkt nur, wenn auch `enable_sharing` wahr ist. |
| `race_mode`                 | `true`                 | Der erste schlüssige Worker beendet die übrigen. |
| `lemma_exchange_interval_ms`| `500`                  | Wie oft Worker gelernte Klauseln austauschen. |
| `max_lemmas_per_exchange`   | `10`                   | Begrenzung der Nutzlastgröße pro Austauschrunde. |
| `enable_cube_and_conquer`   | `false`                | Partitionierung des Suchraums. |
| `cubes_per_worker`          | `4`                    | Partitionsziel. |

### `OptimizerConfig` — MaxSAT- / Pareto-Optimierung {#optimizerconfig-maxsat-pareto-optimisation}

Verwendet von `SmtOptimizer` für die Optimierung weicher Constraints.

| Feld            | Standard        | Wirkung |
|-----------------|-----------------|---------|
| `incremental`   | `true`          | Steuert die Scope-Manipulation über `push` / `pop`. Bei `false` sind `push` / `pop` No-ops (gepaart, damit der Stack balanciert bleibt). |
| `max_solutions` | `Some(100)`     | Obergrenze für die Pareto-Front-Aufzählung — eine Schranke, nicht unbegrenzt. |
| `timeout_ms`    | `30 000`        | Budget pro Anfrage. |
| `enable_cores`  | `true`          | Unsat-Cores für das Debugging weicher Constraints extrahieren. |
| `method`        | `Lexicographic` | Eines von `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — Cache für Verifikationsergebnisse {#cacheconfig-verification-result-cache}

Verwendet von `VerificationCache` zur build-übergreifenden Wiederverwendung von
SMT-Ergebnissen.

| Feld                    | Standard  | Wirkung |
|-------------------------|-----------|---------|
| `max_size`              | `2 000`   | LRU-Eintragsobergrenze. |
| `max_size_bytes`        | `500 MB`  | Speicherobergrenze. |
| `ttl`                   | `30 days` | Ablaufzeit der Ergebnisse. |
| `statistics_driven`     | `true`    | Bei `false` wird alles gecacht; bei `true` werden Einfügungen über Arbeitsstatistiken pro Anfrage (Entscheidungen / Konflikte / Laufzeit) gesteuert, damit triviale Anfragen den Cache nicht verschmutzen. |
| `min_decisions_to_cache`| `1 000`   | Schwellenwert für das statistikgesteuerte Gate. |
| `min_conflicts_to_cache`| `100`     | Schwellenwert für das statistikgesteuerte Gate. |
| `min_solve_time_ms`     | `100`     | Schwellenwert für das statistikgesteuerte Gate. |

## Verdrahtungsschichten {#wiring-layers}

Dieselbe konzeptionelle Einstellung muss möglicherweise an mehreren Schichten
verdrahtet werden, weil Aufrufer sich unabhängig dagegen entscheiden können. Der
Verifizierer folgt dieser Hierarchie, wenn er eine Stellschraube durchreicht:

```text
Aufrufer-Absicht (CLI-Flag / verum.toml / @verify-Attribut)
    ↓
Session-weite Optionen (CompilerOptions)
    ↓
Phasenkonfiguration (z. B. VerificationPhaseConfig)
    ↓
Subsystemkonfiguration (z. B. RefinementConfig)
    ↓
Adapter-Trait-Setter (typisiert; niemals rohe Solver-Parameterschlüssel)
```

Wenn ein Schalter dokumentiert ist, eine Schicht in dieser Kette jedoch fehlt,
ist das Feld **wirkungslos (inert)** — es erscheint konfigurierbar, doch die
unteren Schichten ignorieren die Änderung. Die CI des Verifizierers sichert
jedes Konfigurationsfeld mit gepaarten Nicht-Auslöse-/Auslöse-Zweigen ab, sodass
eine unvollständige Verdrahtung zu einem harten Testfehlschlag führt und nicht
zu einer stillschweigend ignorierten Option.

## Siehe auch {#see-also}

- **[Verifikation → SMT-Routing](/de/docs/verification/smt-routing)** —
  benutzerseitige Routing-Richtlinie.
- **[Verifikation → Verfeinerungsreflexion](/de/docs/verification/refinement-reflection)**
  — welche Funktionen reflektiert werden und wozu sie werden.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** — die
  Taktik-DSL.
- **[Referenz → verum.toml](/de/docs/reference/verum-toml)** —
  wie Manifestfelder auf diese Konfigurationen abgebildet werden.
