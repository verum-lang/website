---
sidebar_position: 4
title: "Cytowanie, wklejanie i higiena"
description: "Język szablonów quote { ... }, formy wklejania, QuoteBuilder oraz higiena oparta na zbiorach zakresów."
locale: "pl"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/pl/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, wklejanie i higiena {#quote-splicing-and-hygiene}

Verum udostępnia dwa sposoby konstruowania kodu w czasie kompilacji:
deklaratywny szablon `quote { ... }` (podstawowa forma wewnątrz ciał `meta fn`)
oraz imperatywne API `QuoteBuilder` / `TokenStream` (opisane w
[Budowanie strumieni tokenów](#building-token-streams) i
[API strumienia tokenów](./token-api)).

Ta strona wyjaśnia cytowanie, każdy operator wklejania (splicing) w
`grammar/verum.ebnf` oraz **model higieny oparty na zbiorach zakresów**, który
zapobiega przypadkowemu przechwytywaniu nazw.

## Szybki start {#quick-start}

Przechwyć pisownię tokenu identyfikatora w czasie kompilacji za pomocą
`@stringify(...)` obok obliczenia `@const` wykonywanego w czasie kompilacji:

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — wyrażenie strumienia tokenów {#quote-a-token-stream-expression}

`quote { tokens }` wylicza się do `TokenStream` zawierającego zrównoważone
drzewo tokenów wewnątrz nawiasów klamrowych. Cytowane tokeny są sprawdzane
składniowo jako zrównoważone drzewo tokenów w czasie cytowania, a sprawdzane pod
kątem typów w miejscu wklejenia po rozwinięciu:

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### Cytowania wielotokenowe {#multi-token-quotes}

Cytowanie może wytworzyć dowolną jednostkę gramatyczną poprawną w docelowym
miejscu wklejenia:

- **Cytowanie wyrażenia**: `quote { x + 1 }`
- **Cytowanie instrukcji**: `quote { let y = f(); }`
- **Cytowanie elementu**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Cytowanie bloku**: `quote { { let a = 1; a + 1 } }`

Nieprawidłowa składnia cytowania lub niedopasowane formy wklejania emitują
błędy `M400` (`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`) lub `M409` (`RepetitionMismatch`).

## Formy wklejania {#splice-forms}

Gramatyka (`grammar/verum.ebnf` `quote_expr`) definiuje pięć konstrukcji
wklejania wewnątrz `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — wklejanie wyrażenia {#expr-expression-splice}

Wylicza `expr` w czasie kompilacji i wkleja wynikowe tokeny do otaczającego
cytowania. Akceptuje `TokenStream`, `Token`, literały lub wartości
implementujące `ToTokens`:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // wkleja literał 42
}
```

Cztery uchwyty AST dostarczane przez kompilator (`MetaExpr`,
`core.meta.contexts.Type`, `Item` oraz `Pattern`, obok `TokenStream`)
implementują `ToTokens` (`Statement` oraz `MetaBlock` nie implementują
`ToTokens`). Wywołanie `to_tokens()` zachowuje kolejność tokenów oraz zakresy
źródłowe (uwaga: uchwyt składni typu należy zapisać jako
`core.meta.contexts.Type`, ponieważ samo `Type` nazywa uniwersum):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — skrót dla identyfikatora {#var-identifier-shorthand}

Skrót dla `${var}` podczas wklejania pojedynczego wiązania zmiennej:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Używaj `${expr}`, gdy wklejasz złożone wyrażenia, odwołania do pól lub
wywołania metod.

### `$[for pattern in iter { ... }]` — powtarzanie {#for-pattern-in-iter-repetition}

Powtarza cytowany szablon po liście czasu kompilacji związanej z prostym
identyfikatorem (`iter` musi być identyfikatorem, a nie wywołaniem metody takim
jak `fields.iter()`, zaś ciało `{ ... }` rozwija się jako surowe cytowane drzewa
tokenów, a nie instrukcje etapu 1):

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

Gdy potrzebujesz jawnych separatorów między powtarzanymi strumieniami (takich
jak przecinki na liście argumentów), zbuduj `List<TokenStream>` i połącz je za
pomocą `core.meta.quote.join_with(streams, sep)`.

### Emisja warunkowa {#conditional-emission}

`quote` nie wprowadza osobnej składni `$[if ...]`. Fragmenty warunkowe obliczaj
zwykłymi wyrażeniami `if` języka Verum i wklejaj wynikowy `TokenStream`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }` i `lift(expr)` — wklejanie wieloetapowe {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` celuje w jawny niższy etap `M` (zawsze ostro mniejszy od
etapu otaczającego — na przykład `quote(1) { ... }` wewnątrz `meta(2) fn` oraz
`quote(2) { ... }` wewnątrz `meta(3) fn`). Wewnątrz zagnieżdżonych cytowań:

- `$var` wkleja do bezpośrednio otaczającego cytowania (etap `N - 1`).
- `$$var` przekracza jedną zewnętrzną granicę cytowania (etap `N - 2`);
  `$$$var` przekracza dwie itd.
- `$(stage N){ expr }` wylicza `expr` jawnie na etapie `N`.
- `lift(expr)` podnosi wartość czasu kompilacji na bieżącym etapie do tokenów.

Pełne przykłady i arytmetykę etapów znajdziesz w
[Cytowanie wieloetapowe](./staging).

## Budowanie strumieni tokenów {#building-token-streams}

`core.meta.quote.QuoteBuilder` konstruuje strumienie tokenów programowo.
Używaj `ident` dla nazw oraz `keyword` dla pisowni źródłowej reprezentowanej
przez `core.meta.token.Keyword`. Pisownia rozróżnia wielkość liter: `"fn"`,
`"Some"` i `"mount"` wytwarzają różne tokeny słów kluczowych.
`Keyword.from_name(&name)` zwraca `Maybe.None` dla nierozpoznanej pisowni;
przekazanie nierozpoznanej pisowni bezpośrednio do `QuoteBuilder.keyword`
powoduje panikę.

`new_spanned(span)` i `with_span(span)` ustawiają `MetaSpan` dla nowo
emitowanych liści i ograniczników grup. `splice(stream)` zachowuje przekazane
drzewa oraz ich oryginalne zakresy. `operator("->")` emituje dwa tokeny
interpunkcji z `Spacing.Joint` na pierwszym i `Spacing.Alone` na drugim.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` wstawia kopię separatora
między sąsiadującymi strumieniami, zachowując granice grup. Dla pustej listy
zwraca `TokenStream.empty()`; dla listy jednoelementowej zachowuje oryginalne
tokeny.

W czasie kompilacji `QuoteBuilder.interpolate` konwertuje `T: ToTokens` za
pomocą `to_tokens()` i wkleja wynikowy strumień. `QuoteBuilder.join` przyjmuje
`List<T>` z tym samym ograniczeniem i emituje interpunkcję separatora między
elementami. Obie metody wymagają kontekstu `AstAccess`.

## Model higieny {#the-hygiene-model}

Verum implementuje **higienę opartą na zbiorach zakresów**
(`crates/verum_compiler/src/hygiene/`): każdy identyfikator niesie ze sobą
zbiór nieprzezroczystych znaczników zakresu (`ScopeSet` / `SyntaxContext`).
Rozwiązywanie nazw wybiera wiązanie, którego zbiór zakresów jest podzbiorem
zbioru zakresów odwołania, preferując najbardziej szczegółowe dopasowanie.

### Znaczniki zapobiegają przypadkowemu przechwyceniu {#marks-prevent-accidental-capture}

Każde rozwinięcie cytowania tworzy świeży znacznik. Wiązania wprowadzone
wewnątrz cytowania niosą ten znacznik i nie mogą kolidować z wiązaniami w kodzie
wywołującego:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // Zmienna `y` makra i zmienna `y` wywołującego mają różne zbiory zakresów;
    // zmienna `y` wywołującego pozostaje równa 100.
}
```

### Wklejone identyfikatory zachowują znaczniki wywołującego {#spliced-identifiers-keep-caller-marks}

Gdy wywołujący przekazuje identyfikator do makra, a makro wkleja go przez
`$name` lub `${name}`, identyfikator zachowuje zbiór zakresów ze swojego
pochodzenia, dzięki czemu nadal rozwiązuje się do wiązania wywołującego:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Naruszenia higieny {#hygiene-violations}

Po podstawieniu wklejeń kompilator ponownie sprawdza rozwinięte tokeny pod
kątem naruszeń higieny (`M402` `HygieneViolation`, `M404`
`ScopeResolutionFailed`, `M408` `CaptureNotDeclared`). Jeśli makro musi
odwołać się do wiązania wywołującego, odbierz je jawnie jako parametr i
wklej, zamiast nazywać je niejawnie wewnątrz `quote`.

### `Hygiene.gensym` {#hygiene-gensym}

Gdy cytowanie wprowadza zmienne tymczasowe lub etykiety, które muszą pozostać
rozróżnialne między wywołaniami, poproś kontekst `Hygiene` o świeże nazwy:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` zwraca unikalną wartość `Text` gwarantującą brak
kolizji z kodem użytkownika ani z innymi rozwinięciami. Dla kodu
wieloetapowego `Hygiene.stage_unique_ident(base)` uwzględnia informację o
etapie, aby nazwy pozostawały odrębne na granicach etapów.

### `Hygiene.call_site()`, `def_site()` i `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Wszystkie trzy zwracają `MetaSpan`:

- **`Hygiene.call_site()`** — położenie źródłowe oraz kontekst higieny w
  miejscu wywołania makra. Używaj do diagnostyki po stronie wywołującego.
- **`Hygiene.def_site()`** — położenie oraz kontekst higieny w miejscu
  definicji makra. Używaj dla wewnętrznych funkcji pomocniczych makra i błędów
  wewnętrznych.
- **`Hygiene.mixed_site()`** — położenie miejsca wywołania z semantyką
  rozwiązywania miejsca definicji.

## Debugowanie cytowań i ślady rozwijania {#quote-debugging-and-expansion-traces}

Wewnątrz `meta fn` emituj ślady diagnostyczne za pomocą
`CompileDiag.emit_note(...)`, aby podczas kompilacji badać wygenerowane tokeny
i zakresy. (Flaga CLI `--show-expansions` nie jest obecnie zaimplementowana w
`verum build` ani `verum check`.)

### Programowy ślad rozwijania {#programmatic-expansion-trace}

Narzędzia kompilatora i testy sterujące bezpośrednio `QuoteExpander` mogą
włączyć `ExpansionConfig.debug_bindings = true` (domyślnie `false`, zero
alokacji po wyłączeniu), aby zarejestrować uporządkowany ślad sześciu punktów
kontrolnych higieny:

| Rodzaj zdarzenia | Kiedy rejestrowane |
|------------------|--------------------|
| `EnterQuote` | `enter_quote` zwiększa głębokość zagnieżdżenia cytowania |
| `ExitQuote` | `exit_quote` zmniejsza głębokość zagnieżdżenia cytowania |
| `Binding(BindingKind)` | `process_binding` rejestruje `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern` lub `Label` |
| `Reference` | `process_reference` przetwarza użycie identyfikatora |
| `Splice` | Wklejenie `$name` rozwiązuje się do wyszukania wiązania |
| `Lift` | Wyrażenie `lift(expr)` jest przetwarzane |

Każdy `DebugBindingEvent` zawiera `kind`, `name`, `span` oraz `depth` i jest
udostępniany przez `debug_bindings_log()` (zapożyczenie) oraz
`take_debug_bindings_log()` (opróżnienie).

## Praktyczny przykład — higieniczny generator getterów i setterów {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## Zobacz także {#see-also}

- **[Model kompilacji](./compilation-model)** — kiedy uruchamia się
  rozwijanie cytowań.
- **[Rodzaje makr](./macro-kinds)** — jak cytowania wpisują się w każdy rodzaj
  makra.
- **[Etapowanie](./staging)** — cytowania wieloetapowe, `lift` oraz sekwencje
  ucieczki `$$`.
- **[API strumienia tokenów](./token-api)** — `TokenStream`, `Token`,
  `MetaSpan` oraz `CompileDiag`.
- **[Diagnostyka](./error-codes)** — kody cytowań i higieny `M400`–`M409`.
