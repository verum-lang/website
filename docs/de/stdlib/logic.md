---
sidebar_position: 6
title: logic
description: "Modallogik (Kripke), lineare Logik und Separationslogik — die Metatheorie hinter Session-Typen, Capabilities, affinen Modifikatoren und Heap-Form-Schließen."
status: partial
status_detail: "core-tests/logic/linear ist unter dem Interpreter stabil; core-tests/logic/kripke und core-tests/logic/separation verfügen über partielle Interpreter-Abdeckung; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/de/docs/stdlib/logic"
---

# `core.logic` — Modale, lineare und Separationslogik {#core-logic-modal-and-linear-logic}

Termalgebren für drei logische Systeme, die als Metatheorie von Verum dienen:

- **Kripke-Modallogik** (`kripke.vr`) — Welten, Erreichbarkeit,
  `□ / ◇`-Modalitäten. Wird zum Schließen über zustandsabhängige
  Eigenschaften sowie vom Sicherheits-/Capability-Verifier verwendet.
- **Lineare Logik** (`linear.vr`) — multiplikative / additive /
  exponentielle Junktoren. Wird für Linearitätsanalysen, Session-Typen
  und affine / lineare Modifikatoren verwendet.
- **Separationslogik** (`separation.vr`) — heap-förmige Aussagen,
  separierende Konjunktion, Hoare-Tripel und Heap-Capability-Stufen für
  zustandsbehaftete Verifikation.

Der meiste Benutzercode importiert dieses Modul niemals direkt. Die Module existieren,
damit die *Spezifikationen*, auf die sich der Verum-Compiler stützt, selbst
in Verum ausgedrückt, vom Compiler beweisbar und für beweisintensiven
Benutzercode verfügbar sind, der über diese Systeme schließen möchte.

| Datei           | Inhalt                                                                                                                      |
|-----------------|-----------------------------------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate`, Rahmenprädikate, Graph-Ansicht-Helfer |
| `linear.vr`     | `LinForm`, Smart-Konstruktoren, Strukturprädikate, NNF-Normalisierer, strukturelle Hilfsfunktionen                          |
| `separation.vr` | `HeapPredicate`, `HoareTriple`, `Capability`, Smart-Konstruktoren, Klassifikationsprädikate                                 |

### Ein Logik-Submodul wählen {#choosing-a-logic}

| Submodul | Junktoren / Kernobjekte | Hauptanwendung in Verum |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | Zustandsabhängige Eigenschaften, Capability-Erreichbarkeit, Modale Rahmenaxiome |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, lineare Negation) | Ressourcenverbrauch, `affine`/`linear`-Schließen, Session-Typen |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | Disjunkte Heap-Footprints, Zeigereigentümerschaft, zustandsbehaftete Verifikation |

## Schnellstart {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Kripke-Semantik — `kripke.vr` {#kripke-semantics-kripke-vr}

### Rahmen {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// Smart-Konstruktoren
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Ein **Kripke-Rahmen** (Kripke Frame) ist eine Menge von Welten zusammen mit einer binären
Erreichbarkeitsrelation. `World`, `KripkeEdge` und `KripkeFrame` implementieren
alle `Clone`. Modalformeln werden **an einer Welt** ausgewertet. Das Modul
stellt außerdem Konvertierungshelfer für Graph-Ansichten (`kripke_edge_to_graph`,
`kripke_edges_as_graph` und `kripke_out_edges`) bereit, die Kripke-Kanten auf
`core.collections.graph.Edge<World, ()>` projizieren.

### Bewertungen {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

Verwenden Sie `world_fact`, um einem Atom an einer bestimmten Welt einen Wahrheitswert zuzuweisen.
Ein fehlender Fakt wird zu `false` ausgewertet.

### Formeln {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // Aussagenlogisches Atom p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — notwendigerweise
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — möglicherweise

// Smart-Konstruktoren — verpacken Kindknoten in Heap<ModalForm>
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### Auswertung {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` ist wahr an `w` genau dann, wenn φ an **jeder** von `w` aus
  erreichbaren Welt wahr ist.
