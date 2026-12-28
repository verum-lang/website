---
sidebar_position: 8
title: SMT-Integration
description: Wie verum_smt Verpflichtungen nach SMT-LIB übersetzt, Theorien über Solver-Adapter routet, Portfolios ausführt, Ergebnisse zwischenspeichert und die Vertrauensgrenze zwischen Solver und Kernel durchsetzt.
locale: "de"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/de/docs/architecture/smt-integration"
---

# SMT-Integration {#smt-integration}

`verum_smt` ist die Brücke zwischen dem Typprüfer und dem SMT-Subsystem. Es
läuft während **Phase 3a** (Vertragsverifikation) und dem Teilschritt
Verfeinerungs- / abhängiger Verifizierer von **Phase 4** (semantische Analyse)
— siehe die **[Verifikationspipeline](/de/docs/architecture/verification-pipeline)**
für die subsysteminternen Stufen (5.1–5.7 unten sind die eigene Nummerierung
des SMT-Subsystems, keine öffentlichen Kompilierungsphasen).

:::note{title="Zur Wahl des Solvers"}
Verums Verifikationsschicht ist auf Sprachebene **Backend-agnostisch**. Der
Compiler leitet Verpflichtungen über einen Fähigkeits-Router durch den
Adapter-Trait `SmtBackend` an Solver-Adapter weiter. Tragend ist der
Adapter-Vertrag mit dem Rest des Compilers, nicht ein einzelner externer
Solver.
:::

## Schnellstart {#quick-start}

Führen Sie ein arithmetisches Theorem aus, das durch Verums SMT-Übersetzer geleitet und automatisch zusammen mit ausführbarem Code bewiesen wird:

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## Architektur {#architecture}

