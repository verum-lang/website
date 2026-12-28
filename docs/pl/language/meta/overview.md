---
sidebar_position: 1
title: Metaprogramowanie
description: "System metaprogramowania Verum — jeden język używany w czasie kompilacji i w czasie wykonania, jednoczący atrybuty, derywacje, makra, cytowania, procedury obsługi literałów oraz refleksję w czasie kompilacji."
locale: "pl"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/pl/docs/language/meta/overview"
---

# Metaprogramowanie {#metaprogramming}

Metaprogramowanie w Verum nie jest osobnym dialektem. **Język, którego używasz w
czasie kompilacji, jest tym samym językiem, którego używasz w czasie wykonania**,
z tym samym systemem typów, rozwiązywaniem modułów, kontekstami i narzędziami —
wykonywanym na wcześniejszym etapie. Nie ma tu podziału na `macro_rules!` kontra
makra proceduralne ani przyrostka `!` w żadnym miejscu składni.

Ta strona stanowi mapę podsystemu. Każda powierzchniowa forma czasu kompilacji
w Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`, `sql#"..."`,
`f"..."`, `meta fn` oraz `quote { ... }` — jest obsługiwana przez opisany tu
mechanizm.

Ewaluacja w czasie kompilacji obsługuje podzbiór form wyrażeń; samo akceptowanie
składni nie oznacza jeszcze obsługi po stronie ewaluatora. Nawiasy zachowują
obliczenie. Nieobsługiwana ewaluacja generuje diagnostykę zamiast niejawnego
cytowania: gdy wynikiem ma być składnia, a nie wyliczona wartość, użyj
`quote { ... }`. Deklaracje meta z niezinstancjonowanymi parametrami
generycznymi nie są wykonywane tylko dlatego, że nie mają parametrów
wartościowych.

## Szybki start {#quick-start}

Wykonaj funkcję `@const` w czasie kompilacji, aby wypełnić element `const`, oraz
sprawdź metadane pliku źródłowego czasu kompilacji za pomocą `@file()`:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## Co daje Verum w czasie kompilacji {#what-compile-time-verum-gives-you}

Cztery możliwości, w rosnącej kolejności siły wyrazu:

1. **Ewaluacja w czasie kompilacji** — `@const`, zwijanie stałych oraz czyste
   obliczenia czasu kompilacji. Wartości obliczane podczas kompilacji i
   wbudowywane w wynik.
2. **Generowanie kodu** — derywacje (`@derive`), niestandardowe makra
   derywujące (`@derive_macro`), transformacje atrybutów, funkcje `meta fn`
   przypominające wywołania funkcji oraz deklaratywne reguły `meta`.
3. **Refleksja w czasie kompilacji** — inspekcja typów, pól, wariantów,
   protokołów, atrybutów, metadanych projektu oraz zależności modułów za
   pośrednictwem typowanych kontekstów meta.
4. **Rozszerzanie literałów** — literały znacznikowe (`sql#"..."`, `rx#"..."`,
   `json#"..."`, `sh#"..."`) oraz bezpieczne procedury obsługi interpolacji
   (`@interpolation_handler`).

Wszystkie cztery działają w deterministycznym, izolowanym (sandboxed)
środowisku czasu kompilacji z jawnymi wymaganiami dotyczącymi uprawnień,
deklarowanymi przez tę samą klauzulę `using [...]`, której używa się dla
kontekstów czasu wykonania.

## Model mentalny na jednym schemacie {#mental-model-in-one-picture}

```text
kod źródłowy (.vr)
    │
    │  przebieg 1: parsowanie każdego pliku, rejestracja elementów i procedur obsługi meta
    ▼
rejestr meta  ─────────┐
    │                  │
    │  przebieg 2:     │  procedury obsługi działają z:
    │  rozwijanie makr │  • pełnymi metadanymi typów
    │                  │  • strumieniem tokenów / wejściem AST
    │  ◄───────────────┘  • kontekstem higieny
    ▼
rozwinięte AST
    │
    │  przebieg 3: sprawdzanie typów, CBGR, konteksty, weryfikacja
    ▼
kod bajtowy VBC → interpreter / AOT
```

Architektura wieloprzebiegowa rozwiązuje problem jajka i kury: makra potrzebują
deklaracji do inspekcji, podczas gdy sprawdzanie typów wymaga uprzedniego
rozwinięcia makr. Dzięki zarejestrowaniu deklaracji ze wszystkich modułów przed
rozwijaniem oba przebiegi widzą spójny program. Zobacz
[Model kompilacji](./compilation-model).

## Przegląd form powierzchniowych {#the-surface-forms-at-a-glance}

### Atrybuty — adnotacje czasu kompilacji {#attributes-compile-time-annotations}

