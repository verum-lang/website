---
sidebar_position: 3
title: "Cztery rodzaje makr"
description: "Makra wyprowadzające, atrybutowe, funkcjopodobne i deklaratywne w Verum — składnia, dane wejściowe, fragmenty gramatyki oraz wsparcie kompilatora."
locale: "pl"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/pl/docs/language/meta/macro-kinds"
---

# Cztery rodzaje makr {#the-four-macro-kinds}

Verum używa ujednoliconej powierzchni z prefiksem `@` w czterech formach makr
czasu kompilacji. Nigdzie w języku nie występuje sufiks makra `!`; każda
procedura obsługi czasu kompilacji jest deklarowana za pomocą `meta`.

| Rodzaj | Składnia | Rejestracja / deklaracja | Typowy wynik |
|--------|----------|--------------------------|--------------|
| **Wyprowadzające (Derive)** | `@derive(Protocol)` na typie | Wbudowane lub `@derive_macro("Name")` na `meta fn` | Jeden lub więcej bloków `implement` |
| **Atrybutowe** | `@name(args)` na elemencie | Atrybut deklaracji lub procedura obsługi `meta fn` | Element(y) z adnotacją / przekształcone |
| **Funkcjopodobne** | `@name(...)`, `@name[...]`, `@name{...}` | Metafunkcja kompilatora lub `meta fn` | Wyrażenie, instrukcja lub element |
| **Deklaratywne** | `@name(...)` | `meta name(params) { pattern => expr }` | Wyrażenie przepisane wzorcem |

## Szybki start {#quick-start}

Połącz deklaratywne makro atrybutowe `@derive(...)` z wbudowaną metafunkcją
wyrażenia (`@file()`) w uruchamialnym module:

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## Obsługa pełna vs diagnostyka na dziś {#macro-support-matrix}

| Forma | Bieżący status w kompilatorze | Uwagi |
|---|---|---|
| Wbudowane `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | Pełne wsparcie dla zwykłych źródeł i kompilacji projektowych | `Ord` i `Default` rozwijają się dodatkowo w kompilacjach projektowych |
| Własne `@derive_macro("Name")` wywoływane przez `@derive(...)` | Rejestrowane w `MetaRegistryPhase`; zwykła ścieżka źródłowa ostrzega `W0507` | Użyj jawnych bloków `implement`, gdy wymagana jest przenośna kompilacja źródeł |
| Wbudowane atrybuty deklaracji (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | Pełne wsparcie przez parser, walidację, sprawdzanie typów i generację kodu | Sprawdzane względem rejestru atrybutów kompilatora |
| Wbudowane metafunkcje wyrażeń (`@cfg(...)`, `@file()`, `@line()`, …) | Pełne wsparcie dla zaimplementowanych wpisów rejestru | Niezaimplementowane wpisy w rejestrze metafunkcji są czysto odrzucane w miejscu wywołania |
| Własne makra atrybutowe / funkcjopodobne / deklaratywne `meta` | Parsowane i etapowane w ewaluatorze meta | Sprawdź [Przegląd metaprogramowania](./overview), aby poznać bieżącą macierz kontekstów czasu kompilacji |

## Makra wyprowadzające {#derive-macros}

Wbudowane wyprowadzenia analizują deklarację typu i emitują zwykłe, sprawdzane
pod względem typów bloki `implement`:

- **Zwykła ścieżka źródłowa:** `Clone` (w tym `@clone(copy)` na polach `Copy`),
  `PartialEq`, `Eq`, `Hash`, `TypedRow` oraz `MysqlTypedRow`.
- **Kompilacje projektowe:** dodatkowo `Ord` (z `PartialOrd` dostarczanym przez
  implementację blankietową biblioteki standardowej) oraz `Default` dla
  niepustych rekordów.

Pełne reguły zawiera strona [Wyprowadzane implementacje protokołów](./derives).

W Przebiegu 1 (`MetaRegistryPhase`) własne procedury wyprowadzania są
rejestrowane przez `@derive_macro("Name")` na `meta fn`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

Na zwykłej ścieżce kompilacji źródeł żądanie nieobsługiwanego lub
zdefiniowanego przez użytkownika wyprowadzenia w `@derive(...)` emituje
ostrzeżenie `W0507`.

## Makra atrybutowe {#attribute-macros}

Atrybuty dołączają się do deklaracji (`type`, `fn`, `implement`, `module`,
`field`, `variant`) i nakładają się od góry do dołu. Wbudowane atrybuty
(`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@extract` itd.) są
walidowane przez `attr_validation.rs` i dysponowane przez przebiegi kompilatora.

Funkcja `meta fn` działająca na strumieniu tokenów elementu otrzymuje tokeny
poprzez `AstAccess` i emituje przekształconą składnię za pomocą `quote { ... }`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### Nakładanie i kompozycja {#stacking-and-composition}

Wiele atrybutów deklaracji układa się w zadeklarowanej kolejności:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

Zgodność z celem (`W0401`, oraz twardy błąd dla `@repr` na funkcjach), pary
kolidujące (`W0402`) i niepowtarzalne duplikaty (`W0403`) są sprawdzane na całym
stosie atrybutów.

## Makra funkcjopodobne {#function-like-macros}

Wywołania funkcjopodobne używają prefiksu `@` z nawiasami okrągłymi,
kwadratowymi lub klamrowymi (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

W pozycji wyrażenia kompilator waliduje każde wywołanie `@name(...)` względem
`verum_ast::meta_fn::REGISTRY`:

- Wbudowane metafunkcje w pozycji wyrażenia (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc` itd.) wymieniono w
  [Dokumentacja → Metafunkcje](/pl/docs/reference/meta-functions).
