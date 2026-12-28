---
sidebar_position: 6
title: Taktik-DSL
description: "Verum-Dokumentation: Taktik-DSL."
locale: "de"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/de/docs/verification/tactic-dsl"
---

# Taktik-DSL {#tactic-dsl}

> Eine Taktik ist ein strukturierte Beweisstrategie, die ein Beweisziel
> transformiert oder schließt. Verums Taktik-DSL ist über das Schlüsselwort
> `tactic` direkt in die Grammatik integriert, wird über eine algebraische
> Kombinatorschicht komponiert und liefert eine Standardbibliothek mit 56
> Taktiken über acht themenspezifische Module unter `core.proof.tactics`.

Die in [Beweise](./proofs.md) beschriebenen eingebauten Taktiken bilden die
Primitive der DSL; Benutzerbibliotheken und die Standardbibliothek bauen
höhere Strategien auf genau derselben Oberfläche auf. Diese Seite behandelt
benutzerdefinierte `tactic`-Deklarationen, Beweiszustands-Typen,
Kombinatoralgebra, Metaprogrammierungs-Primitive und den Aufbau der
Standardbibliothek.

:::note{title="Oberflächenformen und Vertrauensgrenze"}
Benutzerdefinierte Taktiken werden mit dem Schlüsselwort `tactic` deklariert
(`tactic name(...) { ... }`), nicht als Attribute. Alle Taktiken —
eingebaute, solche der Standardbibliothek sowie benutzerdefinierte — liegen
außerhalb von Verums Trusted Computing Base: Jeder Beweisterm, den eine Taktik
konstruiert, wird von `verum_kernel` erneut geprüft, und SMT-gestützte
Taktiken unterliegen weiterhin der Solver-Vertrauensgrenze (`replay_smt_cert`
gibt `Err(KernelError.UnsupportedSmtCertificate)` zurück, statt opake
Solver-Traces als Kernel-Herleitungen zuzulassen).
:::

---

## Schnellstart — benutzerdefinierte Taktiken und verifizierte Theoreme {#quick-start}

Deklarieren Sie wiederverwendbare Taktik-Kombinatoren mit dem Schlüsselwort
`tactic` neben `@verify(formal)`-Theoremen, die durch eingebaute Taktiken
(`auto`, `omega`, `cases`, `refl`, `apply`) entladen werden:

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Führen Sie `verum verify` aus, um die Taktik-Deklaration zu typprüfen und das
Theorem über Solver und Beweiskernel zu entladen:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Aktuelle Grenze der Taktik-Expansion"}
Benutzerdefinierte `tactic`-Deklarationen werden über `compile_tactic` /
`tactic_laws::normalize()` geparst, typgeprüft und kompiliert. Der direkte
Beweissuch-Dispatch benutzerdefinierter benannter Taktiken aus
`proof by custom_tactic()` wird derzeit noch in `verum verify` verdrahtet;
verwenden Sie heute eingebaute Taktiken (`auto`, `omega`, `cases`, `refl`,
`apply`), um Verpflichtungen Ende-zu-Ende zu entladen.
:::

---

### Ausführbares Taktik-Beispiel {#runnable-tactic-example}