```mermaid
flowchart TD
    IN[["Verpflichtung (typisierte IR)"]]
    ES["expr_to_smtlib<br/><i>typisierte IR → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>reflektierte Definitionen einfügen</i>"]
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

Jede Box vor `CACHE` lebt in `verum_smt`. Die Grenze zum Rest des Compilers
ist der Adapter-Trait `SmtBackend` (`backend_trait.rs` + `solver.rs`), mit
`PortfolioSolver` in `solver_adapters.rs` und Fähigkeitsmetadaten in
`solver_capability.rs`; konkrete Adapter liegen hinter Feature-Flags, sodass
dieselbe Kompilierungspipeline gegen einen anderen Solver-Satz gelinkt werden
kann, ohne den Verifizierer zu berühren.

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

Datentypen, Generika und Verfeinerungstypen werden über die abstrakte
Adapter-API im nativen Datentyp- / Sortensystem des Solvers kodiert — der
Verifizierer bettet niemals adapterspezifische Syntax in seinen eigenen Code
ein.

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

Dies bedeutet, dass reflektierte Definitionen in der Verpflichtungssprache
erstklassig sind — Verfeinerungsprädikate können sie aufrufen, und der
SMT-Adapter sieht dieselbe Rekursionsstruktur, die auch der Verifizierer sieht.

## Fähigkeits-Routing {#capability-routing}

`capability_router.rs` klassifiziert jede Verpflichtung anhand der Theorien, die
sie berührt (lineare / nichtlineare Arithmetik, Bitvektoren, Arrays,
Zeichenketten, endliche Modelle, rekursive Datentypen, Quantorenalternation, …).
Die Klassifikation erfolgt mechanisch: Der Router durchläuft den SMT-LIB-Baum,
versieht jeden Knoten mit seinem Theoriebeitrag, vereinigt die Tags bis zur
Signatur der Verpflichtung und schlägt die Signatur in einer Fähigkeitstabelle
nach, die weiß, welche Adapter was beweisen können.

Die Ausgabe des Routers ist eine nach Rangfolge geordnete Adapterliste pro
Verpflichtung, keine Einzelwahl — der Executor (unten) entscheidet, ob der
oberste Adapter allein ausgeführt, zwei Adapter gegeneinander ins Rennen
geschickt oder ein Portfolio gestartet wird.

## Backend-Umschalter {#backend-switcher}

`backend_switcher.rs` implementiert vier Executor-Strategien auf Basis der
Rangliste des Routers:

- **Manual** — ein fester Adapter unter Ignorierung der Rangliste.
- **Auto** — der oberste Adapter der Rangliste; Standard für günstige
  Verpflichtungen.
- **Fallback** — den obersten Adapter versuchen; bei Timeout / `unknown` die
  Rangliste abwärts zurückfallen.
- **Portfolio** — mehrere Adapter parallel gegeneinander antreten lassen.

## Portfolio {#portfolio}

`portfolio_executor.rs`:

1. Jeden verfügbaren Adapter auf derselben Verpflichtung starten.
2. Auf das erste eindeutige Ergebnis oder auf das Timeout warten.
3. Kreuzvalidieren:
   - alle Adapter liefern `unsat` → akzeptiert.
   - alle liefern `sat` (Gegenbeispiel) → abgelehnt, dem Benutzer wird ein
     Gegenbeispiel angezeigt.
   - Adapter widersprechen sich (einer `unsat`, ein anderer `sat`) →
     **Abweichung** wird als harter Fehler markiert und niemals stillschweigend
     aufgelöst.
   - Timeouts werden gemäß Richtlinie behandelt (siehe *Konfigurationsparameter* unten).

Wird für `@verify(thorough)` und `@verify(certified)` verwendet. Eine Abweichung
wird als SMT-Schicht-Fehler behandelt, nicht als Verifikationsurteil — die
Verpflichtung schreitet nicht fort.

## Caching {#caching}

Jede Verpflichtung besitzt einen nach SMT-LIB kanonisierten Fingerabdruck
(SHA-256). Beweisergebnisse werden pro Projekt unter `.verum/verify-cache`
zwischengespeichert. Invalidierungsregeln:

- **Cache-Treffer**: das gespeicherte Ergebnis erneut gegen den aktuellen
  Verpflichtungsfingerabdruck validieren; stimmt er überein, wird die
  Verpflichtung abgekürzt und das Ergebnis wiederverwendet.
- **Adapter-Upgrade**: Fingerabdrücke enthalten die Adapterversion, sodass ein
  Adapter-Upgrade Teileinträge invalidiert, während jede Verpflichtung
  erhalten bleibt, deren Adapter nicht hochgestuft wurde.
- **Compiler-Upgrade**: `config_hash` geht in den Fingerabdruck ein, sodass
  ein Versionssprung des Compilers den Cache als Nebeneffekt bereinigt.

## Telemetrie & Routing-Statistiken {#telemetry-routing-statistics}

Jeder `check()`-Aufruf eines Adapters zeichnet Routing-Wahl, Ergebnis
(SAT / UNSAT / unknown), verstrichene Zeit und Theorieklasse in einem
gemeinsamen `Arc<RoutingStats>` auf der `Session` auf. Die CLI legt diese
Daten offen:

```bash
verum build --smt-stats      # Statistiken in .verum/state/smt-stats.json speichern
verum smt-stats              # menschenlesbaren Bericht ausgeben
verum smt-stats --json       # maschinenlesbares JSON
verum smt-stats --reset      # nach der Ausgabe zurücksetzen
```

Der `Context` der Session (`verum_smt/context.rs`) zeichnet bei jedem
`check()`-Aufruf automatisch auf, wenn über `context.with_routing_stats(arc)`
ein Routing-Statistik-Sammler installiert ist. Sowohl die
Vertragsverifikationsphase als auch der Verfeinerungsverifizierer binden den
Sammler der Session automatisch an.

## Beweissuche {#proof-search}

`proof_search.rs` implementiert die Taktik-Primitive:

- `auto` — Adapteraufruf mit Standardkonfiguration.
- `omega` — lineares Ganzzahlfragment (Presburger).
- `ring` — Ring-Axiom-Umschreibung.
- `simp [rules]` — Vereinfachungs-Umschreibung.
- `induction` — strukturelle Induktion.
- `cases` — Fallunterscheidung.

Taktiken lassen sich über die Kombinatorsprache in `tactics.rs` zusammensetzen;
Benutzer skripten sie über die `@verify`-Attribut- und Beweis-DSL-Oberfläche,
die unter **[Verifikation → Beweise](/de/docs/verification/proofs)**
dokumentiert ist.

## Grenze für Beweisextraktion und Replay {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` fordert bei einer `unsat`-Antwort
Solver-Beweisobjekte und Unsat-Kerne an, parst sie in strukturierte
Diagnose-Beweisprotokolle und unterstützt den Export dieser Strukturen zur
Inspektion und zum Caching.

