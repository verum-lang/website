---
sidebar_position: 46
title: "core.types — Fortgeschrittene Typsystem-Primitive"
description: "Polymorphe Kinds, Quantitative Typentheorie (QTT) und Zweistufige Typentheorie (2LTT) — das forschungsnahe Vokabular, auf dem die Verifikationsschicht und höherkindige Bibliotheken aufbauen."
status: partial
status_detail: "core-tests/types/poly_kinds ist unter dem Interpreter vollständig; core-tests/types/qtt und core-tests/types/two_level verfügen über partielle Interpreter-Abdeckung für QTT- und 2LTT-Datenoberflächen; native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/de/docs/stdlib/types"
---

# `core.types` — Fortgeschrittene Typsystem-Primitive {#core-types-advanced-type-system-primitives}

Dieses Modul bildet die benutzerseitige Oberfläche der fortgeschrittenen
Typsystem-Mechanik des Compilers. Es stellt drei orthogonale Vokabulare bereit:

| Submodul | Theorie | Primärzitat |
|-----------|--------|------------------|
| `core.types.poly_kinds` | Polymorphe Kinds + Kind-Unifikation | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Quantitative Typentheorie (ressourcenbewusst) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Zweistufige Typentheorie (Phasentrennung) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` re-exportiert zudem die kuratierten Haupttypen und -funktionen
aller drei Submodule auf oberster Ebene (sodass
`mount core.types.{Kind, Quantity, Layer};` direkt funktioniert), neben vom
Compiler injizierten Kurzform-Primitivaliasen (`U8`, `I32`, `F64`, …).

Der Großteil von Anwendungscode berührt diese Module nie — sie sind das
Vokabular für Erweiterungen der formalen Verifikation, ressourcenbewusste
Bibliotheken und Autoren mehrstufiger Makros. Alle anderen bleiben eine Ebene
höher in `core.base.*`, wo `Maybe`, `Result`, `List`, `Iterator`, `Heap` und
`Shared` bereits die ergonomische Oberfläche liefern.

## Ein Typentheorie-Submodul wählen {#choosing-a-type-theory-submodule}

| Bedarf | Verwenden | Primäre Oberfläche |
| --- | --- | --- |
| Höherkindige Protokollinferenz und Kind-Unifikation (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Ressourcen-Multiplizität zur Kompilierzeit, lineare Leaks und Aliasing-Prüfungen | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Phasentrennung zwischen kubischen/HoTT-fibranten Typen und strikten UIP- / `@meta`-Stufen | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Alltägliche Anwendungsdatenstrukturen und Ownership | [`core.base`](/de/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Kernel-verifizierte Beweiszertifikate und kubische HoTT-Konstruktionen | [`core.proof`](/de/docs/stdlib/proof), [`core.math`](/de/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Schnellstart {#quick-start}

Ressourcen-Multiplizitätsregeln direkt über `core.types.qtt` prüfen:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Beziehung zum Compiler {#relationship-to-the-compiler}

Jedes Submodul in `core.types.*` ist das **quellseitige Spiegelbild** des
entsprechenden Compilermoduls in `verum_types`, API-parallel gehalten, sodass
Werkzeuge im Benutzerraum (Makrobibliotheken, typisierte DSLs, Beweisgerüste)
mit genau denselben Algebren arbeiten können, die der Compiler durchsetzt:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (Kind-Inferenz während  │
│                          │      │   der Typprüfung)        │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (Stufentrennung)        │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — Polymorphe Kinds {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner auf Kind-Ebene: Kind-Variablen, drei Kind-Konstruktoren
(`Type`, `Constraint`, `→`) und erststufige Kind-Unifikation nach Robinson mit
Occurs-Check. Spiegelt `verum_types::poly_kinds`, das Kinds für
benutzerdeklarierte generische Typen, Protokolle und höherkindige Parameter
inferiert.

### Oberfläche {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // der Protokoll-Constraint-Kind
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, quantifizierbar

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` implementiert `Clone`, `PartialEq`, `Eq`, `Display` und `Debug`.
`KindError` implementiert `PartialEq`, `Eq`, `Display` und `Debug`.

### Unifikation {#unification}

