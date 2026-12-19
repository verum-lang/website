---
sidebar_position: 3
title: Auswertung
description: Call-by-Push-Value-Termalgebra — Grundlagen für Effekte und Auswertungsstrategien.
status: regression-only
locale: "de"
canonicalId: "stdlib/eval"
canonicalSha256: "37707d28933641dc"
slug: "/de/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Termalgebra für **Call-by-Push-Value** (CBPV) — Levys vereinheitlichendes
Rahmenwerk zwischen Call-by-Value und Call-by-Name. Dieses Modul ist die
benutzerseitige Oberfläche für den CBPV-Analysekern in
[`verum_types.cbpv`](/de/docs/architecture/crate-map); die Rust-Crate führt
die Reduktion aus, dieses Verum-Modul stellt Ihnen die syntaktische Algebra
bereit.

Verwenden Sie dieses Modul, um:

- CBPV als Kalkül zu studieren.
- Zwischen CBV- und CBN-Programmen zu übersetzen.
- IRs zu bauen, die eine prinzipiengeleitete Behandlung von
  verzögerten (Thunk) / erzwungenen (Force) Berechnungen erfordern.
- Eigenschaften von Übersetzungen zur Effektverfolgung zu verifizieren.

## Warum CBPV? {#why-cbpv}

CBPV trennt Syntax in **Werte** (Values) und **Berechnungen** (Computations):

- Ein **Wert** ist rein, kopierbar und löschbar. Funktionen, Variablen,
  numerische Literale, Thunks — alles Werte.
- Eine **Berechnung** ist eine potenziell effektbehaftete Aktion. Sie **muss**
  sequenziert werden, um einen Wert zu liefern; sie kann nicht beiläufig
  dupliziert werden.

Diese Aufteilung gibt Effekten und Auswertungsstrategie einen klaren Platz.
Call-by-Value und Call-by-Name lassen sich beide als CBPV kodieren:

- CBV = „jedes Argument ist eine `return V`-Berechnung“.
- CBN = „jedes Argument ist ein `thunk (return V)`-Wert“.

CBPV ist die Zwischendarstellung der Wahl, wenn man gleichzeitig auf
Lazyness und Striktheit achtet — weshalb Verums Compiler es nutzt, um
`pure`-Funktionen zu analysieren, gestuften Meta-Code zu senken und
`Async` / `IO`-Trennung zu verifizieren.

## Modulstruktur {#module-shape}

| Datei      | Inhalt                                                                            |
|------------|-----------------------------------------------------------------------------------|
| `cbpv.vr`  | `CbpvKind`, `CbpvTerm`, Smart-Konstruktoren, Art-Prädikat, Kanonizitätsprädikat |

## Arten (Kinds) {#kinds}

```verum
public type CbpvKind is Value | Computation;
```

Jeder CBPV-Term hat genau eine Art. Die Kenntnis der Art eines Terms
ermöglicht es dem Compiler, Unsinn wie das direkte Erzwingen einer
Berechnung oder das Zurückgeben eines als Thunk gekapselten Werts als
Wert abzulehnen.

## Terme {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (C)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // C to x. C'     (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // C V            (C)
```

- `Var` — Variablenreferenz (**Wert**).
- `Lam` — Funktionsabstraktion (**Berechnung**). Anders als im gewöhnlichen
  λ-Kalkül ist ein Lambda eine Berechnung, kein Wert, da das Erzwingen
  seinen Rumpf ausführt.
- `Thunk` — ausgesetzte Berechnung, als Wert gehalten.
- `Return` — hebt einen Wert in eine triviale Berechnung.
- `SeqTo` — Sequenzierung: Produzenten ausführen, seinen zurückgegebenen
  Wert binden, mit dem Rumpf fortfahren.
- `Force` — einen Thunk ausführen.
- `App` — eine Funktionsberechnung auf ein Wertargument anwenden.

## Smart-Konstruktoren {#smart-constructors}

Bevorzugen Sie diese gegenüber rohen Variantenkonstruktoren — sie
verpacken Kindknoten in `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm
```

## Prädikate {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Gibt die syntaktische Art von `t` zurück. Schlägt nie fehl — jeder
wohlgeformte Term hat eine eindeutige Art.

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")),      CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Ein Term ist **kanonisch**, wenn er in Normalform vorliegt: `Var`, `Lam`,
`Thunk` oder `Return(V)`, wobei `V` selbst kanonisch ist. Kanonische
Terme sind Werte, die ein Beobachter ohne weitere Reduktion inspizieren
kann.

```verum
assert(cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Reduktionsregeln {#reduction-rules}

```
(λx. C) V                     ↦   C[x := V]                         (β)
force (thunk C)               ↦   C                                  (force/thunk)
(return V) to x. C            ↦   C[x := V]                         (bind)
```

Diese drei Regeln sind für reines CBPV vollständig. Effekte erweitern sie —
eine reale Implementierung fügt Regeln für `IO`, `State` und Ähnliches hinzu;
die obige reine Algebra ist das, worauf Verums `pure`-Prüfer arbeitet.

## Substitutions- und Reduktionsoberfläche {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

- `cbpv_substitute` ist **einfangfrei** (capture-avoiding): Beim Abstieg
  unter einen Binder, der eine freie Variable der Ersetzung einfangen
  würde, wird der Binder in einen frischen Namen α-umbenannt.
- `cbpv_step` gibt den Term in beiden Zweigen (`Stepped` / `Normal`)
  zurück, sodass Iteration kein Clone erfordert — der ADT trägt
  `Heap<CbpvTerm>`-Kindknoten und Eigentümerschaft wird durch die Schleife
  durchgereicht.
- `cbpv_normalise(t, gas)` treibt den Kleinschritt-Reduzierer mit einem
  festen Schrittbudget bis zu einem Fixpunkt. Gibt `(final_term, steps_used)`
  zurück; `steps_used < gas` bedeutet, dass eine Normalform erreicht wurde,
  `steps_used == gas` bedeutet, dass das Budget bei einer nicht-terminierenden
  Reduktion erschöpft wurde (z. B. `ω = thunk (force x)`).
- `cbpv_alpha_eq` vergleicht zwei Terme bis auf konsistente Umbenennung
  gebundener Variablen über tiefenverfolgende Umbenennungskontexte
  (De-Bruijn-Level-Ansatz).

```verum
let prog   = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                      cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Ausgearbeitetes Beispiel — CBV- vs. CBN-Kodierung {#worked-example-cbv-vs-cbn-encoding}

Betrachten Sie den Ausdruck `(λx. x + x) (1 + 2)`.

### CBV-Kodierung (Argument ist ein `return V`) {#cbv-encoding-argument-is-a-return-v}

```verum
// Quelle: (λx. x + x) (1 + 2)
// CBV:    (1 + 2) to y. (λx. x + x) y

let arg = cbpv_return(/* 1 + 2 kodiert */);
let fn_ = cbpv_lam("x", /* x + x */);

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_, cbpv_var("y")));
```

Das Argument wird **zuerst ausgewertet**, dann gebunden, dann an die
Funktion übergeben.

### CBN-Kodierung (Argument ist ein `thunk (return V)`) {#cbn-encoding-argument-is-a-thunk-return-v}

```verum
// CBN:    (λx. (force x) + (force x)) (thunk (return (1 + 2)))

