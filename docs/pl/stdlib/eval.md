---
sidebar_position: 3
title: eval
description: "Algebra termów rachunku Call-by-Push-Value — podstawy właściwości obliczeniowych i strategii ewaluacji."
status: partial
status_detail: "Testy zgodności w interpreterze w core-tests/eval/cbpv obejmują algebrę CbpvTerm, klasyfikację rodzajów, predykat wartości kanonicznej, podstawienie unikające przechwytywania zmiennych, redukcję małokrokową, normalizację z budżetem kroków oraz alfa-równoważność. Parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/pl/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Algebra termów i reduktor małokrokowy dla rachunku **Call-by-Push-Value** (CBPV) —
ujednolicającego formalizmu Levy'ego łączącego wywołanie przez wartość (call-by-value)
i wywołanie przez nazwę (call-by-name). Moduł ten jest przeznaczonym dla użytkownika
odpowiednikiem jądra analizy CBPV w [`verum_types::cbpv`](/pl/docs/architecture/crate-map),
dostarczającym algebrę składniową, klasyfikację kategorii składniowych,
podstawienie unikające przechwytywania zmiennych, redukcję małokrokową,
normalizację z budżetem kroków oraz α-równoważność w czystym języku Verum.

Użyj tego modułu, aby:

- Badać CBPV jako rachunek.
- Przekładać między programami CBV i CBN.
- Budować reprezentacje pośrednie (IR) wymagające pryncypialnej obsługi obliczeń zawieszonych (`thunk`) i wymuszanych (`force`).
- Weryfikować własności przekształceń między strategiami ewaluacji.

## Dlaczego CBPV? {#why-cbpv}

CBPV dzieli składnię na **wartości** (values) i **obliczenia** (computations):

- **Wartość** jest czysta, kopiowalna i usuwalna — zmienne, lambdy i zawieszone obliczenia (`thunk`).
- **Obliczenie** jest potencjalnie efektowym działaniem. **Musi** zostać
  zsekwencjonowane, aby wydać wartość; nie może być swobodnie duplikowane.

Podział ten porządkuje strategie ewaluacji. Zarówno call-by-value, jak i
call-by-name dają się zakodować w CBPV:

- CBV = oblicz argumenty najpierw za pomocą `SeqTo`, a następnie przekaż wartości.
- CBN = zawieś argumenty jako wartości `thunk (return V)` i zastosuj `force`
  w każdym miejscu użycia.

CBPV jest preferowaną reprezentacją pośrednią przy wspólnym rozumowaniu
zarówno o leniwości, jak i o gorliwości — dlatego kompilator Verum używa jej
do analizy funkcji `pure`, obniżania kodu metaprogramowania wieloetapowego
oraz sprawdzania separacji `Async` / `IO`.

## Wybór modelu ewaluacji {#choosing-an-evaluation-model}

| Model | Reprezentacja w `core.eval.cbpv` | Typowe zastosowanie |
|---|---|---|
| **Wywołanie przez wartość (CBV)** | Sekwencjonuj argumenty przez `SeqTo`, a następnie przekaż termy `CbpvKind.Value` | Semantyka ewaluacji gorliwej i ścisłe obniżanie reprezentacji pośredniej (IR) |
| **Wywołanie przez nazwę (CBN)** | Zawieś argumenty za pomocą `Thunk(Return(V))` i zastosuj `Force` w każdym miejscu użycia | Semantyka ewaluacji leniwej oraz dowody przekładu nieścisłego |
| **Call-by-push-value (CBPV)** | Jawne rozdzielenie `CbpvKind.Value` i `CbpvKind.Computation` | Zunifikowana analiza mieszania strategii ścisłej i leniwej, czystości oraz wykonania wieloetapowego |
| **Ograniczone kontynuacje** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Modelowanie procedur obsługi efektów i rachunków przepływu sterowania wyższego rzędu |

## Struktura modułu {#module-shape}

