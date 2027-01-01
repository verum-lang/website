---
sidebar_position: 4
title: control
description: Abgegrenzte Fortsetzungen — shift / reset-Termalgebra.
status: partial
status_detail: "Interpreter-Konformitätstests in core-tests/control/continuation decken CcTerm-Konstruktion, Freie-Variablen-Analyse, Capture-vermeidende Substitution, Kleinschritt-Reduktion, budgetierte Normalisierung und Alpha-Äquivalenz ab. Allgemeines Shift-Lifting über Auswertungskontexte und native AOT-Parität werden separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/de/docs/stdlib/control"
---

# `core.control` — Abgegrenzte Fortsetzungen (Delimited Continuations) {#core-control-delimited-continuations}

Termalgebra und Kleinschritt-Reduzierer für **abgegrenzte Fortsetzungen
(Delimited Continuations)** über `shift` und `reset`.

Das Modul legt den Fortsetzungskalkül als Datenstruktur zusammen mit
Freie-Variablen-Analyse, Capture-vermeidender Substitution,
Kleinschritt-Reduktion, budgetierter Normalisierung und α-Äquivalenz offen.
Verums eigene Nebenläufigkeitsprimitive — `async fn`, Generatorfunktionen
(`fn*`) und die Fehlerleiter über `Result` — nutzen keine erstklassigen
Fortsetzungen; sie werden direkt kompiliert. Was Ihnen dieses Modul bietet, ist
die Möglichkeit, Code aus Sprachen zu **modellieren**, **Eigenschaften davon zu
beweisen** oder **zu übersetzen**, die `shift`/`reset` verwenden:
OCaml-Effekthandler, Schemes abgegrenztes `call/cc`, Rackets Delimited Prompts,
F\#-Berechnungsausdrücke sowie Systeme mit algebraischen Effekten.

Verwenden Sie dieses Modul, wenn Sie:

- einen Kalkül abgegrenzter Fortsetzungen operational studieren möchten;
- ein Effekthandler-Programm ohne `shift`/`reset` zur Laufzeit in Verum-Code
  übersetzen möchten;
- Eigenschaften von Programmen mit Kontrollfluss höherer Ordnung verifizieren möchten.

## Einen Kontrollflussmechanismus wählen {#choosing-a-control-flow-mechanism}

| Bedarf | Verwenden | Warum |
|---|---|---|
| Behebbare Fehler und vorzeitige Rückkehr | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Direkt kompiliert ohne Fortsetzungsallokation |
| Kooperative Nebenläufigkeit und strukturierter Abbruch | `async fn` + `Nursery` ([`core.async`](./async.md)) | In den Executor integrierte Zustandsautomaten-Absenkung |
| Verzögerte Pull-Streams und Koroutinen | Generatorfunktionen (`fn*`) + `Iterator` | Direkte Zustandsautomaten-Absenkung ohne Heap-Erfassung |
| Modellieren, Beweisen oder Übersetzen von `shift`- / `reset`-Kalkülen | `core.control.continuation` | `CcTerm`-AST in reinem Verum, Capture-vermeidende Substitution und budgetierter Kleinschritt-Reduzierer |

## Modulaufbau {#module-shape}

