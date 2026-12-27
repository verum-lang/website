---
sidebar_position: 5
title: Cytowanie wieloetapowe
description: "N-poziomowe metaprogramowanie etapowane w Verum — meta(N), quote(M), międzyetapowe lift, $(stage N){ ... } i sekwencje ucieczki $$."
locale: "pl"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/pl/docs/language/meta/staging"
---

# Cytowanie wieloetapowe {#multi-stage-quoting}

W metaprogramowaniu jednoetapowym funkcja `meta fn` działa na **etapie 1** i
wytwarza kod dla **etapu 0** (czasu wykonania). Verum uogólnia to na
**cytowanie N-etapowe**: funkcja etapu 2 generuje funkcje meta etapu 1, funkcja
etapu 3 generuje funkcje etapu 2 i tak dalej.

## Szybki start {#quick-start}

Oddziel etapowanie czasu kompilacji (`@const fn` ewaluowane do stałych `const`)
od wykonania w czasie rzeczywistym na etapie 0 w `fn main()`:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Etapy i arytmetyka etapów {#stages-and-stage-arithmetic}

| Etap | Składnia | Generuje |
|:----:|----------|----------|
| 0 | `fn` (czas wykonania) | Wykonuje się w czasie wykonania |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` lub `quote(0) { ... }` → kod etapu 0 |
| 2 | `meta(2) fn` | `quote { ... }` lub `quote(1) { ... }` → kod `meta fn` etapu 1 |
| 3 | `meta(3) fn` | `quote { ... }` lub `quote(2) { ... }` → kod `meta(2) fn` etapu 2 |

Podstawowy niezmiennik spójności etapów (`grammar/verum.ebnf` `meta_modifier`
i `quote_expr`, egzekwowany kodem błędu **`M405`**):

> Wewnątrz funkcji na etapie `N` czyste `quote { ... }` celuje w etap `N - 1`.
> Jawne `quote(M) { ... }` **musi spełniać `M < N`**.

Napisanie `quote(2) { ... }` bezpośrednio wewnątrz `meta(2) fn` jest błędem
etapu (`M405: Quote stage 2 >= current stage 2`); funkcja etapu 2 cytuje kod
**etapu 1** przez `quote(1) { ... }` (lub czyste `quote { ... }`), a wewnątrz
tej wygenerowanej `meta fn` etapu 1, `quote(0) { ... }` (lub czyste
`quote { ... }`) cytuje kod **etapu 0**.

## Kiedy warto stosować wiele etapów {#when-multi-stage-is-worth-it}

Większość kodu czasu kompilacji potrzebuje wyłącznie etapu 1. Sięgnij po
`meta(2)`, gdy masz rzeczywisty dwupoziomowy problem generowania:

- **Biblioteki generujące makra** — biblioteka generuje wyspecjalizowane
  derywacje lub kodeki etapu 1 dopasowane do dostarczonego przez użytkownika
  schematu lub protokołu.
- **Specjalizacja etapowana** — etap 2 emituje generator etapu 1
  wyspecjalizowany dla ustalonych wymiarów lub układów pamięci, który etap 1
  następnie rozwija w jądra czasu wykonania.
- **Generatory taktyk** — etap 2 wytwarza wielokrotnego użytku taktyki
  dowodowe etapu 1.

## Deklarowanie funkcji etapu 2 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Etap 2 generuje kod etapu 1 za pomocą quote(1) (lub czystego quote):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Etap 1 generuje kod czasu wykonania etapu 0 za pomocą quote(0) (lub czystego quote):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Czytając od zewnątrz do środka:

1. `meta(2) fn generator_for<T>` wykonuje się na etapie 2.
2. `quote(1) { ... }` obniża etap z 2 do 1, wytwarzając tokeny funkcji
   `meta fn inner()` etapu 1.
3. Wewnątrz `inner()` konstrukcja `quote(0) { ... }` obniża etap z 1 do 0,
   wytwarzając funkcję czasu wykonania.

## Odwołania międzyetapowe {#cross-stage-references}

Wiązanie utworzone na etapie `N` **nie jest niejawnie widoczne** wewnątrz
cytowanego bloku celującego w etap `N - 1` lub niższy; granicę etapu musisz
przekroczyć jawnie. Obsługują to trzy mechanizmy:

### `lift(expr)` — podnoszenie wartości do tokenów {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` wylicza `expr` na bieżącym etapie i osadza jego wartość jako
literał tokenowy w cytowanym wyniku (cukier składniowy dla
`$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // wiązanie etapu 1
    quote(0) {
        let y: Int = lift(x);    // utrwalone jako literał 42 w kodzie etapu 0
    }
}
```

### `$(stage N){ expr }` — jawne przejście do etapu {#stage-n-expr-explicit-stage-escape}

Wylicza `expr` na etapie `N` i wkleja wynik do otaczającego cytowania:

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Głębokość wklejania wieloetapowego (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

Liczba wiodących znaków `$` wybiera, ile poziomów cytowania wyżej odczytuje
wklejenie:

- `$var` — wklejenie od producenta otaczającego cytowania (etap `N - 1`
  wewnątrz generatora etapu `N` lub etap 1 wewnątrz cytowania etapu 0).
- `$$var` — wklejenie o jeden poziom cytowania dalej na zewnątrz (etap 2 do
  cytowania etapu 0 zagnieżdżonego w cytowaniu etapu 1).
- `$$$var` — wklejenie o dwa poziomy dalej na zewnątrz (etap 3 do etapu 0).

Ta sama reguła dotyczy wklejeń wyrażeń (`${expr}`, `$${expr}`) oraz powtórzeń
(`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // wklejone dosłownie z etapu 2 do etapu 0
            }
        }
    }
}
```

Napisanie `$body` w wewnętrznym `quote(0)` szukałoby wiązania etapu 1 o
nazwie `body` zamiast parametru etapu 2.

## Błędy niezgodności etapów {#stage-mismatch-errors}

Kompilator śledzi etap każdej funkcji, cytowania i wiązania, zgłaszając przy
naruszeniach strukturalne błędy serii `M` oraz ostrzeżenia lintera `W10xx`:

| Kod | Przyczyna | Rozwiązanie |
|-----|-----------|-------------|
| `M006` | Nieprawidłowy poziom etapu w `meta(N)` lub `quote(M)` | Użyj prawidłowego nieujemnego całkowitego poziomu etapu |
| `M007` | Naruszenie spójności etapów | Zachowuj kolejność wywołań międzyetapowych od wyższego etapu do niższego |
| `M405` | `QuoteStageError`: `quote(target)` ma `target >= current` | Upewnij się, że `target < current` (np. `quote(1)` wewnątrz `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: wartości nie można podnieść do tokenów | Wyodrębnij reprezentację możliwą do podniesienia (typ prymitywny, `Text`, `TokenStream`, `List`) przed wywołaniem `lift(...)` |
| `W1000` / `W1001` / `W1002` | Lint etapów: niezgodność etapu cytowania, nieużywany etap lub obniżenie etapu | Dopasuj adnotacje etapów do faktycznego zagnieżdżenia cytowań |

## Ograniczenia `lift` {#lift-limits}

Podnosić można wartości posiadające kanoniczną reprezentację tokenową czasu
kompilacji (typy prymitywne, takie jak `Int`, `Float`, `Bool`, `Char`, `Text`,
`TokenStream`, `Token` oraz `List` wartości możliwych do podniesienia).
Wartości bez reprezentacji źródłowej nie mogą być podniesione i kończą się
błędem **`M406`**:

- Wskaźniki do funkcji lub domknięcia.
- Referencje (`&T`, `&checked T`, `&unsafe T`).
- Nieprzezroczyste uchwyty czasu wykonania (gniazda, deskryptory plików,
  muteksy).

Przed wywołaniem `lift(...)` wyodrębnij metadane możliwe do serializacji
(nazwy, liczebności, stałe prymitywne).

## Etapowanie a higiena {#staging-and-hygiene}

Każdy etap utrzymuje własny zbiór zakresów higieny. Użyj
`Hygiene.stage_unique_ident(base)` (lub `StageInfo.stage_unique_ident(base)`),
gdy generujesz identyfikatory, które muszą pozostać rozróżnialne pomiędzy
zagnieżdżonymi etapami:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // odrębne wiązanie wygenerowane na etapie 2
                let $inner_name = 2;   // odrębne wiązanie wygenerowane na etapie 1
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Debugowanie kodu wieloetapowego {#debugging-multi-stage-code}

1. **Kontekst `StageInfo` (`core.meta.contexts.StageInfo`)** — odpytuj stan
   etapu bezpośrednio wewnątrz `meta fn` i loguj go przez
   `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Limity na etap: `stage_iteration_limit()`, `stage_recursion_limit()`,
     `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Diagnostyka niezgodności etapów** — raportuje błędny zakres wraz z
   bieżącym etapem, docelowym etapem oraz wskazówką naprawczą w treści
   komunikatu diagnostycznego.

## Praktyczny przykład — etapowana specjalizacja jądra obliczeniowego {#practical-example-staged-kernel-specialisation}

Generator etapu 2 przyjmuje wymiary tensora znane w czasie kompilacji i emituje
funkcję meta etapu 1 dopasowaną do tego kształtu, która z kolei emituje funkcję
czasu wykonania etapu 0 z utrwalonym obliczonym rozmiarem kafelka:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## Zobacz także {#see-also}

- **[Model kompilacji](./compilation-model)** — potok wieloprzebiegowy i
  gwarancje piaskownicy.
- **[Cytowanie i higiena](./quote-and-hygiene)** — cytowanie jednoetapowe i
  higiena oparta na zbiorach zakresów.
- **[API strumienia tokenów](./token-api)** — `TokenStream`, `Token`,
  `MetaSpan` oraz `StageInfo`.
- **[Diagnostyka](./error-codes)** — `M006`, `M007`, `M405`, `M406` oraz
  `W1000`–`W1002`.
