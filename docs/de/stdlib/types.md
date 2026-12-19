---
title: "core.types — Fortgeschrittene Typsystem-Primitive"
description: "Polymorphe Kinds, Quantitative Typentheorie (QTT) und Zweistufige Typentheorie (2LTT) — das forschungsnahe Vokabular, auf dem die Verifikationsschicht und höherkindige Bibliotheken aufbauen."
status: regression-only
locale: "de"
canonicalId: "stdlib/types"
canonicalSha256: "24f98905f7122aca"
slug: "/de/docs/stdlib/types"
---

# `core.types` — Fortgeschrittene Typsystem-Primitive {#core-types-advanced-type-system-primitives}

Dieses Modul bildet die benutzerseitige Oberfläche der Forschungsmechanik des
Compilers. Es stellt drei orthogonale Vokabulare bereit:

| Submodul | Theorie | Primärzitat |
|-----------|--------|------------------|
| `core.types.poly_kinds` | Polymorphe Kinds + Kind-Unifikation | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Quantitative Typentheorie (ressourcenbewusst) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Zweistufige Typentheorie (Phasentrennung) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

Der Großteil von Anwendungscode berührt diese Module nie — sie sind das
Vokabular für Erweiterungen der formalen Verifikation, ressourcenbewusste
Bibliotheken und Autoren mehrstufiger Makros. Alle anderen bleiben eine Ebene
höher in `core.base.*`, wo `Maybe`, `Result`, `List`, `Iterator`, `Heap` und
`Shared` bereits die ergonomische Oberfläche liefern.

## Beziehung zum Compiler {#relationship-to-the-compiler}