| Datei | Inhalt |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, Smart-Konstruktoren, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` ist das quellseitige Spiegelbild des
Compiler-Analysekerns `verum_types::continuation_calculus` und liefert sowohl
die Termalgebra als auch einen ausführbaren Kleinschritt-Reduzierer in reinem
Verum aus.

## Schnellstart {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Einen β-Redex innerhalb von reset reduzieren: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Einmalige shift-Erfassung: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Terme {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // atomarer Wert
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — eine atomare Wert-Nutzlast. Das `Text`-Feld ist ein frei wählbares
  Label; der Kalkül ist polymorph über dem Wertbereich.
- `Var`, `Lam`, `App` — der gewöhnliche Lambda-Kalkül-Kern.
- `Reset` — ein **Begrenzer (Delimiter)**. Die Auswertung von `reset M` wertet
  `M` vollständig aus, und jedes `shift` innerhalb von `M` erfasst bis zu
  dieser Grenze.
- `Shift` — **Fortsetzungserfassung**. Innerhalb von `reset` erfasst
  `shift k. M` die umgebende Berechnung als `k` (einen Fortsetzungswert) und
  wertet `M` mit gebundenem `k` aus.

`CcTerm` implementiert `PartialEq`, `Eq`, `Display` und `Debug`. `PartialEq` /
`Eq` prüfen syntaktische Gleichheit (`λx. x` und `λy. y` sind ungleich);
verwenden Sie `cc_alpha_eq` für α-Äquivalenz.

### Feldform {#field-shape}

Kinder von `Lam`, `App`, `Reset` und `Shift` liegen in `Heap<T>`, weil `CcTerm`
rekursiv ist. Die Heap-Indirektion liefert eine größenbestimmte Darstellung für
einen unbegrenzten Syntaxbaum.

## Smart-Konstruktoren {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // atomare Konstante
public fn cc_var(name: Text) -> CcTerm;                      // freie Variable
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-Abstraktion
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // Applikation
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Verwenden Sie die Smart-Konstruktoren anstelle roher Variantenliterale: Alle
Felder der Varianten von `CcTerm` sind in `core.control.continuation`
modulprivat, und die Smart-Konstruktoren übernehmen das `Heap<T>`-Wrapping.

## Prädikate {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Ein Term ist ein **Wert**, wenn er von sich aus nicht weiter reduziert werden
kann. In diesem Kalkül sind nur `Const` und `Lam` Werte. Variablen,
Applikationen, `reset` und `shift` sind keine Werte.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Gibt `true` zurück, wenn `name` frei in `t` vorkommt — also nicht durch ein
umschließendes `Lam` oder `Shift` mit demselben Namen gebunden ist. Wird intern
von der Capture-vermeidenden Substitution verwendet, um zu entscheiden, wann
eine α-Umbenennung erforderlich ist.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Capture-vermeidende Substitution {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Ersetzt jedes **freie** Vorkommen der Variablen namens `from` in `t` durch `to`.
Beachtet das Scoping von Bindern — überspringt verschattete Teilterme unter
einem `Lam` oder `Shift`, das `from` neu bindet, und benennt jeden Binder per
α-Umbenennung um, der eine freie Variable von `to` einfangen würde.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Reduktionsregeln {#reduction-rules}

Die operationale Semantik von `shift`/`reset` mit drei Regeln:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (wenn V ein Wert ist)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-Erfassung)
```

**β-Reduktion** ist die gewöhnliche Funktionsapplikation.

**reset-Wert** besagt: Sobald die abgegrenzte Teilberechnung einen Wert
erreicht, wird der Begrenzer entfernt.

**shift-Erfassung** ist die charakteristische Regel. `E` ist der
Auswertungskontext — alles strikt außerhalb von `shift`, aber innerhalb von
`reset`. Die erfasste Fortsetzung ist `λx. reset E[x]`: eine Funktion, die beim
Aufruf mit `x` das `x` wieder in das Loch in `E` einsetzt und die entstehende
Berechnung zurücksetzt (`reset`), sodass sich jedes weitere `shift` innerhalb
von `E[x]` an *dieses* `reset` bindet, nicht an ein äußeres. In `cc_step`
greift die unmittelbare Prompt-Regel als
`reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### Was `shift`/`reset` so mächtig macht {#what-makes-shift-reset-powerful}

Eine erfasste Fortsetzung ist ein **erstklassiger Wert**:

- Sie kann **nullmal aufgerufen** werden (die Fortsetzung abbrechen).
- Sie kann **einmal aufgerufen** werden (der Normalfall — Verhalten wie `yield`).
- Sie kann **mehrmals aufgerufen** werden (nichtdeterministische Suche,
  Backtracking, Koroutinen).

Nahezu jedes Kontrollkonstrukt höherer Ordnung lässt sich auf eines dieser
Muster zurückführen.

## Kodierung von Kontrolloperatoren {#encoding-control-operators}

Die drei folgenden Muster veranschaulichen die Standard-`shift`/`reset`-Kodierungen
in der Termalgebra. Beachten Sie, dass der Kleinschritt-Reduzierer von `cc_step`
die Shift-Erfassung derzeit nur direkt unter einem `Reset` auslöst
(`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) — zusammen mit
Call-by-Name-β-Reduktion auf `App(Lam, arg)` — anstatt `shift` über einen
beliebigen umgebenden Auswertungskontext `E[...]` hinauszuheben.

### `yield` (einmalige Erfassung) {#yield-one-shot-capture}

Ein Term, der `shift` direkt unter `reset` verwendet, ruft `k` einmal auf, um
mit einem gelieferten Wert fortzufahren:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