:::caution{title="Replay-Grenze für SMT-Zertifikate"}
Eine vollständige regelweise Rekonstruktion von SMT-Beweistermen in den
vertrauenswürdigen Kernel ist **nicht** implementiert. In `verum_kernel`
validieren `replay_smt_cert` und `replay_smt_cert_with_obligation` den
`SmtCertificate`-Umschlag (Schemaversion, erkanntes Backend-Tag, nicht-leerer
Trace, Regel-Tag und vom Aufrufer übergebener Verpflichtungs-Hash) und **lehnen
opake Solver-Traces anschließend explizit mit
`KernelError::UnsupportedSmtCertificate` ab**.

Diagnostische oder strukturelle Inspektion ohne eine unabhängig nachgespielte
Kernel-Herleitung liefert `VerificationVerdict::StructuralOnly` — niemals eine
Theorementladung. Folglich **verbleiben SMT-Solver für durch SMT entladene
Verpflichtungen innerhalb der Vertrauensgrenze**. Das Entfernen von Solvern
aus der Trusted Computing Base gilt nur für Beweise, die direkt als
geschlossene native Beweisterme unter `verum_proof` (`verum-native/1`) geprüft
werden; siehe **[Kernel-Vertrauensgrenzen](/de/docs/architecture/trusted-kernel)**.
:::

## Kubische Taktik {#cubical-tactic}

`cubical_tactic.rs` behandelt kubische / HoTT-Verpflichtungen, die gewöhnliches
SMT nicht entladen kann:

- Pfadreduktion.
- HIT-Kohärenz.
- Transport-Normalisierung.
- Glue-/Unglue-Vereinfachung.
- Kategorientheoretische Umschreibungen (Assoziativität, Identitätsgesetze, …).

Sie zerlegt Verpflichtungen in kleinere Fragmente, leitet die entscheidbaren an
die SMT-Schicht weiter und wendet für den Rest das kubische
Umschreibungssystem an.

## Leistungsmerkmale {#performance-characteristics}

Die Lösungs-Latenz hängt vor allem von den Theorien ab, die jede Verpflichtung
berührt, sowie von den konfigurierten Timeout- und Portfolio-Budgets:

| Theoriefragment | Typisches Solver-Profil |
|---|---|
| Lineare Ganzzahlarithmetik (`LIA`) und Bitvektoren fester Breite (`BV`) | Entscheidbare Fragmente, die auf dem standardmäßigen Einzeladapter-Pfad schnell bearbeitet werden. |
| Arrays + Quantoren | Empfindlich gegenüber Trigger-Instanziierung und Tiefe reflektierter Definitionen; durch das Pro-Anfrage-Timeout begrenzt. |
| Zeichenketten und nichtlineare Arithmetik (`NIA`) | Deutlich höherer Suchaufwand; an spezialisierte Adapter oder Portfolio-Rennen geleitet. |
| Kubische / Pfad-Umschreibung | Vor der Übergabe entscheidbarer Teilverpflichtungen an SMT durch `cubical_tactic.rs` zerlegt. |

Messen Sie den tatsächlichen Verpflichtungsmix und die Solver-Zeiten in Ihrem
Projekt mit `verum build --smt-stats`, `verum smt-stats` oder
`[verify].enable_telemetry` / `[verify].persist_stats` in `verum.toml`, und
verwenden Sie unveränderte Verpflichtungsurteile build-übergreifend über
`.verum/verify-cache` wieder.

## Konfigurationsparameter {#configuration-knobs}

Der Verifizierer stellt seine Stellschrauben über typisierte
Konfigurations-Structs bereit, jeweils mit einem `Default`, der den
Spezifikationsvorgaben entspricht. Die unten beschriebenen Felder sind die
Schalter auf **Sprachebene** — sie beschreiben Verhalten, das ein
Verum-Projektautor sinnvoll konfigurieren kann, keine adapterinternen
Solver-Parameter. Adapterspezifisches Tuning gehört in die eigene
Konfigurationsoberfläche des Adapters.

