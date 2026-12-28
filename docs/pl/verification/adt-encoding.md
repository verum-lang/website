---
sidebar_position: 8
title: "Algebraiczne typy danych"
description: "Dokumentacja Verum: Algebraiczne typy danych."
locale: "pl"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/pl/docs/verification/adt-encoding"
---

# Algebraiczne typy danych {#algebraic-data-types}

Warstwa weryfikacji Verum koduje zadeklarowane typy wariantowe
(`type T is A | B | C;`) za pomocą dwóch uzupełniających się rodzin
aksjomatów SMT: **rozłączności parami** oraz **zupełności**. Razem
dostarczają one warstwie SMT pełnej informacji o mieszkańcach rodzaju
wariantowego bez wprowadzania dedykowanego typu danych ADT do kontekstu
solwera — kodowanie opiera się całkowicie na nieinterpretowanych
stałych całkowitoliczbowych, utrzymując każde zapytanie SMT w
kombinacji teorii dobrze obsługiwanej przez backendy.

Niniejsza strona opisuje to kodowanie, wspierane twierdzenia oraz
aksjomaty emitowane przez weryfikator w imieniu użytkownika.

## Szybki start {#quick-start}

Zdefiniuj typ sumy (`Shape`) oraz czystą funkcję wyczerpującego dopasowania
(`shape_weight`), której konstruktory i projekcje tłumaczą się czysto na
algebraiczne typy danych SMT:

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

## Kontrakt kodowania {#the-encoding-contract}

Dla każdej deklaracji wariantu o zasięgu modułu

```verum
public type Color is Red | Green | Blue;
```

weryfikator emituje — przed sprawdzeniem jakiegokolwiek twierdzenia w
module — dwie rodziny faktów:

### 1. Rozłączność parami {#1-pairwise-disjointness}

Jeden aksjomat na każdą odrębną parę konstruktorów:

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* konstruktorów daje *N·(N−1)/2* aksjomatów. Są one asertowane w
solwerze w `ProofSearchEngine::try_smt_discharge` obok wymagań
`requires` na poziomie użytkownika oraz niezmienników biblioteki
standardowej.

### 2. Zupełność {#2-exhaustiveness}

Dla każdego parametru twierdzenia `p: Color` do zbioru hipotez
zobowiązania dowodowego dodawana jest przed wysłaniem celu do solwera
hipoteza

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

W połączeniu z rozłącznością parami oznacza to, że solwer wie, iż:

* `p` przyjmuje dokładnie jedną ze zadeklarowanych wartości
  konstruktorów, oraz
* wartości te są wzajemnie rozróżnialne.

Zupełność jest emitowana dla każdego parametru z osobna — parametry
o typach niewariantowych nie otrzymują niczego dodatkowego.

## Co można udowodnić {#what-you-can-prove}

Kodowanie obsługuje każde twierdzenie wyrażalne nad wariantami
zeroargumentowymi (wyliczeniami):

### Zwrotność i identyczność {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Rozróżnialność {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Wykorzystuje aksjomat rozłączności.

### Zupełność {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

Wykorzystuje hipotezę zupełności dla `c`.

### Eliminacja przypadków przez zaprzeczenie {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Wynika z zupełności oraz klauzuli `requires`.

### Dopasowanie wzorca nad wariantami {#pattern-matching-over-variants}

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

Translator dopasowań obniża kod do łańcucha `ite`, wykorzystując
aksjomaty rozłączności do propagacji tożsamości konstruktora przez
każdą gałąź.

## Zakres i ograniczenia {#scope-and-limits}

**W zakresie** (pełna automatyzacja):

* Warianty zeroargumentowe — `type T is A | B | C;` bez ładunku.
* Twierdzenia o równości / rozróżnialności parami.
* Twierdzenia o zupełności nad zadeklarowanymi konstruktorami.
* Wyrażenia `match` z dyskryminatorami literałowymi lub odniesieniami
  do konstruktorów.
* Kombinacje powyższych — łańcuchy `requires`/`ensures`, koniunkcje,
  alternatywy, implikacje.

**Obecne ograniczenia** (nieobsługiwane przez kodowanie konstruktorów
zeroargumentowych):

* Warianty z argumentami ładunku — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  Obecne kodowanie potrafi stwierdzić `Maybe.None != Maybe.Some`, ponieważ
  odniesienia do konstruktorów są odrębnymi symbolami SMT, lecz nie
  potrafi zdekomponować termu `Maybe.Some(v)` i wnioskować o `v`.
* Równość strukturalna modulo argumenty konstruktorów — dwa termy
  `Cons(1, [2,3])` równe dlatego, że ich składowe są równe.
