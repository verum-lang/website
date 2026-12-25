---
sidebar_position: 8
title: "Obsługa literałów"
description: 'Literały ze znacznikiem weryfikowane w czasie kompilacji (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`), interpolacja ze znacznikiem (`${expr}`), `@tagged_literal` oraz `@interpolation_handler`.'
locale: "pl"
canonicalId: "language/meta/literal-handlers"
canonicalSha256: "533381eef2b053bf"
slug: "/pl/docs/language/meta/literal-handlers"
---

# Obsługa literałów {#literal-handlers}

Verum waliduje literały dziedzinowe w czasie kompilacji, zamiast pozostawiać
zapytania SQL, wyrażenia regularne, daty, identyfikatory URI, dokumenty JSON czy
polecenia powłoki jako niesprawdzane napisy `Text`.

Gramatyka (`grammar/verum.ebnf`) wspiera:

- **Literały ze znacznikiem** — `tag#"content"` (zwykły napis ze znakami ucieczki)
  oraz `tag#"""content"""` (surowy napis wielowierszowy).
- **Interpolowane literały ze znacznikiem** — `tag#"prefix ${expr} suffix"` oraz
  `tag#"""... ${expr} ..."""`, łączące dziedzinowe parsowanie w czasie kompilacji
  z bezpieczną interpolacją `${expr}`.
- **Napisy formatujące i bezpieczne procedury obsługi interpolacji** — wbudowane
  `f"..."` / `fmt"..."` oraz własne procedury zadeklarowane za pomocą
  `@interpolation_handler("name")`.

## Dlaczego obsługa literałów {#why-literal-handlers}

```verum
// Bez literałów ze znacznikiem — zwykły Text, błędy czekają do czasu wykonania:
let raw_sql: Text = "SELECT * FROM users WHERE id = ?";
let raw_re: Text = """^[a-z]+@[a-z]+\.[a-z]+$""";

// Z literałami ze znacznikiem — parsowane i walidowane w czasie kompilacji:
let q = sql#"SELECT * FROM users WHERE id = ${user_id}";
let re = rx#"^[a-z]+@[a-z]+\.[a-z]+$";
let created = d#"2025-01-15T10:30:00Z";
```

Błędy składniowe wewnątrz literału ze znacznikiem są raportowane w czasie
kompilacji z dokładnym zakresem źródłowym literału.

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
przetwarzania znaków ucieczki z ukośnikiem wstecznym; zapisz `""""` dla
dosłownego potrójnego cudzysłowu), jednocześnie nadal dopuszczając interpolację
`${expr}` w interpolowanych literałach ze znacznikiem:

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

### Wbudowane literały ze znacznikiem dostarczane z kompilatorem {#built-in-tagged-literals-shipped-with-the-compiler}

Kompilator wstępnie rejestruje następujące wbudowane parsery literałów ze
znacznikiem w `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`):

| Znacznik(i) | Sparsowana reprezentacja | Opis |
|-------------|--------------------------|------|
| `d#`, `date#`, `datetime#` | `DateTime` (znacznik czasu Unix) | Data / data i czas ISO 8601 (np. `d#"2025-01-15T10:30:00Z"`) |
| `duration#`, `dur#` | `Duration` (nanosekundy) | Literał czasu trwania (np. `dur#"500ms"`, `duration#"2h30m"`) |
| `rx#`, `regex#` | `Regex` | Wyrażenie regularne walidowane w czasie kompilacji |
| `interval#` | `Interval` | Przedział liczbowy z granicami domkniętymi/otwartymi (np. `interval#"[0, 100)"`) |
| `mat#`, `matrix#` | `Matrix` | Macierz zmiennoprzecinkowa w porządku wierszowym (np. `mat#"[[1, 2], [3, 4]]"`) |
| `url#`, `uri#` | `Uri` | URI / URL walidowany zgodnie z RFC 3986 |
| `email#` | `Email` | Zwalidowany adres e-mail |
| `uuid#`, `guid#` | `Uuid` | Zwalidowany, znormalizowany UUID |
| `json#` | `Json` | Wartość JSON walidowana w czasie kompilacji |
| `xml#` | `Xml` | Dokument XML walidowany w czasie kompilacji |
| `yaml#`, `yml#` | `Yaml` | Dokument YAML walidowany w czasie kompilacji |
| `sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`, `sql.mysql#`, `mysql#` | `Sql` | SQL walidowany w czasie kompilacji ze znacznikiem dialektu, gniazdami parametrów `${expr}` i 64-bitowym odciskiem zapytania |
| `sh#` | `ShellCmd` | Szablon polecenia powłoki obniżany do `core.shell.exec.sh()` z automatycznym escapowaniem `${expr}` przez `core.shell.escape.Escaper.posix` (`$unsafe{...}` omija escapowanie wewnątrz `unsafe`) |

Ponadto gramatyka rozpoznaje `contract#"..."` na potrzeby adnotacji kontraktów
weryfikacji formalnej.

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

:::note{title="Bieżąca dyspozycja dla własnych procedur `@tagged_literal`"}

Wymienione wyżej wbudowane znaczniki uruchamiają pełne parsery czasu kompilacji
w `LiteralRegistry`. Zdefiniowane przez użytkownika procedury obsługi
`@tagged_literal("tag")` są walidowane i rejestrowane w `LiteralRegistry` podczas
Przebiegu 1, natomiast wywoływanie w czasie kompilacji dowolnych funkcji obsługi
użytkownika w języku Verum wytwarza obecnie `ParsedLiteral::Custom`, zamiast
wykonywać ciało użytkownika w trybie inline.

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

@interpolation_handler("sql")
@safe
public meta fn sql_interpolate(template: &Text, args: &[MetaExpr]) -> TokenStream
    using [AstAccess, CompileDiag]
{
    quote {
        SqlQuery.with_params(${lift(template.clone())}, List.from_slice($args))
    }
}
```

W zwykłym kodzie dla szablonów SQL oraz powłoki należy obecnie preferować
wbudowane interpolowane formy ze znacznikiem `sql#"SELECT * FROM users WHERE id = ${id}"`
oraz `sh#"ls -la ${dir}"`, które wykonują parsowanie czasu kompilacji,
parametryzację oraz escapowanie POSIX bezpośrednio w kompilatorze.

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