### `RefinementConfig` — Verfeinerungstyp-Verifikation {#refinementconfig-refinement-type-verification}

Verwendet von `RefinementChecker::check_with_smt` und
`verify_refinement_with_assumptions` für Verfeinerungs-Subtypisierungsanfragen
(`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`).

| Feld             | Standard | Wirkung |
|------------------|---------:|---------|
| `enable_smt`     | `true`   | Schaltet den SMT-Pfad frei; bei `false` Rückfall auf rein syntaktische Subsumption. |
| `timeout_ms`     |   `100`  | Budget pro Anfrage. |
| `enable_cache`   | `true`   | Verifikationsbedingungen nach SHA-256-Fingerabdruck zwischenspeichern. |
| `max_cache_size` | `10 000` | Obergrenze der Cache-Map-Größe; älteste Einträge werden bei Überlauf verdrängt. |

Das Timeout erreicht die SMT-Schicht über den typisierten Timeout-Setter des
Adapter-Traits, nicht durch Schreiben solverspezifischer Parameterschlüssel aus
dem Verifizierer.

### `QEConfig` — Quantorenelimination {#qeconfig-quantifier-elimination}

Verwendet von `QuantifierEliminator` für Invariantensynthese, Berechnung
schwächster Vorbedingungen (Weakest Precondition) und Verfeinerungsprojektion.

| Feld                   | Standard | Wirkung |
|------------------------|---------:|---------|
| `timeout_ms`           | `5 000` | Budget pro Anfrage. |
| `use_qe_lite`          | `true`  | Fast-Path-QE für lineare Arithmetik. |
| `use_qe_sat`           | `true`  | SAT-vorverarbeitete QE für boolesch lastige Formeln. |
| `use_model_projection` | `true`  | Modellbasierte Projektion für nichtlineare Fälle. |
| `use_skolemization`    | `true`  | Skolemisierungs-Fallback. |
| `simplify_level`       |     `2` | Eskalierende Vereinfachungskette (`0` überspringen, `1` vereinfachen, `2` vereinfachen + propagieren, `3+` plus Kontextvereinfachung). |

### `InterpolationConfig` — Craig-Interpolation {#interpolationconfig-craig-interpolation}

Verwendet von `InterpolationEngine` für kompositionelle Verifikation und
induktive Invariantensynthese.