- `◇φ` ist wahr an `w` genau dann, wenn φ an **mindestens einer** von `w` aus
  erreichbaren Welt wahr ist.

### Rahmenklassen {#frame-classes}

| Klasse | Axiom         | Erreichbarkeitseinschränkung                        |
|--------|---------------|-----------------------------------------------------|
| K      | (keines)      | Keine Einschränkung — Basis-Modallogik.             |
| D      | □p → ◇p       | Seriell — jede Welt sieht mindestens eine Welt.     |
| T      | □p → p        | Reflexiv — jede Welt sieht sich selbst.             |
| B      | p → □◇p       | Symmetrisch.                                        |
| 4      | □p → □□p      | Transitiv. S4 = T + 4.                              |
| 5      | ◇p → □◇p      | Euklidisch.                                         |
| S5     | (T + B + 4)   | Äquivalenzrelation — universell.                    |

Der Capability-Verifier von Verum verwendet **S4**, um über
monoton wachsende Evidenz zu schließen.

### Beispiel {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## Lineare Logik — `linear.vr` {#linear-logic-linear-vr}

### Junktoren {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // Aussagenlogisches Atom
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — multiplikative Konjunktion („MTensor“, um Kollision mit `math.tensor.Tensor` zu vermeiden)
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — multiplikative Disjunktion
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — additive Konjunktion („wähle eines“)
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — additive Disjunktion („eines von“)
    | OfCourse { inner: Heap<LinForm> }                                // !A      — Exponential (wiederverwendbar)
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — Exponential-Dual
    | One                                                               // 1       — multiplikatives Einselement
    | Bottom                                                            // ⊥       — ⅋-Einselement
    | Top                                                               // ⊤       — &-Einselement
    | Zero                                                              // 0       — ⊕-Einselement
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — involutive Negation
```

---

## Smart-Konstruktoren {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// Abgeleiteter Junktor: A ⊸ B := A^⊥ ⅋ B (lineare Implikation)
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## Prädikate {#predicates}

```verum
// Wahr genau dann, wenn f OfCourse (!A), WhyNot (?A) oder Top (⊤) ist —
// erlaubt in der klassischen linearen Logik sowohl Abschwächung als auch Kontraktion.
public fn is_unrestricted(f: LinForm) -> Bool;

// Delegiert an is_unrestricted(f); klassifiziert dieselben drei Formen.
public fn is_weakenable(f: LinForm) -> Bool;
```

Eine Aussage ist standardmäßig **linear** (muss genau einmal verwendet werden).
In `core.logic.linear` liefern sowohl `is_unrestricted` als auch `is_weakenable`
für dieselben drei Formen `true`:
- `!A` (`OfCourse`) — Exponentialmodalität, die Abschwächung und Kontraktion erlaubt.
- `?A` (`WhyNot`) — duale Exponentialmodalität, die Abschwächung und Kontraktion erlaubt.
- `⊤` (`Top`) — additive Wahrheit, die jeden umgebenden Kontext absorbiert.

`One` (`1`), `Bottom` (`⊥`), `Zero` (`0`), bloße Atome und alle anderen
Junktoren liefern `false`.

---

## De-Morgan-Dualitäten {#de-morgan-dualities}

Die lineare Logik besitzt über `(·)^⊥` eine perfekte Dualität:

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## NNF-Normalisierer + strukturelle Hilfsfunktionen {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` schreibt jede Formel in **Negationsnormalform** um —
  jeder `Dual`-Konstruktor umschließt ausschließlich ein `Atom`; jeder andere
  Junktor erscheint mit positiven (nicht dualisierten) Argumenten. Die
  Funktion wendet die obigen De-Morgan-/Involutivitäts-Ersetzungen an.
  Idempotent: `lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`.
- `lin_is_nnf` ist das Nachbedingungsprädikat.
- `lin_eq` ist **strukturelle** Gleichheit auf dem Konstruktorbaum
  (`LinForm` hat keine Binder). Für semantische Äquivalenz normalisieren
  Sie zuerst beide Seiten mit `lin_to_nnf`.