- Nieznane `@name(...)` przerywa kompilację błędem **`E0410`** (twardy błąd,
  nigdy nie jest po cichu typowane jako `Unit`).
- Wywołanie zadeklarowanego przez użytkownika makra `meta` w pozycji wyrażenia
  zgłasza błąd **`E0441`** (podając nazwę makra); rozwijanie makr na poziomie
  wyrażeń nie jest zaimplementowane.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// Składnia wywołania (zawsze prefiks @, nigdy !):
let rows = @sql_query("SELECT id, name FROM users");
```

Uwaga dotycząca ograniczników: w parserze wywołanie `@name{ ... }` w nawiasach
klamrowych w pozycji wyrażenia parsuje swoje wnętrze jako wyrażenia Verum, a
nie dowolną obcą składnię (w przeciwieństwie do `quote { ... }`, które akceptuje
zrównoważone drzewa tokenów). Dla osadzonych języków dziedzinowych, takich jak
SQL, JSON czy polecenia powłoki, preferuj
[literały ze znacznikiem](./literal-handlers) (`sql#"..."`, `json#"..."`,
`sh#"..."`).

## Makra deklaratywne (reguły `meta`) {#declarative-macros-meta-rules}

Deklaratywna forma makr w Verum używa słowa kluczowego `meta` (nie ma osobnego
słowa kluczowego `macro`). Autorytatywna gramatyka (`grammar/verum.ebnf`
`meta_def`, zaimplementowana w `crates/verum_fast_parser/src/decl.rs::parse_meta`)
ma postać:

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### Kształt i użycie {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Wywołane z prefiksem @:
let origin = @vec3(0.0, 0.0, 0.0);
```

Oraz reguła logowania wykorzystująca wbudowaną funkcję `print(...)` języka Verum:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Wywołane jako:
@log_value("count", count);
```

:::note{title="Status rozwijania dla reguł meta"}

Parser akceptuje deklaracje `meta name(params) { pattern => expr }` i wycisza
ostrzeżenia o nieznanej nazwie (`E0410`) dla wywołań pasujących do deklaracji
`meta` w tym samym module. Na etapie sprawdzania typów wywołanie zadeklarowanego
przez użytkownika makra `meta` zgłasza **`E0441`** (rozwijanie makr na poziomie
wyrażeń nie jest zaimplementowane); wszędzie tam, gdzie wymagana jest ewaluacja,
użyj zwykłej funkcji `fn`.

:::

### Obsługiwane specyfikatory `meta_fragment` {#supported-metafragment-specifiers}

`grammar/verum.ebnf` definiuje dziewięć specyfikatorów fragmentów dla parametrów
`meta` (uwaga: `parse_meta_fragment` dopasowuje obecnie wyłącznie
`TokenKind::Ident`, więc `type` oraz `pattern` — które lekser emituje jako
tokeny słów kluczowych — są obecnie odrzucane przez parser, podczas gdy
pozostałe siedem parsuje się poprawnie):

