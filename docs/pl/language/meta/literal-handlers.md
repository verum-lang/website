---
sidebar_position: 8
title: "Obsługa literałów"
description: 'Literały ze znacznikiem (sql#"...", rx#"...", json#"...", sh#"..."), parsery LiteralRegistry, interpolacja ze znacznikiem (${expr}), @tagged_literal oraz @interpolation_handler.'
locale: "pl"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "58b7edf268cdd8ae"
slug: "/pl/docs/language/meta/literal-handlers"
---

# Obsługa literałów {#literal-handlers}

Architektura obsługi literałów w Verum oddziela literały dziedzinowe —
zapytania SQL, wyrażenia regularne, daty, identyfikatory URI, dokumenty JSON
oraz polecenia powłoki — od nietypowanych napisów `Text` za pomocą
nominalnych typów dziedzinowych oraz parserów czasu kompilacji w
`LiteralRegistry`.

Gramatyka (`grammar/verum.ebnf`) wspiera:

- **Literały ze znacznikiem** — `tag#"content"` (zwykły napis ze znakami ucieczki)
  oraz `tag#"""content"""` (surowy napis wielowierszowy).
- **Interpolowane literały ze znacznikiem** — `tag#"prefix ${expr} suffix"` oraz
  `tag#"""... ${expr} ..."""`, łączące znaczniki dziedzinowe z interpolacją
  `${expr}`.
- **Napisy formatujące i bezpieczne procedury obsługi interpolacji** — wbudowane
  `f"..."` / `fmt"..."` oraz własne procedury zadeklarowane za pomocą
  `@interpolation_handler("name")`.

:::warning{title="Zakres potoku: MacroExpansionPhase a domyślne CLI"}

Pełne parsowanie w czasie kompilacji poprzez `LiteralRegistry::parse_literal`
uruchamia się w fazie `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`) podczas przetwarzania węzłów
`LiteralKind::Tagged`.

Domyślny potok CLI `CompilationPipeline` (`verum check`, `verum run`,
`verum build`) **nie** wywołuje obecnie `LiteralRegistry::parse_literal`:
wykonuje podstawowe sprawdzenia strukturalne w czasie parsowania dla `json#`
i `sh#` (`verum_fast_parser`), przypisuje nominalne typy znaczników w
`verum_types` oraz obniża `sh#` bezpośrednio do
`core.shell.command.ShellCommand.new(...)` z escapowaniem POSIX
(`Escaper.posix`), bez walidacji zawartości pozostałych znaczników. Pełną
tabelę typów i zachowanie obniżania w domyślnym CLI opisano w rozdziale
**[Literały ze znacznikiem](/pl/docs/language/tagged-literals)**.

:::

## Szybki start {#quick-start}

Używaj wbudowanych literałów formatujących (`f"..."`) oraz typowanych literałów
całkowitych (`0xFF_u8`) sprawdzanych bezpośrednio przez kompilator:

```verum
fn main() {
    let label = "verum";
    let version = 5;
    let formatted = f"{label}-v{version}";
    assert_eq(formatted, "verum-v5");
    assert_eq(0xFF_u8, 255_u8);
    print(f"meta-literals ok: {formatted}");
}
```

## Dlaczego obsługa literałów {#why-literal-handlers}

```verum
// Zwykły Text — brak typu dziedzinowego:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Literały ze znacznikiem — nominalne typy dziedzinowe z parserami LiteralRegistry:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Gdy `MacroExpansionPhase` wywołuje `LiteralRegistry::parse_literal`, błędy
składniowe wewnątrz obsługiwanego literału ze znacznikiem są raportowane w
czasie kompilacji wraz z zakresem źródłowym literału.

## Literały ze znacznikiem {#tagged-literals}

Składnia (`grammar/verum.ebnf`):

```ebnf
tagged_literal              = format_tag , '#' , tagged_content ;
tagged_content              = plain_string | raw_multiline ;
tagged_interpolated         = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content = raw_multiline_interpolated | plain_string_interpolated ;
tagged_interpolation = '${' , expression , '}' ;
```

### Forma wielowierszowa {#multi-line-form}

Potrójne cudzysłowy `"""..."""` tworzą surowe napisy wielowierszowe (bez
przetwarzania znaków ucieczki z ukośnikiem wstecznym; osadzone `"` i `""` są
traktowane dosłownie, a ciąg `N >= 3` kolejnych cudzysłowów zamyka literał
z `N - 3` końcowymi dosłownymi cudzysłowami), jednocześnie nadal dopuszczając
interpolację `${expr}` w interpolowanych literałach ze znacznikiem:

```verum
let payload = json#"""
{
    "user": "${user_name}",
    "active": true
}
""";

let query = sql#"""
    SELECT id, name
    FROM users
    WHERE id = ${user_id}
      AND active = true
""";
```

### Wbudowane literały ze znacznikiem w `LiteralRegistry` {#built-in-tagged-literals-shipped-with-the-compiler}

`LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`) wstępnie
rejestruje następujące wbudowane parsery literałów ze znacznikiem dla
`MacroExpansionPhase` (`verum_compiler::api::compile_with_config`):

| Znacznik(i) | Wariant `ParsedLiteral` | Opis |
|-------------|-------------------------|------|
| `d#`, `date#`, `datetime#` | `DateTime` (znacznik czasu Unix) | Data / data i czas ISO 8601 (np. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosekundy) | Literał czasu trwania (np. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Walidator wyrażeń regularnych |
| `interval#` | `Interval` | Przedział liczbowy z granicami domkniętymi/otwartymi (np. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Macierz zmiennoprzecinkowa w porządku wierszowym (np. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | Parser URI / URL zgodny z RFC 3986 |
| `email#` | `Email` | Parser adresów e-mail |
| `uuid#`, `guid#` | `Uuid` | Znormalizowany parser UUID |
| `json#` | `Json` | Parser JSON (sprawdzany także strukturalnie w czasie parsowania w domyślnym CLI) |
| `xml#` | `Xml` | Parser dokumentów XML |
| `yaml#`, `yml#` | `Yaml` | Parser dokumentów YAML |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | Parser SQL ze znacznikiem dialektu, gniazdami parametrów `${expr}` i 64-bitowym odciskiem zapytania |

Dwa dodatkowe znaczniki są obsługiwane poza `LiteralRegistry::register_builtin_handlers()`:

- **`sh#`**: nie jest wstępnie zarejestrowany w tabeli procedur obsługi `LiteralRegistry` (mimo posiadania wariantu `ParsedLiteral::ShellCmd`); w generowaniu kodu VBC (`verum_vbc`) obniża się bezpośrednio do `core.shell.command.ShellCommand.new(...)` z automatycznym escapowaniem `${expr}` przez `core.shell.escape.Escaper.posix` (`$unsafe{...}` omija escapowanie).
- **`contract#"..."`**: rozpoznawany w gramatyce na potrzeby adnotacji kontraktów weryfikacji formalnej.

### Rejestrowanie własnej procedury obsługi `@tagged_literal` {#registering-a-custom-taggedliteral-handler}

Własne procedury obsługi literałów ze znacznikiem są rejestrowane w Przebiegu 1
(`MetaRegistryPhase`) poprzez dołączenie `@tagged_literal("tag")` do `meta fn`.
Faza rejestru weryfikuje, czy procedura obsługi:

1. Jest zadeklarowana jako `meta fn`.
2. Przyjmuje **dokładnie jeden parametr** (tekst literału).
3. Deklaruje jawny typ zwracany.

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;

@tagged_literal("semver")
public meta fn parse_semver(content: Text) -> SemVer
    using [CompileDiag]
{
    match SemVer.parse(&content) {
        Result.Ok(v) => v,
        Result.Err(err) => {
            CompileDiag.emit_error(
                f"invalid semver literal: {err}",
                MetaSpan.call_site(),
            );
            SemVer.zero()
        }
    }
}
```

:::note{title="Bieżąca dyspozycja dla wbudowanych i własnych procedur @tagged_literal"}

W `MacroExpansionPhase` (`verum_compiler::api::compile_with_config`)
wymienione wyżej wbudowane znaczniki uruchamiają swoje parsery czasu
kompilacji w `LiteralRegistry` dla węzłów `LiteralKind::Tagged`, natomiast
zdefiniowane przez użytkownika procedury obsługi `@tagged_literal("tag")` są
walidowane i rejestrowane podczas Przebiegu 1 i wytwarzają obecnie
`ParsedLiteral::Custom`, zamiast wykonywać ciało użytkownika w Verum w trybie
inline.

W domyślnym potoku CLI `CompilationPipeline` (`verum check`, `verum run`,
`verum build`) `LiteralRegistry::parse_literal` nie jest wywoływane: literały
ze znacznikiem otrzymują typy nominalne w `verum_types`, podstawowe
sprawdzenia strukturalne w czasie parsowania uruchamiają się dla `json#` i
`sh#`, a `sh#` obniża się bezpośrednio do `ShellCommand.new(...)`. Zobacz
**[Literały ze znacznikiem](/pl/docs/language/tagged-literals)**.

:::

## Procedury obsługi interpolacji {#interpolation-handlers}

Wbudowana interpolacja napisów wykorzystuje `f"Hello {name}"` (lub `fmt"..."`),
formatując każde `{expr}` poprzez `Display` z opcjonalnymi specyfikatorami
formatu (`{val:.2}`).

Dla bezpiecznej interpolacji dziedzinowej (takiej jak parametryzowane zapytania
lub automatycznie escapowane znaczniki) Przebieg 1 (`MetaRegistryPhase`) wspiera
`@interpolation_handler("name")` na dwuparametrowej funkcji `meta fn`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, MetaExpr};

public type SqlQuery is {
    template: Text,
    params:   List<Text>,
};

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery {
            template: ${lift(template.clone())},
            params: List.from_slice($args),
        }
    }
}
```

W kodzie wykonywalnym na domyślnym potoku CLI forma `sh#"ls -la ${dir}"`
obniża się bezpośrednio do `ShellCommand.new(...)` z automatycznym
escapowaniem POSIX dla `${expr}` zarówno na Poziomie 0, jak i na Poziomie 1
AOT; parsowanie gniazd parametrów dla `sql#"SELECT * FROM users WHERE id = ${id}"`
działa w `LiteralRegistry` w ramach `MacroExpansionPhase` (poza
`MacroExpansionPhase` przy wykonywaniu zapytań w czasie wykonania należy
używać parametryzowanych interfejsów API zapytań w `core.database`).