- `lin_size` zählt Nicht-Blatt-Junktoren (jeder binäre Junktor
  trägt 1 bei; jede unäre Modalität trägt 1 bei; Atome /
  Einselemente tragen 0 bei). Nutzen Sie dies als Terminierungsmetrik für
  die Beweissuche.
- `lin_atom_count` — Anzahl der `Atom`-Blätter.

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g entspricht lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## Rahmengültigkeit + Axiom-Korrespondenzprädikate (Kripke) {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // Axiom D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // Axiom T
public fn is_transitive(f: KripkeFrame) -> Bool;   // Axiom 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // Axiom B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // Axiom 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`, `valid_in_frame` und `semantically_equivalent` entleihen Formel
und Modell (`&KripkeFrame`, `&Valuation`, `&ModalForm`), sodass dieselbe
Formel über Welten hinweg geprüft und mit anderen Formeln verglichen werden
kann. Strukturelle Gleichheit (`PartialEq` / `Eq` auf `ModalForm`) vergleicht
Operatoren, Atome und geordnete Kindknoten. Semantische Äquivalenz prüft
Wahrheitswerte an jeder Welt im übergebenen Modell.

`valid_in_frame` hebt das weltbezogene `evaluate` auf eine rahmenweite
Aussage („gilt an jeder Welt“). Die Rahmeneigenschafts-Prädikate (`is_serial`,
`is_reflexive`, `is_transitive`, `is_symmetric`, `is_euclidean` und `is_s5`)
nehmen `KripkeFrame` als Wert entgegen und entsprechen den Modalaxiomen in der
obigen Tabelle — die Prüfung `is_s5(f)` (reflexiv, transitiv und symmetrisch)
identifiziert ein S5-Modell.

---

## Separationslogik — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` stellt die aussagenlogische Oberfläche für das
Schließen über Heap-Formen bereit: leerer Heap (`emp`), einzelnes Zeigt-auf
(`addr ↦ value`), separierende Konjunktion (`P ∗ Q`), heap-stabile Konjunktion
(`P ∧ Q`), reine Aussagen, benannte Prädikate, Hoare-Tripel und
Heap-Capability-Stufen.

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read` liefert `true` für `Read`, `Write` und `Own`, und `false` für
  `NoCap`. `can_write` liefert nur für `Write` und `Own` `true`.
- `is_pure` liefert `true` für `HeapPredicate.Pure` sowie rekursiv für
  `HeapPredicate.And`, wenn beide Konjunkte rein sind.
- `linear_to_separation` ist derzeit ein Platzhalter, der stets `Maybe.None`
  zurückgibt.

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## Verbindung zum Typsystem von Verum {#connection-to-verum-s-type-system}

- **Affine Typen** (`type affine T is …`) entsprechen Aussagen
  ohne `!`/`?`-Modalitäten, aber mit Abschwächung (können verworfen werden).
- **Lineare Typen** (`type linear T is …`) entsprechen strikt linearen
  Aussagen (genau einmal).
- **Session-Typen** werden als Aussagen der linearen Logik kodiert — `Send`
  wird zu `!`, `Recv` wird zu `?`, `Offer` wird zu `&`, `Select`
  wird zu `⊕`.
- **Kontext-Capabilities** (`Database with [Read]`) verwenden die Teilmengenordnung,
  die durch `&` der linearen Logik induziert wird.

---

## Beispiel {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // Eine Ressource, die entweder gelesen oder beschrieben werden kann, aber nur einmal.
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Äquivalent zu Verums:
    //   Database with [Read] & Database with [Write]

    // Ihr Dual: ReadDB^⊥ ⊕ WriteDB^⊥
    // („Versprechen, entweder eine Lese- oder eine Schreibanfrage zu erfüllen“)
    let _req = lin_dual(read_or_write);
}
```

---

## Siehe auch {#see-also}

- **[concurrency → Session-Typen](/de/docs/stdlib/concurrency#session-types-session-vr)** — die Deutung von Kanalprotokollen in der linearen Logik.
- **[Sprache → Typen → affine Typen](/de/docs/language/types#affine-types)** — die benutzerseitigen `affine`-/`linear`-Modifikatoren.
