---
sidebar_position: 27
title: Beweis-DSL
description: Theoreme, Lemmata, Taktiken und Kalkulationsbeweise in Verum.
locale: "de"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/de/docs/language/proof-dsl"
---

# Die Beweis-DSL {#the-proof-dsl}

Verums Beweis-DSL ist die sprachseitige Oberfläche für formale Verifikation
über Verfeinerungstypen und `ensures`-Klauseln hinaus. Sie ermöglicht es,
Theoreme direkt im Quelltext zu formulieren und zu beweisen, eigene Taktiken
zu schreiben und maschinell prüfbare Zertifikate zu extrahieren.

Diese Seite dokumentiert die Syntax und Semantik von `theorem`, `lemma`,
`axiom`, `corollary`, `tactic`, `calc` sowie strukturierten Beweisen
(`have`/`show`). Den Taktik-Katalog finden Sie unter
**[reference/tactics](/de/docs/reference/tactics)**. Wie die Engine ein
Backend auswählt, beschreibt
**[verification/smt-routing](/de/docs/verification/smt-routing)**.

:::caution{title="Ein tactic-Rumpf wird geparst, aber nicht geprüft"}

Namensauflösung und Typprüfung dringen nicht in einen
`tactic`-Rumpf vor. Dieselben zwei Zeilen werden innerhalb von `fn`
abgewiesen und innerhalb von `tactic` akzeptiert:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // akzeptiert, rc=0
    let best: Int = "not an int";                 // akzeptiert, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Nur syntaktische Fehler werden abgefangen — der Parser liest den Rumpf
durchaus. Ein fehlerfreies `verum check` über eine Datei mit einer Taktik
sagt daher nichts darüber aus, worauf sich der Taktik-Rumpf bezieht oder
ob seine Typen zusammenpassen. Betrachten Sie die Rümpfe auf dieser Seite
als Illustrationen der Form und erwarten Sie beim Schreiben eigener Taktiken
keine Unterstützung durch den Compiler.

:::

## Schnellstart {#quick-start}