Der vollständige erststufige Unifikator nach Robinson ist Teil dieses Moduls
und liefert `Result<KindSubst, KindError>` — `Result.Ok(subst)` mit der
allgemeinsten Substitution, die `a ≡ b` herstellt, oder einen strukturierten
`KindError` (`Mismatch` oder `OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

Der Occurs-Check schließt Zyklen wie `α ~ * → α` aus, die sonst zu einem
unendlichen Kind expandieren würden. `kind_apply` durchläuft ein Kind und
ersetzt jedes in `s` enthaltene `KVar` (idempotent, sobald die Substitution in
Normalform vorliegt), und `kind_compose(s1, s2)` berechnet `s2 ∘ s1` (erst `s1`,
dann `s2` anwenden).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Komfort-Hilfsfunktionen {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — jedes Blatt ist `KType` / `KConstraint`; nirgends ein
  `KVar`. Produktive Form nach Abschluss der Inferenz.
- `kind_arity` — Anzahl der `KArrow`-Ebenen auf dem rechten Rückgrat.
  `Type` hat Stelligkeit 0; `Type → Type → Type` hat Stelligkeit 2.
- `apply_args` — unifiziert eine Liste von Argument-Kinds der Reihe nach
  entlang des Pfeil-Rückgrats und liefert
  `Result.Ok(KindApplication { result, bindings })` oder
  `Result.Err(KindError.OverApplication { .. })` bzw. einen Unifikationsfehler.
- `free_vars` — sammelt das deduplizierte `Set<Text>` aller freien
  `KVar`-Namen in `k`.

### Typische Konsumenten {#typical-consumers}

- **Höherkindige Protokolle**: `type Functor is protocol { type F<_>; … };` —
  der Typparameter `F<_>` wird mit dem Kind `* → *` inferiert.
- **Protokollhierarchien** über Typkonstruktoren: z. B. erfordert
  `Monad<M<_>>`, das `Applicative<M<_>>` erweitert, für `M` in beiden das Kind
  `* → *`.
- **Heterogene Container**: `HList` / `HMap` kodieren ihre Element-Kind-Liste
  auf Kind-Ebene und unifizieren die Kinds pro Element gegen `* → *`, wenn der
  Container über seine Elemente abbildet.

## `core.types.qtt` — Quantitative Typentheorie {#core-types-qtt-quantitative-type-theory}

Jede Bindung trägt eine *Quantität* — ein Element des Ressourcen-Halbrings
`{0, 1, ω}`, erweitert um beschränkte affine Zählungen `AtMost { n }`
(gelöscht / linear / uneingeschränkt / höchstens `n`). Das Typsystem setzt
diese Zählungen zur Kompilierzeit durch und verhindert *Ressourcenlecks* (eine
lineare Bindung wird nullmal verwendet) sowie *Aliasing-Verletzungen* (eine
lineare Bindung wird zweimal verwendet).

### Oberfläche {#surface-1}

```verum
public type Quantity is
    | Zero                            // gelöscht (nur zur Kompilierzeit)
    | One                             // genau einmal zur Laufzeit
    | Many                            // uneingeschränkte Wiederverwendung
    | AtMost { public n: Int{>= 0} }; // affin (höchstens n Verwendungen)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Sequentielle Komposition (Summe der Verwendungen über `let`-Sequenzierung).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Multiplikative Komposition (Skalierung unter λ-Bindern).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Subquantitätsordnung: Zero ≤ One ≤ AtMost(n) ≤ Many (für n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

Die Algebra:

| Operation | Neutrales Element | Absorbierendes Element | Hinweis |
|-----------|----------|-----------|------|
| `add_quantity` | `Zero` | `Many` | sequentieller `let`-Fluss (sättigt bei `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | Skalierung unter λ (`Many × Zero == Zero`) |
| `is_sub` | reflexiv, antisymmetrisch, transitiv | — | steuert Quantitäts-Koersion |

`normalize_quantity` kollabiert `AtMost { n: 0 }` zu `Zero` und
`AtMost { n: m }` für `m > QTT_SATURATION` zu `Many`, hält aber
`AtMost { n: 1 }` von `One` getrennt (da `AtMost { n: 1 }` null Verwendungen
zulässt, während `One` genau eine verlangt).

`add_quantity` ist sequentielle Komposition: Wenn eine Bindung durch zwei
aufeinanderfolgende Schritte fließt, wird die beobachtete Nutzung summiert.
`mul_quantity` skaliert unter einem Binder: Wird ein Parameter in einem Rumpf
`outer`-mal verwendet und trägt der gebundene Wert die Quantität `inner`,
beträgt seine effektive Nutzung pro Aufrufstelle `outer × inner`. Beide
Operationen sättigen bei `QTT_SATURATION` (`1 << 30`) zu `Many`, sodass die
`Int{>= 0}`-Verfeinerung auf `AtMost.n` niemals überläuft.

### Nutzungsnachverfolgung {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding` und `QttViolation` implementieren
`PartialEq`, `Eq`, `Clone`, `Display` und `Debug` (`UsageCount` implementiert
zusätzlich `Copy`). `UsageMap` lässt bewusst `Eq` und `Display` weg, weil die
Iteration über Map-Einträge keine kanonische Reihenfolge besitzt — prüfen Sie
Zählwerte über `usage_of`.

- `merge_sequential` summiert Nutzungszähler punktweise über aufeinanderfolgende
  Anweisungen (`stmt1; stmt2`).
- `merge_branches_max` bildet das punktweise Maximum über alternative
  Kontrollflusszweige (`if`/`else`, `match`-Zweige).
- `check_binding` prüft eine einzelne Bindung gegen einen beobachteten Zählwert;
  `check_usage` prüft die gesamte `List<TrackedBinding>` eines Geltungsbereichs
  gegen eine `UsageMap` und liefert alle Verstöße in Deklarationsreihenfolge.

`check_binding` normalisiert zunächst die deklarierte Quantität und wendet dann
an:

| deklariert | beobachtet | Urteil |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — eine gelöschte Bindung hat die Laufzeit erreicht |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | beliebig | `None` |

`One` mit `observed != 1` erzeugt zwei unterschiedliche Verstöße: Null
Verwendungen ergeben `UnderUse`, und zwei oder mehr ergeben `OverUse` (mit dem
beobachteten Zählwert).

### Typische Konsumenten {#typical-consumers-1}

- **Datei-Handles, Sockets, Kanäle** — lineare Bindungen verhindern
  Use-after-close, doppeltes Schließen und Lecks ohne Schließen.
- **One-Shot-Kanäle** (`oneshot.Sender`) — die `send`-Operation konsumiert den
  Sender mit Quantität `One`.
- **Capability-Tokens** — Geheimnisse, sitzungsgebundene Autorisierung,
  kryptographische Nonces; die Quantität `Zero` macht reine Beweis-Tokens nach
  der Verifikation löschbar.

Siehe [`language/linearity`](/de/docs/language/linearity) für die
Oberflächensyntax, die auf QTT aufbaut (die Typmodifikatoren `affine` und
`linear`).

## `core.types.two_level` — 2LTT-Phasentrennung {#core-types-twolevel-2ltt-phase-separation}

Voevodsky und die Gruppe um Annenkov–Capriotti–Kraus–Sattler stratifizieren
Universen in zwei Schichten:

- **Fibrant** — unterstützt HoTT / kubische Typentheorie; UIP gilt *nicht*;
  Pfade sind erstklassige Objekte.
- **Strict** — erfüllt das Prinzip der Eindeutigkeit von Identitätsbeweisen
  (UIP); Gleichheit ist entscheidbar; keine Pfadberechnung.

Die Standardbibliotheks-Oberfläche spiegelt `verum_types::two_level`, sodass
Werkzeuge Universumsschichten modellieren und die einseitige Koersionsregel
durchsetzen können.

### Oberfläche {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / kubisch — UIP gilt nicht
    | Strict;                         // UIP gilt — entscheidbare Gleichheit

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // Striktheits-Kontagion
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // Fold mit neutralem Element Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse` und `LayerVerdict` implementieren `PartialEq`,
`Eq`, `Clone`, `Display` und `Debug`. `Layer` implementiert außerdem `Copy` und
`Ord` (`Layer.Fibrant < Layer.Strict`, passend zu `layer_flows_to`).

### Die zwei Invarianten {#the-two-invariants}

1. **Schichtfluss** — `Fibrant ≼ Strict`. Ein fibrantes Universum lässt sich
   auf derselben Ebene *in* ein striktes Universum koerzieren, aber nicht
   umgekehrt. `universe_coerces_to` erzwingt dies mit einer Anforderung an
   gleiche Ebenen (an der Schichtgrenze findet kein Ebenenwechsel statt).
2. **Striktheits-Kontagion** — trägt eine beliebige Komponente eines Summen-,
   Produkt- oder Σ-Typs die `Strict`-Schicht, trägt das Ganze `Strict`.
   `layer_mix` ist kommutativ und berechnet das Supremum (Join) im Verband
   `Strict > Fibrant`; `layer_mix_all` faltet eine Liste von Schichten mit dem
   neutralen Element `Layer.Fibrant`.

### Korrektheits-Gate {#soundness-gate}

`check_layer_flow(actual, expected)` gibt genau dann `LayerVerdict.LayerOk`
zurück, wenn das tatsächliche Universum legal dort erscheinen darf, wo
`expected` gefordert wird. Die beiden Fehlermodi werden getrennt ausgewiesen,
damit Diagnosen zwischen „falsche Universumsebene“ (`LevelMismatch`) und
„Versuch, einen strikten Typ dort zu verwenden, wo ein fibranter gefordert war“
(`StrictInFibrant`) unterscheiden können.

### Typische Konsumenten {#typical-consumers-2}

- **Verfeinerungstypen** — Verfeinerungsprädikate werden in der `Strict`-Schicht
  ausgewertet (Indexarithmetik terminiert und respektiert UIP). Fibrante Werte
  können über `universe_coerces_to` auf derselben Ebene in `Strict`-Kontexte
  koerziert werden, während `check_layer_flow` verhindert, dass rein strikte
  Gleichheiten zurück in fibrante Pfadberechnungen lecken.
- **Kubische HoTT-Standardbibliothek** (`core.math.hott`, `core.math.cubical`) —
  Pfadtypen, `transport`, `hcomp` und `Glue` leben in `Fibrant`; das
  Einmischen eines `Strict`-Typs in eine fibrante Definition wird als
  `StrictInFibrant` abgefangen.
- **Metaprogrammierungsphasen** — mehrstufige `@meta`-Reduktionen laufen in
  `Strict` (entscheidbare Gleichheit zur Kompilierzeit), sauber getrennt von
  fibrantem Laufzeit- oder pfadpolymorphem Code.

## Wie diese drei zusammenwirken {#how-these-three-interact}

Die drei Vokabulare sind bewusst orthogonal:

| | Kind | Quantität | Schicht |
|-|------|----------|-------|
| Was es parametrisiert | Typkonstruktoren | Bindungen | Universen |
| Beispiele | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Geprüft bei | Typinferenz | Nutzungsanalyse | Universumsflussprüfung |

Eine Bindung kann gleichzeitig alle drei Annotationen tragen. Beispielsweise hat
ein lineares Datei-Handle, das in einer verfeinerungstypisierten Funktion
innerhalb eines fibranten Universums verwendet wird:

- Kind `*` (der Typ ist ein gewöhnlicher Typ auf Wertebene).
- Quantität `One` (das Handle wird genau einmal verwendet — schreiben, dann schließen).
- Schicht `Fibrant` (das Universum der umschließenden Funktion nimmt an der
  Homotopiestruktur des Moduls teil).

Die drei Prüfungen sind unabhängig und kommutieren — der Compiler führt zuerst
die Kind-Inferenz aus (sie bestimmt, ob Typen wohlgeformt sind), danach die
QTT-Nutzungsanalyse und anschließend die Schichtflussprüfung. Ein Fehler in
jeder Phase wird als eigenständige Diagnose gemeldet.

## Wann man hierher greifen sollte {#when-to-reach-here}

Aus Anwendungscode fast nie. Bibliotheken, die Folgendes benötigen:

- **Höherkindiger Protokoll-Dispatch über andere Kinds als `Type`** — z. B. ein
  generisches `Traversable`, das über das Container-Kind abstrahiert.
- **Lineare Ressourcenverfolgung über `affine`-Typen hinaus** — z. B. ein
  session-typisiertes Protokoll, bei dem pro Zustand genau eine Nachricht
  gesendet werden muss.
- **Mehrstufige Berechnung**, bei der Kompilierzeitwerte andere
  Universumsschichten haben als fibrante Typen — z. B. ein kompilierter
  regulärer Ausdruck, dessen Kompilierzeit-Darstellung in `Strict` lebt und
  dessen Laufzeitschnittstelle durch Schichtfluss getrennt ist.

…ziehen diese Module heran. Alle anderen bleiben eine Ebene höher in
`core.base.*`.

## Siehe auch {#see-also}

- [`language/dependent-types`](/de/docs/language/dependent-types) — wie Σ-, Π-
  und Pfadtypen mit diesen Primitiven zusammenwirken.
- [`language/linearity`](/de/docs/language/linearity) — die Oberflächensyntax,
  die `core.types.qtt` nutzt.
- [`verification/cubical-hott`](/de/docs/verification/cubical-hott) — die
  Beweis-DSL der fibranten Schicht.
- [`language/meta/overview`](/de/docs/language/meta/overview) — mehrstufige /
  zweistufige Metaprogrammierung.