| Plik | Zawartość |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, inteligentne konstruktory, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Szybki start {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) redukuje się w jednym kroku do return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Wiązanie sekwencyjne: (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Rodzaje {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Każdy term CBPV ma unikalną kategorię składniową (`CbpvKind.Value` albo
`CbpvKind.Computation`). `CbpvKind` implementuje `PartialEq`, `Eq`,
`Display` i `Debug`.

## Termy {#terms}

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

W zunifikowanym kodowaniu `core.eval.cbpv` obie kategorie składniowe dzielą
jeden typ algebraiczny (ADT) klasyfikowany przez `cbpv_kind_of`:

- `Var` — referencja do zmiennej (**wartość**).
- `Lam` — **wartość** lambda, której ciało jest obliczeniem.
- `Thunk` — zawieszone obliczenie spakowane jako **wartość**.
- `Return` — podniesienie wartości do trywialnego **obliczenia**.
- `SeqTo` — **obliczenie** sekwencjonujące: uruchom producenta, zwiąż zwróconą wartość z `binder`, kontynuuj z `body`.
- `Force` — **obliczenie** uruchamiające zawieszone obliczenie.
- `App` — **obliczenie** aplikujące term funkcyjny do argumentu będącego wartością.

`CbpvTerm` implementuje `PartialEq`, `Eq`, `Display` i `Debug`.
`PartialEq` / `Eq` sprawdzają równość składniową; do α-równoważności
użyj `cbpv_alpha_eq`.

## Inteligentne konstruktory {#smart-constructors}

Preferuj je zamiast surowych konstruktorów wariantów — opakowują dzieci w
`Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Predykaty {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Zwraca kategorię składniową termu `t`. Nigdy nie zawodzi — każdy poprawnie
zbudowany term ma unikalny rodzaj (`Var`, `Lam`, `Thunk` → `CbpvKind.Value`;
`Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Zwraca `true`, jeśli `t` jest **wartością kanoniczną** — w szczególności `Lam` lub
`Thunk` (nie zaś nieukonkretnionym `Var` ani węzłem obliczenia takim jak
`Return`, `SeqTo`, `Force` czy `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Reguły redukcji {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Te trzy reguły są zupełne dla czystego CBPV. `cbpv_step` stosuje je
na najwyższym poziomie oraz pod kongruencjami (pod `Force`, pod producentem
`SeqTo`, pod operandami `App` oraz pod `Return`).

## Interfejs podstawienia i redukcji {#substitution-reduction-surface}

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

`CbpvStep` implementuje `PartialEq`, `Eq`, `Display` i `Debug`.

- `cbpv_occurs_free` sprawdza, czy `name` występuje jako zmienna wolna w `t` (niezwiązana
  przez otaczający `Lam.param` ani `SeqTo.binder`).
- `cbpv_substitute` **unika przechwytywania zmiennych**: podczas schodzenia pod
  wiążącą nazwę, która przechwyciłaby zmienną wolną podstawienia, zmienna wiążąca
  jest α-przemianowywana na świeżą nazwę.
- `cbpv_step` zwraca term z powrotem w obu gałęziach (`Stepped` /
  `Normal`), dzięki czemu iteracja nie wymaga klonowania — typ ADT przechowuje
  dzieci w `Heap<CbpvTerm>`, a własność jest przekazywana przez pętlę.
- `cbpv_normalise(t, gas)` prowadzi reduktor małokrokowy do punktu stałego
  z twardym budżetem kroków. Zwraca `(final_term, steps_used)`;
  `steps_used < gas` oznacza osiągnięcie postaci normalnej, natomiast `steps_used == gas`
  oznacza wyczerpanie budżetu na nieterminującej redukcji (np.
  `ω = thunk (force x)`).
- `cbpv_alpha_eq` porównuje dwa termy z dokładnością do spójnego przemianowania zmiennych
  związanych przy użyciu równoległego stosu zakresów.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Rozwiązany przykład — kodowanie CBV a CBN {#worked-example-cbv-vs-cbn-encoding}

Rozważmy aplikację funkcji `f` do obliczenia argumentu `arg`.

### Kodowanie CBV (najpierw oblicz `arg` przez `SeqTo`) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

Producent argumentu uruchamia się **najpierw**, wiąże zwróconą wartość z `y`,
a następnie przekazuje `y` do `fn_val`.

### Kodowanie CBN (zawieś `arg` jako `Thunk`) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

W CBN argument jest zawieszony jako `thunk`; każde użycie `cbpv_force` na
`x` wewnątrz ciała funkcji uruchamia zawieszone obliczenie na nowo.

CBPV czyni obie formy składniowo jawnymi, dzięki czemu analizy mogą badać
i przekształcać ewaluację gorliwą oraz leniwą w jednolity sposób.

## Zastosowanie w kompilatorze Verum {#use-by-the-verum-compiler}

Kompilator odwzorowuje konstrukcje poziomu użytkownika na CBPV w `verum_types::cbpv`
na potrzeby analizy kolejności ewaluacji:

- ciało `pure fn` → czyste obliczenie CBPV.
- ciało `async fn` → obliczenie CBPV z własnościami `IO`/`Async`.
- wyrażenia `@const` → obliczenia CBPV ewaluowane w czasie kompilacji.
- wyjścia `yield` generatora `fn*` → `SeqTo` w CBPV z wznawianym wiązaniem.

Wewnętrzne obniżanie kompilatora nie jest udostępniane jako API użytkownika — ten
moduł dostarcza odpowiadającą mu w przestrzeni użytkownika algebrę termów i reduktor.

## Ograniczenia {#limitations}

Moduł jest celowo skupiony na podstawach:

- Brak statycznego sprawdzania sądów rodzajowych i typowych — `cbpv_kind_of` klasyfikuje
  pojedyncze węzły, podczas gdy pełna weryfikacja rodzajów i typów znajduje się w
  `verum_types::cbpv`.
- Brak warstwy efektów — Verum śledzi efekty uboczne za pomocą
  **własności obliczeniowych** wnioskowanych z kodu, a nie za pomocą operatorów
  efektów CBPV ani algebraicznego systemu efektów.

## Związek z `core.control` {#relationship-to-core-control}

Oba moduły udostępniają algebry termów i reduktory małokrokowe do badań nad
przepływem sterowania i ewaluacją:

| Moduł | Rachunek |
|---|---|
| `core.control` | Kontynuacje ograniczone (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Są one **ortogonalne** — każdy nadaje się do innego rodzaju badań semantycznych.
CBPV jest kanonicznym miejscem dla semantyki monadycznej i analizy kolejności
ewaluacji; `shift`/`reset` jest kanonicznym miejscem dla ekspresywnego sterowania
ograniczonego (współprogramy, nawroty, procedury obsługi).

## Status {#status}

| Plik | Status | Zestaw testów zgodności |
|---|---|---|
| `mod.vr` | **partial** | — (zbiorcze re-eksporty) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Zobacz też {#see-also}

- **[`stdlib/control`](/pl/docs/stdlib/control)** — kontynuacje ograniczone.
- **[Funkcje → modyfikatory](/pl/docs/language/functions#function-modifiers)**
  — `pure` korzysta z czystego fragmentu CBPV.
- **[Architektura → potok kompilacji](/pl/docs/architecture/compilation-pipeline)**
  — gdzie CBPV mieści się w fazie obniżania.
- Praca: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy,
  2003).
