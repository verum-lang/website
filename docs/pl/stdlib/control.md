---
sidebar_position: 4
title: control
description: Ograniczone kontynuacje — algebra termów shift / reset.
status: partial
status_detail: "Testy zgodności w interpreterze w core-tests/control/continuation obejmują konstruowanie CcTerm, analizę zmiennych wolnych, podstawienie unikające przechwytywania, redukcję małokrokową, normalizację z budżetem kroków oraz alfa-równoważność. Ogólne podnoszenie shift przez kontekst ewaluacyjny oraz parytet natywnego AOT są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/pl/docs/stdlib/control"
---

# `core.control` — Ograniczone kontynuacje {#core-control-delimited-continuations}

Algebra termów i reduktor małokrokowy dla **ograniczonych kontynuacji**
realizowanych przez `shift` i `reset`.

Moduł udostępnia rachunek kontynuacji jako strukturę danych wraz z analizą
zmiennych wolnych, podstawieniem unikającym przechwytywania, redukcją
małokrokową, normalizacją z budżetem kroków oraz α-równoważnością. Własne
prymitywy współbieżności języka Verum — `async fn`, funkcje generatorowe
(`fn*`) oraz drabinka błędów `Result` — nie używają kontynuacji
pierwszoklasowych; są kompilowane bezpośrednio. Ten moduł daje możliwość
**modelowania**, **dowodzenia własności** lub **tłumaczenia** kodu z języków
wykorzystujących `shift`/`reset`: obsługi efektów w OCamlu, ograniczonego
`call/cc` w Scheme, ograniczonych promptów w Racketcie, wyrażeń obliczeniowych
w F\# oraz systemów efektów algebraicznych.

Użyj tego modułu, gdy chcesz:

- Badać operacyjnie rachunek ograniczonych kontynuacji.
- Przetłumaczyć program oparty na procedurach obsługi efektów na kod Verum
  bez mechanizmu `shift`/`reset` w czasie wykonania.
- Weryfikować własności programów ze sterowaniem przepływem wyższego rzędu.

## Wybór mechanizmu sterowania przepływem {#choosing-a-control-flow-mechanism}

| Potrzeba | Użyj | Dlaczego |
|---|---|---|
| Błędy możliwe do obsłużenia i wczesny powrót | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Kompilowane bezpośrednio bez alokacji kontynuacji |
| Współbieżność kooperatywna i strukturalne anulowanie | `async fn` + `Nursery` ([`core.async`](./async.md)) | Obniżenie do maszyny stanów zintegrowane z egzekutorem |
| Leniwe strumienie pull i współprogramy (korutyny) | Funkcje generatorowe (`fn*`) + `Iterator` | Bezpośrednie obniżenie do maszyny stanów bez przechwytywania na stercie |
| Modelowanie, dowodzenie lub tłumaczenie rachunków `shift` / `reset` | `core.control.continuation` | AST `CcTerm` w czystym Verum, podstawienie unikające przechwytywania i reduktor małokrokowy z budżetem kroków |

## Kształt modułu {#module-shape}

