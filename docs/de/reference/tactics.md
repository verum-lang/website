---
sidebar_position: 10
title: Taktikkatalog
description: Jede eingebaute Taktik — Signaturen, Semantik und wann welche einzusetzen ist.
locale: "de"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/de/docs/reference/tactics"
---

# Taktikkatalog {#tactic-catalogue}

Taktiken sind die Verben von Verums Beweis-DSL. Eine Taktik transformiert einen
Beweiszustand — null oder mehr offene Ziele, jeweils mit einem Kontext aus Hypothesen —
in einen neuen Beweiszustand. Ein `proof by T` ist erfolgreich, wenn `T` den
Beweiszustand auf null Ziele reduziert.

Diese Seite ist die Referenz für jede **eingebaute** Taktik. Für die DSL-Syntax
siehe [Beweis-DSL](/de/docs/language/proof-dsl).

Grammatik:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Schnellstart {#quick-start}

Entlasten Sie arithmetische Identitäten automatisch mithilfe von `proof by auto`
innerhalb von `theorem`-Deklarationen neben einer ausführbaren `fn main()`:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Triviale Taktiken {#trivial-tactics}

### `trivial` {#trivial}

Löst Ziele, die per Definition wahr sind: `true`, `0 <= 0`,
`forall x: Unit. x == ()` und einfache reflexive Gleichheiten.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Schließt ein Ziel, wenn es **exakt** einer der aktuellen Hypothesen entspricht.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Schließt jedes beliebige Ziel, wenn die Hypothesen einen logischen Widerspruch
enthalten (z. B. `h: False` oder `a > b` zusammen mit `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Einführungstaktiken {#introduction-tactics}

### `intro` {#intro}

Führt eine Variable oder Hypothese aus dem Ziel ein:

- `forall x: T. P(x)` → `P(x)` mit `x: T` im Kontext.
- `P -> Q` → Ziel wird zu `Q` mit `h: P` im Kontext.

```text
// Ziel: forall n: Int. n == n
proof {
    intro n;
    // Jetzt: n: Int, Ziel: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Wiederholt `intro`, bis das Ziel kein `forall` und keine Implikation mehr
ist. Ein gängiger Eröffnungszug.

### `exact(term)` {#exact-term}

Stellt den exakten Beweisterm bereit — verwendet, wenn der Aufrufer einen Zeugen besitzt.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Wendet ein Lemma oder eine Hypothese an. Gleicht das Ziel mit der Konklusion des Lemmas ab;
verbleibende Prämissen werden zu neuen Unterzielen. Das Taktik-Backend setzt
dieselben inferierten Argumente in die Konklusion und jede Prämisse ein.
Nur deklarierte Lemmaparameter können inferiert werden; Funktions- und Prädikatsnamen
bleiben fest. Explizite Argumente behalten ihre Ausdrucksstruktur und müssen
der deklarierten Stelligkeit entsprechen. Sie können nicht durch andere inferierte Werte ersetzt werden,
um ein Ziel passend zu machen. Existenzquantifizierte Binder sind keine universell instanziierbaren
Lemmaparameter.

```text
// Ziel: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Vereinfachungstaktiken {#simplification-tactics}

### `simp` {#simp}

Auf Umschreibungen basierender Vereinfacher. Wendet die eingebaute Menge von
Vereinfachungslemmata sowie Gleichheiten im Gültigkeitsbereich an, bis ein
Fixpunkt erreicht ist.

```text
proof by simp
```

`simp` ist der erste Versuch bei algebraischen Identitäten, trivialen
Containern und Standardbibliotheks-Lemmata.

Verum besitzt keine Aufrufsyntax mit benannten Argumenten; um zusätzliche
Lemmata für die Vereinfachung bereitzustellen, verwenden Sie
`simp_with([lemma1, lemma2])`. Das Taktik-Backend weist `simp at hypothesis`
ab, bis es die Transformation dieser konkreten Hypothese prüfen kann; es ersetzt
die angeforderte Operation nicht durch Entfaltung oder Zielvereinfachung.

### `unfold(name)` {#unfold-name}

Expandiert eine Definition um einen Schritt. Nützlich, wenn `simp` wegen
Opazität ablehnt:

```text
proof {
    unfold is_sorted;          // das Prädikat expandieren
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Schreibt das Ziel anhand der gegebenen Gleichheit von links nach rechts um
(`rewrite` oder sein Kurzalias `rw`). Für das Umschreiben von rechts nach links
(umgekehrte Richtung) setzen Sie `<` vor den Gleichheitsterm (`rewrite < eq`).
Eine optionale Klausel `at hyp` zielt auf eine Hypothese, sofern dies vom
Beweis-Backend unterstützt wird:

```text
proof {
    rewrite add_comm(a, b);    // ersetzt `a + b` durch `b + a`
    rewrite < add_zero(a);     // umgekehrte Richtung
    simp
}
```

## Arithmetische Taktiken {#arithmetic-tactics}

### `omega` {#omega}

Entscheidungsverfahren für **Presburger-Arithmetik** — lineare Ganzzahlarithmetik
mit +, −, Multiplikation mit Konstanten, <, ≤, =, ≠ und Quantoren.

Löst:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

Löst **keine** nichtlinearen Ziele (`a * b == b * a` kann scheitern,
`a * a >= 0` scheitert). Verwenden Sie dafür `ring`.

### `ring` {#ring}

Entscheidet Gleichheiten in kommutativen Ringen — Polynomidentitäten in
`Int`, `Float`, `Rational` und benutzerdefinierten Ringen.

```verum
proof by ring          // für (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Wie `ring`, jedoch über Körpern — erlaubt Division durch Werte ungleich null. Erfordert
Hypothesen darüber, dass Nenner ungleich null sind.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Strukturelle Taktiken {#structural-tactics}

### `induction(target)` {#induction-target}

Das Legacy-Taktik-Backend unterstützt vorzeichenbehaftete Ganzzahlinduktion. Es erzeugt
Verpflichtungen bei null, bei `k + 1` für nichtnegative `k` und bei `k - 1` für
nichtpositive `k`. Die Vorbedingungen des Theorems werden an jedem Ziel substituiert;
sie werden nicht an einem unabhängigen Vorgänger gewährt.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Jede erzeugte Verpflichtung benötigt einen Zweig. Geschriebene Zweigbeweise werden geprüft,
unabhängig davon, ob das ursprüngliche Ziel automatisch entscheidbar ist. Ein `have` muss
aus dem tatsächlich erzeugten Kontext bewiesen werden; es kann keine Induktionshypothese erfinden.
Benannte Konstruktormuster, allgemeine strukturelle Induktion, starke
Induktion und wohlfundierte Induktion erfordern geprüfte typisierte Eliminatoren, die
dieses Backend noch nicht bereitstellt, und werden ausdrücklich abgewiesen.

### `cases(target)` {#cases-target}

Eine benannte Taktik kann einen booleschen Parameter oder eine disjunktive Hypothese aufspalten.
Strukturierte Fälle verwenden bindungsfreie literale Muster oder explizite Prädikate.
Sie müssen die Guard-Abdeckung beweisen und die ursprüngliche Konklusion in
jedem Zweig etablieren. Binder- und Konstruktormuster erfordern separate typisierte
Korrespondenznachweise.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Schwere strukturelle Suche — probiert `intro`s, `cases`, `simp`,
`assumption` und eine begrenzte Menge von Lemma-Anwendungen. Am besten geeignet, wenn
`auto` nicht stark genug ist, das Ziel aber noch aussagenlogisch oder
einfach quantifiziert ist.

## Automatisierung {#automation}

### `auto` {#auto}

Das Arbeitspferd. Kombiniert `intros`, `simp`, `assumption`, `omega` und eine
begrenzte Suche über im Gültigkeitsbereich befindliche Lemmata. Der Standard, wenn in einer
`@verify(formal)`-Funktion keine Taktik angegeben ist.

`auto` nimmt **keine Parameter** — `tactic auto() { auto }`. Es gibt keine
`depth`-, `lemmas`- oder `timeout`-Einstellung zu übergeben, und es existiert überhaupt keine
Aufrufform mit benannten Argumenten in der Sprache: `arg_list` in `grammar/verum.ebnf` ist
eine Liste von Ausdrücken, sodass `auto(depth = 8)` `depth = 8` als Zuweisung parst
und mit `unbound variable: depth` fehlschlägt.

Die Art der Bibliothek, eine Taktik zu variieren, ist eine **separate Taktik**, kein
Optionsobjekt — `simp()` neben `simp_with(lemmas)`, `intro()` neben
`intro_as(name)`, `destruct(var)` neben `destruct_as(...)`. Um zusätzliche Lemmata in eine
Suche einzubringen, benennen Sie sie:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Übergibt das Ziel an die SMT-Schicht — einen einzelnen Adapter oder ein Portfolio,
ausgewählt vom Router. Siehe
[verification/smt-routing](/de/docs/verification/smt-routing).

```text
proof by smt
```

`smt` nimmt ebenfalls keine Parameter — `tactic smt() { smt }`. Backend,
Logik und Timeout sind die Entscheidung des Routers, kein Aufrufargument; siehe
[verification/smt-routing](/de/docs/verification/smt-routing) dafür, was
dies steuert.

## Kubische Typentheorie {#cubical-type-theory}

### `cubical` {#cubical}

Löst Gleichheiten durch kubisches Schließen: `transport`, `hcomp` und
Kohärenzgesetze der kubischen Typentheorie. Erforderlich für Beweise mit
`HottPath<T>(a, b)`-Pfaden.

Siehe [verification/cubical-hott](/de/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Kategorientheorie {#category-theory}

### `category_simp` {#categorysimp}

Vereinfacht kommutative Diagramme und kategoriale Identitäten. Kennt
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, Funktorgesetze, Monadengesetze und
Adjunktionsgesetze.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

In `core.math.tactics` als `tactic category_law<C: Category>()`
(ohne Wertparameter) deklariert. Entscheidet automatisch anhand des
kategorialen Ziels und wendet Identitäts-, Assoziativitäts- sowie
Funktor-/Monadengesetze an, ohne ein Argument für den Gesetzesnamen
entgegenzunehmen.

### `descent_check` {#descentcheck}

Verifiziert, dass eine Konstruktion über eine Kategorie von Überdeckungen kohärent ist —
verwendet in garbentheoretischen und schematheoretischen Verifikationskontexten.

## Kombinatoren {#combinators}

### `;`  (Sequenzierung) {#sequencing}

Führt Taktiken der Reihe nach aus. Gängiges Idiom:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Wenn `t` fehlschlägt (Ziele unverändert lässt oder einen Fehler auslöst), führe stattdessen `t2` aus.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Kurzform für `try { t } else { trivial }` — schlägt niemals fehl, selbst wenn `t`
nichts bewirkt hat.

### `repeat { t }` und `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` wendet `t` an, bis es keinen Fortschritt mehr erzielt
(`TacticExpr::Repeat(Heap<TacticExpr>)`). Die beschränkte Form
`repeat(n) { t }` ist in `grammar/verum.ebnf` reserviert und wird von
`verum_fast_parser` und dem Taktik-Evaluator noch nicht akzeptiert.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Probiert jedes `t_i` der Reihe nach; das erste erfolgreiche gewinnt. Wenn alle
fehlschlagen, schlägt `first` fehl.

```text
proof by first {
    omega ;         // günstig, funktioniert oft
    ring ;
    smt             // schweres letztes Mittel
}
```

### `all_goals { t }` {#allgoals-t}

Wendet `t` auf jedes von der vorangehenden Taktik erzeugte Unterziel an:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

Die implementierte unindizierte Form wendet `t` auf das aktive Ziel an. Indizierte
Auswahl über einen expliziten Ziel-Stack wird von dieser Taktikoberfläche nicht unterstützt;
verlassen Sie sich nicht auf `focus(i)`, um einen Zweig auszuwählen. Verwenden Sie explizite
geprüfte `case`-Rümpfe, wenn Zweige unterschiedliche Evidenz benötigen.

## Benutzerdefinierte Taktiken {#user-defined-tactics}

:::caution{title="Ein tactic-Rumpf wird geparst, aber nicht geprüft"}

Namensauflösung und Typprüfung treten nicht in einen
`tactic`-Rumpf ein. Dieselben zwei Zeilen werden innerhalb von `fn` abgewiesen und innerhalb
von `tactic` akzeptiert:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // akzeptiert, rc=0
    let best: Int = "not an int";                 // akzeptiert, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Nur syntaktische Schäden werden abgefangen — der Parser betritt den Rumpf durchaus. Ein
sauberes `verum check` über eine Datei mit einer Taktik sagt daher nichts darüber aus,
worauf sich der Rumpf der Taktik bezieht oder ob ihre Typen zusammenpassen. Lesen Sie die
Rümpfe auf dieser Seite als Illustrationen der Form und erwarten Sie beim Schreiben
Ihrer eigenen keine Compiler-Hilfe.

:::

`tactic name<generics>(params) { body }` deklariert eine Taktik, die
eingebaute und benutzerdefinierte Taktiken komponiert. Taktiken sind polymorph,
typisiert und strukturiert — sie können typisierte Parameter mit Standardwerten sowie
offene Typvariablen annehmen und ihre Beweissuche zusätzlich zu den üblichen
Kombinatoren mit `let`, `match`, `if` und `fail` aufbauen.

### Minimalform {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Generische Taktiken {#generic-tactics}

Taktiken können durch Typen parametrisiert werden — unverzichtbar, um einmal zu schreiben
und über jedes Modell einer Theorie hinweg anzuwenden:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Typargumente werden an Aufrufstellen mit spitzen Klammern übergeben:
`category_law<C>()`, `functor_law<F.Source>()`.

### Typisierte Parameter {#typed-parameters}

Parameter akzeptieren sowohl die klassischen *Kind*-Formen (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) als auch jeden konkreten Typ. Ein
optionaler Standardwert wird mit `= expr` angegeben:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle ist keine registrierte Metafunktion"}

`@llm_oracle` ist in `verum_ast::meta_fn::REGISTRY` nicht registriert. In
gewöhnlicher Ausdrucksposition wird der Aufruf eines unbekannten `@name(...)`
mit `error<E0410>: unknown meta-function` zurückgewiesen. Innerhalb eines
`tactic`-Rumpfs (wie etwa `core/math/tactics.vr`, das `TacticProp` verwendet)
wird der Rumpf ohne Typprüfung geparst. Lesen Sie den obigen Block als die
beabsichtigte Form einer Orakel-Taktik; die Parameter-Kind-Tabelle unten bleibt
davon unberührt.
:::

| Parameter-Kind | Bedeutung                                                   |
|----------------|-------------------------------------------------------------|
| `Expr`         | Beliebiger Ausdruck — unverändert gebunden, in den Rumpf substituiert |
| `Type`         | Ein Typausdruck                                             |
| `Tactic`       | Eine Taktik höherer Ordnung (eine Taktik, die Taktiken entgegennimmt) |
| `Hypothesis`   | Ein einfacher Bezeichner, der auf eine Hypothese im Gültigkeitsbereich verweist |
| `Int`          | Ein Ganzzahlliteral                                         |
| `Prop`         | Eine erstklassige Proposition                               |
| *jeder Typ*    | Beliebiger typisierter Parameter — `Float`, `List<T>`, `Maybe<U>`, … |

### Strukturierte Taktikrümpfe {#structured-tactic-bodies}

Taktikrümpfe sind nicht nur Folgen von Kombinatoren — sie können
lokalen Zustand durchreichen und nach Werten verzweigen:

- `let name: T = expr;` — lokale Bindung, analog zu Leans monadischem
  `let x ← …`. Der gebundene Wert steht dem Rest der Taktiksequenz
  zur Verfügung.
- `match scrutinee { P => tactic, … }` — mustergesteuerte Verzweigung;
  jeder Zweig ist ein vollständiger Taktikausdruck.
- `if cond { t1 } else { t2 }` — bedingte Taktikausführung.
- `fail("reason")` — bricht diesen Beweiszweig mit einer Diagnose ab; speist
  umschließende `try`/`first`-Kombinatoren zur Wiederherstellung.

### Grammatik {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Spickzettel: Wann zu welcher Taktik greifen {#cheat-sheet-when-to-reach-for-which}

| Zielart                                     | Erster Versuch  | Rückfalloption     |
|---------------------------------------------|-----------------|--------------------|
| Triviale Gleichheit                         | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| Lineare Ganzzahlarithmetik                  | `omega`         | `smt`              |
| Polynomidentität                            | `ring`          | `field`, `smt`     |
| Vorzeichenbehaftete Ganzzahlinduktion       | `induction`     | `auto` auf jeder erzeugten Verpflichtung |
| Einmalige Fallunterscheidung                | `cases`         | `blast`            |
| Umschreiben mit bekanntem Lemma             | `rewrite`       | `simp_with([...])` |
| Benannte Definition expandieren             | `unfold`        | `simp`             |
| Unbekannt — allgemeine SMT-Theorie          | `smt`           | `auto`             |
| Kubischer Pfad / HoTT                       | `cubical`       | —                  |
| Kategorien- / Funktor- / Monadengesetz      | `category_simp` | `category_law`     |
| „Ich habe einen Zeugen“                     | `exact`         | `apply`            |
| „Allquantoren und Implikationen eliminieren“| `intros`        | `auto`             |
| Unbekannt — einfach die Engine versuchen lassen | `auto`      | `smt`, `blast`     |

## Siehe auch {#see-also}

- **[Beweis-DSL](/de/docs/language/proof-dsl)** — `theorem`/`lemma`/`axiom`-Deklarationen,
  `calc`, strukturierte Beweise.
- **[verification/smt-routing](/de/docs/verification/smt-routing)** — wie
  `smt` zwischen einem einzelnen Adapter und einem Portfolio wählt.
- **[verification/cubical-hott](/de/docs/verification/cubical-hott)** —
  die `cubical`-Taktik im Detail.
- **[cookbook/calc-proofs](/de/docs/cookbook/calc-proofs)** — `calc`-Ketten-Beispiele.