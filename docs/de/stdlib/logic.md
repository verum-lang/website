---
sidebar_position: 6
title: logic
description: "Modallogik (Kripke) und lineare Logik — die Metatheorie hinter Session-Typen, Capabilities und affinen Modifikatoren."
status: regression-only
locale: "de"
canonicalId: "stdlib/logic"
canonicalSha256: "82bdd1dc9b4588ca"
slug: "/de/docs/stdlib/logic"
---

# `core.logic` — Modale und lineare Logik {#core-logic-modal-and-linear-logic}

Termalgebren für zwei logische Systeme, die als Metatheorie von Verum dienen:

- **Kripke-Modallogik** (`kripke.vr`) — Welten, Erreichbarkeit,
  `□ / ◇`-Modalitäten. Wird zum Schließen über zustandsabhängige
  Eigenschaften sowie vom Sicherheits-/Capability-Verifier verwendet.
- **Lineare Logik** (`linear.vr`) — multiplikative / additive /
  exponentielle Junktoren. Wird für Linearitätsanalysen, Session-Typen
  und affine / lineare Modifikatoren verwendet.

Der meiste Benutzercode importiert dieses Modul niemals direkt. Die Module existieren,
damit die *Spezifikationen*, auf die sich der Verum-Compiler stützt, selbst
in Verum ausgedrückt, vom Compiler beweisbar und für beweisintensiven
Benutzercode verfügbar sind, der über diese Systeme schließen möchte.

| Datei       | Inhalt                                                              |
|-------------|---------------------------------------------------------------------|
| `kripke.vr` | `World`, `KripkeEdge`, `KripkeFrame`, `ModalForm`, `WorldFact`, `Valuation`, `evaluate` |
| `linear.vr` | `LinForm` + Smart-Konstruktoren + Dualitäten + Prädikate            |

---

## Kripke-Semantik — `kripke.vr` {#kripke-semantics-kripke-vr}

### Rahmen {#frames}

```verum
public type World       is { id: Text };
public type KripkeEdge  is { from: World, to: World };
public type KripkeFrame is { worlds: List<World>, edges: List<KripkeEdge> };

// Smart-Konstruktoren
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

Ein **Kripke-Rahmen** (Kripke Frame) ist eine Menge von Welten zusammen mit einer binären
Erreichbarkeitsrelation. Modalformeln werden **an einer Welt** ausgewertet.

### Bewertungen {#valuations}

```verum
public type WorldFact  is { world_id: Text, atom: Text, truth: Bool };
public type Valuation  is { facts: List<WorldFact> };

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
    | Atom    { name: Text }                               // Aussagenlogisches Atom p
    | Not     { inner: Heap<ModalForm> }                   // ¬φ
    | And     { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Or      { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Implies { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Box     { inner: Heap<ModalForm> }                   // □φ — notwendigerweise
    | Diamond { inner: Heap<ModalForm> };                  // ◇φ — möglicherweise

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

| Klasse | Axiom         | Erreichbarkeitseinschränkung                  |
|--------|---------------|-----------------------------------------------|
| K      | (keines)      | Keine Einschränkung — Basis-Modallogik.       |
| T      | □p → p        | Reflexiv — jede Welt sieht sich selbst.       |
| B      | p → □◇p       | Symmetrisch.                                  |
| 4      | □p → □□p      | Transitiv. S4 = T + 4.                        |
| 5      | ◇p → □◇p      | Euklidisch.                                   |
| S5     | (T + B + 4)   | Äquivalenzrelation — universell.              |

Der Capability-Verifier von Verum verwendet **S4**, um über
monoton wachsende Evidenz zu schließen.

### Beispiel {#example}

```verum
mount core.logic.kripke.{world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate};

let source = world("w0");
let target = world("w1");
let model = frame([source.clone(), target.clone()], [edge(source.clone(), target.clone())]);
let v = valuation([world_fact(&target, "p", true)]);
let atom = modal_atom("p");
let necessary = modal_box(modal_atom("p"));

assert(evaluate(&necessary, &model, &v, &source));
assert(!evaluate(&atom, &model, &v, &source));
assert(evaluate(&atom, &model, &v, &target));
```

---

## Lineare Logik — `linear.vr` {#linear-logic-linear-vr}

### Junktoren {#connectives}

```verum
type LinForm is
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
lin_atom(name: Text) -> LinForm

lin_tensor(a: LinForm, b: LinForm) -> LinForm
lin_par(a: LinForm, b: LinForm) -> LinForm
lin_with(a: LinForm, b: LinForm) -> LinForm
lin_plus(a: LinForm, b: LinForm) -> LinForm

lin_of_course(a: LinForm) -> LinForm
lin_why_not(a: LinForm) -> LinForm

lin_dual(a: LinForm) -> LinForm

// Abgeleiteter Junktor
lin_lolli(a: LinForm, b: LinForm) -> LinForm
    // A ⊸ B := A^⊥ ⅋ B  (lineare Implikation)
```

---

## Prädikate {#predicates}

```verum
public fn is_unrestricted(f: LinForm) -> Bool;
    // true genau dann, wenn f die Form !A hat — beliebig duplizierbar

public fn is_weakenable(f: LinForm) -> Bool;
    // true genau dann, wenn f die Form !A hat — beliebig verwerfbar
```

Eine Aussage ist standardmäßig **linear** (muss genau einmal verwendet werden).
Die Modalitäten `!` / `?` lockern dies:
- `!A` ist stets wiederverwendbar und verwerfbar.
- `?A` ist das Dual — die „Versprechens“-Seite.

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
let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
let g = lin_to_nnf(f);
// g ≡ lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
assert(lin_is_nnf(g));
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

Jeder Aufruf entleiht die Formel und das Modell, sodass dieselbe Formel über
Welten hinweg geprüft und mit anderen Formeln verglichen werden kann. Strukturelle Gleichheit vergleicht
Operatoren, Atome und geordnete Kindknoten. Semantische Äquivalenz prüft Wahrheitswerte
an jeder Welt im übergebenen Modell.

`valid_in_frame` hebt das weltbezogene `evaluate` auf eine rahmenweite
Aussage („gilt an jeder Welt“). Die fünf Rahmeneigenschafts-Prädikate
entsprechen den Modalaxiomen in der obigen Tabelle — die Prüfung
`is_reflexive(f) && is_transitive(f) && is_symmetric(f)` bildet die Brücke
von `evaluate` zu „dieser Rahmen ist ein S5-Modell“.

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
// Eine Ressource, die entweder gelesen oder beschrieben werden kann, aber nur einmal.
let read_or_write = lin_with(
    lin_atom("ReadDB"),
    lin_atom("WriteDB"),
);

// Äquivalent zu Verums:
//   Database with [Read] & Database with [Write]

// Ihr Dual:
let req = lin_dual(read_or_write);
// = ReadDB^⊥ ⊕ WriteDB^⊥  — „Versprechen, entweder eine Lese- oder eine Schreibanfrage zu erfüllen“
```

---

## Siehe auch {#see-also}

- **[concurrency → Session-Typen](/de/docs/stdlib/concurrency#session-types-session-vr)** — die Deutung von Kanalprotokollen in der linearen Logik.
- **[Sprache → Typen → affine Typen](/de/docs/language/types#affine-types)** — die benutzerseitigen `affine`-/`linear`-Modifikatoren.