Każda konstrukcja z prefiksem `@` w pozycji deklaracji jest atrybutem
walidowanym względem rejestru atrybutów kompilatora:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — syntetyzuje `implement P for T`. Zobacz
  [Derywacje](./derives), aby poznać derywacje rozwijane na zwykłej ścieżce
  źródłowej.
- `@verify(strategy)` — wybiera strategię weryfikacji dla danego elementu.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  kontroluje układ pamięci typu.
- `@cfg(predicate)` — kompilacja warunkowa dla elementów, metod, pól,
  wariantów i bloków.
- `@differentiable(wrt = "...")` — automatyczne różniczkowanie.
- `@specialize` — specjalizacja implementacji protokołu.

Pełną listę znajdziesz w [Atrybuty](/pl/docs/language/attributes) oraz
[Rejestr atrybutów](/pl/docs/reference/attribute-registry).

### `meta fn` — funkcja czasu kompilacji {#meta-fn-the-compile-time-function}

`meta fn` to czysta funkcja czasu kompilacji. Używa zwykłej składni Verum dla
parametrów, ograniczeń generycznych, typów uściślających oraz kontekstów meta
`using [...]` i zazwyczaj zwraca `TokenStream`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

Funkcja `meta fn` wykonuje się na etapie 1 (w czasie kompilacji) wewnątrz
[piaskownicy meta](./compilation-model#the-meta-sandbox).

### `quote { ... }` — strukturalne konstruowanie kodu {#quote-structured-code-construction}

`quote { ... }` buduje `TokenStream` bezpośrednio ze składni Verum, z
operatorami wklejania (splice) wciągającymi wartości czasu kompilacji:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` wkleja wartość w cytowaną składnię. Programowe konstruowanie z
  nazw, literałów i strumieni opisano w
  [Budowanie strumieni tokenów](./quote-and-hygiene#building-token-streams).
- `$var` jest skrótem dla `${var}` na identyfikatorze.
- `$[for x in xs { ... }]` powtarza szablon tokenów dla sekwencji.
- `$(stage N){ expr }` wylicza `expr` na etapie `N` i wkleja wynik.
- `$$var` przekracza granicę etapu wewnątrz zagnieżdżonych cytowań (zobacz
  [Etapowanie](./staging)).
- `lift(value)` podnosi wartość czasu kompilacji do tokenów na bieżącym
  etapie.

Pełna dokumentacja: [Cytowanie i higiena](./quote-and-hygiene).

### Strumienie tokenów i refleksja {#token-streams-and-reflection}

Gdy funkcja meta musi bezpośrednio badać tokeny lub metadane typów, używa typów
`TokenStream` / `TokenTree` / `Token` z `core.meta.token`, nieprzezroczystych
uchwytów AST (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
`Statement`, `MetaBlock`) przez `AstAccess` oraz rekordów refleksji
(`FieldInfo`, `VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) z
`core.meta.reflection`. Zobacz [API strumienia tokenów](./token-api).

### Procedury obsługi literałów {#literal-handlers}