Führen Sie eine eigenständige Datei aus, deren Theorem durch die eingebaute Taktik `auto` zusammen mit einer ausführbaren `main`-Funktion geschlossen wird:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. Das Ausführungsmodell {#1-the-execution-model}

Eine Taktik läuft während der Beweissuch-Phase von `verum verify`, nachdem
der Typechecker die Aussage des Theorems elaboriert hat und bevor der
Beweisterm validiert wird.

```mermaid
flowchart LR
    A[Theoremaussage<br/>elaborierter AST] --> B[Taktik-Parser<br/>TacticExpr]
    B --> C[compile_tactic +<br/>tactic_laws::normalize]
    C --> D[TacticCombinator<br/>Executor]
    D -->|Teilziele| D
    D -->|Beweisterm| E[Kernel-Validierung]
    E --> F[Theorem geprüft]
```

Oberflächen-Taktikausdrücke (`grammar/verum.ebnf` `tactic_expr`) werden in
`verum_ast::decl::TacticExpr` geparst (abgegrenzt von der internen
Repräsentation `verum_smt::user_tactic::TacticExpr`), über `compile_tactic` in
`TacticCombinator`-Bäume kompiliert und vor der Ausführung durch
`verum_smt::tactic_laws::normalize()` normalisiert.

Auf Ebene der Verum-Stdlib (`core.math.tactics`) wird die Taktikausführung
durch `ProofState` und `TacticResult` modelliert:

| Variante | Semantik |
|---|---|
| `TacticResult.Success { remaining_goals }` | Die Taktik war erfolgreich; eine leere `remaining_goals`-Liste schließt den Beweis ab, während nichtleere Einträge offene Teilziele repräsentieren. |
| `TacticResult.Failure { reason }` | Die Taktik konnte das Ziel weder schließen noch voranbringen; `reason` trägt den Diagnosetext. |

---

## 2. Eine Taktik schreiben {#2-writing-a-tactic}

### 2.1 Deklarationsgrammatik {#2-1-declaration-grammar}

Benutzerdefinierte Taktiken werden mit dem Schlüsselwort `tactic` deklariert
(`tactic_decl` in `grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // let-Bindungen, if/else, match, fail(...) und Taktikausdrücke
}
```

Parameter akzeptieren sowohl Arten der Taktik-DSL (`Expr`, `Type`, `Tactic`,
`Hypothesis`, `Int`, `Prop`) als auch beliebige konkrete Verum-Typen (wie
`Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`), optional mit
Standardwerten.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Parametrisierte polymorphe Taktiken können Typparameter einschränken und
andere benannte Taktiken komponieren:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Innerhalb des Beweisblocks eines Theorems rufen Sie benutzerdefinierte Taktiken
namentlich auf (mit optionalen Typargumenten und Klammern):

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Beweiszustand und Zieltypen (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

Die Standardbibliothek stellt das Datenmodell für den Beweiszustand in
`core/math/tactics.vr` bereit:

```verum
// Quelle: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Hilfsfunktionen in `core.math.tactics` manipulieren `ProofState` direkt:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — erstellt einen
  Anfangs-Beweiszustand aus Top-Level-Propositionen.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — wendet eine zustandstransformierende Taktikfunktion an.
- `all_solved(state: ProofState) -> Bool` — gibt `true` zurück, wenn
  `state.goals` leer ist.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — stellt dem fokussierten Ziel eine lokale Hypothese voran.
- `close_goal(state: ProofState) -> ProofState` — verwirft das fokussierte
  Ziel nach der Entlastung.

### 2.3 Kontrollfluss in Taktikblöcken {#2-3-control-flow-inside-tactic-blocks}

Rümpfe von Taktikblöcken (`tactic_stmt` in `grammar/verum.ebnf`) unterstützen
lokale `let`-Bindungen, `if`/`else`-Ketten, `match`-Verzweigung sowie
explizite `fail(expr)`-Abbrüche:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle ist keine registrierte Meta-Funktion"}
`@llm_oracle` ist nicht in `verum_ast::meta_fn::REGISTRY` registriert. An einer
gewöhnlichen Ausdrucksposition wird der Aufruf eines unbekannten `@name(...)` mit
`error<E0410>: unknown meta-function` zurückgewiesen. Innerhalb eines
`tactic`-Rumpfes wird der Rumpf ohne Prüfung von Meta-Funktionen an
Ausdruckspositionen geparst; lesen Sie den obigen Block daher als beabsichtigte
Struktur einer Orakel-Taktik und nicht als ausführbares Laufzeit-Orakel.
:::

### 2.4 Komposition und Kombinatoren {#2-4-composition-and-combinators}

Taktiken komponieren über die in `grammar/verum.ebnf` (`tactic_expr`)
definierten Block- und Listenkombinatoren:

```verum
// Alternativen der Reihe nach versuchen; erster Erfolg gewinnt (Blockform nutzt `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// Listenform nutzt `,` innerhalb von eckigen Klammern.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Sequentielle Komposition: zuerst erste anwenden, dann zweite auf Teilziele.
tactic split_and_close() {
    split; auto
}

// Versuch mit explizitem Fallback.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Bis zum Fixpunkt wiederholen (`repeat(n)` ist in grammar/verum.ebnf
// reserviert und wird von verum_fast_parser noch nicht akzeptiert).
tactic simplify_loop() {
    repeat { simp }
}

// Auf jedes verbleibende offene Ziel anwenden oder das aktive Ziel fokussieren (`focus(n)`
// ist in grammar/verum.ebnf reserviert und wird von verum_fast_parser noch nicht akzeptiert).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Taktik-Kombinatoren: die Algebra {#3-tactic-combinators-the-algebra}

Intern überführt `compile_tactic` Oberflächen-Taktikausdrücke in
`TacticCombinator`-Bäume (`Single`, `AndThen`, `OrElse`, `Repeat`, `TryFor`,
`WithParams`, `IfThenElse`, `ParOr`).

Zwölf semantische Gesetze regeln diese Kombinatoren. Die vollständige Liste
steht im [Taktik-Katalog](/de/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
gestützt durch `crates/verum_smt/src/tactic_laws.rs` — die einzige Quelle der
Wahrheit, die vom Vereinfacher, der `verum tactic laws`-CLI und
`verum_verification::tactic_combinator` gelesen wird.

Zwei algebraische Identitäten sind besonders wichtig:

- Das neutrale Element für die sequentielle Komposition (`;`) ist **`skip`**
  (eine Null-Iterationen-Wiederholung von `Simplify`: erfolgreich ohne Effekt).
- Das neutrale Element für die Alternation (`|`) ist **`fail`**
  (`Single(Custom("fail"))`: schlägt immer fehl).

Sequentielle Komposition `(; , skip)` und Alternation `(| , fail)` bilden
jeweils ein Monoid, was eine kanonische Normalisierung ohne Änderung der
Beweissemantik ermöglicht.

---

## 4. Algebraische Gesetze und Normalisierung {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` ist ein Fixpunkt-Vereinfacher, der auf
jeder `Ok`-Ausgabe von `compile_tactic` aufgerufen wird. Bis eine kompilierte
Taktik den Executor erreicht, haben Rechtsassoziation und Identitätselimination
bereits stattgefunden.

### 4.1 Zentrale Umschreibungsgesetze {#4-1-core-rewrite-laws}

| Gesetz | Aussage |
|---|---|
| L1 AndThen linkes neutrales Element | `skip ; t ≡ t` |
| L2 AndThen rechtes neutrales Element | `t ; skip ≡ t` |
| L3 AndThen Assoziativität | `(a ; b) ; c ≡ a ; (b ; c)` (rechtsassoziative kanonische Form) |
| L4 OrElse linkes neutrales Element | `fail \| t ≡ t` |
| L5 OrElse rechtes neutrales Element | `t \| fail ≡ t` |
| L6 OrElse Assoziativität | `(a \| b) \| c ≡ a \| (b \| c)` (rechtsassoziative kanonische Form) |
| L7 Repeat Null-Entfaltung | `Repeat(t, 0) ≡ skip` |
| L8 Repeat Eins-Entfaltung | `Repeat(t, 1) ≡ t` |
| L9 OrElse-Idempotenz (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Nicht** vereinfacht: `t ; t ≡ t`. Seiteneffekte im Solver-Trace und
Statistikzähler können sich bei wiederholten Aufrufen unterscheiden, sodass
AndThen-Idempotenz bewusst ausgelassen wird. L9 gilt nur für Blatt-`Single`-Taktiken,
bei denen Kurzschließen garantiert, dass der zweite Zweig niemals ausgeführt
wird, wenn der erste erfolgreich ist.

### 4.2 Warum Normalisierung wichtig ist {#4-2-why-normalization-matters}

Metaprogrammierungs-Knoten wie `Quote` und `GoalIntro` kompilieren auf der
Kombinatorschicht zu `skip`-Schritten. Das Ausführen von `normalize()`
innerhalb von `compile_tactic` eliminiert redundante `AndThen(skip, body)`-Hüllen
und erzeugt deterministische kanonische Kombinatorbäume, sodass strukturell
äquivalente Taktiken paketübergreifend als gleich gelten.

---

## 5. Metaprogrammierungs-Primitive {#5-meta-programming-primitives}

Vier Metataktiken der Standardbibliothek liegen in
`core/proof/tactics/meta.vr` und bilden auf die Varianten `Quote`, `Unquote`
und `GoalIntro` von `verum_smt::user_tactic::TacticExpr` ab:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` erfasst einen Taktikausdruck als erstklassigen Wert, ohne ihn
auszuführen. (Es gibt keine Backtick-Kurzschreibweise im Lexer;
`quote { ... }` ist die Grammatikform.) Bei der Kompilierung wird `Quote(t)` zu
`skip()` gesenkt — die Effekte der inneren Taktik greifen erst, wenn ein
passendes `unquote` sie ausführt.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` fügt eine quotierte Taktik in den aktuellen Beweiskontext ein
und führt sie aus. Die Roundtrip-Invariante `Unquote(Quote(t)) ≡ t` wird von
`compile_tactic` strukturell durchgesetzt, indem redundante Quote-/Unquote-Hüllen
direkt entfernt werden.

### 5.3 `goal_intro` und `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` erstellt einen Schnappschuss des aktuellen Beweisziels in einem
lokalen Handle, das inspiziert oder an Hilfstaktiken übergeben werden kann;
`hypotheses_intro` erstellt einen Schnappschuss der lokalen Hypothesenliste.
Nachfolgende Taktiken, die den Beweiszustand verändern, mutieren einen früheren
Schnappschuss nicht rückwirkend.

---

## 6. Beweise und Taktiken mit Framework-Axiom-Bezug {#6-framework-axiom-aware-tactics}

Platzieren Sie `@framework(id, "citation")`-Attribute an `axiom`-,
`theorem`-, `lemma`- oder `corollary`-Deklarationen (`verum_fast_parser`
verwirft äußere Attribute an `tactic`-Elementen derzeit, und
`verum audit --framework-axioms` inspiziert `Theorem`-, `Lemma`-,
`Corollary`- und `Axiom`-Deklarationen):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

Der Framework-Bezeichner in `@framework(id, "citation")` ist ein nicht
gequoteter Bezeichner (kein String-Literal). Um jedes Framework-Zitat im
Projekt zu inspizieren und nachzuvollziehen, welche Theoreme von einem
gegebenen Axiom abhängen, führen Sie aus:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Siehe [Framework-Axiome](./framework-axioms.md) für das Vertrauensmodell und
die Zitationsregeln.

---

## 7. Diagnosen und Profiling {#7-diagnostics-and-profiling}

### 7.1 Diagnosen bei Taktik-Fehlschlägen {#7-1-tactic-failure-diagnostics}

Wenn eine Taktik ein Ziel nicht schließen kann, meldet der Verifier den
fehlgeschlagenen Taktikschritt zusammen mit dem Restziel und den
Hypothesen im Gültigkeitsbereich:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Profiling der Verifikationszeit {#7-2-profiling-verification-time}

Verwenden Sie `--profile-obligation`, um die Verifikationszeit pro
Verpflichtung (einschließlich Theorembeweisen und Vertragsprüfungen) zu
inspizieren, sowie `verum smt-stats` für aggregierte Solver- und
Theorie-Statistiken:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Modulare Paketierung von Taktiken {#8-modular-tactic-packaging}

Um eine Familie domänenspezifischer Taktiken über Module oder Cogs hinweg zu
teilen, deklarieren Sie parametrisierte `tactic`-Elemente in einem eigenen Modul
und re-exportieren sie mit `public mount`:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Nachgelagerte Module binden die gesamte Familie mit
`mount my_cog.ring_tactics.*;` ein, genau wie `core.proof.tactics` seine acht
Untermodule re-exportiert.

---

## 9. Taktiken testen {#9-testing-tactics}

Testen Sie Beweiszustands-Hilfsfunktionen mit regulären `@test`-Funktionen
und prüfen Sie benutzerdefinierte `tactic`-Deklarationen an repräsentativen
`theorem`-Deklarationen:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Führen Sie Unit-Tests mit `verum test` aus (Filterung über `--filter`) und
verifizieren Sie durch Taktiken entlastete Theoreme mit `verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Leitlinien für das Verfassen von Taktiken {#10-authoring-guidelines}

Halten Sie benutzerdefinierte Taktiken vorhersehbar und wartbar, indem Sie fünf
praktische Regeln befolgen:

1. **Sichern Sie `repeat`-Schleifen ab.** Unbegrenztes `repeat { smt }` kann
   bei unentscheidbaren Zielen endlos weiterlaufen; bevorzugen Sie
   terminierende Vereinfachungsschritte oder kapseln Sie fehlbare Schritte in
   `try { ... } else { ... }` (beachten Sie, dass begrenztes `repeat(n)` in
   der EBNF reserviert ist und noch nicht geparst wird).
2. **Vermeiden Sie fragile Hypothesennamen.** Benutzer benennen lokale
   Bindungen um; bevorzugen Sie Taktiken, die nach der Form der Proposition
   suchen (`assumption`, `contradiction`, `rewrite`), statt lokale Variablennamen
   hart zu kodieren.
3. **Halten Sie Taktiken rein.** Taktiken laufen während der Beweiselaboration
   und -suche; verlassen Sie sich nicht auf externe E/A oder versteckten
   veränderlichen Zustand.
4. **Geben Sie klare Fehlerbegründungen an.** Wenn Sie `fail(...)` aufrufen,
   nennen Sie die fehlende Voraussetzung oder die nicht unterstützte Zielform,
   damit Aufrufer auf die Diagnose reagieren können.
5. **Zitieren Sie Framework-Axiome stets.** Jede Markierung
   `@framework(id, "citation")` muss eine nichtleere Zitationszeichenkette
   tragen; fehlerhafte Markierungen lassen `verum audit --framework-axioms`
   fehlschlagen.

---

## 11. Aufbau der Stdlib-Taktikbibliothek {#11-stdlib-tactic-library-layout}

Die Standard-Taktikbibliothek (`core/proof/tactics/`) ist über **acht**
themenspezifische Dateien organisiert, die **56** Taktiken deklarieren (alle
öffentlich re-exportiert durch `core/proof/tactics/mod.vr`):

| Datei | Taktiken | Anzahl |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Gesamt: **56 deklarierte Taktiken** über **8 Dateien**.
`mount core.proof.tactics.*;` bringt die gesamte Bibliothek in den
Gültigkeitsbereich; themenspezifische Importe wie
`mount core.proof.tactics.arithmetic.*;` sind idiomatisch, wenn nur eine Familie
benötigt wird.

Domänenspezifische algebraische, kategorielle und HoTT-Taktiken (`ring_law`,
`field_law`, `group_law`, `lattice_law`, `category_law`, `category_simp`,
`functor_law`, `cubical`, `descent_check`, `topos_simp`, `homotopy`, `oracle`,
`norm_num`, `decide`, `assumption`, `contradiction`) liegen zusätzlich in
`core.math.tactics`.

---

## 12. Taktikpaket-Registry {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` bindet Taktiknamen auf der
Cog-Abhängigkeitsschicht statt als fest einkodierte Compiler-Intrinsics. Sie
bedient vier Konsumentenbereiche:

1. **Stdlib (`Stdlib`-Bereich)** — `core.proof.tactics.*`.
2. **Benutzerprojekt (`Project`-Bereich)** — lokale `tactic`-Deklarationen in
   den `.vr`-Dateien des aktuellen Projekts.
3. **Importierte Cogs (`ImportedCog`-Bereich)** — Taktikpakete von
   Drittanbietern im Projektmanifest (z. B. über `verum deps add <package>`).
4. **Verifier-CLI** — Namensauflösung für Taktikreferenzen in Beweisskripten.

### 12.1 Verschattung {#12-1-shadowing}

Die Suche durchläuft Bereiche in deterministischer Vorrangreihenfolge:

```text
Project > ImportedCog (Registrierungsreihenfolge) > Stdlib
```

Der erste Treffer gewinnt. Eine projektlokale Taktik verschattet eine
Taktik gleichen Namens aus einem importierten Cog oder der Stdlib, und unter
importierten Cogs gewinnt deterministisch das früher registrierte Paket.

### 12.2 Doppelte Registrierung und Bereichskonflikte {#12-2-duplicate-registration-and-scope-conflicts}

Das zweimalige Registrieren desselben `(package, name)`-Paars liefert
`E701 duplicate_tactic_registration`. Das Registrieren eines Pakets unter zwei
verschiedenen Bereichen (zum Beispiel einmal als `Project` und einmal als
`Stdlib`) liefert `E702 package_scope_conflict`.

---

## 13. Siehe auch {#13-see-also}

- [Beweise](./proofs.md) — eingebaute Taktiken und strukturierte Beweissyntax.
- [Werkzeuge → Taktik-Katalog](../tooling/tactic-catalogue.md) — die 12
  algebraischen Kombinatorgesetze und `verum tactic`-CLI-Unterbefehle.
- [Vertrauenswürdiger Kernel](./trusted-kernel.md) — die Kernel-Regeln, die
  native Beweisterme prüfen.
- [Framework-Axiome](./framework-axioms.md) — explizite Vertrauenszitate, die
  über einen Korpus hinweg auditiert werden.
- [Referenz → Taktiken](../reference/tactics.md) — syntaktische Referenz für
  `proof by …`-Blöcke.