## Adnotacje bezpieczeństwa lintera (`@safe` / `@unsafe`) {#linter-safety-annotations-safe-unsafe}

Linter meta (`crates/verum_compiler/src/meta/linter/`) analizuje procedury
obsługi `meta fn` — w tym procedury obsługi interpolacji — pod kątem zagrożeń
wstrzykiwania i bezpieczeństwa (wstrzykiwanie SQL, wstrzykiwanie poleceń,
przechodzenie ścieżek, nieescapowana konkatenacja lub formatowanie napisów z
danymi zewnętrznymi):

- `@safe` zapewnia, że procedura obsługi przechodzi wszystkie kontrole
  bezpieczeństwa lintera meta; w razie wykrycia niebezpiecznego wzorca linter
  emituje twardy błąd.
- `@unsafe` oznacza procedurę obsługi, która celowo emituje nieescapowane dane
  wejściowe; miejsca wywołań emitują ostrzeżenia.
- Procedura obsługi bez adnotacji, w której wykryto niebezpieczne wzorce,
  otrzymuje ostrzeżenie i zostaje automatycznie oznaczona jako `@unsafe`.

## Literały złożone i adaptujące się do kontekstu {#composite-and-context-adaptive-literals}

Gramatyka (`grammar/verum.ebnf` §1.5.4) definiuje również produkcje składniowe
dla literałów złożonych (`ident#"..."`, `ident#(...)`, `ident#[...]`,
`ident#{...}`) oraz gołych literałów adaptujących się do kontekstu (`#RRGGBB` /
`#RRGGBBAA` szesnastkowe literały kolorów, `@ident`, `$ident`). Własne atrybuty
rejestracji takie jak `@suffixed_literal` lub `@context_adaptive_literal` nie
należą do rejestru atrybutów kompilatora; dla jednostek dziedzinowych należy
używać powyższych wbudowanych literałów ze znacznikiem albo zwykłych typowanych
konstruktorów (`Duration.from_millis(500)`, `Money.from_cents(...)`).

## Zobacz także {#see-also}

- **[Literały ze znacznikiem (strona języka)](/pl/docs/language/tagged-literals)** —
  przewodnik użytkownika po składni literałów Verum.
- **[Rodzaje makr](./macro-kinds)** — jak obsługa literałów wpisuje się w cztery
  formy makr.
- **[API strumienia tokenów](./token-api)** — `TokenStream`, `Literal`, `MetaSpan`
  oraz `CompileDiag`.
- **[Model kompilacji](./compilation-model)** — rejestracja w Przebiegu 1 i
  reguły piaskownicy.
- **[Diagnostyka](./error-codes)** — kody błędów meta i zalecenia lintera.
