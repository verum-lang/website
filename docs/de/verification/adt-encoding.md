---
sidebar_position: 8
title: "Algebraische Datentypen"
description: "Verum-Dokumentation: Algebraische Datentypen."
locale: "de"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/de/docs/verification/adt-encoding"
---

# Algebraische Datentypen {#algebraic-data-types}

Verums Verifikationsschicht kodiert deklarierte Variantentypen
(`type T is A | B | C;`) über zwei komplementäre Familien von
SMT-Axiomen: **paarweise Disjunktheit** und **Vollständigkeit**.
Zusammen liefern sie der SMT-Schicht vollständige Informationen über
die Bewohner der Variantensorte, ohne einen eigenen ADT-Datentyp in
den Solver-Kontext einzuführen — die Kodierung stützt sich
vollständig auf uninterpretierte Integer-Konstanten, sodass jede
SMT-Abfrage in einer Theoriekombination bleibt, mit der die Backends
gut umgehen können.

Diese Seite beschreibt die Kodierung, die von ihr unterstützten
Aussagen sowie die Axiome, die der Verifier in Ihrem Auftrag ausgibt.

## Schnellstart {#quick-start}

Definieren Sie einen Summentyp (`Shape`) und eine reine erschöpfende Match-Funktion
(`shape_weight`), deren Konstruktoren und Projektionen sich sauber in
algebraische SMT-Datentypen übersetzen lassen:

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## Der Kodierungsvertrag {#the-encoding-contract}

Für jede Variantendeklaration auf Modulebene

```verum
public type Color is Red | Green | Blue;
```

gibt der Verifier — noch bevor ein Theorem im Modul geprüft wird —
zwei Familien von Fakten aus:

### 1. Paarweise Disjunktheit {#1-pairwise-disjointness}

Ein Axiom pro Paar verschiedener Konstruktoren:

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* Konstruktoren ergeben *N·(N−1)/2* Axiome. Diese werden in
`ProofSearchEngine::try_smt_discharge` zusammen mit benutzerdefinierten
`requires`-Klauseln und Stdlib-Invarianten gegenüber dem Solver
behauptet.

### 2. Vollständigkeit {#2-exhaustiveness}

Für jeden Theorem-Parameter `p: Color` wird die Hypothese

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

der Hypothesenmenge der Verifikationsverpflichtung hinzugefügt, bevor
das Ziel an den Solver gesendet wird. Kombiniert mit der paarweisen
Disjunktheit bedeutet dies, dass der Solver Folgendes weiß:

* `p` nimmt genau einen der deklarierten Konstruktorwerte an, und
* diese Werte sind paarweise verschieden.

Die Vollständigkeit wird pro Parameter ausgegeben — Parameter, die
nicht als Variantentyp typisiert sind, erhalten nichts Zusätzliches.

## Was Sie beweisen können {#what-you-can-prove}

Die Kodierung unterstützt jede Aussage, die sich über nullstellige
Varianten (Enums) formulieren lässt:

### Reflexivität und Identität {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Verschiedenheit {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Verwendet ein Disjunktheitsaxiom.

### Vollständigkeit {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

Verwendet die Vollständigkeitshypothese für `c`.

### Negationsbasierte Fallelimination {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Folgt aus der Vollständigkeit zusammen mit der `requires`-Klausel.

### Pattern-Matching über Varianten {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

Der Match-Übersetzer senkt das Konstrukt in eine `ite`-Kette ab und
nutzt die Disjunktheitsaxiome, um die Konstruktoridentität durch jeden
Zweig zu propagieren.

## Geltungsbereich und Grenzen {#scope-and-limits}

**Im Geltungsbereich** (vollständige Automatisierung):

* Nullstellige Varianten — `type T is A | B | C;` ohne Nutzlast.
* Paarweise Gleichheits- und Verschiedenheitsaussagen.
* Vollständigkeitsaussagen über deklarierte Konstruktoren.
* `match`-Ausdrücke mit Literal- oder Konstruktorreferenz-Diskriminatoren.
* Kombinationen der obigen Fälle — `requires`/`ensures`-Ketten,
  Konjunktionen, Disjunktionen, Implikationen.

**Aktuelle Einschränkungen** (nicht von der Kodierung nullärer Konstruktoren abgedeckt):

* Varianten mit Nutzlast-Argumenten — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  Die aktuelle Kodierung kann `Maybe.None != Maybe.Some` ausdrücken, da die
  Konstruktorreferenzen verschiedene SMT-Symbole sind, sie kann jedoch keinen
  Term `Maybe.Some(v)` zerlegen und über `v` schlussfolgern.