| Plik | Zawartość |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, inteligentne konstruktory, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` jest lustrzanym odbiciem na poziomie źródła
rdzenia analizy `verum_types::continuation_calculus` kompilatora,
dostarczając zarówno algebrę termów, jak i wykonywalny reduktor małokrokowy
w czystym Verum.

## Szybki start {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Redukcja β-redeksu wewnątrz reset: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Jednorazowe przechwycenie shift: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Termy {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // wartość atomowa
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — atomowy ładunek wartości. Pole `Text` jest dowolną etykietą;
  rachunek jest polimorficzny względem dziedziny wartości.
- `Var`, `Lam`, `App` — zwykły rdzeń rachunku lambda.
- `Reset` — **ogranicznik**. Ewaluacja `reset M` ewaluuje `M` w pełni, a
  każdy `shift` wewnątrz `M` przechwytuje kontynuację aż do tej granicy.
- `Shift` — **przechwycenie kontynuacji**. Wewnątrz `reset` wyrażenie
  `shift k. M` przechwytuje otaczające obliczenie jako `k` (wartość
  kontynuacji) i ewaluuje `M` ze związanym `k`.

`CcTerm` implementuje `PartialEq`, `Eq`, `Display` i `Debug`.
`PartialEq` / `Eq` sprawdzają równość składniową (`λx. x` oraz `λy. y`
są nierówne); do α-równoważności użyj `cc_alpha_eq`.

### Kształt pól {#field-shape}

Podwęzły `Lam`, `App`, `Reset` i `Shift` są przechowywane w `Heap<T>`, ponieważ
`CcTerm` jest rekurencyjny. Pośrednictwo przez stertę zapewnia reprezentację
o znanym rozmiarze dla nieograniczonego drzewa składniowego.

## Inteligentne konstruktory {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // stała atomowa
public fn cc_var(name: Text) -> CcTerm;                      // zmienna wolna
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-abstrakcja
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // aplikacja
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Używaj inteligentnych konstruktorów zamiast surowych literałów wariantów:
wszystkie pola wariantów `CcTerm` są prywatne dla modułu w
`core.control.continuation`, a inteligentne konstruktory obsługują opakowanie
w `Heap<T>`.

## Predykaty {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Term jest **wartością**, jeśli nie może się już sam dalej redukować. W tym
rachunku wartościami są wyłącznie `Const` i `Lam`. Zmienne, aplikacje,
`reset` oraz `shift` nie są wartościami.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Zwraca `true`, jeśli `name` występuje w `t` jako zmienna wolna — to znaczy nie
jest związana przez otaczające `Lam` lub `Shift` o tej samej nazwie. Używane
wewnętrznie przez podstawienie unikające przechwytywania do decydowania, kiedy
potrzebne jest α-przemianowanie.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Podstawienie unikające przechwytywania {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Podstawia `to` za każde **wolne** wystąpienie zmiennej o nazwie `from` w `t`.
Respektuje zasięg wiązań — pomija przesłonięte podtermy pod `Lam` lub `Shift`
ponownie wiążącymi `from` oraz wykonuje α-przemianowanie każdego wiązania,
które przechwyciłoby zmienną wolną z `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Reguły redukcji {#reduction-rules}

Trzyregułowa semantyka operacyjna dla `shift`/`reset`:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (gdy V jest wartością)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β-redukcja** to zwykła aplikacja funkcji.

**reset-value** oznacza: gdy ograniczone podobliczenie osiągnie wartość,
ogranicznik zostaje usunięty.

**shift-capture** to reguła wyróżniająca. `E` jest kontekstem ewaluacyjnym —
wszystkim dokładnie na zewnątrz `shift`, lecz wewnątrz `reset`. Przechwycona
kontynuacja ma postać `λx. reset E[x]`: jest to funkcja, która po wywołaniu z
argumentem `x` wstawia `x` z powrotem w lukę w `E` i resetuje wynikowe
obliczenie tak, aby każde dalsze `shift` wewnątrz `E[x]` wiązało się z *tym*
`reset`, a nie z zewnętrznym. W `cc_step` reguła natychmiastowego promptu
uruchamia się jako `reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### Co sprawia, że `shift`/`reset` jest potężne {#what-makes-shift-reset-powerful}

Przechwycona kontynuacja jest **wartością pierwszoklasową**:

- Może zostać **wywołana zero razy** (przerwanie kontynuacji).
- Może zostać **wywołana raz** (zwykły przypadek — zachowanie w stylu `yield`).
- Może zostać **wywołana wiele razy** (przeszukiwanie niedeterministyczne,
  nawroty, współprogramy).

Prawie każda konstrukcja sterowania przepływem wyższego rzędu sprowadza się do
jednego z tych wzorców.

## Kodowanie operatorów sterowania {#encoding-control-operators}

Trzy poniższe wzorce ilustrują standardowe kodowania shift/reset w algebrze
termów. Zauważ, że reduktor małokrokowy `cc_step` uruchamia obecnie
przechwytywanie `shift` wyłącznie bezpośrednio pod `Reset`
(`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) z β-redukcją wywołania
przez nazwę na `App(Lam, arg)`, zamiast podnosić `shift` przez dowolny
otaczający kontekst ewaluacyjny `E[...]`.

### `yield` (przechwycenie jednorazowe) {#yield-one-shot-capture}

Term używający `shift` bezpośrednio pod `reset` wywołuje `k` raz, aby wznowić
wykonanie ze zwróconą wartością:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

Pod `cc_normalise(producer, 100)` zmienna `k` jest związana z `λx. reset x`,
a term redukuje się czysto do `cc_const("yield-value")`.