| Feld                     | Standard     | Wirkung |
|--------------------------|--------------|---------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`       | Einen Interpolanten-Vereinfacher auf das Ergebnis anwenden. |
| `timeout_ms`             | `5 000`      | Budget pro Anfrage. |
| `quantifier_elimination` | `true`       | Bei `false` überspringt die Projektion QE — McMillans `A ⇒ I`-Hälfte bleibt korrekt; die `I ∧ B ⇒ ⊥`-Hälfte verliert an Präzision. |
| `max_projection_vars`    | `100`        | MBI-Projektion ablehnen, wenn die Eliminationsmenge dies überschreitet — für manche Theorien exponentiell in der Variablenzahl. |

### `StaticVerificationConfig` — Bereichs- / Sicherheitsverifikation {#staticverificationconfig-bounds-safety-verification}

Verwendet von `StaticVerifier` zur Eliminierung von Laufzeitprüfungen zur
Kompilierzeit.

| Feld                   | Standard | Wirkung |
|------------------------|---------:|---------|
| `timeout_ms`           | `30 000` | Globale Echtzeitgrenze für den Verifizierer. |
| `constraint_timeout_ms`|    `100` | Budget pro Nebenbedingung. |
| `enable_proofs`        |  `true`  | Beweiserzeugung anfordern. |
| `enable_unsat_cores`   |  `true`  | Minimale Unsat-Kerne extrahieren. |
| `minimize_cores`       |  `true`  | Iterieren, um einen minimalen Kern zu finden. |
| `enable_caching`       |  `true`  | Beweis-Cache-Abfragen. |
| `max_cache_size`       | `10 000` | Obergrenze der Beweis-Cache-Einträge. |
| `auto_tactics`         |  `true`  | Automatische Taktikauswahl des Adapters nutzen. |
| `memory_limit_mb`      |  `4096`  | Prozessweite Speicherobergrenze. |

### `SubsumptionConfig` — Verfeinerungs-Subtypisierung {#subsumptionconfig-refinement-subtyping}

Intern von `SubsumptionChecker` verwendet.

| Feld             | Standard | Wirkung |
|------------------|---------:|---------|
| `cache_size`     | `10 000` | LRU-Obergrenze für den Subsumptionsergebnis-Cache. |
| Zeitlimit für Subsumptionsanfragen | `100` ms | Budget pro Anfrage in `SubsumptionConfig`; dynamisch aktualisiert, wann immer sich `[verify].solver_timeout_ms` oder `RefinementConfig.timeout_ms` ändert. |

### `BisimulationConfig` — koinduktive Bisimulation {#bisimulationconfig-coinductive-bisimulation}

Verwendet von `BisimulationChecker` für endliche Beobachtungsprüfungen. Ein
Entfaltungslimit oder ein unaufgelöster rekursiver Abschluss liefert `Unknown`.
Typschemata begründen keine Greatest-Fixed-Point- oder Produktivitätsbeweise.
Für explizite typisierte Modelle siehe
[Koinduktion auf Modellebene](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Feld                       | Standard           | Wirkung |
|----------------------------|--------------------|---------|
| `max_depth`                |              `100` | Harte Obergrenze für die Entfaltung rekursiver Destruktoren. |
| `timeout_ms`               |           `30 000` | Budget pro Anfrage. |
| `generate_counterexamples` |             `true` | Bei `false` bleibt der Gegenbeispiel-Slot leer, um Formatierungsarbeit zu sparen. |
| `infinite_strategy`        | `BoundedUnfolding` | Eines aus `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid`. |

### `SepLogicConfig` — Separationslogik {#seplogicconfig-separation-logic}

Verwendet von `SepLogicEncoder` zur Verifikation von Heap-Formen.

| Feld                     | Standard | Wirkung |
|--------------------------|---------:|---------|
| `entailment_timeout_ms`  |  `5 000` | Budget pro Entailment. |
| `max_unfolding_depth`    |     `10` | Grenze für die Entfaltung rekursiver Prädikate. |
| `enable_frame_inference` |   `true` | Schaltet `infer_frame`; bei `false` wird ein typisierter Fehler zurückgegeben, sodass Aufrufer, die nur Entailment-Gültigkeit benötigen, die Restberechnung überspringen. |

### `UnsatCoreConfig` — Extraktion minimaler Unsat-Kerne {#unsatcoreconfig-minimal-unsat-core-extraction}

Verwendet von `UnsatCoreExtractor`.

| Feld               | Standard | Wirkung |
|--------------------|---------:|---------|
| `minimize`         |   `true` | Iterieren, um einen minimalen Kern zu finden. |
| `quick_extraction` |  `false` | Minimalität zugunsten von Geschwindigkeit opfern. |
| `max_iterations`   |    `100` | Obergrenze für die Anzahl der Minimierungsiterationen. |
| `timeout_ms`       | `10 000` | Budget pro Extraktion. |
| `proof_based`      |  `false` | Die Beweis-API des Adapters statt Annahmenverfolgung nutzen. |

### `ParallelConfig` — Portfolio + Cube-and-Conquer {#parallelconfig-portfolio-cube-and-conquer}

Verwendet von `ParallelSolver` für Multi-Strategie- / Multi-Thread-Lösung.

| Feld                         | Standard               | Wirkung |
|------------------------------|------------------------|---------|
| `num_workers`                | `cpus()`               | Thread-Anzahl. |
| `strategies`                 | `default_strategies()` | Strategieliste pro Worker. |
| `timeout_ms`                 | `30 000`               | Globales Timeout. |
| `enable_sharing`             | `true`                 | Hauptschalter für jeden Worker-übergreifenden Austausch. |
| `enable_lemma_exchange`      | `true`                 | Schalter pro Feature; nur wirksam, wenn `enable_sharing` ebenfalls `true` ist. |
| `race_mode`                  | `true`                 | Der erste eindeutige Worker beendet die anderen. |
| `lemma_exchange_interval_ms` | `500`                  | Wie oft Worker gelernte Klauseln austauschen. |
| `max_lemmas_per_exchange`    | `10`                   | Obergrenze der Nutzlastgröße pro Austauschrunde. |
| `enable_cube_and_conquer`    | `false`                | Partitionierung des Suchraums. |
| `cubes_per_worker`           | `4`                    | Partitionierungsziel. |

### `OptimizerConfig` — MaxSAT / Pareto-Optimierung {#optimizerconfig-maxsat-pareto-optimisation}

Verwendet von `SmtOptimizer` für die Optimierung weicher Nebenbedingungen.

| Feld            | Standard        | Wirkung |
|-----------------|-----------------|---------|
| `incremental`   | `true`          | Steuert die Bereichsmanipulation mit `push` / `pop`. Bei `false` sind `push` / `pop` No-Ops (gepaart, sodass der Stack ausgeglichen bleibt). |
| `max_solutions` | `Some(100)`     | Obergrenze für die Pareto-Front-Aufzählung — eine Begrenzung, nicht unbegrenzt. |
| `timeout_ms`    | `30 000`        | Budget pro Anfrage. |
| `enable_cores`  | `true`          | Unsat-Kerne für das Debugging weicher Nebenbedingungen extrahieren. |
| `method`        | `Lexicographic` | Eines aus `Lexicographic` / `Pareto` / `Independent` / `Box`. |

### `CacheConfig` — Verifikationsergebnis-Cache {#cacheconfig-verification-result-cache}

Verwendet von `VerificationCache` für build-übergreifende Wiederverwendung von
SMT-Ergebnissen.

| Feld                     | Standard  | Wirkung |
|--------------------------|-----------|---------|
| `max_size`               | `2 000`   | LRU-Eintragsobergrenze. |
| `max_size_bytes`         | `500 MB`  | Speicherobergrenze. |
| `ttl`                    | `30 days` | Ablaufzeit der Ergebnisse. |
| `statistics_driven`      | `true`    | Bei `false` wird alles zwischengespeichert; bei `true` werden Einfügungen über Arbeitsstatistiken pro Anfrage (Entscheidungen / Konflikte / Laufzeit) gesteuert, damit triviale Anfragen den Cache nicht verschmutzen. |
| `min_decisions_to_cache` | `1 000`   | Schwellenwert für die statistikgesteuerte Schranke. |
| `min_conflicts_to_cache` | `100`     | Schwellenwert für die statistikgesteuerte Schranke. |
| `min_solve_time_ms`      | `100`     | Schwellenwert für die statistikgesteuerte Schranke. |

## Verdrahtungsschichten {#wiring-layers}

Dieselbe konzeptionelle Einstellung muss möglicherweise auf mehreren
Schichten verdrahtet werden, da Aufrufer unabhängig opt-out wählen können. Der
Verifizierer folgt beim Durchreichen einer Stellschraube dieser Hierarchie:

```text
Absicht des Aufrufers (CLI-Flag / verum.toml / @verify-Attribut)
    ↓