Unter `cc_normalise(producer, 100)` wird `k` an `λx. reset x` gebunden, und der
Term reduziert sauber zu `cc_const("yield-value")`.

### Ausnahmebehandlung (nullmalige Erfassung) {#exception-handling-zero-shot-capture}

Ein abbrechendes `shift` ignoriert die erfasste Fortsetzung `k`:

```verum
// reset (shift k. "error!")   (Rumpf ignoriert k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Da `k` ungenutzt bleibt, wird die erfasste Fortsetzung verworfen, und
`cc_normalise(with_exception, 100)` reduziert direkt zu `cc_const("error!")`.

### Nichtdeterministische Wahl (mehrfache Erfassung) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

Die Fortsetzung `k` wird innerhalb des `shift`-Rumpfs zweimal aufgerufen und
reduziert beide Zweige (`k "left"` und `k "right"`) zu Argumenten von `pair`.

## Warum Verum dies als Bibliothek und nicht als Sprachfeature ausliefert {#why-verum-ships-this-as-a-library-not-a-language-feature}

Das Design von Verum wählt eine **kleine, spezialisierte** Menge an
Kontrollmechanismen:

- `async fn` für Aussetzung (entsugart zu einem Zustandsautomaten, keine
  Fortsetzungen).
- `fn*` / `async fn*` für Generatoren (Iterator-Protokoll, keine
  Fortsetzungen).
- `Result<T, E>` + `?` für behebbare Fehler (Summentypen, kein Stack-Unwinding).
- `panic` + `recover` für Unwinding (pro Task; keine
  Fortsetzungserfassung).

Dieser Stack ist **kostenfrei (zero-cost)**, **interoperabel mit C** und
**verifizierbar**. Erstklassige abgegrenzte Fortsetzungen würden einen
Laufzeitaufwand — eine Kopie des Aufruf-Stacks bei der Erfassung — sowie eine
Verifikationslast hinzufügen. Indem der Kalkül als reine Termalgebra samt
Reduzierer offengelegt wird, ermöglicht Ihnen Verum, über fortsetzungsbasierte
Programme zu argumentieren und gleichzeitig die Laufzeit der Sprache
vorhersagbar zu halten.

## Reduktions-Engine {#reduction-engine}

Die drei Reduktionsregeln werden zusammen mit Freie-Variablen-Analyse,
Substitution und α-Äquivalenz als Kleinschritt-Reduzierer ausgeliefert:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` implementiert ebenfalls `PartialEq`, `Eq`, `Display` und `Debug`.

- `cc_step` feuert β am Kopf von `App`, die Wert- und unmittelbaren
  `Shift`-Regeln innerhalb von `Reset` und reduziert unterhalb von Kongruenzen
  (unter Kopf und Argument von `App` sowie unter dem Rumpf von `Reset`). Ein
  `Shift` außerhalb jedes `Reset` bleibt stecken — entsprechend der
  operationalen Semantik abgegrenzter Kontrolle.
- Die erfasste Fortsetzung in der unmittelbaren Shift-Regel wird als
  `λx. reset x` mit einem frischen `x` reifiziert (so gewählt, dass keine freie
  Variable innerhalb von `body` verdeckt wird).
- `cc_normalise(t, gas)` führt die Reduktion bis zu einem Fixpunkt mit einem
  harten Schrittbudget aus und gibt `(final, steps_used)` zurück.
  `steps_used < gas` garantiert, dass eine Normalform erreicht wurde (wird eine
  Normalform genau in Schritt `gas` erreicht, liefert dies
  `steps_used == gas`).
- `cc_alpha_eq` vergleicht Terme bis auf konsistente Umbenennung von
  `Lam`- / `Shift`-Bindern mittels paralleler Scope-verfolgender Traversierung
  wie [`cbpv_alpha_eq`](/de/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Status {#status}

| Datei | Status | Konformitätssuite |
| --- | --- | --- |
| `mod.vr` | **partial** | — (Dachmodul-Re-Exporte) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Siehe auch {#see-also}

- **[Async & Nebenläufigkeit](/de/docs/language/async-concurrency)** —
  Verums gewählter Aussetzungsmechanismus.
- **[`stdlib/eval`](/de/docs/stdlib/eval)** — Call-by-Push-Value-Termalgebra
  und Kleinschritt-Reduzierer.
- **[`stdlib/logic`](/de/docs/stdlib/logic)** — Logik auf Typebene,
  orthogonal zu dieser Kontrollalgebra.
- Aufsatz: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