### Obsługa wyjątków (przechwycenie zerokrotne) {#exception-handling-zero-shot-capture}

Przerywające `shift` ignoruje przechwyconą kontynuację `k`:

```verum
// reset (shift k. "error!")   (ciało ignoruje k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Ponieważ `k` jest nieużywane, przechwycona kontynuacja zostaje odrzucona, a
`cc_normalise(with_exception, 100)` redukuje się bezpośrednio do
`cc_const("error!")`.

### Wybór niedeterministyczny (przechwycenie wielokrotne) {#non-deterministic-choice-multi-shot-capture}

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

Kontynuacja `k` jest wywoływana dwukrotnie wewnątrz ciała `shift`, redukując
obie gałęzie (`k "left"` oraz `k "right"`) do argumentów `pair`.

## Dlaczego Verum dostarcza to jako bibliotekę, a nie cechę języka {#why-verum-ships-this-as-a-library-not-a-language-feature}

Projekt języka Verum wybiera **niewielki, wyspecjalizowany** zestaw mechanizmów
sterowania:

- `async fn` do zawieszania wykonania (rozwija się do maszyny stanów, bez
  kontynuacji).
- `fn*` / `async fn*` dla generatorów (protokół iteratora, bez kontynuacji).
- `Result<T, E>` + `?` dla błędów możliwych do obsłużenia (typy sumaryczne,
  bez rozwijania stosu).
- `panic` + `recover` do rozwijania stosu (w obrębie zadania; bez
  przechwytywania kontynuacji).

Ten stos jest **beznarzutowy**, **interoperacyjny z C** oraz **weryfikowalny**.
Pierwszoklasowe ograniczone kontynuacje dodałyby koszt w czasie wykonania —
kopiowanie stosu wywołań przy przechwyceniu — oraz obciążenie dla weryfikacji.
Udostępniając ten rachunek jako czystą algebrę termów i reduktor, Verum
pozwala wnioskować o programach opartych na kontynuacjach przy zachowaniu
przewidywalnego środowiska wykonawczego języka.

## Silnik redukcji {#reduction-engine}

Te trzy reguły redukcji dostarczane są jako reduktor małokrokowy wraz z
analizą zmiennych wolnych, podstawieniem i α-równoważnością:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` implementuje również `PartialEq`, `Eq`, `Display` i `Debug`.

- `cc_step` wykonuje β-redukcję na szczycie `App`, reguły wartości oraz
  natychmiastowego `Shift` wewnątrz `Reset`, a także redukuje pod
  kongruencjami (pod głową i argumentem `App` oraz pod ciałem `Reset`). `Shift`
  poza jakimkolwiek `Reset` utyka — zgodnie z semantyką operacyjną sterowania
  ograniczonego.
- Przechwycona kontynuacja w regule natychmiastowego `shift` jest reifikowana
  jako `λx. reset x` ze świeżą zmienną `x` (dobraną tak, aby nie przesłaniała
  żadnej zmiennej wolnej wewnątrz `body`).
- `cc_normalise(t, gas)` uruchamia redukcję aż do punktu stałego ze ścisłym
  budżetem kroków, zwracając `(final, steps_used)`. Warunek `steps_used < gas`
  gwarantuje, że osiągnięto postać normalną (osiągnięcie postaci normalnej
  w samym kroku `gas` zwraca `steps_used == gas`).
- `cc_alpha_eq` porównuje termy z dokładnością do spójnego przemianowania
  wiązań `Lam` / `Shift` poprzez równoległe przechodzenie ze śledzeniem
  zasięgu, podobnie jak [`cbpv_alpha_eq`](/pl/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Status {#status}

| Plik | Status | Zestaw testów zgodności |
|---|---|---|
| `mod.vr` | **partial** | — (zbiorcze re-eksporty) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Zobacz też {#see-also}

- **[Async i współbieżność](/pl/docs/language/async-concurrency)** —
  wybrany przez Verum model zawieszania wykonania.
- **[`stdlib/eval`](/pl/docs/stdlib/eval)** — algebra termów
  Call-by-Push-Value i reduktor małokrokowy.
- **[`stdlib/logic`](/pl/docs/stdlib/logic)** — logika na poziomie typów,
  ortogonalna wobec tej algebry sterowania.
- Publikacja: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
