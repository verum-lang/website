---
sidebar_position: 3
title: Auswertung
description: Call-by-Push-Value-Termalgebra — Grundlagen für Berechnungseigenschaften und Auswertungsstrategien.
status: partial
status_detail: "Interpreter-Konformitätstests in core-tests/eval/cbpv decken die CbpvTerm-Algebra, Kind-Klassifizierung, das Prädikat für kanonische Werte, Capture-vermeidende Substitution, Kleinschritt-Reduktion, budgetierte Normalisierung und Alpha-Äquivalenz ab. Native AOT-Parität wird separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/de/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Termalgebra und Kleinschritt-Reduzierer für **Call-by-Push-Value** (CBPV) —
Levys vereinheitlichendes Rahmenwerk zwischen Call-by-Value und Call-by-Name.
Dieses Modul ist das benutzerseitige Spiegelbild des CBPV-Analysekerns in
[`verum_types::cbpv`](/de/docs/architecture/crate-map) und liefert die
syntaktische Algebra, die Klassifikation syntaktischer Kategorien,
Capture-vermeidende Substitution, Kleinschritt-Reduktion, budgetierte
Normalisierung und α-Äquivalenz in reinem Verum aus.

Verwenden Sie dieses Modul, um:

- CBPV als Kalkül zu studieren.
- Zwischen CBV- und CBN-Programmen zu übersetzen.
- IRs zu bauen, die eine prinzipiengeleitete Behandlung von
  verzögerten (Thunk) / erzwungenen (Force) Berechnungen erfordern.
- Eigenschaften von Übersetzungen für Auswertungsstrategien zu verifizieren.

## Warum CBPV? {#why-cbpv}

CBPV trennt Syntax in **Werte** (Values) und **Berechnungen** (Computations):

- Ein **Wert** ist rein, kopierbar und löschbar — Variablen, Lambdas und Thunks.
- Eine **Berechnung** ist eine potenziell effektbehaftete Aktion. Sie **muss**
  sequenziert werden, um einen Wert zu liefern; sie kann nicht beiläufig
  dupliziert werden.

Diese Aufteilung gibt der Auswertungsstrategie ein klares Zuhause.
Call-by-Value und Call-by-Name lassen sich beide in CBPV kodieren:

- CBV = Argumente zuerst über `SeqTo` auswerten, dann Werte übergeben.
- CBN = Argumente als `thunk (return V)`-Werte aussetzen und an jeder
  Verwendungsstelle mit `force` erzwingen.

CBPV ist die Zwischendarstellung der Wahl, wenn man gleichzeitig über Lazyness
und Striktheit argumentiert — weshalb Verums Compiler es nutzt, um
`pure`-Funktionen zu analysieren, gestuften Meta-Code zu senken und die
Trennung von `Async` / `IO` zu prüfen.

## Ein Auswertungsmodell wählen {#choosing-an-evaluation-model}

| Modell | Darstellung in `core.eval.cbpv` | Typische Verwendung |
|---|---|---|
| **Call-by-Value (CBV)** | Argumente über `SeqTo` sequenzieren, dann `CbpvKind.Value`-Terme übergeben | Strikte Auswertungssemantik und striktes IR-Lowering |
| **Call-by-Name (CBN)** | Argumente mit `Thunk(Return(V))` aussetzen und an jeder Verwendungsstelle mit `Force` erzwingen | Verzögerte Auswertungssemantik und nicht-strikte Übersetzungsbeweise |
| **Call-by-Push-Value (CBPV)** | Explizite Trennung von `CbpvKind.Value` und `CbpvKind.Computation` | Vereinheitlichte Analyse von strikter/verzögerter Mischung, Reinheit und gestufter Ausführung |
| **Abgegrenzte Fortsetzungen** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Modellierung von Effekt-Handlern und Kontrollflusskalkülen höherer Ordnung |

## Modulstruktur {#module-shape}