* Strukturelle Gleichheit modulo Konstruktorargumenten — also dass
  zwei `Cons(1, [2,3])`-Terme gleich sind, weil ihre Komponenten
  gleich sind.
* Induktive Rekursionsprinzipien — `∀c: T. P(c)` reduziert auf
  fallweises Schließen.

Verwenden Sie für solche Aussagen die Strategie `@verify(certified)`
oder einen `proof by induction`-Rumpf mit expliziten Fallrümpfen;
die zugrundeliegende Solver-Schicht verfügt über native
ADT-Datentypunterstützung (aktiviert über den SyGuS-Pfad bei
`@verify(synthesize)`). Zudem gibt Verum über den Typübersetzer echte
SMT-Datentypen für `Type::Variant` aus — jede Variante wird zu einem
Konstruktor mit nutzlasttypisierten Feldern, und strukturell
identische Variantentypen werden auf dieselbe Sorte gecacht.

## Wie die Registry befüllt wird {#how-the-registry-is-populated}

Zu Beginn jedes Beweisverifikationsdurchlaufs durchwandert
`proof_verification::variants::ProofVariants::collect` lokale und
öffentlich eingebundene `ItemKind::Type`-Deklarationen mit einem
`TypeDeclBody::Variant`-Rumpf; anschließend befüllt
`ProofVariants::register_theorems` die `ProofSearchEngine`:

1. **Lokale endliche nullstellige Varianten** (`FiniteVariant::from_declaration`
   mit `constructors.len() > 1`) werden über
   `engine.register_local_variant(finite)` registriert und liefern
   paarweise Konstruktordisjunktheit sowie geschlossene Vollständigkeit
   in jedem `try_smt_discharge`-Solver-Kontext.
2. **Andere Variantentypen** werden über
   `engine.register_variant_type(name, constructors)` registriert und vom
   Hypothesen-Elaborations-Pass konsultiert, sobald ein Theorem-Parameter
   als Variante typisiert ist.

Keine Stdlib-Hardcodierung — derselbe Mechanismus gilt ohne
Unterschied für benutzerdefinierte Typen, Stdlib-Typen (`Maybe`,
`Result`) und Typen aus externen Korpora.

## Korrektheit {#soundness}

Die Kodierung ist konstruktionsbedingt konservativ:

* Disjunktheitsaxiome besagen `T.A != T.B` — dies ist korrekt für jede
  Interpretation, die verschiedenen syntaktischen Konstruktoren
  verschiedene Werte zuordnet, was der deklarierten Semantik der
  Sprache entspricht.
* Vollständigkeitsaxiome formulieren eine Disjunktion über die
  deklarierten Konstruktoren — korrekt für jeden geschlossenen
  Variantentyp. Verum kennt auf dieser Ebene keine offenen oder
  erweiterbaren Varianten.
* Falsche Behauptungen schlagen fehl:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (ohne `Color.Blue`) meldet korrekterweise ein Gegenbeispiel
  `c = Color.Blue`.

Regressionstests zur Korrektheit falscher Theoreme prüfen, dass das Auslassen
eines beliebigen deklarierten Konstruktors zur Ablehnung der Verpflichtung mit
der fehlenden Variante als Gegenbeispiel führt.

## Implementierungshinweise {#implementation-pointers}

* Modul `proof_verification::variants` (`crates/verum_compiler/src/phases/proof_verification/variants.rs`):
  * `ProofVariants::collect(module, mounted)` — sammelt lokale und eingebundene Variantendeklarationen.
  * `ProofVariants::register_theorems(engine)` — registriert endliche lokale Varianten und Variantentypen in der Beweissuch-Engine.
  * `ProofVariants::register_reflection(registry)` — registriert Variantentypnamen für Verfeinerungsreflexion.
* Modul `proof_search`:
  * `ProofSearchEngine::register_local_variant` — Registrierung der Disjunktheit und Vollständigkeit endlicher Varianten.
  * `ProofSearchEngine::register_variant_type` — Varianten-Registry.
  * `try_smt_discharge` — Behauptungsstelle.
* Modul `translate`:
  * Der Feldzugriffs-Zweig unterscheidet `Type.Variant`
    (großgeschriebener Empfänger) vom Record-Feldzugriff, sodass beide
    Seiten von `c == Color.Red` dasselbe SMT-Symbol bezeichnen.

## Weiterführende Literatur {#further-reading}

* [SMT-Routing](smt-routing.md) — wie Solver-Adapter ausgewählt und
  angesteuert werden.
* [Verfeinerungsreflexion](refinement-reflection.md) — Entfaltung von
  Benutzerfunktionen auf Solver-Ebene.
* [Beweise](proofs.md) — Taktikoberfläche und Formen von Beweisrümpfen.