let arg  = cbpv_thunk(cbpv_return(/* 1 + 2 */));
let fn_  = cbpv_lam(
    "x",
    /* cbpv_force(x) + cbpv_force(x) — verwendet x zweimal, führt erneut aus */
);

let program = cbpv_app(fn_, arg);
```

Unter CBN ist das Argument ausgesetzt; jede Verwendung von `x` im
Funktionsrumpf erzwingt den Thunk erneut — die Berechnung von `1 + 2`
läuft zweimal.

CBPV macht beide Formen syntaktisch explizit. Der Compiler kann eine
der beiden Kodierungen wählen — oder eine Analyse kann pro Aufruf
entscheiden, welche schneller ist.

## Verwendung durch den Verum-Compiler {#use-by-the-verum-compiler}

Der Compiler bildet Konstrukte auf Benutzerebene zur Verifikation auf CBPV ab:

- `pure fn`-Rumpf → eine reine CBPV-Berechnung.
- `async fn`-Rumpf → eine CBPV-Berechnung mit `IO`/`Async`-Effekten.
- `@const expr` → eine zur Kompilierzeit ausgewertete CBPV-Berechnung.
- `fn*`-Generator-Yields → CBPV `SeqTo` mit einem fortsetzbaren Binder.

Die Abbildung wird nicht als Benutzer-API offengelegt — dieses Modul ist
die *Termalgebra*, die diese Übersetzungen erzeugen.

## Einschränkungen {#limitations}

Das Modul ist bewusst minimal gehalten:

- Kein Reduzierer — verwenden Sie `cbpv_is_canonical` + Pattern-Matching,
  um bei Bedarf einen schrittweisen Reduzierer zu steuern.
- Keine Typurteile — die vorgesehene Verwendung erfolgt nach der
  Typprüfung (der Rust-Kern verifiziert bereits die Arten).
- Keine Effektschicht — Verum verfolgt Seiteneffekte über aus dem Code
  inferierte BERECHNUNGSEIGENSCHAFTEN, nicht über CBPV-Operatoren und
  nicht über ein Effektsystem.

## Verhältnis zu `core.control` {#relationship-to-core-control}

Beide Module legen Termalgebren für Kontrollfluss-Studien offen:

| Modul              | Kalkül                                         |
|--------------------|------------------------------------------------|
| `core.control`     | Begrenzte Fortsetzungen (Shift/Reset).         |
| `core.eval`        | Call-by-Push-Value (CBPV).                     |

Sie sind **orthogonal** — jedes eignet sich für eine andere Art semantischer
Untersuchung. CBPV ist die kanonische Heimat für monadische Semantik und
Effektanalyse; Shift/Reset ist die kanonische Heimat für ausdrucksstarken
Kontrollfluss (Koroutinen, Backtracking, Handler).

## Siehe auch {#see-also}

- **[`stdlib/control`](/de/docs/stdlib/control)** — begrenzte
  Fortsetzungen.
- **[Funktionen → Modifikatoren](/de/docs/language/functions#function-modifiers)**
  — `pure` verwendet das reine CBPV-Fragment.
- **[Architektur → Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**
  — wo CBPV in das Lowering passt.
- Aufsatz: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