| Datei | Inhalt |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, Smart-Konstruktoren, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Schnellstart {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) reduziert in einem Schritt zu return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Sequenz-Bindung: (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Arten (Kinds) {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Jeder CBPV-Term besitzt eine eindeutige syntaktische Kategorie
(`CbpvKind.Value` oder `CbpvKind.Computation`). `CbpvKind` implementiert
`PartialEq`, `Eq`, `Display` und `Debug`.

## Terme {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

In der vereinheitlichten Kodierung von `core.eval.cbpv` teilen sich beide
syntaktischen Kategorien einen einzigen ADT, der durch `cbpv_kind_of`
klassifiziert wird:

- `Var` — Variablenreferenz (**Wert**).
- `Lam` — Lambda-**Wert**, dessen Rumpf eine Berechnung ist.
- `Thunk` — ausgesetzte Berechnung, verpackt als **Wert**.
- `Return` — hebt einen Wert in eine triviale **Berechnung**.
- `SeqTo` — Sequenzierungs-**Berechnung**: Produzenten ausführen, seinen
  zurückgegebenen Wert an `binder` binden, mit `body` fortfahren.
- `Force` — **Berechnung**, die eine als Thunk ausgesetzte Berechnung ausführt.
- `App` — **Berechnung**, die einen Funktionsterm auf ein Wertargument anwendet.

`CbpvTerm` implementiert `PartialEq`, `Eq`, `Display` und `Debug`. `PartialEq` /
`Eq` prüfen syntaktische Gleichheit; verwenden Sie `cbpv_alpha_eq` für
α-Äquivalenz.

## Smart-Konstruktoren {#smart-constructors}

Bevorzugen Sie diese gegenüber rohen Variantenkonstruktoren — sie
verpacken Kindknoten in `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Prädikate {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Gibt die syntaktische Kategorie von `t` zurück. Schlägt nie fehl — jeder
wohlgeformte Term hat eine eindeutige Art (`Var`, `Lam`, `Thunk` →
`CbpvKind.Value`; `Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Gibt `true` zurück, wenn `t` ein **kanonischer Wert** ist — konkret `Lam` oder
`Thunk` (keine uninstanziierte `Var` und kein Berechnungsknoten wie `Return`,
`SeqTo`, `Force` oder `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Reduktionsregeln {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Diese drei Regeln sind für reines CBPV vollständig. `cbpv_step` wendet sie auf
oberster Ebene und unterhalb von Kongruenzen an (unter `Force`, unter dem
Produzenten von `SeqTo`, unter `App`-Operanden sowie unter `Return`).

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

`CbpvStep` implementiert `PartialEq`, `Eq`, `Display` und `Debug`.

- `cbpv_occurs_free` prüft, ob `name` frei in `t` vorkommt (nicht durch ein
  umschließendes `Lam.param` oder `SeqTo.binder` gebunden).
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
  gebundener Variablen mithilfe eines parallelen Scope-Stacks.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Ausgearbeitetes Beispiel — CBV- vs. CBN-Kodierung {#worked-example-cbv-vs-cbn-encoding}

Betrachten Sie die Anwendung einer Funktion `f` auf eine Argumentberechnung `arg`.

### CBV-Kodierung (Argument zuerst über `SeqTo` auswerten) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

Der Argumentproduzent läuft **zuerst**, bindet seinen zurückgegebenen Wert an
`y` und übergibt `y` anschließend an `fn_val`.

### CBN-Kodierung (Argument als `Thunk` aussetzen) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

Unter CBN ist das Argument als Thunk ausgesetzt; jedes `cbpv_force` auf `x` im
Funktionsrumpf führt die ausgesetzte Berechnung erneut aus.

CBPV macht beide Formen syntaktisch explizit, sodass Analysen strikte und
verzögerte Auswertung einheitlich untersuchen und transformieren können.

## Verwendung durch den Verum-Compiler {#use-by-the-verum-compiler}

Der Compiler bildet Konstrukte auf Benutzerebene in `verum_types::cbpv` für die
Auswertungsreihenfolge-Analyse auf CBPV ab:

- `pure fn`-Rumpf → eine reine CBPV-Berechnung.
- `async fn`-Rumpf → eine CBPV-Berechnung mit `IO`/`Async`-Eigenschaften.
- `@const`-Ausdrücke → zur Kompilierzeit ausgewertete CBPV-Berechnungen.
- `fn*`-Generator-Yields → CBPV `SeqTo` mit einem fortsetzbaren Binder.

Das interne Lowering des Compilers ist nicht als Benutzer-API offengelegt —
dieses Modul stellt die passende Termalgebra samt Reduzierer im Benutzerraum
bereit.

## Einschränkungen {#limitations}

Das Modul ist bewusst fokussiert gehalten:

- Kein statischer Art-/Typurteil-Prüfer — `cbpv_kind_of` klassifiziert einzelne
  Knoten, während die vollständige Art- und Typverifikation in
  `verum_types::cbpv` liegt.
- Keine Schicht für algebraische Effekte — Verum verfolgt Seiteneffekte über
  aus dem Code inferierte **Berechnungseigenschaften**, nicht über
  CBPV-Effektoperatoren und nicht über ein algebraisches Effektsystem.

## Verhältnis zu `core.control` {#relationship-to-core-control}

Beide Module legen Termalgebren und Kleinschritt-Reduzierer für Studien zu
Kontrollfluss und Auswertung offen:

| Modul | Kalkül |
|---|---|
| `core.control` | Abgegrenzte Fortsetzungen (`shift`/`reset`). |
| `core.eval` | Call-by-Push-Value (CBPV). |

Sie sind **orthogonal** — jedes eignet sich für eine andere Art semantischer
Untersuchung. CBPV ist die kanonische Heimat für monadische Semantik und
Auswertungsreihenfolge-Analyse; Shift/Reset ist die kanonische Heimat für
ausdrucksstarke abgegrenzte Kontrolle (Koroutinen, Backtracking, Handler).

## Status {#status}

| Datei | Status | Konformitätssuite |
| --- | --- | --- |
| `mod.vr` | **partial** | — (Dachmodul-Re-Exporte) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Siehe auch {#see-also}

- **[`stdlib/control`](/de/docs/stdlib/control)** — abgegrenzte
  Fortsetzungen.
- **[Funktionen → Modifikatoren](/de/docs/language/functions#function-modifiers)**
  — `pure` verwendet das reine CBPV-Fragment.
- **[Architektur → Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**
  — wo CBPV in das Lowering passt.
- Aufsatz: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