* Zasady rekursji indukcyjnej — `∀c: T. P(c)` sprowadzone do
  rozumowania przez rozbicie na przypadki.

W przypadku takich twierdzeń użyj strategii `@verify(certified)` lub
ciała `proof by induction` z jawnymi ciałami przypadków; niższa warstwa
solwera posiada natywną obsługę typów danych ADT (aktywowaną przez
ścieżkę SyGuS przy `@verify(synthesize)`). Verum emituje również
prawdziwe typy danych SMT dla `Type::Variant` poprzez translator
typów — każdy wariant staje się konstruktorem z polami o typach
ładunku, a strukturalnie identyczne typy wariantowe są buforowane pod
tym samym rodzajem.

## Jak zapełniany jest rejestr {#how-the-registry-is-populated}

Na początku każdego przebiegu weryfikacji dowodów
`proof_verification::variants::ProofVariants::collect` przechodzi przez
lokalne oraz publicznie zamontowane deklaracje `ItemKind::Type` z ciałem
`TypeDeclBody::Variant`, a następnie `ProofVariants::register_theorems`
zapełnia `ProofSearchEngine`:

1. **Lokalne skończone warianty zeroargumentowe** (`FiniteVariant::from_declaration`
   z `constructors.len() > 1`) są rejestrowane przez
   `engine.register_local_variant(finite)`, dostarczając rozłączność
   par konstruktorów oraz domkniętą zupełność w każdym kontekście
   solwera `try_smt_discharge`.
2. **Pozostałe typy wariantowe** są rejestrowane przez
   `engine.register_variant_type(name, constructors)` i odpytywane przez
   przebieg elaboracji hipotez, gdy parametr twierdzenia ma typ
   wariantowy.

Brak wpisywania na sztywno biblioteki standardowej — ta sama maszyneria
ma zastosowanie bez rozróżnienia do typów definiowanych przez
użytkownika, typów biblioteki standardowej (`Maybe`, `Result`) oraz
typów z zewnętrznych korpusów.

## Poprawność (Soundness) {#soundness}

Kodowanie jest zachowawcze z konstrukcji:

* Aksjomaty rozłączności stwierdzają `T.A != T.B` — jest to poprawne
  dla każdej interpretacji używającej różnych wartości dla różnych
  konstruktorów syntaktycznych, co odpowiada zadeklarowanej semantyce
  języka.
* Aksjomaty zupełności stwierdzają alternatywę nad zadeklarowanymi
  konstruktorami — poprawne dla każdego zamkniętego typu
  wariantowego. Verum nie posiada na tej warstwie wariantów otwartych
  ani rozszerzalnych.
* Fałszywe twierdzenia zawodzą:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (z pominięciem `Color.Blue`) poprawnie zgłasza kontrprzykład `c = Color.Blue`.

Testy regresyjne poprawności na fałszywych twierdzeniach weryfikują, że
pominięcie dowolnego zadeklarowanego konstruktora powoduje odrzucenie
zobowiązania z brakującym wariantem jako kontrprzykładem.

## Wskazówki implementacyjne {#implementation-pointers}

* Moduł `proof_verification::variants` (`crates/verum_compiler/src/phases/proof_verification/variants.rs`):
  * `ProofVariants::collect(module, mounted)` — zbiera lokalne i zamontowane deklaracje wariantów.
  * `ProofVariants::register_theorems(engine)` — rejestruje skończone lokalne warianty oraz typy wariantowe w silniku przeszukiwania dowodów.
  * `ProofVariants::register_reflection(registry)` — rejestruje nazwy typów wariantowych na potrzeby odzwierciedlenia uściśleń.
* Moduł `proof_search`:
  * `ProofSearchEngine::register_local_variant` — rejestracja rozłączności i zupełności skończonych wariantów.
  * `ProofSearchEngine::register_variant_type` — rejestr wariantów.
  * `try_smt_discharge` — miejsce asercji.
* Moduł `translate`:
  * Gałąź dostępu do pola rozróżnia `Type.Variant` (odbiornik pisany
    wielką literą) od dostępu do pola rekordu, dzięki czemu obie
    strony `c == Color.Red` oznaczają ten sam symbol SMT.

## Dalsza lektura {#further-reading}

* [Trasowanie SMT](smt-routing.md) — sposób dysponowania adapterami
  solwerów.
* [Odzwierciedlenie uściśleń](refinement-reflection.md) — rozwijanie
  funkcji użytkownika na poziomie solwera.
* [Dowody](proofs.md) — warstwa taktyk i formy ciał dowodów.
