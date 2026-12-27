---
sidebar_position: 11
title: Typy tensorowe
description: Literały tensorowe CPU, wnioskowanie kształtów i wczesna diagnostyka dla arytmetyki poelementowej.
locale: "pl"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/pl/docs/language/tensor-types"
---

# Typy tensorowe {#tensor-types}

Tensor przechowuje wartości wzdłuż jednej lub wielu osi. Na CPU zapis `tensor<2,3> Float32` przed wartościami określa dwa wiersze i trzy kolumny.

## Dlaczego tensory z typowanym kształtem? {#why-shape-typed-tensors}

Kompilator śledzi kształt poprzez wiązania `let`. Pozwala to zgłosić niezgodną parę osi dokładnie w wyrażeniu łączącym dane wartości.

## Typ {#the-type}

Kształt `[2,3]` ma rząd 2. Literały dopuszczają do 8 osi. Wybierz `Float32`, `Float64` lub `Float` i użyj tego samego typu elementów dla obu operandów.

## Pierwszy przykład: iloczyn skalarny ze sprawdzaniem kształtu {#first-example-shape-checked-dot-product}

Pomnóż każdy wiersz przez wagi. Drugi wiersz zaczyna się od indeksu płaskiego 3. Jego iloczyny sumują się do `4 + 10 + 18 = 32`. Program zwraca 0, jeśli suma się zgadza.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## Szybka referencja operacji tensorowych {#tensor-ops-reference}

| Operacja | Reguła kształtu | Przykład | Diagnostyka przy niezgodności |
|---|---|---|---|
| Poelementowe `+`, `-`, `*`, `/` | Rozgłaszanie wyrównane do prawej; rozmiar `1` się rozszerza | `[2,3] * [3] → [2,3]` | `E405` dla niezgodnych wymiarów &gt; 1 |
| Mnożenie macierzy | Zwęża wymiar wewnętrzny | `[2,3] × [3,4] → [2,4]` | Niezgodność kształtu przed wykonaniem |
| Redukcja po osi | Usuwa zredukowaną oś | `[2,3] → [2]` | Oś poza zakresem rzędu |
| Zmiana kształtu | Zachowuje łączną liczbę elementów | `[2,3] → [6]` | Niezgodność liczby elementów |
| Literał wypełniony zerami | Puste `{}` inicjalizuje wszystkie elementy wartością `0.0` | `tensor<2,3> Float32 {}` | Rząd &gt; 8 odrzucany |

## Arytmetyka kształtów {#shape-arithmetic}

Pomnóż wymiary osi, aby policzyć liczbę elementów. Zarówno `[2,3]`, jak i `[3,2]` mieszczą sześć wartości, ale ich osie się różnią.

## Rozgłaszanie (broadcasting) {#broadcasting}

Dla operatorów `+`, `-`, `*` oraz `/` osie są wyrównywane od prawej strony. Brakujące osie wiodące liczą się jako mające rozmiar 1. Równe rozmiary pasują do siebie, a rozmiar 1 rozszerza się do drugiego rozmiaru. Dwa różne rozmiary większe niż 1 wywołują błąd `E405` przed wykonaniem.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Mnożenie macierzy {#matrix-multiplication}

Mnożenie macierzy zwęża oś. Powyższy operator `*` mnoży odpowiadające sobie elementy i zachowuje obie osie.

```text
[2,3] × [3,4] → [2,4]
```

## Redukcje {#reductions}

Zsumowanie każdego wiersza daje dwie wartości. Przykład odczytuje tylko trzy iloczyny potrzebne do drugiej sumy.

```text
[2,3] → [2]
```

## Zmiana kształtu (reshape) {#reshape}

Zmiana kształtu zachowuje liczbę elementów. Zmiana kształtu nie transponuje wierszy i kolumn.

```text
[2,3] → [6]
```

## Literały tensorowe {#tensor-literals}

Zapisuj wartości zmiennoprzecinkowe jawnie, na przykład `1.0`. Pusty inicjalizator wypełnia tensor zerami.

```text
tensor<2,3> Float32 {}
```

## Współpraca z typami zależnymi {#interaction-with-dependent-types}

Wnioskowanie kształtów startuje tutaj od konkretnych wymiarów. Nie dowodzi ono tożsamości obejmujących wymiary symboliczne.

## Współpraca z automatycznym różniczkowaniem {#interaction-with-autodiff}

Sprawdzaj kształt gradientu osobno. Suma w przód może ukrywać błędny wybór osi.

## Przepisy {#cookbook}

Poniższe kształty pokazują, gdzie stosuje się obciążenie (bias) lub maskę.

### Warstwa w pełni połączona {#a-fully-connected-layer}

Dodaj jedno obciążenie (bias) na kolumnę wyjściową dla czterech próbek.

```text
[4,3] + [3] → [4,3]
```

### Głowica uwagi wielogłowicowej {#a-multi-head-attention-head}

Użyj ponownie jednej kwadratowej maski dla wszystkich wsadów (batches) i głowic.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Splot (uproszczony) {#convolution-simplified}

Przy układzie z kanałami na początku użyj obciążenia na kanał oraz jednoelementowych osi przestrzennych.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Współpraca z innymi funkcjami {#interaction-with-other-features}

Nadawaj pośrednim wartościom nazwy za pomocą `let`, aby wyizolować operację powodującą niezgodność.

## Typowe pułapki {#common-pitfalls}

### „Kompilator mówi, że `[3, 4]` i `[A, B]` nie unifikują się” {#the-compiler-says-3-4-and-a-b-don-t-unify}

Użyj konkretnych rozmiarów w literale i zbadaj każdy operand osobno.

### „Moje `reshape` kończy się błędem, mimo że iloczyny się zgadzają” {#my-reshape-fails-even-though-the-products-match}

Sprawdź żądany układ pamięci i kolejność osi, a także liczbę elementów.

### „Rozgłaszanie zgłasza `dimension 2: 7 vs 7` i mimo to zawodzi” {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Porównaj każdą oś. Końcowe rozmiary się tutaj zgadzają, ale początkowe są ze sobą sprzeczne.

```text
[2,7] + [3,7] → E405
```

### „`shape[0]` skompilowało się, ale `shape[i]` zgłasza błąd” {#shape-0-compiled-but-shape-i-complains}

Przed odczytem osi sprawdź indeksy dynamiczne względem rzędu tensora.

## Konfiguracja weryfikatora kształtów {#shape-verifier-configuration}

Zapisz przykład jako `tensor_example.vr` i uruchom `verum check tensor_example.vr`. Zamień wagi na `tensor<2> Float32 { 1.0, 2.0 }`, aby zobaczyć błąd `E405`.

## Status implementacji {#implementation-status}

To sprawdzanie obejmuje literały CPU i ich wyrażenia poelementowe. Adnotacje typów oraz dynamiczne interfejsy API tensorów podlegają osobnym regułom.

## Najczęściej zadawane pytania (FAQ) {#faq}

**Jak przeskalować wiersze zamiast kolumn?** Użyj `[2,1]`, aby uzyskać jedną wagę na wiersz. Wektor o kształcie `[2]` wyrównałby się do trzech kolumn.

## Zobacz też {#see-also}

- [Typy](./types.md)
- [Typy uściślające](./refinement-types.md)
- [Typy zależne](./dependent-types.md)
- [Samouczek: mała sieć neuronowa](../tutorials/small-nn.md)
- [Specyfikacja gramatyki — Typy](../reference/grammar-ebnf.md#2-7-types)