Formulieren Sie ein `theorem` und ein `lemma`, die automatisch mit
`proof by auto` nachgewiesen werden, zusammen mit einer ausführbaren
`fn main()`, welche die Identitäten an konkreten ganzen Zahlen prüft:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Fünf Deklarationsformen {#five-declaration-forms}

### `theorem` — die kanonische Form {#theorem-the-canonical-form}

Ein Theorem ist eine benannte Aussage mit einem Beweis.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- Die Parameterliste gibt die allquantifizierten Variablen an.
- `requires` / `ensures` legen Vor- und Nachbedingungen fest.
- Folgt auf eine oder mehrere `ensures`-Klauseln ein `: P`, muss der Beweis unter denselben Annahmen jede Nachbedingung und `P` zeigen.
- Der `proof`-Rumpf ist der Beweisterm — ein Taktik-Ausdruck, ein expliziter
  Term oder ein strukturierter Block.

### `lemma` — Hilfsresultate {#lemma-auxiliary-results}

Syntaktisch identisch zu `theorem`; gedacht für Hilfssätze, die nur
innerhalb anderer Beweise genutzt werden. Lemmata nehmen an der
Taktiksuche (`auto`, `blast`, `smt`) teil, sofern ihr Name im Gültigkeitsbereich liegt.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — unbewiesene Annahmen {#axiom-unproven-assumptions}

Ein `axiom` stellt eine Aussage ohne Beweis auf. Der Compiler akzeptiert es;
die Verifikationsstrategie **certified** verweigert die Terminierung bei einem
Beweis, der transitiv von Axiomen abhängt (damit Axiomverwendung sichtbar und
auditierbar bleibt).

Der Rumpf eines Axioms ist seine behauptete Aussage — allquantifiziert
über die Parameter. `ensures` ist die kanonische Schreibweise dafür:

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  UND  0 + a == a  UND  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Semantik:

| Vorhandene Klauseln              | Behauptete Aussage                   |
|----------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`              | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`       | `R → E`                              |
| `requires R₁, …, Rₖ` (Altform)   | `R₁ ∧ … ∧ Rₖ` (wie ensures behandelt) |
| Keine                            | `true`                               |

Sparsam verwenden — jedes Axiom ist ein Leck im Vertrauensmodell.

#### Axiome auf Protokollebene {#protocol-level-axioms}

Axiome können im Rumpf eines Protokolls stehen. Sie werden Teil der
**Theorie** des Protokolls — jeder `implement`-Block für dieses Protokoll
trägt für jedes Axiom eine Beweisverpflichtung und erzwingt damit die
modelltheoretische Lesart eines Protokolls:

> Ein Block `implement P for T` **ist** genau dann ein Modell der Theorie `P`,
> wenn jedes Axiom von `P` für die konkreten Operationen von `T` gilt.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

Bei der Verifikation instanziiert jeder Block `implement P for T` jedes Axiom
von `P` gegen die konkreten Operationen von `T` und prüft sie fail-closed:

- Explizite Klauseln `proof <name> by <tactic>;` innerhalb des
  `implement`-Blocks müssen einem deklarierten Axiom von `P` entsprechen
  (unbekannte Namen werden abgewiesen) und jedes Teilziel ohne unzulässiges
  `admit`/`sorry` schließen.
- Protokoll-Axiome ohne explizite `proof`-Klausel werden automatisch vom
  Verifikations-Backend (`auto`) entladen, wobei gesetzverletzende
  Implementierungen mit einem Gegenbeispiel widerlegt werden, statt sie
  stillschweigend zu akzeptieren.

### `corollary` — Folgerungen {#corollary-consequences}

Ein Korollar formuliert eine Folgerung als explizite Aussage oder Nachbedingung.
Sein Beweis nutzt dieselben geprüften Mechanismen wie ein Theorem oder Lemma;
der Name allein führt weder Annahmen noch eine Abhängigkeit von einer anderen
Deklaration ein.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — benutzerdefinierte Beweisstrategien {#tactic-custom-proof-strategies}

Eine benutzerdefinierte Taktik setzt bestehende Taktiken zu neuen zusammen:

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Benannte Taktiken können anschließend überall in `by`-Positionen auftreten:

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Taktiken sind **generisch**, **typisiert** und **strukturiert**. Eine einzelne
Taktikdeklaration kann:

- Typvariablen öffnen — `tactic category_law<C>() { … }`,
  aufgerufen mit `category_law<F.Source>()`;
- typisierte Parameter mit Standardwerten annehmen — `oracle(goal: Prop, confidence: Float = 0.9)`;
- `let`, `match`, `if`/`else` und `fail` im Rumpf für monadische Komposition
  und mustergesteuerte Beweissuche verwenden.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle ist keine registrierte Compiler-Metafunktion"}

Jedes `@name(...)` in Ausdrucksposition wird vor der Typinferenz gegen die
einzige Autorität `verum_ast::meta_fn::REGISTRY` geprüft. Da `@llm_oracle`
weder eine registrierte Compiler-Metafunktion noch eine im Gültigkeitsbereich
befindliche `meta`-Deklaration ist, wird ihr Aufruf in geprüftem Code direkt mit

    error<E0410>: unknown meta-function `@llm_oracle`

abgewiesen, statt als `Unit` typisiert oder zu `nil` abgesenkt zu werden
(Aufrufe einer nicht expandierten lokalen `meta`-Deklaration werden ähnlich
mit `error<E0441>` abgewiesen). Innerhalb eines `tactic`-Rumpfs dringt die
Typprüfung nicht in den Rumpf vor (wie oben erwähnt), sodass dort nur die
`E0410`-Warnung des Parsers greift. In `core/math/tactics.vr` trägt
`tactic oracle` `@verify(formal)` (kein `@cfg`-Feature-Gate) als
Vorlagen-Taktik. Lesen Sie den obigen Block als die beabsichtigte Form
einer Orakel-Taktik und nicht als ausführbaren Code.
:::

Siehe **[reference/tactics — Benutzerdefinierte Taktiken](/de/docs/reference/tactics#user-defined-tactics)**
für die vollständige Grammatik, die Tabelle der Parameterarten und die Kombinator-Referenz.

## Drei Formen von Beweisrümpfen {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

Die kompakte Form. Der Taktik-Ausdruck kann eine einzelne Taktik, eine
Sequenz (`t1; t2`) oder ein beliebiger Kombinator sein.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

Eine strukturierte Methode `proof by induction`, `proof by cases` oder
`proof by contradiction` besitzt ihre eigenen Zweigbeweise. Weitere Taktiken
nach einer solchen Methode werden abgewiesen: Keine nachfolgende Taktik darf
verworfen werden. Legen Sie Zweigbeweise innerhalb der Methode ab. Benannte
Eliminationstaktiken ohne Fallblock, wie `induction path; exact(base)`, bleiben
gewöhnliche Taktiksequenzen; die Unterstützung hängt vom gewählten
Beweis-Backend ab.

Die Beweissyntax wird geprüft, ohne übergebene Evidenz zu verwerfen. Starke
und wohlfundierte Induktion behalten ihre eigenständigen Methodenidentitäten;
wohlfundierte Induktion verlangt ihre `ordered_by`-Relation. Das Legacy-Taktik-Backend
weist beide Methoden ohne geprüfte Eliminator- und Wohlfundiertheits-Evidenz ab;
es ersetzt sie nicht durch gewöhnliche Induktion. Unbekannte Methodennamen
werden abgewiesen. Verschachtelte Methoden- oder Termrümpfe als einzelne
strukturierte Beweisschritte, `using`-Modifikatoren und nicht unterstützte
Taktik-Konfigurationsblöcke werden ebenfalls abgewiesen. Verwenden Sie
gewöhnliche typisierte Theoremparameter für benannte Hypothesen und formulieren
Sie die Konklusion eines Korollars explizit; `verum_fast_parser` weist ältere
`given`- und `from`-Klauseln ab (die nur noch in älteren Produktionen von
`grammar/verum.ebnf` vorkommen) und akzeptiert
`proof by cases on <expr> { case ... }`.

Typannotationen an `let`-Bindungen in strukturierten Beweisen bleiben im
Syntaxbaum erhalten. Diese Beibehaltung ist von der Verifikation getrennt: Das
Legacy-Taktik-Backend weist lokale Definitionen, existenzielle Zeugenextraktion
und musterbindende Operationen ab, weil es deren Gültigkeitsbereich, Typisierung
und Definiertheit nicht prüft. Es darf keinen berechneten Wert in eine
angenommene Aussage umwandeln oder eine Gleichung über einen bestehenden freien
Namen einführen. Die [Quelltext-Beweisprofile](../tooling/proof-repl.md) legen
fest, welche Formen geprüfte Zertifikate erzeugen.

### `proof = term` {#proof-term}

Ein Beweisterm — ein expliziter Ausdruck vom Typ der Aussage. Wird verwendet,
wenn bereits ein konstruktiver Zeuge (*Witness*) vorliegt.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

Beweisterme arbeiten nahtlos mit abhängigen Typen zusammen — der Rumpf ist
ein gewöhnlicher Ausdruck auf Typebene.

### Strukturierte Beweise — `proof { ... }` {#structured-proofs-proof}

Menschenlesbare, schrittweise Beweise, die Zwischenfakten benennen.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` prüft eine Zwischenaussage, bevor sie zum Kontext
  hinzugefügt wird. Eine ausgelassene Rechtfertigung gewährt keine Induktionshypothese.
- `show prop by ...` prüft eine formulierte Aussage; der umschließende Beweis
  muss außerdem seine eigene Konklusion abschließen.
- Eine bloße Taktik wird gegen das tatsächlich aktive Beweisziel geprüft. Ein
  Fehlschlag ist ein Fehler, selbst wenn eine andere Taktik das Theorem beweisen könnte.
- `obtain` wird geparst und vom Legacy-Backend abgewiesen, weil eine
  bereichsgebundene Zeugeneinführung nicht geprüft wird.

### Fallabdeckung und Induktionsverpflichtungen {#case-coverage-and-induction-obligations}

Bewachte Fälle beweisen zuerst, dass ihre Wächter den ursprünglichen Kontext
abdecken, und prüfen dann die ursprüngliche Konklusion unter jedem Wächter.
Muster- und `where`-Wächter werden konjunktiv verknüpft. Überlappende Wächter
sind erlaubt; fehlende Abdeckung nicht.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

Für das Legacy-Taktik-Backend verwendet Ganzzahl-Induktion drei
Verpflichtungen: Null, einen nichtnegativen Nachfolgerschritt und einen
nichtpositiven Vorgängerschritt. Für ein Theorem `H(n) → P(n)` lautet die
Schritthypothese `H(n) → P(n)`; die Vorbedingung wird am tatsächlichen Ziel
des Schritts geprüft. Dies deckt den gesamten mathematischen Ganzzahlbereich
einschließlich negativer Werte ab. Es begründet keine Entsprechung zu
Maschinenarithmetik fester Breite.

Erzeugte Induktionsverpflichtungen akzeptieren Wildcard-Zweige der Reihe nach.
Benannte Konstruktormuster erfordern typisierte Korrespondenzevidenz und werden
von diesem Backend abgewiesen. Ein vollständiges Beispiel finden Sie in
[der Taktik-Referenz](/de/docs/reference/tactics#induction-target). Das
Legacy-Backend meldet eine Taktik-/SMT-Entladung, kein erneut abgespieltes
natives Kernel-Zertifikat. Die Quelltext-Beweisprofile behalten ihre getrennten
unterstützten Fragmente und unabhängigen Replay-Anforderungen.

## Kalkulationsbeweise — `calc` {#calculational-proofs-calc}

Kette von Relationen, jeweils begründet, nützlich für algebraische Umformungen:

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

Die Relation kann eine beliebige aus `==`, `!=`, `<`, `<=`, `>`, `>=` sein.
Die Rechtfertigung jedes Schritts speist die benannte Taktik oder das Lemma.

## Taktik-Kombinatoren {#tactic-combinators}

Die Taktik-Grammatik unterstützt fünf Kombinatoren, mit denen Sie größere
Strategien aufbauen können:

| Kombinator                           | Bedeutung                                                       |
|--------------------------------------|-----------------------------------------------------------------|
| `t1 ; t2`                            | `t1` anwenden, dann `t2` auf die verbleibenden Ziele.           |
| `try { t } else { t2 }`              | `t` ausführen; bei Fehlschlag auf `t2` zurückfallen.            |
| `try { t }`                          | `t` ausführen; bei Fehlschlag nichts tun.                       |
| `repeat { t }`                       | `t` anwenden, bis es fehlschlägt, oder `repeat(n) { t }` beschränkt. |
| `first { t1 ; t2 ; t3 }`             | Das erste `t*` anwenden, das erfolgreich ist.                   |
| `all_goals { t }`                    | `t` auf jedes offene Ziel anwenden.                             |
| `focus(i) { t }`                     | `t` nur auf das *i*-te offene Ziel anwenden.                    |

Beispiel:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Katalog der eingebauten Taktiken {#built-in-tactic-catalogue}

Eine knappe Übersicht — Signaturen und Gegenbeispiele finden Sie unter
[reference/tactics](/de/docs/reference/tactics).

| Gruppe         | Taktiken                                                                |
|----------------|-------------------------------------------------------------------------|
| Trivial        | `trivial`, `assumption`, `contradiction`                                |
| Einführung     | `intro`, `intros`, `exact`, `apply`                                     |
| Vereinfachung  | `simp`, `unfold`, `rewrite`                                             |
| Arithmetik     | `omega` (Presburger), `ring` (kommutative Ringe), `field`               |
| Strukturell    | `induction`, `cases`, `blast`                                           |
| Automatisierung | `auto`, `smt`                                                          |
| Kubisch        | `cubical`                                                               |
| Kategorie      | `category_simp`, `category_law`, `descent_check`                        |

`auto` ist das Arbeitspferd — es kombiniert `simp`, `assumption` und eine
beschränkte Suche über Hypothesen und Lemmata im Gültigkeitsbereich.

`smt` delegiert an die SMT-Engine mit dem Backend, das den
**Capability-Router** gewinnt — siehe
[verification/smt-routing](/de/docs/verification/smt-routing).

## Zusammenspiel mit `@verify` {#interaction-with-verify}

Eine Funktion mit `@verify(formal)` und einer `ensures`-Klausel ist
äquivalent zur Erzeugung eines anonymen Theorems an der Funktionsgrenze:

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

ist für den Verifizierer dasselbe wie:

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

Wenn `@verify(formal)` fehlschlägt, können Sie in die explizite `theorem`-Form
wechseln, einen strukturierten Beweis schreiben und diagnostizieren, warum `auto`
das Beweisziel nicht schließen konnte.

### Platzierung von `@verify` bei Theoremen {#verify-placement-on-theorems}

Zusätzlich zur Deklarationsattribut-Platzierung vor `theorem` darf ein Attribut
auch **zwischen der Parameterliste und den Vertragsklauseln** stehen — diese
Schreibweise verwendet die HoTT- / ∞-Topos-Standardbibliothek:

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

Dieses Beispiel stammt aus dem Modul für Day-Faltung. Sein Vertrag prüft, dass
das Vertauschen der Prägarben das gespeicherte Basiskategorie-Handle bewahrt.

Der Parser fügt mitten in der Deklaration stehende `@attr(args)`-Attribute
zusammen mit vorangestellten Attributen in die Attributliste der Deklaration
ein, sodass die Verifikationszulassung den angeforderten Modus an beiden Stellen
identisch berücksichtigt (`formal | certified | runtime`).

## Quantoren {#quantifiers}

Quantor-Ausdrücke können überall dort stehen, wo ein Ausdruck erwartet wird —
in Spezifikationen, Verfeinerungen und Taktikargumenten.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

Dies sind durch Solver entladene Aussagen. Eine existenzielle Prämisse liefert
nur ihre angegebenen Einschränkungen: Die Existenz eines nichtnegativen Zeugen
impliziert nicht die Existenz eines Zeugen unterhalb einer beliebigen oberen
Schranke. Typisierte oder bewachte Quantoren können ebenfalls nicht gelöscht
werden, wenn ein Backend ein Lemma instanziiert.

Die vollständige Grammatik finden Sie unter [Quantoren](/de/docs/language/quantifiers).

## Vertrauensgrenzen und Zertifikate {#trust-boundaries-and-certificates}

Eine Verifikationsannotation fordert einen Modus an; sie ist kein Beleg dafür,
dass ein Beweis geprüft wurde. Solver-Entladung, native Beweisprüfung,
Fremdübersetzung und Übereinstimmung mit ausführbarem Code haben unterschiedliche
Vertrauensgrenzen.

Die [nativen Quelltextprofile](/de/docs/tooling/native-proof-replay) prüfen
unterstützte Quelltexturteile mit beiden nativen Prüferalgorithmen. Das logische
Profil bewahrt abhängige Typen und Identitätsbeweise; das Profil für endliche
Funktionen verbindet unterstützte Funktionsrümpfe, Hilfsaufrufe und Verträge.
Jedes Profil besitzt explizite Zulassungsgrenzen. Nicht unterstützte Syntax und
erschöpfte Ressourcen zählen nicht als bewiesene Aussagen. Unabhängiges
Lean-Replay liefert eine gesonderte Prüfung unterstützter Zertifikate, keinen
Beweis für den gesamten Rust-Compiler.

Der Projektexporter weist fremde Beweisziele ab, weil er keine vollständigen
typisierten Quelltextaussagen bewahrt. Es gibt keine unterstützte
Zertifikats-Abkürzung über `verum check --export-proofs`. Die beibehaltenen
Renderer-Komponenten bewahren unterstützte explizite Argumente und weisen
Beweisrümpfe ab, deren Aussagen, Bindungen oder generische Instanziierungen
sie nicht übersetzen können. Ein Fallback oder unfertiges Gerüst ist kein
Zertifikat. Siehe [Beweisexport](/de/docs/verification/proof-export) für die
Bedeutung von Artefakten und die Voraussetzungen für fremde Beweisziele.

## Siehe auch {#see-also}

- **[reference/tactics](/de/docs/reference/tactics)** — Taktik-Katalog.
- **[verification/gradual-verification](/de/docs/verification/gradual-verification)** — die vollständige Stufe-für-Stufe-Leiter.
- **[verification/smt-routing](/de/docs/verification/smt-routing)** — wie Solver-Adapter ausgewählt werden.
- **[verification/proofs](/de/docs/verification/proofs)** — ein ausgearbeitetes Tutorial.
- **[verification/cubical-hott](/de/docs/verification/cubical-hott)** — kubische
  Taktiken und Pfadtypen.
- **[language/quantifiers](/de/docs/language/quantifiers)** — `forall`, `exists`.