`core.types.*` IST die maßgebliche Definition dieser Vokabulare; die
Compiler-Crate `verum_types` konsumiert die Deklarationen der
Standardbibliothek. Es gibt keine parallele hartcodierte Liste von Kinds,
Nutzungs-Tags oder Schichten in `verum_types` — eine Erweiterung der
Standardbibliothekstypen hier erweitert direkt die Inferenz und Prüfung des
Compilers.

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (Kind-Inferenz während  │
│                          │      │   der Typprüfung)        │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, add,         │─────▶│  ::qtt_usage             │
│   UsageCount, violation) │      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (Stufentrennung)        │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — Polymorphe Kinds {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner auf Kind-Ebene: Kind-Variablen, drei Kind-Konstruktoren
(`Type`, `Constraint`, `→`) und Kind-Unifikation mit Occurs-Check. Wird vom
Typechecker verwendet, wenn die Kinds benutzerdeklarierter Typkonstruktoren
(generischer Typen, Protokolle und höherkindiger Parameter) inferiert werden.

### Oberfläche {#surface}

```verum
public type Kind is
    | KType                                                    // *
    | KConstraint                                              // der Typklassen-Pfeil
    | KArrow { domain: Heap<Kind>, codomain: Heap<Kind> }      // K₁ → K₂
    | KVar { name: Text };                                     // κ, quantifizierbar

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;
```

### Unifikation {#unification}

Der vollständige erststufige Unifikator nach Robinson ist Teil dieses Moduls.
Er liefert ein `KindUnifyResult`, unterschieden in `KindOk { bindings:
List<KindBinding> }` (die allgemeinste Substitution, die `a ≡ b` herstellt)
oder `KindError { reason: Text }` (strukturelle Nichtübereinstimmung /
Occurs-Check-Fehler).

```verum
public fn kind_unify(a: Kind, b: Kind) -> KindUnifyResult;
public fn kind_apply(bindings: List<KindBinding>, k: Kind) -> Kind;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

Der Occurs-Check schließt Zyklen wie `α ~ * → α` aus, die sonst zu einem
unendlichen Kind expandieren würden. `kind_apply` durchläuft ein Kind und
ersetzt jedes `KVar`, für dessen Namen eine Bindung existiert — idempotent,
sobald die Substitution in Normalform vorliegt.

```verum
mount core.types.poly_kinds.{k_type, k_arrow, k_var, kind_unify};
```

| | |
|---|---|
| `// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *` |  |
| `let lhs = k_arrow(k_var("α"), k_type())` |  |
| `let rhs = k_arrow(k_type(), k_var("β"))` |  |
| `match kind_unify(lhs, rhs) {` |  |
| `KindUnifyResult.KindOk { bindings } => /* α ↦ *, β ↦ * */ ,` |  |
| `KindUnifyResult.KindError { reason } => panic(reason),` |  |
| `}` |  |

### Komfort-Hilfsfunktionen {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> KindUnifyResult;
public fn free_vars(k: Kind) -> List<Text>;
```

- `is_concrete` — jedes Blatt ist `KType` / `KConstraint`; nirgends ein
  `KVar`. Produktive Form nach Abschluss der Inferenz.
- `kind_arity` — Anzahl der `KArrow`-Ebenen auf dem rechten Rückgrat.
  `Type` hat Stelligkeit 0; `Type → Type → Type` hat Stelligkeit 2.
- `apply_args` — unifiziert eine Liste von Argument-Kinds der Reihe nach
  entlang des Rückgrats und gibt das Ergebnis-Kind unter der unifizierenden
  Substitution zurück. Meldet bei Überapplikation oder paarweiser
  Nichtübereinstimmung einen Fehler.
- `free_vars` — sammelt jeden `KVar`-Namen (mit Duplikaten; Aufrufer, die
  eine Menge benötigen, durchlaufen die Liste einmal).

### Typische Konsumenten {#typical-consumers}

- **Höherkindige Protokolle**: `protocol Functor { type F<_>; … }` — der
  Typparameter `F<_>` wird mit dem Kind `* → *` inferiert.
- **Typklassen-Kohärenz** über Typkonstruktoren: z. B. erfordert
  `Monad<M<_>> extends Applicative<M<_>>` sowohl für `M` als auch hier das Kind `* → *`.
- **Heterogene Container**: `HList` / `HMap` kodieren ihre Element-Kind-Liste
  auf Kind-Ebene und unifizieren die Kinds pro Element gegen `* → *`, wenn der
  Container über seine Elemente abbildet.

## `core.types.qtt` — Quantitative Typentheorie {#core-types-qtt-quantitative-type-theory}

Jede Bindung trägt eine *Quantität* (*quantity*) — ein Element des Halbrings
`{0, 1, ω}` (gelöscht / linear / uneingeschränkt). Das Typsystem setzt diese
Zählungen zur Kompilierzeit durch und verhindert *Ressourcenlecks* (eine lineare
Bindung wird nullmal verwendet) sowie *Aliasing-Verletzungen* (eine lineare
Bindung wird zweimal verwendet).

### Oberfläche {#surface-1}

```verum
public type Quantity is
    | Zero                            // gelöscht (nur zur Kompilierzeit)
    | One                             // genau einmal zur Laufzeit
    | Many                            // uneingeschränkte Wiederverwendung
    | AtMost { n: Int{>= 0} };        // affin (höchstens n Verwendungen)

public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Sequentielle Komposition (Summe der Verwendungen über `let`-Sequenzierung).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Multiplikative Komposition (Skalierung unter λ-Bindern).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Subquantitätsordnung: Zero ≤ One ≤ AtMost(n) ≤ Many.
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```


Die Algebra:

| Operation | Neutrales Element | Absorbierendes Element | Hinweis |
|-----------|----------|-----------|------|
| `add_quantity` | `Zero` | `Many` | sequentieller `let`-Fluss |
| `mul_quantity` | `One`  | `Zero`/`Many` | Skalierung unter λ |
| `is_sub`       | reflexiv, antisymmetrisch, transitiv | — | steuert Quantitäts-Koersion |

`add_quantity` ist die Operation für sequentielle Komposition: Wenn eine Bindung
durch beide Zweige einer Sequenz fließt, wird die beobachtete Nutzung summiert.
`mul_quantity` wird für die Skalierung unter einem Binder verwendet — wenn ein
Parameter im Funktionsrumpf `outer`-mal verwendet wird und das gebundene Objekt
mit `inner` annotiert war, beträgt die effektive Nutzung dieses Objekts pro
Aufrufstelle `outer × inner`.

Die Implementierung ist total und die `AtMost`-Stufenleiter behält exakte
Zählwerte bei, statt vorzeitig auf `Many` zu kollabieren, was hilfreiche
Verfeinerungsrückmeldungen bewahrt.

### Nutzungsnachverfolgung {#usage-tracking}

```verum
public type UsageCount is { runtime: Int{>= 0} };
public type TrackedBinding is { name: Text, declared: Quantity };

// Beachten Sie die Schreibweise — OverUse / UnderUse — und dass nur OverUse
// die beobachtete Anzahl mitführt: Eine Unternutzung bedeutet „weniger als deklariert“,
// und die Deklaration erzählt bereits die ganze Geschichte.
public type QttViolation is
    | OverUse  { binding: Text, observed: Int, declared: Quantity }
    | UnderUse { binding: Text, declared: Quantity }
    | ErasedUsedAtRuntime { binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;
```

`check_binding` ist die atomare Abfrage pro Bindung, die der Compiler über
jeden Funktionsrumpf ausführt. Sie normalisiert zunächst die deklarierte Quantität
und liefert dann:

| deklariert | beobachtet | Urteil |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — eine gelöschte Bindung hat die Laufzeit erreicht |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | beliebig | `None` |

`One` mit `observed != 1` führt daher zu zwei UNTERSCHIEDLICHEN Verstößen, nicht
zu einem: Null Verwendungen sind eine Unternutzung (`UnderUse`) und zwei eine
Übernutzung (`OverUse`), und nur der Übernutzungs-Zweig trägt den Zählwert —
eine Unternutzung hat über die Deklaration hinaus nichts zu berichten.

### Typische Konsumenten {#typical-consumers-1}

- **Datei-Handles, Sockets, Kanäle** — lineare Bindungen verhindern
  Use-after-close, doppeltes Schließen und Lecks ohne Schließen.
- **One-Shot-Futures** (`oneshot.Sender`) — die `send`-Operation konsumiert den
  Sender mit Quantität `One`.
- **Capability-Tokens** — Geheimnisse, sitzungsgebundene Autorisierung,
  kryptographische Nonces; die Quantität `Zero` macht das Token nach der
  Verifikation löschbar.

Siehe [`language/linearity`](/de/docs/language/linearity) für die
Oberflächensyntax, die auf QTT aufbaut (den Modifikator `affine` und die
Protokollbeschränkung `linear`).

## `core.types.two_level` — 2LTT-Phasentrennung {#core-types-twolevel-2ltt-phase-separation}

Voevodsky und die Gruppe um Annenkov–Capriotti–Kraus–Sattler stratifizieren
Universen in zwei Schichten:

- **Fibrant** — unterstützt HoTT / kubische Typentheorie; UIP gilt *nicht*;
  Pfade sind erstklassige Objekte.
- **Strict** — erfüllt das Prinzip der Eindeutigkeit von Identitätsbeweisen
  (UIP); Gleichheit ist entscheidbar; keine Pfadberechnung.

Die Oberfläche in der Standardbibliothek lässt den Compiler entscheiden, in
welcher Schicht jedes Universum lebt, und setzt die einseitige Koersionsregel
durch.

### Oberfläche {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / kubisch — UIP gilt nicht
    | Strict;                         // UIP gilt — entscheidbare Gleichheit

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;   // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;         // Striktheits-Kontagion

public type StratifiedUniverse is {
    layer: Layer,
    level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { universe: StratifiedUniverse }
    | LevelMismatch { from_level: Int, to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

### Die zwei Invarianten {#the-two-invariants}

1. **Schichtfluss** — `Fibrant ≼ Strict`. Ein fibrantes Universum lässt sich
   auf derselben Ebene *in* ein striktes Universum koerzieren, aber nicht
   umgekehrt. `universe_coerces_to` erzwingt dies mit einer Anforderung an
   gleiche Ebenen (Schichten leben in einer stufengetrennten Sequenz; an der
   Schichtgrenze findet kein Ebenenwechsel statt).

2. **Striktheits-Kontagion** — trägt eine beliebige Komponente eines Summen-,
   Produkt- oder Σ-Typs die `Strict`-Schicht, trägt das Ganze `Strict`.
   `layer_mix` ist kommutativ und berechnet das Supremum (Join) im Verband
   `Strict > Fibrant`.

### Korrektheits-Gate {#soundness-gate}

`check_layer_flow(actual, expected)` gibt genau dann `LayerVerdict.LayerOk`
zurück, wenn das tatsächliche Universum legal dort erscheinen darf, wo
`expected` gefordert wird. Die beiden Fehlermodi werden getrennt ausgewiesen,
damit die Compiler-Diagnose zwischen „falsche Universumsebene“ und „Versuch,
einen strikten Typ dort zu verwenden, wo ein fibranter gefordert war“
unterscheiden kann.

### Typische Konsumenten {#typical-consumers-2}

- **Verfeinerungstypen** — Verfeinerungsprädikate werden in der `Strict`-Schicht
  ausgewertet (ihre Indexarithmetik muss terminieren und UIP respektieren).
  Über `core.types.two_level` hält der Compiler verfeinerungsnormalisierte
  Indizes aus der pfadpolymorphen Schicht heraus.
- **Kubische HoTT-Standardbibliothek** (`core.math.hott.*`) — Pfadtypen,
  `transport`, `hcomp`, `Glue` leben vollständig in `Fibrant`; Beweise, die aus
  Bibliotheken mit entscheidbarer Gleichheit (z. B. Lemmata über endliche
  Mengen) importiert werden, sind strikt und werden über `universe_coerces_to`
  hineinkoerziert.
- **Metaprogrammierungsphasen** — mehrstufige `@meta`-Ausdrücke leben in
  `Strict` (Reduktion zur Kompilierzeit respektiert UIP); das
  Laufzeit-Universum, das den expandierten Code beherbergt, ist `Fibrant`.

## Wie diese drei zusammenwirken {#how-these-three-interact}

Die drei Vokabulare sind bewusst orthogonal:

| | Kind | Quantität | Schicht |
|-|------|----------|-------|
| Was es parametrisiert | Typkonstruktoren | Bindungen | Universen |
| Beispiele | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Geprüft bei | Typinferenz | Nutzungsanalyse | Schichtflussprüfung |

Eine Bindung kann gleichzeitig alle drei Annotationen tragen. Beispielsweise hat
ein lineares Datei-Handle, das in einer verfeinerungstypisierten Funktion
innerhalb eines fibranten Universums verwendet wird:

- Kind `*` (der Typ ist ein gewöhnlicher Typ auf Wertebene).
- Quantität `One` (das Handle wird genau einmal verwendet — schreiben, dann schließen).
- Schicht `Fibrant` (das Universum der umschließenden Funktion nimmt an der
  Homotopiestruktur des Moduls teil).

Die drei Prüfungen sind unabhängig und kommutieren — der Compiler führt zuerst
die Kind-Inferenz aus (sie bestimmt, ob Typen überhaupt wohlgeformt sind),
danach die QTT-Nutzungsanalyse und anschließend die Schichtflussprüfung. Ein
Fehler in jeder Phase wird als eigenständige Diagnose gemeldet.

## Wann man hierher greifen sollte {#when-to-reach-here}

Aus Anwendungscode fast nie. Bibliotheken, die Folgendes benötigen:

- **Typklassen-Dispatch über andere Kinds als `Type`** — z. B. ein generisches
  `Traversable`, das über das Container-Kind abstrahiert.
- **Lineare Ressourcenverfolgung über `affine`-Typen hinaus** — z. B. ein
  session-typisiertes Protokoll, bei dem pro Zustand genau eine Nachricht
  gesendet werden muss.
- **Mehrstufige Berechnung**, bei der Kompilierzeitwerte andere Typen haben als
  Laufzeitwerte — z. B. ein kompilierter regulärer Ausdruck, dessen kompilierte
  Form in `Strict` und dessen Matcher in `Fibrant` lebt.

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