| Specyfikator | Dopasowuje | Status parsera |
|--------------|------------|----------------|
| `expr` | Wyrażenie | Akceptowany |
| `stmt` | Instrukcję | Akceptowany |
| `type` | Wyrażenie typu | Tylko w gramatyce (leksowany jako słowo kluczowe) |
| `pattern` | Wzorzec dopasowania lub wiązania | Tylko w gramatyce (leksowany jako słowo kluczowe) |
| `ident` | Identyfikator | Akceptowany |
| `path` | Ścieżkę modułu lub typu rozdzielaną kropkami (np. `core.io.print`) | Akceptowany |
| `tt` | Dowolne zrównoważone drzewo tokenów | Akceptowany |
| `item` | Deklarację elementu najwyższego poziomu | Akceptowany |
| `block` | Blok `{ ... }` | Akceptowany |

Nazwy fragmentów z języka Rust (`ty`, `pat`, `literal`, `meta`) **nie** są
poprawnymi specyfikatorami fragmentów w Verum.

## Wybór właściwej formy {#choosing-the-right-form}

Wybierz najwęższy mechanizm, który spełnia zadanie:

1. **Zwykła funkcja `fn` lub funkcja generyczna** — zawsze wtedy, gdy
   abstrakcja czasu wykonania lub rozwijanie w miejscu (inlining) jest
   wystarczające (zerowa złożoność czasu kompilacji).
2. **`@derive(...)`** — zawsze wtedy, gdy implementacja protokołu wynika
   mechanicznie z pól typu (`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, `Default`).
3. **Literał ze znacznikiem (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** —
   zawsze wtedy, gdy potrzebujesz walidacji osadzonej składni dziedzinowej w
   czasie kompilacji.
4. **Deklaratywna reguła `meta`** — czyste przepisywanie składniowe nad
   dziewięcioma kategoriami `meta_fragment`.
5. **`meta fn` z `quote { ... }`** — ogólne generowanie kodu w czasie kompilacji
   łączące refleksję (`TypeInfo`), diagnostykę (`CompileDiag`) oraz zasoby
   projektu (`BuildAssets`).

## Obsługa błędów wewnątrz funkcji meta {#error-handling-inside-meta-functions}

Emituj diagnostykę przez `CompileDiag` z użyciem zakresów `MetaSpan` (z
`Hygiene.call_site()`, `Hygiene.def_site()` lub `MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` nie ma metody `abort`: wyemituj błąd i zwróć `TokenStream.empty()`,
aby kompilator mógł zgłosić wiele komunikatów diagnostycznych w jednej kompilacji.

## Integracja z systemem kontekstów meta {#integration-with-the-meta-context-system}

Każda funkcja `meta fn` deklaruje wymagane uprawnienia czasu kompilacji poprzez
`using [...]` spośród czternastu kontekstów w `core.meta.contexts`:

| Zadanie | Zalecane konteksty |
|---------|--------------------|
| Proste wyprowadzenie (derive) | `[TypeInfo, AstAccess]` lub `MetaCore` |
| Wyprowadzenie z diagnostyką i świeżymi nazwami | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Generowanie świadome projektu | `[AstAccess, ProjectInfo, CompileDiag]` |
| Obsługa literałów | `[AstAccess, CompileDiag]` |
| Generowanie kodu sterowane schematem | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Generator wieloetapowy | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Użycie wbudowanej funkcji meta bez zadeklarowania wymaganego dla niej kontekstu
powoduje błąd **`M201`** (`MissingContext`). Pełne API kontekstów zawiera
strona **[stdlib → meta](/pl/docs/stdlib/meta)**.

## Zobacz także {#see-also}

- **[Model kompilacji](./compilation-model)** — wieloprzebiegowa rejestracja i
  reguły piaskownicy.
- **[Cytowanie i higiena](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder`
  oraz higiena.
- **[API strumienia tokenów](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  oraz `core.meta.reflection`.
- **[Wyprowadzenia](./derives)** — katalog wbudowanych wyprowadzeń.
- **[Diagnostyka](./error-codes)** — `M0xx`–`M6xx` oraz `E0410`/`E0441`–`E0446`.