Optionen auf Session-Ebene (CompilerOptions)
    ↓
Phasenkonfiguration (z. B. VerificationPhaseConfig)
    ↓
Subsystemkonfiguration (z. B. RefinementConfig)
    ↓
Adapter-Trait-Setter (typisiert; niemals rohe Solver-Parameter-Schlüssel)
```

Ist ein Parameter dokumentiert, fehlt jedoch eine Schicht in dieser Kette, so
ist das Feld **wirkungslos** (*inert*) — es erscheint konfigurierbar, doch die
unteren Schichten ignorieren die Änderung. Die CI des Verifizierers sichert
jedes Konfigurationsfeld mit gepaarten No-Fire-/Fire-Zweigen ab, sodass eine
unvollständige Verdrahtung ein harter Testfehler ist und keine stillschweigend
ignorierte Option.

## Siehe auch {#see-also}

- **[Verifikation → SMT-Routing](/de/docs/verification/smt-routing)** —
  benutzerseitige Routing-Richtlinie.
- **[Verifikation → Verfeinerungsreflexion](/de/docs/verification/refinement-reflection)**
  — welche Funktionen reflektiert werden und was aus ihnen wird.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** — die Taktik-DSL.
- **[Referenz → verum.toml](/de/docs/reference/verum-toml)** —
  wie Manifestfelder auf diese Konfigurationen abgebildet werden.