Literały znacznikowe (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`,
`sh#"..."`) przypisują nominalne typy domenowe w `verum_types` i
współpracują z parserami czasu kompilacji w `LiteralRegistry` (wywoływanym
podczas `MacroExpansionPhase` w `verum_compiler::api::compile_with_config`).
W domyślnym potoku CLI `CompilationPipeline` (`verum check`, `verum run`,
`verum build`) walidacja zawartości przez `LiteralRegistry` nie jest
uruchamiana — `json#` i `sh#` otrzymują podstawowe sprawdzenia strukturalne w
czasie parsowania, a `sh#` obniża się bezpośrednio do `ShellCommand.new(...)`.
Procedury obsługi definiowane przez użytkownika deklaruje się za pomocą
`@tagged_literal("tag")` i `@interpolation_handler("name")`. Zobacz
[Literały znacznikowe](/pl/docs/language/tagged-literals) oraz
[Procedury obsługi literałów](./literal-handlers).

### Cztery rodzaje makr {#the-four-macro-kinds}

Verum porządkuje generowanie składni w czasie kompilacji w cztery formy
powierzchniowe (zobacz [Rodzaje makr](./macro-kinds)):

- **Derywujące** — `@derive(P)` na deklaracji typu; emituje bloki `implement`.
- **Atrybutowe** — `@name(args)` na elemencie; bada lub przekształca
  deklaracje.
- **Funkcyjne** — `@name(args)` / `@name[...]` / `@name{...}` w pozycji
  wyrażenia lub instrukcji, używające prefiksu `@` (nigdy `!`).
- **Deklaratywne** — `meta name(x: expr) { pattern => expr }` przepisywanie
  oparte na regułach (`grammar/verum.ebnf` `meta_def`).

## Czternaście kontekstów czasu kompilacji {#the-fourteen-compile-time-contexts}

Każda funkcja meta deklaruje swoje możliwości w czasie kompilacji za pomocą
`using [...]`. W `core.meta.contexts` zdefiniowano czternaście kontekstów meta:

| Kontekst | Główna rola |
|----------|-------------|
| `TypeInfo` | Refleksja typów — nazwy, pola, warianty, parametry generyczne, protokoły, układ pamięci |
| `AstAccess` | Parsowanie strumieni tokenów do uchwytów AST, odwiedzanie AST, formatowanie, zakresy (spans) |
| `CompileDiag` | Błędy, ostrzeżenia, uwagi, podpowiedzi oraz strukturalne konstruktory diagnostyki |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Odczyt plików w zakresie projektu (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Konfiguracja budowania, wersja kompilatora, aktywne limity zasobów piaskownicy |
| `MacroState` | Buforowanie między wywołaniami (`cache_get`, `cache_set`, `memo`) i śledzenie zależności |
| `SourceMap` | Śledzenie pochodzenia i mapowanie zakresów dla generowanego kodu |
| `StageInfo` | Bieżący etap, docelowy etap cytowania, łańcuch generacji, limity dla etapu |
| `ProjectInfo` | Metadane manifestu cog, zależności, włączone funkcje (features), potrójna docelowa (target triple) |
| `CodeSearch` | Zapytania do bazy kodu o funkcje, typy, użycia i moduły |
| `Schema` | Walidacja strukturalna wygenerowanych wartości `TokenStream` |
| `DepGraph` | Graf zależności modułów, wykrywanie cykli, porządek topologiczny |
| `MetaBench` | Pomiar czasu w czasie kompilacji, zużycie pamięci i liczniki |

Standardowe grupy kontekstów (również w `core.meta.contexts`) łączą typowe
podzbiory:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
oraz `MetaFull`. Pełne szczegóły API znajdują się w **[stdlib → meta](/pl/docs/stdlib/meta)**.

## Higiena w jednym zdaniu {#hygiene-in-one-sentence}

Identyfikatory wprowadzone wewnątrz `quote { ... }` nie mogą przypadkowo
przechwycić wiązań wywołującego, a identyfikatory wklejone do cytowania
zachowują swoje pierwotne znaczniki zakresu. Zobacz
[Cytowanie i higiena](./quote-and-hygiene).

## Etapowanie w jednym akapicie {#staging-in-one-paragraph}

Zwykła funkcja `meta fn` wykonuje się na etapie 1; `quote { ... }` lub
`quote(0) { ... }` wewnątrz niej generuje kod czasu wykonania etapu 0. Gdy
potrzebujesz funkcji czasu kompilacji, która generuje inną funkcję czasu
kompilacji, napisz `meta(2) fn` z `quote(1) { ... }` (etap docelowy jest
zawsze ostro mniejszy od bieżącego etapu). Wartości międzyetapowe korzystają z
`lift(value)` lub `$(stage N){ expr }`. Zobacz [Etapowanie](./staging).

## Piaskownica meta w jednym akapicie {#the-meta-sandbox-in-one-paragraph}

Każda funkcja `meta fn` wykonuje się w deterministycznej piaskownicy, która
zabrania operacji sieciowych I/O, zegarów, losowości, uruchamiania procesów,
kodu `unsafe` oraz mutowalnych zmiennych globalnych. Jedynym dozwolonym
dostępem do systemu plików jest odczyt w zakresie projektu wyłącznie do
odczytu przez `BuildAssets`. Dzięki temu kompilacja pozostaje czystą funkcją
swoich danych wejściowych, co umożliwia powtarzalne budowanie i przyrostowe
buforowanie. Zobacz
[Model kompilacji → piaskownica](./compilation-model#the-meta-sandbox).

## Kiedy po co sięgnąć {#when-to-reach-for-what}

| Problem | Narzędzie |
|---------|-----------|
| Dodanie `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` lub `Default` | `@derive(...)` |
| Zdefiniowanie niestandardowej procedury derywującej | `@derive_macro("Name")` na `meta fn` |
| Wstawienie ewaluacji czasu kompilacji jako stałej | `@const(expr)` lub `meta fn` |
| Zapisanie domenowo typowanego literału SQL, regex, JSON, URI lub powłoki | Wbudowany literał znacznikowy (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Dodanie literału znacznikowego specyficznego dla domeny | `@tagged_literal("tag")` na `meta fn` |
| Automatyczne eskejpowanie interpolowanych wartości | `@interpolation_handler("name")` na `meta fn` |
| Dopasowywanie wzorców składniowych do prostszej składni | Deklaratywne `meta name(params) { pattern => expr }` |
| Generowanie kodu na podstawie pliku schematu projektu | `meta fn` z `using [BuildAssets, Schema, CompileDiag]` |
| Wytworzenie `meta fn` etapu 1 z generatora etapu 2 | `meta(2) fn` zwracająca `quote(1) { ... }` |

## Kompletny mały przykład {#a-complete-small-example}

Niestandardowa procedura obsługi derywacji, która syntetyzuje `to_url_query()`
oraz `from_url_query()` dla typu rekordowego za pomocą `TypeInfo`, `Hygiene`
i `CompileDiag`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError` oraz `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) znajdują się w `core.net.url` (`parse_query_map` to lokalna funkcja
pomocnicza aplikacji dzieląca pary `k=v&...` na `Map<Text, Text>`). Zauważ, że
`$[for item in list { ... }]` przyjmuje sam identyfikator listy (a nie
`list.iter()`) i rozwija surowe cytowane drzewa tokenów — oblicz identyfikatory
etapu 1 (`Token.ident`, `lift`) przed `quote` i wklej wynikowe strumienie
tokenów do powtórzenia.

:::note{title="Obecny status rozwijania derywacji definiowanych przez użytkownika"}

`@derive_macro("Name")` rejestruje procedury obsługi w `MetaRegistry`
kompilatora podczas przebiegu 1. Na zwykłej ścieżce kompilacji źródeł
wbudowane derywacje (`Clone`, `PartialEq`, `Eq`, `Hash`, a także `Ord` i
`Default` w budowaniach projektów) rozwijają się bezpośrednio, natomiast
niezastosowane nazwy derywacji zgłaszają `W0507`. Zobacz
[Derywowane implementacje protokołów](./derives).

:::

## Obserwowalność {#observability}

- Diagnostyka z `CompileDiag` przepływa przez standardowy potok kompilatora
  (`verum build`, `verum check`, LSP oraz CI).
- Metryki czasu wykonania i pamięci w czasie kompilacji są dostępne programowo
  za pośrednictwem kontekstu `MetaBench`.
- Dedykowane flagi CLI do zrzutu rozwinięć makr (`expand-macros`,
  `--show-expansions`) nie są obecnie zaimplementowane w `verum build` ani
  `verum check`.

## Dalsza lektura {#further-reading}

Pozostała część przewodnika po metaprogramowaniu:

- **[Model kompilacji](./compilation-model)** — potok wieloprzebiegowy,
  piaskownica, gwarancje determinizmu i limity zasobów.
- **[Rodzaje makr](./macro-kinds)** — formy derywujące, atrybutowe, funkcyjne
  i deklaratywne.
- **[Cytowanie i higiena](./quote-and-hygiene)** — `quote { ... }`, operatory
  wklejania, `QuoteBuilder` oraz higiena oparta na zbiorach zakresów.
- **[Etapowanie](./staging)** — wieloetapowe `meta(N)` i `quote(M)`, `lift`,
  `$(stage N){ ... }` oraz sekwencje ucieczki `$$`.
- **[API strumienia tokenów](./token-api)** — `TokenStream`, `Token`,
  `Literal`, `MetaSpan`, `CompileDiag` oraz `core.meta.reflection`.
- **[Derywacje](./derives)** — dostarczane derywacje i dokładna semantyka
  generowanego kodu.
- **[Procedury obsługi literałów](./literal-handlers)** — wbudowane literały
  znacznikowe, `@tagged_literal` i `@interpolation_handler`.
- **[Diagnostyka](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`,
  `W0400`–`W0403`, `W0507`, `W1000`–`W1002` oraz zalecenia `MetaLinter`.

Oraz w powiązanych sekcjach:

- **[Atrybuty](/pl/docs/language/attributes)** — przewodnik użycia atrybutów
  deklaracji.
- **[Dokumentacja → funkcje meta](/pl/docs/reference/meta-functions)** —
  kompletny rejestr funkcji `@name(...)` w pozycji wyrażenia.
- **[Dokumentacja → rejestr atrybutów](/pl/docs/reference/attribute-registry)**
  — każdy zarejestrowany atrybut deklaracji wraz z celami i semantyką.
- **[stdlib → meta](/pl/docs/stdlib/meta)** — interfejs API każdego kontekstu
  meta.
- **[Książka kucharska → napisz derywację](/pl/docs/cookbook/write-a-derive)**
  — praktyczny przewodnik krok po kroku.
- **[DSL dowodzenia](/pl/docs/language/proof-dsl)** — integracja taktyk i
  dowodów.
