---
sidebar_position: 6
title: Taktik-DSL
description: "Verum-Dokumentation: Taktik-DSL."
locale: "de"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/de/docs/verification/tactic-dsl"
---

# Taktik-DSL {#tactic-dsl}

> Eine Taktik ist ein kleines Programm, das ein Beweisziel entgegennimmt
> und einen Kernel-Term erzeugt — oder null oder mehr kleinere Ziele.
> Verums Taktik-DSL ist erstklassig und reflektiv: Taktiken werden in
> Verum selbst geschrieben (als `@tactic meta fn`), sie sehen Ziele als
> introspektierbare Daten und emittieren `CoreTerm`-Werte, die der
> Kernel validiert.

Die in [Beweise](./proofs.md) beschriebenen eingebauten Taktiken sind nur
der Kern der DSL; alles, was ein Benutzer schreiben kann, kann auch die
Stdlib schreiben. Diese Seite richtet sich an Autoren benutzerdefinierter
Taktiken — Bibliotheksentwickler, Framework-Integratoren und alle, die ein
Beweismuster benötigen, das nicht im Standardsatz enthalten ist.

:::note
Die Taktik-DSL ist auf mehreren Granularitäten komponierbar:
Oberflächen-Taktikausdrücke (`auto; simp`), `@tactic`-Deklarationen für
wiederverwendbare benannte Taktiken und `@tactic meta fn` für
metaprogrammierte Taktiken, die die Zielform inspizieren und manipulieren.
Der Quote/Unquote-Roundtrip wird für aussagenlogische und Prädikatenlogik-Terme
erster Stufe strukturell erzwungen; eine reichhaltigere Quoting-Unterstützung
für abhängige Terme (Π/Σ/Path) ist die naheliegende Erweiterung.
:::

---

## 1. Das Ausführungsmodell {#1-the-execution-model}

Eine Taktik läuft in **Phase 1** — der Metaprogrammierungs-Phase. Sie
wird während der Beweissuch-Phase von `verum verify` ausgeführt, nachdem
der Typechecker die Aussage des Theorems elaboriert hat und bevor der
Kernel den Beweisterm validiert.

```mermaid
flowchart LR
    A[Theoremaussage<br/>elaborierter AST] --> B[Orchestrator der Beweissuche]
    B --> C[Taktik-DSL-Laufzeit]
    C --> D{Taktik-Ausgabe}
    D -->|ein Teilziel| B
    D -->|mehrere Teilziele| B
    D -->|abgeschlossen| E[CoreTerm-Wert]
    E --> F[Kernel-Validierung]
    F --> G[Theorem zugelassen]
```

Die Taktik-Laufzeit versorgt jede Taktik mit:

- **Ziel (Goal).** Die aktuelle Beweisverpflichtung: eine `Proposition`
  plus eine Liste von `Hypothesis`-Annahmen.
- **Kontext.** Bereichsinformationen — Typparameter im Gültigkeitsbereich,
  verfügbare reflektierte Prädikate, aufzählbare Framework-Axiome.
- **Cache.** Eine Memo-Tabelle für zuvor bewiesene Teilziele (begrenzt
  auf diese Beweissuche).

Die Taktik gibt eines von vier Ergebnissen zurück:

| Ergebnis      | Semantik                                                       |
|---------------|----------------------------------------------------------------|
| `Closed(ct)`  | Die Taktik hat einen Beweis gefunden. `ct` ist ein `CoreTerm`, den der Kernel validiert. |
| `Subgoals(g)` | Die Taktik hat das Ziel in null oder mehr Teilziele zerlegt.   |
| `Unknown`     | Die Taktik ist auf dieses Ziel nicht anwendbar. Nächste versuchen. |
| `Failed(r)`   | Die Taktik ist anwendbar, kommt aber nicht weiter. `r` ist eine Diagnose. |

---

