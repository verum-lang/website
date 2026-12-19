---
sidebar_position: 31
title: Solver-Tuning
description: "Vollständige Referenz zum Tuning des SMT-Solvers — jedes Konfigurationsfeld, jeder Standardwert und jeder Parameterbereich mit Kopiervorlagen für typische Arbeitsabläufe."
locale: "de"
canonicalId: "verification/solver-tuning"
canonicalSha256: "42f7d102f436a138"
slug: "/de/docs/verification/solver-tuning"
---

# Solver-Tuning {#solver-tuning}

Diese Seite ist das **Betriebshandbuch** für den Verifikations-Solver:
jede konfigurierbare Stellschraube, was sie bewirkt und zu welchen
Kombinationen man bei bestimmten Arbeitsablauf-Zielen greift.

Wenn Sie nur ein Zeitlimit pro Funktion setzen möchten, verwenden Sie
`@verify(thorough)` und lesen Sie nicht weiter. Wenn Sie den
Speicherverbrauch in der CI begrenzen, die Quantorenstrategie der
SMT-Schicht konfigurieren oder einen feststeckenden Beweis debuggen
müssen, sollten Sie sich diese Seite als Lesezeichen speichern.

---

## Aufbau dieser Seite {#how-to-read-this-page}

Jeder Unterabschnitt behandelt **eine Konfigurationsstruktur** im
Verifikations-Stack. Zu jeder Struktur finden Sie:

- **Eigentümer** — welches Subsystem die Struktur besitzt.
- **Wo sie gesetzt wird** — Manifest-Abschnitt, CLI-Flag oder `@verify`-Attribut.
- **Standard** — der Wert, den Sie über `Default::default()` erhalten.
- **Wirkung** — was eine Änderung des Werts tatsächlich bewirkt.
- **Verdrahtungsbereich** — welchen Parameterbereich des Solver-Adapters
  (Global, Config oder Solver) das Feld erreicht; siehe
  [Parameterbereichs-Disziplin](#parameter-scope-discipline), warum dies wichtig ist.

Jedes aufgeführte Feld steuert den entsprechenden Solver-Aufruf.

:::info{title="Manifest-Konfiguration"}
`[verify.solver]` und seine Untertabellen werden mit `deny_unknown_fields`
deserialisiert: Ein falsch geschriebener Schlüssel oder Tabellenname lässt das
Parsen fehlschlagen und benennt den Verursacher. Eine partielle Tabelle ist
zulässig — jedes Feld hat einen Standardwert, sodass das Setzen eines
Schlüssels seine Geschwisterfelder und die anderen Tabellen unberührt lässt.

Untertabellennamen folgen der jeweiligen Struktur: `[verify.solver.qe]`,
`[verify.solver.sep_logic]`, `[verify.solver.z3]`,
`[verify.solver.cvc5]`, `[verify.solver.static]` und so weiter.

Zwei Abschnitte auf dieser Seite liegen aus unterschiedlichen Gründen außerhalb
dieser Oberfläche, und beide weisen an Ort und Stelle darauf hin:
`RefinementConfig` kennzeichnet `[verify.solver.refinement]` als **für v0.4 geplant**,
und `SubsumptionConfig` nennt überhaupt keinen Manifest-Ort — sie wird über
`RefinementConfig` erreicht und nicht direkt gesetzt.
:::

---

## Drei Tuning-Ebenen {#three-layers-of-tuning}

Wenn Sie den Solver abstimmen, fließt der Wert durch drei
verschachtelte Ebenen:

```
verum.toml [verify.*]            ← persistente Projektrichtlinie
   ↓
CLI-Flag (--solver, --timeout)   ← Überschreibung pro Aufruf
   ↓
@verify(strategy)-Attribut       ← Überschreibung pro Funktion
```

Die **spezifischste** Ebene gewinnt. Die vollständige Rangfolge
(höchste → niedrigste):

1. CLI-Flag (`verum verify --timeout 60s`)
2. Aktives Manifest-Profil (`[verify.profiles.<name>]` bei
   `--verify-profile <name>`)
3. Modul-spezifische Manifest-Überschreibung (`[verify.modules."<path>"]`)
4. Oberste Ebene `[verify]` / `[verify.solver]`
5. `@verify(strategy)`-Attribut an der Funktion
6. Eingebauter Standardwert

Innerhalb von Ebene 4 (Manifest) sind die nachfolgenden Strukturen das
maßgebliche Schema.

---

## RefinementConfig — Subtyping von Verfeinerungstypen {#refinementconfig-refinement-type-subtyping}

**Eigentümer**: `verum_types::refinement::RefinementChecker`.

**Wo gesetzt**: `[verify]` / `[verify.solver]` (oberste
Timeout-Stellschrauben); die strukturierte Form liegt in
`[verify.solver.refinement]` (für v0.4 geplant).

**Verwendung**: immer dann, wenn der Typechecker ein
Verfeinerungs-Subtyping `T{φ1} <: T{φ2}` beweist — also überall dort,
wo Verfeinerungen auftreten, einschließlich Funktionsargumenten,
Rückgabetypen und `let`-Bindungen.

| Feld | Standard | Wirkung |
|-------|--------:|--------|
| `enable_smt` | `true` | Bei `false` Rückfall auf rein syntaktische Subsumption — schnell, aber konservativ (weist gültige Programme zurück, die SMT erfordern). |
| `timeout_ms` | `100` | SMT-Solver-Budget pro Anfrage. Die Spezifikation schreibt 10–500 ms für Verfeinerungsprüfungen vor; Werte außerhalb dieses Bereichs lösen zur Typprüfungszeit eine Warnung aus. |
| `enable_cache` | `true` | Memoisiert Verifikationsbedingungen anhand ihres SHA-256-Fingerabdrucks. Deaktivieren erhöht die gesamte Verifikationszeit um ~30 %. |
| `max_cache_size` | `10 000` | LRU-Grenze. Jeder Eintrag ist ~512 B groß, 10.000 Einträge ≈ 5 MB. |

**Rezept — schnelles IDE-Feedback**:

```toml
[verify.solver.refinement]
timeout_ms       = 50    # 100 ms ist für Echtzeit-Feedback beim Tippen zu langsam
enable_cache     = true
max_cache_size   = 50_000  # größerer Cache = mehr Wiederverwendung
```

**Rezept — strikte CI**:

```toml
[verify.solver.refinement]
timeout_ms       = 5_000   # großzügig; in der CI zählt Korrektheit, nicht Latenz
```

---

## QEConfig — Quantorenelimination {#qeconfig-quantifier-elimination}

**Eigentümer**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**Verwendet von**: Invariantensynthese, Berechnung schwächster Vorbedingungen,
Verfeinerungsprojektion.

| Feld | Standard | Wirkung |
|-------|--------:|--------|
| `timeout_ms` | `5 000` | Solver-Budget pro QE-Aufruf. |
| `max_iterations` | `10` | Reserviert für iterative QE (geplant). |
| `use_qe_lite` | `true` | Versucht zuerst die `qe-light`-Taktik des Solvers — schnell für lineare Arithmetik. |
| `use_qe_sat` | `true` | SAT-Vorverarbeitung boolesch-lastiger Formeln vor der QE. |
| `use_model_projection` | `true` | Modellbasierte Projektion für nichtlineare Fälle. |
| `use_skolemization` | `true` | Rückfall auf Skolem-Funktionen, wenn QE-lite + Projektion fehlschlagen. |
| `simplify_level` | `2` | Siehe Kettentabelle unten. |

`simplify_level` bildet auf eskalierende Solver-Taktikketten ab:

| Stufe | Kette |
|-------|-------|
| `0` | `skip` (Identität — keine Umschreibung) |
| `1` | `simplify` |
| `2` (Standard) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Höhere Stufen erzeugen kleinere / besser lesbare Invarianten, beanspruchen
aber mehr Zeit. `0` ist nützlich, wenn Sie das QE-Ergebnis direkt an einen
nachgelagerten Rewriter mit eigenem Vereinfacher übergeben möchten.

---

## InterpolationConfig — Craig-Interpolation {#interpolationconfig-craig-interpolation}

**Eigentümer**: `verum_smt::interpolation::InterpolationEngine`.

**Verwendet von**: kompositionale Verifikation (Aufspalten eines schwierigen Ziels
in A ⇒ I, I ∧ B ⇒ ⊥), Synthese induktiver Invarianten (Verwendung des
Interpolanten als Invarianten-Kandidat).

| Feld | Standard | Wirkung |
|-------|---------|--------|
| `algorithm` | `MBI` | Auswahl: `McMillan` (beweisbasiert, am stärksten), `Pudlak` (dual, am schwächsten), `Dual` (kombiniert), `Symmetric` (vermeidet McMillan/Pudlak-Bias), `MBI` (modellbasiert, Solver-nativ), `PingPong` / `Pogo` (spezialisiert). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Führt vor der Rückgabe `simplify` auf dem Ergebnis aus. |
| `timeout_ms` | `Some(5 000)` | Solver-Budget pro Interpolation; `None` = unbegrenzt (nur für Offline-Läufe). |
| `proof_based` | `false` | Reserviert für beweisbasierten Rückfall. |
| `model_based` | `true` | Reserviert für MBI-Rückfallhinweis. |
| `quantifier_elimination` | `true` | Bei `false` überspringt `project_onto_shared` von MBI die QE und gibt die ursprüngliche Formel zurück. Die McMillan-Korrektheit (`A ⇒ I`) bleibt erhalten; die Hälfte `I ∧ B ⇒ ⊥` degradiert. |
| `max_projection_vars` | `100` | Lehnt MBI-Projektion ab, wenn die Eliminationsmenge größer ist — in manchen Theorien exponentiell. |

**Rezept — große Heaps**:

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~30 % Reduktion im Encoder
max_projection_vars  = 50        # früher abbrechen bei Explosion
```

---

## StaticVerificationConfig — Bereichs- / Sicherheitsprüfungen {#staticverificationconfig-bounds-safety}

**Eigentümer**: `verum_smt::static_verification::StaticVerifier`.

**Verwendet von**: Eliminierung von Laufzeitprüfungen zur Compilezeit
(`verum build` mit `enable_bounds_elimination = true`).

| Feld | Standard | Wirkung |
|-------|--------:|--------|
| `timeout_ms` | `30 000` | Globale Echtzeitgrenze für den gesamten Verifikationsdurchlauf. |
| `constraint_timeout_ms` | `100` | Solver-Budget pro Bedingung — löst geordnete Degradierung aus (die Bedingung verbleibt im Laufzeit-CFG, statt eliminiert zu werden). |
| `enable_proofs` | `true` | Fordert Beweiserzeugung durch den Solver an. |
| `enable_unsat_cores` | `true` | Extrahiert minimale Unsat-Cores für Diagnosen. |
| `minimize_cores` | `true` | Iteriert, um einen *minimalen* Core zu finden (aufwendiger). |
| `enable_caching` | `true` | Beweis-Cache-Abfragen über Läufe hinweg. |
| `max_cache_size` | `10 000` | LRU-Grenze für den Beweis-Cache. |
| `enable_parallel` | `false` | Reserviert — aktuelle Solver-Adapter-Kontexte sind nicht Send/Sync. |
| `num_workers` | `cpus().max(4)` | Reserviert. Nach unten auf 4 begrenzt, sodass eine 2-Kern-Maschine dennoch 4 verzeichnet. |
| `auto_tactics` | `true` | Verwendet beim Konstruieren von Solvern die automatische Taktikauswahl des Solvers. |
| `memory_limit_mb` | `Some(4096)` | Prozessweite Speicherobergrenze — siehe [Parameterbereichs-Disziplin](#parameter-scope-discipline), warum dies global und nicht pro Solver gilt. |

---

## Z3Config — Z3-Kontext-Tuning {#z3config-z3-context-tuning}

**Eigentümer**: `verum_smt::z3_backend::Z3ContextManager`
(die Struktur ist `verum_smt::z3_backend::Z3Config`).

**Wo gesetzt**: `[verify.solver.z3]`.

:::note{title="Zwei Strukturen teilen sich diesen Namen"}
`Z3Config` ist zweimal deklariert: die Manifest-Schema-Kopie in
`verum_smt::config` (8 Felder) und die implementierungsseitige Kopie in
`verum_smt::z3_backend` (10 — sie fügt `enable_interpolation` und
`global_timeout_ms` hinzu). `SmtConfig::to_switcher_config` übersetzt die
erste in die zweite. Die Tabelle unten zeigt die implementierungsseitige
Struktur, weil diese vom Solver tatsächlich gelesen wird.
:::

| Feld | Standard | Wirkung | Verdrahtungsbereich |
|-------|---------|--------|--------------|
| `enable_proofs` | `true` | Erzeugung von Beweisprotokollen. | Config |
| `minimize_cores` | `true` | Übergabe an die `unsat_core`-Extraktion. | Solver Params |
| `enable_interpolation` | `false` | Aktiviert die MBI-Taktik des Solvers bei der Interpolation. | Taktik-Dispatch |
| `global_timeout_ms` | `Some(30 000)` | Zeitlimit auf Kontextebene. | Config (`set_timeout_msec`) |
| `memory_limit_mb` | `Some(8192)` | Prozessweite Speicherobergrenze. | **Global** (`memory_max_size`) |
| `enable_mbqi` | `true` | Modellbasierte Quantoreninstanziierung. | Solver Params (pro Anfrage) |
| `enable_patterns` | `true` | Musterbasierte Quantoreninstanziierung. | Solver Params (pro Anfrage) |
| `random_seed` | `None` | Seed für Reproduzierbarkeit. | **Global** (`smt.random_seed`) |
| `num_workers` | `cpus().max(4)` | (An `ParallelConfig` weitergeleitet.) | — |
| `auto_tactics` | `true` | Automatische Taktikauswahl. | Config (`auto_config`) |

**Rezept — reproduzierbare CI**:

```toml
[verify.solver.smt-backend]
random_seed   = 42
auto_tactics  = false   # heuristischen Nichtdeterminismus entfernen
```

---

## Fixedpoint-Engine — Horn-Klauseln und rekursive Relationen {#fixedpoint-engine-horn-clauses-and-recursive-relations}

Die Rust-Integrations-API `verum_smt::fixedpoint::FixedPointEngine` nutzt
Z3s Fixedpoint-Engine für Horn-Klauseln. Das Registrieren einer Relation überträgt
ihre Deklaration an die Engine und gibt ein geteiltes Handle zurück. Die Deklaration
behält ihre exakten Argumenttypen bei, einschließlich Bitvektor-Breiten und benannter Sorten.
Fakten bewahren Literalwerte; Horn-Klauseln binden ihre deklarierten Variablen
allquantifiziert und behalten ihre Constraints bei. `RecursivePredicate.vars`,
`DatalogRule.vars` und `CHC.vars` deklarieren diese Binder explizit;
undeklarierte symbolische Konstanten werden zurückgewiesen. Jede rekursive Prämisse und jede
Wächterbedingung nimmt an der Implikation teil. Rekursive Definitionen werden vollständig
validiert, bevor ihre Regeln installiert werden. Das Registrieren einer Relation allein fügt keine Fakten hinzu.
Ein nicht initialisierter rekursiver Zyklus leitet daher im kleinsten Fixpunkt nichts ab.

Bei einer Ableitbarkeitsanfrage bedeutet `Sat`, dass das angefragte Atom aus den
registrierten Regeln folgt, und `Unsat` bedeutet, dass dies nicht der Fall ist. `Unknown` ist nicht schlüssig;
es darf keine Beweispflicht entlasten. Engine- und Ressourcenlimits setzen Sie
über Z3-Parameter, die an `set_params` übergeben werden. Eine Solver-Antwort ist kein
vom Kernel geprüftes Beweiszertifikat.

`validate_solution` prüft eine vollständige vorgeschlagene Interpretation gegen jede
ursprüngliche Regel, Hintergrundbehauptung und mitgelieferte globale Eigenschaft. Jede Relation
hat explizite, disjunkte symbolische Parameter in ihrer registrierten Argumentreihenfolge.
Ihr Rumpf muss eine quantorenfreie Theorieformel über diesen Parametern sein;
Referenzen auf rekursive Prädikate, ungebundene Symbole und versteckte Funktionsdefinitionen
werden abgelehnt. Fehlende oder unbekannte Interpretationen und nicht passende Argumenttypen
führen zu Fehlern. Eine falsche Hintergrundbehauptung wird als Verpflichtung geprüft, statt
anzunehmen, sie mache jeden Beweis vakuumwahr.

Die Validierung verwendet einen frischen Solver und akzeptiert nur dann, wenn jede negierte
Verpflichtung unerfüllbar ist. `validate_solution_with_config` akzeptiert eine `ContextConfig` für
diese Prüfung; ein Ergebnis `Unknown` behält seinen Grund als Fehler bei. Die Akzeptanz
beweist eine induktive Überapproximation, nicht den kleinsten Fixpunkt oder die Korrektheit
des Quellprogramms. Rohe Anfrageantworten werden separat offengelegt und nicht in leere
Lösungen umgewandelt. Ein Prädikatrumpf wie `x >= 0` ist eine Eigenschaft der Zustände dieser
Relation, keine unbedingte globale Invariante.

`RecursiveProgramVerifier.verify_recursive_program` prüft ein explizites
`RecursiveProgram`: Relationsdeklarationen, Horn-Regeln und allquantifizierte
`VerificationCondition`-Werte. Jede Bedingung bindet ihre Eingaben, Ausgaben und
Zwischenvariablen, spezifiziert erreichbare Relationshypothesen sowie Pfadbedingungen
und formuliert die geforderte Zusicherung. Alle Relationen werden vor den Regeln registriert,
was wechselseitige Rekursion erlaubt. Fehlende Definitionen oder Sicherheitsbedingungen,
unbekannte Relationen, ungebundene Variablen und nicht passende Typen sind Fehler; eine
absichtlich leere Relation benötigt eine explizite Regel mit Falsch-Wächter.

Der Verifier senkt die Negation jeder Zusicherung auf eine frische Verletzungsrelation ab.
Er gibt `Verified` nur zurück, wenn jede Verletzung unerreichbar ist, oder `Refuted` mit dem
Index der fehlgeschlagenen Bedingung und der etwaigen Rohantwort des Backends. Ein Ergebnis
`Unknown` ist ein Fehler, einschließlich Ressourcenerschöpfung. Jeder Aufruf verwendet eine
frische Engine, sodass frühere Modelle und fehlgeschlagene Registrierungen spätere Prüfungen
nicht beeinflussen können. `verify_recursive_program_with_params` akzeptiert
Fixedpoint-Engine- und Ressourcenparameter; der Standardaufruf verwendet SPACER und das
Standard-Solver-Zeitlimit.

Dies ist partielle Korrektheit des übergebenen Modells. Der Aufrufer muss nachweisen,
dass seine Regeln das tatsächliche Programm abdecken und dass seine Bedingungen den
beabsichtigten Vertrag ausdrücken. Termination ist eine separate Prüfung über das explizite
Selbstaufruf-Modell und die Ranking-Funktion; keines der beiden Ergebnisse etabliert
Quellcode-Korrespondenz oder liefert ein kernelgeprüftes Zertifikat.

Dies ist eine Rust-Solver-Integrations-API, keine Verum-Quelltextannotation.

---

## Cvc5Config — cvc5-Adapter-Tuning {#cvc5config-cvc5-adapter-tuning}

**Eigentümer**: `verum_smt::cvc5_backend::Cvc5Backend`
(die Struktur ist `verum_smt::cvc5_backend::Cvc5Config`).

**Wo gesetzt**: `[verify.solver.cvc5]`.

Der Standard-Build stellt kein natives CVC5-Backend bereit:
`Cvc5Backend::new` meldet `NotAvailable`. Die native CVC5-Integration ist
unvollständig; das Konfigurieren dieser Felder begründet weder ein betriebsfähiges
Backend noch eine unabhängige Solver-Validierung. Verwenden Sie das Z3-Backend für
unterstützte Solver-Ausführung.

| Feld | Standard | Adapter-Option | Wirkung |
|-------|---------|-------------|--------|
| `logic` | `ALL` | `:logic` | SMT-LIB-Logikname aus einer GESCHLOSSENEN Menge — `ALL`, `QF_LIA`, `QF_LRA`, `QF_BV`, `QF_NIA`, `QF_NRA`, `QF_AX`, `QF_UFLIA`, `QF_AUFLIA`. Ein nicht erkannter Name wird bei der Konfigurationsübersetzung zurückgewiesen und nicht stillschweigend ignoriert. |
| `timeout_ms` | `Some(30 000)` | `tlimit-per` | Zeitlimit pro Anfrage. |
| `incremental` | `true` | `incremental` | Unterstützung für Push/Pop. |
| `produce_models` | `true` | `produce-models` | SAT-Ergebnis + Modell. |
| `produce_proofs` | `true` | `produce-proofs` | UNSAT-Ergebnis + Beweisprotokoll. |
| `produce_unsat_cores` | `true` | `produce-unsat-cores` | UNSAT + Core. |
| `preprocessing` | `true` | `preprocess-only=false` | Bei `false` stoppt der Adapter nach der Vorverarbeitung — nützlich für Instrumentierung, niemals für Produktion. |
| `quantifier_mode` | `Auto` | `quant-mode` | `None` / `EMatching` / `CEGQI` / `MBQI` / `Auto`. |
| `random_seed` | `None` | `seed` | Reproduzierbarkeit. |
| `verbosity` | `0` | `verbosity` | 0–5; sättigt bei 5. |

**Tuning des Quantorenmodus**: Die `Auto`-Heuristik des Adapters wählt pro
Ziel. Legen Sie einen Modus fest, wenn Sie gesicherte Erkenntnisse über die Zielform haben:

| Modus | Am besten geeignet für |
|------|----------|
| `EMatching` | Grundinstanz-Beweise (die meisten Verfeinerungsverpflichtungen). |
| `CEGQI` | Gegenbeispiel-geführte Synthese. |
| `MBQI` | Modellbasiert; gut, wenn Muster dünn gesät sind. |
| `None` | Nur quantorenfreie Fragmente — am schnellsten. |

---

## SubsumptionConfig — Interna des Verfeinerungs-Subtypings {#subsumptionconfig-refinement-subtyping-internals}

**Eigentümer**: `verum_smt::subsumption::SubsumptionChecker`.

| Feld | Standard | Wirkung |
|-------|--------:|--------|
| `cache_size` | `10 000` | LRU-Grenze für den Ergebnis-Cache. |
| `smt_timeout_ms` | `100` | Solver-Budget pro Anfrage. Wird von `RefinementSmtBackend::set_timeout_ms` **dynamisch aktualisiert**, sodass jede Änderung von `RefinementConfig.timeout_ms` sofort wirksam wird. |

Dies ist eine interne Struktur; normalerweise konfigurieren Sie sie nicht
direkt — `RefinementConfig.timeout_ms` wird hierher propagiert.

---

## Ranking-Funktionen über bewachten Transitionen {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` akzeptiert explizite symbolische Parameter,
ein Domänenprädikat, bewachte Nachfolgerargumente und eine `ContextConfig`. Sie beweist,
dass die Domäne sowohl einen nichtnegativen Ganzzahlrang als auch die zusätzliche
Bedingung des Kandidaten impliziert. Für jede Transition müssen Domäne und Pfadwächter
implizieren, dass die simultanen Nachfolgerargumente in der Domäne bleiben und den Rang
strikt verringern. Die zusätzliche Bedingung wird bewiesen und niemals angenommen, um
Gegenbeispiele zu verbergen.

Nur `Unsat` jeder negierten Verpflichtung zählt als Erfolg. `false` widerlegt den
Rang-Kandidaten; es beweist keine Nicht-Termination. Solver-`Unknown` und fehlerhafte
Modelle geben Fehler zurück. Parameter müssen disjunkte symbolische Konstanten sein, und jeder
Nachfolger muss die entsprechende exakte Sorte haben. Ressourceneinstellungen gelten für
jede Verpflichtung.

`RecursiveProgramVerifier::verify_termination` verwendet denselben Prüfer mit den
expliziten Parametern und bewachten Selbstaufrufen der Funktion. Dies sind Rust-Modell-APIs;
sie zertifizieren weder beliebige Quellrümpfe, ausgelassene rekursive Kanten, wechselseitige
Rekursion, Integer-Überlaufsemantik noch Kernel-Replay. Quell-Adapter müssen jede relevante
Transition bereitstellen und dazwischenliegende Ausführung berücksichtigen.


### Prüfung strukturierter Schleifenrümpfe {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` prüft ein explizites Eingangs-Prädikat,
eine Invariante, einen Rumpf, eine Austrittsbedingung und eine Nachbedingung. Die Initialisierung muss
aus dem Eingangs-Prädikat und den deklarierten Skalartypen folgen. Die Erhaltung prüft die
Invariante im tatsächlichen Nachfolgezustand, und die Austrittshinlänglichkeit prüft die
Nachbedingung. `verify_termination_in_domain` verwendet dieselbe Rumpf-Absenkung und
den gemeinsamen Ranking-Verifier, um Nichtnegativität, Domänenabgeschlossenheit und strikte
Abnahme zu beweisen. Der Aufrufer muss außerdem den Eintritt in die übergebene Domäne nachweisen.

Der unterstützte Rumpf besteht aus `Int`- und `Bool`-Ausdrücken, sequentiellen
Zuweisungen, einfachen lexikalisch gebundenen Lokalvariablen, Blöcken und bedingten Verzweigungen.
Jede Zuweisung liest den vorhergehenden Zustand. Verzweigungen werden über typisierte
bedingte Ausdrücke zusammengeführt, wodurch beide Pfade ohne Aufzählung von Pfadkombinationen
erhalten bleiben; Block-Endausdrücke und abgeschattete Bindungen behalten ihre lexikalische Bedeutung.
Ausgeführte Addition, Subtraktion, Multiplikation und Negation müssen in jedem Zwischenschritt
innerhalb vorzeichenbehafteter 64-Bit-Grenzen bleiben. Verzweigungs- und boolesche
Kurzschlussbedingungen schützen diese Sicherheitsverpflichtungen. Spezifikationsterme
verwenden mathematische Ganzzahlarithmetik über begrenzten Quellzuständen.

Unbekannte Namen, inkompatible Typen und nicht unterstützte Nebeneffekte geben Fehler zurück.
Aufrufe, Referenz- oder Aggregat-Mutationen, verschachtelte Schleifen, vorzeitige Kontrollflusswechsel,
Pattern-Guards, Division, Modulo und bitweise Operationen erfordern zusätzliche Semantik und werden
zurückgewiesen. Die Legacy-API `verify_loop_invariant` liefert über Typen hinaus keine
Eingangsannahme; `verify_termination` liefert weder eine Domäneneinschränkung noch eine
Austrittsbedingung. Keine von beiden inferiert fehlende Annahmen aus dem Invarianten- oder
Rang-Kandidaten. Diese Rust-APIs verifizieren das unterstützte AST-Fragment; sie zertifizieren
keine beliebige Compiler-Ausgabe und erzeugen keine Kernel-Zertifikate.


### Skalare Frame-Bedingungen {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` verwendet dieselbe geprüfte Quell-Transition,
um zu beweisen, dass jede Zustandsvariable außerhalb der `modifies`-Liste bei der Rückkehr
ihren ursprünglichen Wert hat. Sie prüft den vollständigen Rumpf einschließlich verschachtelter
Blöcke, Verzweigungen, lokaler Bindungen und zwischenzeitlicher Arithmetiksicherheit. Die
Komfort-API `verify_frame_condition` nimmt am Eintritt nur die deklarierten Typen an.
Unbekannte Namen in der `modifies`-Liste sind Fehler, und das Erlauben von Änderungen aller
Variablen umgeht die Rumpfvalidierung nicht. Nur eine bewiesene Verpflichtung ist erfolgreich;
Gegenbeispiele und nicht schlüssige Solver-Ergebnisse sind Fehler.

Dies ist ein Post-State-Frame für das unterstützte Skalarfragment. Ein temporärer
Schreibvorgang mit anschließender Wiederherstellung kann ihn erfüllen. Es ist keine
Write-Footprint-, Heap-Aliasing- oder Nebenläufigkeitsinterferenz-Garantie; Aufrufe und
Speichereffekte benötigen eine eigene geprüfte Semantik, bevor diese APIs sie akzeptieren können.

---

## BisimulationConfig — koinduktive Äquivalenz {#bisimulationconfig-coinductive-equivalence}

**Eigentümer**: `verum_smt::coinductive::BisimulationChecker`.

**Geltungsbereich**: der Beobachtungsprüfer auf Rust-Ausdrucksebene. Ein Quelltypschema
allein kann weder einen größten Fixpunkt noch Produktivität begründen.

| Feld | Standard | Wirkung |
|-------|--------:|--------|
| `max_depth` | `100` | Harte Obergrenze für die Entfaltung rekursiver Destruktoren. Erschöpfung liefert `Unknown`. |
| `timeout_ms` | `30 000` | Solver-Budget pro Anfrage. |
| `generate_counterexamples` | `true` | Bei `false` bleibt der Gegenbeispiel-Slot `None`, um Formatierungsaufwand zu sparen — nützlich, wenn Sie nur die boolesche Antwort benötigen. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` prüft endliche Beobachtungen; Erschöpfung ist nicht schlüssig. `CoinductiveHypothesis` kann unaufgelöste rekursive Beobachtungen nicht entlasten. `GreatestFixpoint` erfordert ein aufgelöstes Modell und liefert in der rein ausdrucksbasierten API `Unknown`. `Hybrid` behält diese Einschränkungen bei. |

### Koinduktion über ein typisiertes Modell {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` prüft eine Kandidatenrelation `R`
über gepaarte symbolische Zustände. Die linke und rechte Zustandsrepräsentation dürfen
unterschiedliche Sorten haben; jeder Anfangszustand und Nachfolger muss die Sorte seiner Seite behalten.
Jedes Beobachtungspaar muss passende Sorten aufweisen.

Das Modell stellt Anfangszustände, Beobachtungspaare und Nachfolgerpaare bereit.
`verify(ContextConfig)` entlastet folgende Verpflichtungen:

1. Das Anfangspaar gehört zu `R`.
2. Jedes Paar in `R` hat gleiche Beobachtungen, für **jedes** Beobachtungspaar.
3. Jedes Nachfolgerpaar jedes Paars in `R` gehört zu `R`.

Zusammen besagen die letzten beiden Verpflichtungen `R ⊆ F(R)`, wobei `F`
Beobachtungsgleichheit mit der Zugehörigkeit aller Nachfolgerpaare zu seinem
Relationsargument konjunktiv verknüpft. Dieses Argument kommt nur positiv vor,
sodass `F` monoton ist. Koinduktion liefert dann die Zugehörigkeit des Anfangspaars
zum größten Fixpunkt von `F`. Ausdrücke dürfen von beiden symbolischen Zuständen
abhängen: Dies ist ein Modell ihres gemeinsamen Verhaltens, keine Annahme
unabhängiger Implementierungen.

Jede Verpflichtung wird geprüft, indem gefragt wird, ob ihre Negation erfüllbar ist.
Nur `Unsat` entlastet sie. `CandidateRefuted` identifiziert die fehlgeschlagene Verpflichtung
und enthält bei Verfügbarkeit ein Solver-Gegenbeispiel; ein fehlgeschlagener Kandidat beweist nicht,
dass die Anfangszustände inäquivalent sind. `Unknown` bleibt nicht schlüssig, und die
konfigurierte Ressourcenrichtlinie gilt für jede Solver-Anfrage.

Dies beweist ein Theorem über das übergebene Modell. Das Verknüpfen von Beobachtungen
und Nachfolgern mit der tatsächlichen Quellcode-Ausführung, der Beweis von Produktivität
und das Replay der Evidenz im Verum-Beweiskernel sind separate Verpflichtungen. Der rein
ausdrucksbasierte Prüfer konstruiert diese Korrespondenz nicht automatisch.

---

## SepLogicConfig — Separationslogik {#seplogicconfig-separation-logic}

**Eigentümer**: `verum_smt::separation_logic::SepLogicEncoder`.

**Verwendet von**: Heap-Shape-Verifikation (verkettete Listen, Bäume,
Graphprädikate).

| Feld | Standard | Wirkung |
|-------|--------:|--------|
| `entailment_timeout_ms` | `5 000` | Solver-Budget pro Entailment-Anfrage. |
| `max_unfolding_depth` | `10` | Grenze für die Entfaltung rekursiver Prädikate (`ListSeg`, `TreePred`). |
| `enable_frame_inference` | `true` | Steuert `infer_frame`; bei `false` wird ein typisierter Fehler zurückgegeben, sodass Aufrufer, die nur Entailment-Gültigkeit benötigen, die Residualberechnung überspringen (~30 % Reduktion im Encoder bei großen Heaps). |
| `enable_symbolic_execution` | `true` | Reserviert — Funktion im Encoder noch nicht standardmäßig aktiviert. |
| `enable_caching` | `true` | Reserviert — Encoding-Cache-Infrastruktur existiert, wird aber noch nicht gelesen. |

---

## UnsatCoreConfig — Extraktion minimaler Kerne {#unsatcoreconfig-minimal-core-extraction}

**Eigentümer**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**Verwendet von**: Fehlerberichterstattung bei Verfeinerungstypen (welche Klauseln
widersprechen sich?), Beweissuch-Debugging.

| Feld | Standard | Wirkung |
|-------|--------:|--------|
| `minimize` | `true` | Iteriert, um einen *minimalen* Core zu finden. |
| `quick_extraction` | `false` | Tauscht Minimalität gegen Geschwindigkeit — gibt den ersten Unsat-Core zurück, den der Solver findet. |
| `max_iterations` | `100` | Grenze für die Anzahl der Minimierungsiterationen. |
| `timeout_ms` | `Some(10 000)` | Solver-Budget pro Extraktion — in dasselbe `Params`-Objekt gefaltet, das `unsat_core: true` setzt. |
| `proof_based` | `false` | Verwendet die Beweis-API des Solvers statt Annahme-Tracking — langsamer, aber präziser. |

---

## ParallelConfig — Portfolio + Cube-and-Conquer {#parallelconfig-portfolio-cube-and-conquer}

**Eigentümer**: `verum_smt::parallel::ParallelSolver`.

**Verwendet von**: den Modi `@verify(thorough)` und `@verify(certified)` —
mehrere Solver-Worker konkurrieren darum, dasselbe Ziel zu entlasten.

| Feld | Standard | Wirkung |
|-------|--------:|--------|
| `num_workers` | `cpus()` | Anzahl der Worker-Threads. |
| `strategies` | `default_strategies()` | Liste der Strategien pro Worker (Logik, Taktiken, Seed). |
| `timeout_ms` | `Some(30 000)` | Globales Zeitlimit. |
| `enable_sharing` | `true` | **Übergeordnetes Gate** — muss `true` sein für *jeden* worker-übergreifenden Austausch. |
| `enable_lemma_exchange` | `true` | Feature-spezifisches Gate; nur wirksam, wenn auch `enable_sharing` auf `true` steht. |
| `race_mode` | `true` | Der erste Worker, der fertig wird, beendet die anderen. |
| `lemma_exchange_interval_ms` | `500` | Wie oft Worker gelernte Klauseln austauschen. |
| `max_lemmas_per_exchange` | `10` | Obergrenze der Nutzlastgröße pro Runde. |
| `enable_cube_and_conquer` | `false` | Partitionierung des Suchraums. |
| `cubes_per_worker` | `4` | Partitionierungsziel. |

**Rezept — deterministische Verifikation**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # kein Querverkehr
race_mode       = false   # alle Worker laufen zu Ende; stabiles Ergebnis
num_workers     = 1       # ein Thread für vollständige Reproduzierbarkeit
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**Eigentümer**: `verum_smt::optimizer::Z3Optimizer`.

**Verwendet von**: Optimization Modulo Theories (Best-Effort-Verfeinerung,
gewichtetes Lösen weicher Constraints).

| Feld | Standard | Wirkung |
|-------|---------|--------|
| `incremental` | `true` | Steuert die `push` / `pop`-Bereichsmanipulation. Bei `false` sind Push/Pop No-Ops (paarweise, damit der Stack ausgeglichen bleibt). |
| `max_solutions` | `Some(100)` | Obergrenze für die Aufzählung der Pareto-Front. Nicht unbegrenzt — eine Front mit mehr als 100 Lösungen wird abgeschnitten. |
| `timeout_ms` | `Some(30 000)` | Solver-Budget pro Anfrage. |
| `enable_cores` | `true` | Extrahiert Unsat-Cores für das Debugging weicher Constraints. |
| `method` | `Lexicographic` | `Lexicographic` (priorisiert) / `Pareto` (Front) / `Independent` / `Box` (Begrenzungsbox). |

---

## CacheConfig — Cache für Verifikationsergebnisse {#cacheconfig-verification-result-cache}

**Eigentümer**: `verum_smt::verification_cache::VerificationCache`.

**Verwendet von**: build-übergreifende Wiederverwendung von SMT-Ergebnissen (`target/smt-cache/`).

| Feld | Standard | Wirkung |
|-------|--------:|--------|
| `max_size` | `2 000` | Obergrenze an Einträgen. |
| `max_size_bytes` | `500 MB` | Speicherbegrenzung. |
| `ttl` | `30 days` | Ablaufzeit der Ergebnisse. |
| `statistics_driven` | `true` | Bei `false` wird alles gecacht. Bei `true` werden Einfügungen über Solver-Statistiken gesteuert. |
| `min_decisions_to_cache` | `1 000` | ≥ so viele SMT-Entscheidungen → cachen. |
| `min_conflicts_to_cache` | `100` | ≥ so viele Konflikte → cachen. |
| `min_solve_time_ms` | `100` | ≥ so viel verstrichene Zeit → cachen. |
| `distributed_cache` | `None` | Optionaler verteilter Cache über S3-/Redis-URL. |

Statistikgesteuertes Caching greift nur für Aufrufer, die über
`VerificationCache::insert_with_stats` laufen. Der Standardpfad
`get_or_verify` verwendet unbedingtes `insert`, sodass die obigen
Statistik-Schwellenwerte nur gelten, wenn Aufrufer explizit
Statistiken bereitstellen.

---

## Parameterbereichs-Disziplin {#parameter-scope-discipline}

Die SMT-Schicht besitzt drei verschiedene Parameterbereiche, die **nicht
austauschbar** sind — selbst bei demselben Parameterschlüssel:

| Bereich | API | Persistenz |
|-------|-----|-------------|
| Global | `smt-backend::set_global_param(k, v)` | Prozessweit; der letzte Aufruf gewinnt. |
| Config | `Config::set_param_value(k, v)` | Wird bei der Kontexterstellung angewendet. |
| Solver | `Params::set_u32 / set_bool` + `Solver::set_params(&p)` | Pro Solver. |

Die empirisch verifizierte Regel pro Schlüssel:

| Schlüssel | Global | Config | Solver |
|-----|:------:|:------:|:------:|
| `memory_max_size` | ✅ | ❌ stilles Ignorieren + Help-Dump | ❌ leitet Anfragen falsch weiter |
| `smt.random_seed` | ✅ | partiell | ✅ |
| `auto_config` | ✅ | ✅ | ❌ |
| `proof` | ✅ | ✅ (`set_proof_generation`) | ❌ |
| `timeout` | partiell | ✅ (`set_timeout_msec`) | ✅ (`set_u32`) |
| `unsat_core` | ❌ | ✅ | ✅ — muss in denselben `Params`-Wert wie das Timeout gefaltet werden |
| `quant-mode` (Adapter) | k. A. | k. A. | ✅ via `smt_solver_set_option` |

:::warning{title="Verlassen Sie sich nicht auf Ihre Intuition"}
Ein Parameter, der so aussieht, als ließe er sich auf jeder Ebene setzen,
ist es häufig nicht. Das stille Ignorieren durch den Adapter führt dazu,
dass eine falsche Wahl einen Fehlerzustand „Konfiguration scheint zu
funktionieren“ erzeugt, der erst unter Last sichtbar wird (`memory_max_size`
ist das kanonische Beispiel: Auf `Config` gesetzt läuft der Build durch,
aber der Adapter ignoriert das Limit; auf `Solver` gesetzt leitet der
Adapter einfache Anfragen falsch weiter).

Wenn Sie dem Verifier einen neuen Parameter hinzufügen, **verifizieren Sie
ihn empirisch** in jedem Bereich, bevor Sie committen. Die Audit-Suite des
Verifiers enthält Regressionstests für jeden auf diese Weise verdrahteten
Parameter.
:::

### Solver-Parameter-Aufrufe wirken destruktiv {#solver-parameter-calls-are-destructive}

Eine subtile Falle an der Adaptergrenze: Das Anwenden eines Parametersatzes
auf eine laufende Solver-Instanz *ersetzt* deren aktuellen Parameterzustand.
Der Verifier faltet jede Solver-spezifische Stellschraube in ein einziges
gebündeltes Anwenden pro Anfrage, sodass zwei aufeinanderfolgende Aufrufe
nicht versehentlich gegenseitig ihre Einstellungen löschen können. Die Audit-Suite
enthält einen Regressionstest, der dieses Faltverhalten festschreibt.

---

## Typische Arbeitsabläufe {#common-workflows}

### Latenzkritisch (IDE / während der Eingabe) {#latency-sensitive-ide-on-type}

```toml
[verify.solver.refinement]
timeout_ms       = 50

[verify.solver.qe]
timeout_ms       = 500
simplify_level   = 1   # günstiger

[verify.solver.cache]
max_size         = 100_000   # größeres Wiederverwendungsfenster
ttl              = "7d"
```

### CI / Produktions-Builds {#ci-production-builds}

```toml
[verify.solver.refinement]
timeout_ms       = 5_000

[verify.solver.smt-backend]
random_seed      = 42        # reproduzierbare Fehlschläge
auto_tactics     = false
memory_limit_mb  = 16_384

[verify.solver.parallel]
enable_sharing   = false      # Determinismus
race_mode        = false
num_workers      = 1
```

### Tiefgehendes Beweis-Debugging {#deep-proof-debugging}

```toml
[verify.solver.smt-backend]
verbosity        = 3          # Solver-Trace-Ausgabe

[verify.solver.unsat_core]
minimize         = true
proof_based      = true        # langsam, aber präzise
timeout_ms       = 60_000

[verify.solver.optimizer]
incremental      = false       # keine Bereichs-Wiederverwendung — sauberer Zustand pro Anfrage
```

### Ultrakonservativ (Forschung / Paper-Artefakte) {#ultra-conservative-research-paper-artefacts}

```toml
[verify]
default_strategy = "certified"
fail_on_divergence = true

[verify.solver.refinement]
timeout_ms       = 30_000

[verify.solver.smt-backend]
enable_proofs    = true
random_seed      = 42

[verify.solver.parallel]
enable_sharing   = false
race_mode        = false

[verify.solver.unsat_core]
proof_based      = true
```

---

## Telemetrie & Inspektion {#telemetry-inspection}

Nach einem Build mit `--smt-stats` können Sie prüfen, was jede Einstellung
tatsächlich bewirkt hat:

```bash
verum smt-stats              # menschenlesbar
verum smt-stats --json       # maschinenlesbar
verum smt-stats --reset
```

Die Ausgabe umfasst Routing-Zähler pro Theorie, p50/p95-Latenz,
Cache-Trefferquote und eine Aufschlüsselung nach Strategien. Nutzen Sie sie,
um zu bestätigen, dass eine Tuning-Änderung die erwartete Wirkung hatte,
bevor Sie das Manifest committen.

---

## Siehe auch {#see-also}

- **[Architektur → SMT-Integration](/de/docs/architecture/smt-integration)** —
  wie die Konfigurationen von der Session zum Solver fließen.
- **[Referenz → verum.toml](/de/docs/reference/verum-toml)** —
  vollständiges `[verify]`-Schema.
- **[Verifikation → SMT-Routing](./smt-routing.md)** —
  Auswahllogik für Backends pro Theorie.
- **[Verifikation → Performance](./performance.md)** —
  Abwägungen zwischen Kosten und Vollständigkeit über Strategien hinweg.
- **[Verifikation → CLI-Workflow](./cli-workflow.md)** —
  Überschreibungen pro Aufruf und Budgetverwaltung.