## 2. Eine Taktik schreiben {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspektieren; Subgoals oder Closed emittieren
}
```

`meta fn` markiert die Funktion als Metaprogramm der Phase 1. `@tactic`
registriert sie beim Orchestrator der Beweissuche, sodass sie namentlich in
`proof by my_tactic` adressierbar wird.

### 2.1 Ziel-Introspektion {#2-1-goal-introspection}

Ein `Goal` hat drei Accessoren:

```verum
// Quelle: `core/math/tactics.vr`.
public type Goal is {
    /// Die zu beweisende Proposition.
    proposition: TacticProp,
    /// Lokale Hypothesen im Gültigkeitsbereich, nach Namen indiziert.
    hypotheses:  List<Hypothesis>,
    /// Ein optionaler Anzeigehinweis für den interaktiven Modus.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Dieser Block entsprach nicht der Bibliothek, in keinem Feld"}
Dort stand `prop: Proposition`, `hyps: List<Hypothesis>` und
`scope: ScopeInfo`. Die deklarierten Namen lauten `proposition`, `hypotheses`
und `label`; der deklarierte Typ ist `TacticProp` (ein Newtype über `Int`,
nicht der unten beschriebene reichhaltige Summentyp `Proposition`); und
**`ScopeInfo` ist nirgendwo deklariert** — weder in `core/` noch auf dieser
Seite — sodass ein Leser, der den Block kopierte, ein Feld mit einem nicht
existierenden Typ erhielt. Ebenso hat `Hypothesis` zwei Felder (`name`, `hyp`),
nicht drei, und es gibt kein `HypSource`.

Der im nächsten Block gezeigte Summentyp `Proposition` ist eine ENTWURFSSKIZZE
einer reichhaltigeren Propositions-Ansicht, nicht der Typ, den `Goal` derzeit
trägt. Lesen Sie ihn als die Form, auf die sich die DSL zubewegt; `TacticProp`
ist das, was eine Taktik heute erhält.
:::

`Proposition` ist eine diskriminierte Ansicht über `CoreTerm`:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // propositionale Gleichheit
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // Notausstieg
```

`@quote` hebt einen Verum-Ausdruck in einen `CoreTerm`:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` konstruiert einen `CoreTerm`, der für `expr` mit
eingesetzten `?{…}`-Interpolationen steht. `prop_eq` ist ein Stdlib-Helfer
für strukturelle Gleichheit auf Propositionen.

### 2.2 Ausgabe von Teilzielen {#2-2-subgoal-emission}

Strukturelle Taktiken zerlegen das Ziel:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

Die Teilzielliste wird vom Orchestrator konsumiert; jedes Teilziel wird
dann vom verbleibenden Taktik-Skript bewiesen.

### 2.3 Komposition {#2-3-composition}

Taktiken komponieren über Kombinatoren:

```verum
// Jede Taktik der Reihe nach versuchen; der erste Erfolg gewinnt.
proof by first(refl_if_identical, split_conjunction, smt)

// Zuerst die erste anwenden, dann die zweite auf jedes entstandene Teilziel.
proof by split_conjunction; auto

// Anwenden, bis kein weiterer Fortschritt erzielt wird.
proof by repeat(split_conjunction)

// Höchstens N-mal anwenden.
proof by repeat(n: 5, simp)
```

Kombinatoren sind selbst Taktiken. Der eingebaute Satz
(siehe [Beweise](./proofs.md) §„Combinators“) lässt sich erweitern.

### 2.4 Umschreibung {#2-4-rewriting}

Eine Umschreibungs-Taktik wendet ein Lemma als Links-nach-rechts-Umschreibung an:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Die Aussage des Lemmas nachschlagen.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Erwartet wird eine Gleichheit l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Vorkommen von lhs im Ziel finden und durch rhs ersetzen.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // nichts umzuschreiben
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Verums eingebautes `rewrite` ist eine Spezialisierung dieses Musters;
benutzerdefinierte Varianten (einseitig, begrenzte Tiefe, bedingt) folgen
demselben Rezept.

---

## 3. Taktik-Kombinatoren: die Algebra {#3-tactic-combinators-the-algebra}

Der Orchestrator behandelt Taktiken als Werte vom Typ `Tactic` mit einer
kleinen Algebra:

```text
Tactic ::= atomic        -- jede @tactic meta fn
        |  Tactic ; Tactic     -- Sequenz
        |  Tactic | Tactic     -- Auswahl (erster Erfolg gewinnt)
        |  repeat(Tactic)
        |  try(Tactic)         -- schlägt nie fehl; Unknown bei Failed
        |  all(Tactic)         -- auf jedes Teilziel anwenden
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → zweite versuchen
        |  fail(msg: Text)     -- ist niemals erfolgreich
```

Zwölf semantische Gesetze gelten. Sie sind einmalig im
[Taktik-Katalog](/de/docs/tooling/tactic-catalogue#the-12-algebraic-laws)
aufgelistet, der aus `crates/verum_smt/src/tactic_laws.rs` generiert wird —
der einzigen Quelle der Wahrheit, aus der sowohl der Vereinfacher als auch die
`verum tactic laws`-CLI und `verum_verification::tactic_combinator` lesen.

Zwei Punkte, die beim Lesen einer Taktik hier zählen:

- Das neutrale Element ist **`skip`**, nicht `ok`. `skip` ist die
  0-Iterationen-Wiederholung der Identitätsvereinfachung.
- Sequentielle Komposition und `orelse` bilden jeweils ein Monoid: `;` mit
  neutralem Element `skip`, `||` mit neutralem Element `fail`. Dadurch kann
  der Orchestrator gemeinsame Präfixe herausziehen und Alternationsketten
  verflachen.

`tactic_laws::normalize()` ist eine Fixpunkt-Umschreibung, die jedes Gesetz in
`SIMPLIFIER_APPLIES` anwendet, und jede Benutzertaktik wird zur Compilezeit
durch sie normalisiert — was ausgeführt wird, ist also die kanonische Form,
nicht das, was Sie geschrieben haben.

---

## 4. Stdlib-Taktiken {#4-stdlib-tactics}

Die Stdlib liefert mehrere Taktik-Familien aus. Alle liegen in
`core.proof.tactics`:

| Familie               | Datei                        | Zweck                                        |
|-----------------------|------------------------------|----------------------------------------------|
| `basic`               | `basic.vr`                   | refl, assumption, intro, split, left, right. |
| `decision`            | `decision.vr`                | auto, smt, omega, ring, field, simp, blast.  |
| `structural`          | `structural.vr`              | exists, witness, case, induction.            |
| `cubical`             | `cubical.vr`                 | transport, path, glue, hcomp.                |
| `combinators`         | `combinators.vr`             | first, repeat, try, all, fail, orelse.       |
| `scaffolding`         | `scaffolding.vr`             | have, show, suffices, let, obtain, calc.     |
| `unfolding`           | `unfolding.vr`               | rewrite, unfold, reduce.                     |

Jede Datei ist unabhängig begutachtbar. Benutzerdefinierte Taktiken landen in
Benutzer-Cogs; Taktiken, die es verdienen, „der Standard“ zu sein, durchlaufen
den Stdlib-RFC-Prozess.

---

## 5. Taktiken mit Bewusstsein für Framework-Axiome {#5-framework-axiom-aware-tactics}

Eine Taktik kann ein `@framework`-Axiom als ihren Abschlussschritt zitieren:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Emittiert das Baez-Dolan-Theorem als behauptetes Axiom.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

Das `@framework`-Attribut an einer Taktik wird von jedem Theorem **geerbt**,
das die Taktik abschließt — d. h. jedes Theorem, das mit `proof by g2_symmetry`
endet, trägt die Framework-Abhängigkeit `baez_dolan` in seinem Zertifikat.
`verum audit --framework-axioms --cone <mod>` erfasst dies automatisch.

Siehe [Framework-Axiome](./framework-axioms.md) für das Vertrauensmodell.

---

## 6. Diagnosen {#6-diagnostics}

### 6.1 Diagnose bei Taktik-Fehlschlag {#6-1-tactic-failure-diagnostic}

Wenn `Failed(reason)` bis nach oben propagiert, enthält der Build-Fehler
die fehlgeschlagene Taktik und ihr Restziel:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

Die „vorgeschlagenen nächsten Taktiken“ sind Heuristiken aus
`tactic_heuristics.rs`; sie schließen das Ziel nicht garantiert ab — sie
sind Ausgangspunkte für den Menschen.

### 6.2 Telemetrie {#6-2-telemetry}

`verum smt-stats --tactics` schlüsselt die Nutzung pro Taktik auf:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Nützlich, um zu entscheiden, welche Taktiken Optimierungsaufwand verdienen, oder
um zu erkennen, wann die Nutzung einer neuen Taktik auf breite Akzeptanz hinweist.

---

## 7. Den Orchestrator erweitern {#7-extending-the-orchestrator}

Für seltene Fälle, in denen eine einzelne `@tactic meta fn` nicht ausreicht
(z. B. koordinierte mehrstufige Suche mit Backtracking), können Sie einen
**Taktik-Provider** registrieren — eine Metafunktion der Phase 1, die
mehrere Taktiken zur Compilezeit registriert:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

Der Provider läuft während der Initialisierungsphase der Beweissuche,
und seine Registrierungen sind für nachfolgende Taktik-Skripte sichtbar.
Siehe [Metaprogrammierung → Staging](../language/meta/staging.md) für
die Phasensemantik.

---

## 8. Taktiken testen {#8-testing-tactics}

Taktiken lassen sich wie jeder andere Verum-Code testen:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

Taktik-Tests laufen in Phase 1 (Meta-Ausführung) über `verum test --meta`;
sie erzeugen keine Laufzeit-Binärdateien.

---

## 9. Anti-Patterns {#9-anti-patterns}

Fünf Muster, die beim Schreiben von Taktiken vermieden werden sollten.

:::caution{title="Heute meldet kein Linter diese Muster"}
Nichts in `verum_smt` oder `verum_verification` untersucht einen Taktikbaum
auf diese Formen, und `W501` steht in keinem Fehlercode-Registry. Jedes
Vorkommen dieser Zeichenkette im Compiler ist ein Doku-Kommentar in einer
einzigen Datei und bezeichnet die Warnung für den Soft-Fail-Fallback — eine
völlig andere Diagnose:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — alle drei sind ///
```
Lesen Sie die Liste als Leitlinie für Autoren, nicht als etwas, das der
Compiler für Sie abfängt.
:::

1. **Unbegrenztes `repeat` ohne Fortschrittsprüfung** — `repeat(smt)`
   kann bei unbekannten Zielen endlos schleifen. Begrenzen Sie immer mit
   `repeat(n: 10, smt)` oder verwenden Sie `try(repeat(smt))`.
2. **Taktik, die von absoluten Hypothesennamen abhängt** — Benutzer benennen
   Hypothesen um; die Taktik bricht stillschweigend ab. Verwenden Sie
   stattdessen `hyps.find(|h| h.ty == expected_ty)`.
3. **Seiteneffekte aus `@tactic meta fn`** — Metafunktionen müssen per
   Definition rein sein; jede I/O oder Mutation ist eine
   Staging-Verletzung. Der Stage-Checker weist unreine Taktikrümpfe zurück.
4. **Taktik ohne Diagnose bei `Failed`** — geben Sie immer einen
   Begründungstext mit; „failed“ allein ist nicht hilfreich.
5. **`@framework`-Attribut ohne Quellenangabe** — eine leere Quellenangabe
   bedeutet, dass die Vertrauensgrenze nicht aufzählbar ist; `verum audit`
   markiert dies als Regression.

---

## 10. Metaprogrammierungs-Primitive {#10-meta-programming-primitives}

Drei Varianten von Metaprogrammierungs-Taktikausdrücken bilden das
Compilezeit-Fundament der Beweisskript-Erzeugung im Ltac2-Stil:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

Es gibt keine Backtick-Kurzschreibweise: `` `(auto; simp) `` ist kein Token,
das der Lexer kennt, und `quote { … }` ist die Form, die die Grammatik
definiert und die `core/` in 105 Dateien verwendet.

`Quote(t)` gibt einen erstklassigen Wert zurück, der `t` repräsentiert,
*ohne* es auszuführen. Das Handle kann als Argument an eine benutzerdefinierte
Taktik übergeben, mit anderen Handles komponiert oder später über `Unquote`
aufgerufen werden. Bei der Kompilierung wird der `Quote`-Knoten zu einem
`skip_strategy()`-Kombinator kompiliert — die Seiteneffekte der inneren
Taktik greifen erst, wenn ein passendes `Unquote` ausgeführt wird.

Semantischer Vertrag: `Quote(t)` ist `t`-inert. Der Solver beobachtet die
Effekte von `t` erst bei `Unquote`.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` fügt die innere Taktik in den aktuellen Beweiskontext ein
und führt sie aus. Die Roundtrip-Invariante `Unquote(Quote(t)) ≡ t` wird
strukturell erzwungen — `compile_tactic` matcht `Unquote(Quote(_))` per
Pattern-Matching und entfernt die Zwischenhülle, sodass eine
Kombinatorschicht-Ausgabe entsteht, die mit dem direkten Kompilieren von
`t` identisch ist.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` erfasst einen Schnappschuss des aktuellen Zielausdrucks
und gibt ein Handle zurück, das Metataktiken destrukturieren, inspizieren
oder an eine andere Metataktik übergeben können. Nachfolgende Taktiken, die
das Ziel verändern, aktualisieren den Schnappschuss nicht rückwirkend — er
ist ein Wert, keine Ansicht.

---

## 11. Algebraische Gesetze und Normalisierung {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` stellt die algebraischen Gesetze bereit, denen
jeder Kombinator gehorcht, sowie einen Fixpunkt-Vereinfacher `normalize()`,
der auf dem Hot Path durch `compile_tactic` geleitet wird. Jede kompilierte
Taktik liegt in kanonischer Form vor, bevor sie den Executor erreicht.

### 11.1 Die Gesetze {#11-1-the-laws}

| Gesetz | Aussage |
|-----|-----------|
| L1 AndThen linkes neutrales Element | `skip ; t ≡ t` |
| L2 AndThen rechtes neutrales Element | `t ; skip ≡ t` |
| L3 AndThen Assoziativität | `(a;b);c ≡ a;(b;c)` (kanonische Form: rechts-assoziativ) |
| L4 OrElse linkes neutrales Element | `fail \| t ≡ t` |
| L5 OrElse rechtes neutrales Element | `t \| fail ≡ t` |
| L7 Repeat Null-Entfaltung | `Repeat(t, 0) ≡ skip` |
| L8 Repeat Eins-Entfaltung | `Repeat(t, 1) ≡ t` |
| L9 OrElse-Idempotenz (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Nicht** angewendet: `t ; t ≡ t`. Seiteneffekte auf dem Solver-Trace können
sich pro Aufruf unterscheiden, sodass AndThen-Idempotenz unsicher ist. L9
gilt nur für Blatt-`Single`s, bei denen der zweite Aufruf in der Praxis nie
laufen kann (`OrElse` schließt bei Erfolg kurz).

### 11.2 Warum Normalisierung wichtig ist {#11-2-why-normalization-matters}

Eine vom Benutzer geschriebene Taktik `Seq(GoalIntro, body)` kompiliert
vor dem Patch zu `AndThen(skip, body)`, und der Executor führt vor `body`
einen No-Op-`skip`-Schritt aus. Mit eingebundenem `normalize` ist jede
Kompilierungsausgabe rechts-assoziativ und von `skip`/`fail`-Identitäten
bereinigt — die Form, die der Executor sieht, entspricht der Form, die
der Benutzer geschrieben hat.

### 11.3 Neutrale Elemente {#11-3-identity-elements}

  * `skip()` — Null-Iterationen-Repeat von Simplify (erfolgreich, ohne Wirkung)
  * `fail()` — `Single(Custom("fail"))` (schlägt immer fehl)

`skip` und `fail` haben bewusst unterschiedliche Formen, weil sie die
absorbierenden Elemente für *unterschiedliche* Monoide sind (`AndThen` bzw.
`OrElse`).

---

## 12. Aufbau der Stdlib-Taktikbibliothek {#12-stdlib-tactic-library-layout}

Die Standard-Taktikbibliothek ist über sieben themenspezifische Dateien
unter `core.proof.tactics` organisiert:

| Datei | Taktiken | Anzahl |
|------|---------|-------|
| `basic.vr`       | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr`  | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr`     | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr`  | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr`     | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr`        | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Gesamt: 51 deklarierte Taktiken. `mount core.proof.tactics.*` importiert
die gesamte Bibliothek; themenspezifisches `mount core.proof.tactics.arithmetic.*`
ist idiomatisch, wenn Sie nur eine Teilmenge benötigen.

---

## 13. Taktikpaket-Registry {#13-tactic-package-registry}

Das Taktikpaket-Registry auf Cog-Ebene bindet Taktiknamen auf der
Abhängigkeitsschicht statt auf der Intrinsics-Schicht. Vier
Konsumentenklassen:

  1. **Stdlib** (`Stdlib`-Bereich) — `core.proof.tactics.*`
  2. **Benutzerprojekt** (`Project`-Bereich) — lokale `@tactic`-Deklarationen
  3. **Importierte Cogs** (`ImportedCog`-Bereich) — Taktikpakete von Drittanbietern
  4. **Verify-CLI** — Namensauflösung für jede DSL-Referenz

### 13.1 Verschattung {#13-1-shadowing}

Suchreihenfolge:

```
Project > ImportedCog (Registrierungsreihenfolge) > Stdlib
```

Der erste Treffer gewinnt. Eine projektlokale Taktik verschattet stets die
Stdlib oder ein importiertes Cog mit demselben Namen. Verschattung ist
explizit, nicht zufällig — zwei importierte Cogs, die beide `auto`
definieren, konkurrieren nicht; das früher registrierte Cog gewinnt
deterministisch.

### 13.2 Doppelte Registrierung {#13-2-duplicate-registration}

Das zweimalige Registrieren desselben `(package, name)` schlägt mit
`E701 duplicate_tactic_registration` fehl. Das Registrieren eines Pakets
unter zwei verschiedenen Bereichen (z. B. einmal als `Project`, einmal als
`Stdlib`) schlägt mit `E702 package_scope_conflict` fehl — meist ein Fehler
beim Zusammenführen von Manifesten.

---

## 14. Erweiterungspunkte {#14-extension-points}

- **Taktikpakete über Cog-Manifeste**: `cog add @math/ring-proofs`
  verdrahtet ein importiertes Taktikpaket automatisch im Bereich `ImportedCog`.
- **SyGuS-gestützte Taktiksynthese**: Die `synthesize`-Strategie erweitert
  sich von der Funktionsrumpf-Synthese auf das Vorschlagen ganzer
  Taktik-Kompositionen.
- **Quote/Unquote für abhängige Typen**: Das aktuelle Quoting unterstützt
  Propositionen und Terme erster Stufe; reichhaltigeres Quoting für
  Π- / Σ- / Path-Terme ist die naheliegende Erweiterung.
- **Taktik-Profiling**: Ein Flamegraph pro Taktik aus einem Beweislauf,
  der zeigt, welche Taktiken die Beweissuchzeit dominieren.

---

## 11. Siehe auch {#11-see-also}

- [Beweise](./proofs.md) — die Referenz der eingebauten Taktiken.
- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — was jede Taktik
  letztlich erzeugt.
- [Framework-Axiome](./framework-axioms.md) — das Vertrauens-Tag-System,
  das Taktiken erben.
- [Metaprogrammierung](../language/meta/overview.md) — das
  Phase-1-Ausführungsmodell, in dem Taktiken laufen.
- [Referenz → Taktiken](../reference/tactics.md) — syntaktische
  Referenz für `proof by …`-Blöcke.
