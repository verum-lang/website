---
sidebar_position: 25
title: Tagged Literals
description: Domain-typed literals — sql#, json#, rx#, url#, d#, sh#, and more.
---

# Tagged Literals

Verum's tagged literals attach a domain tag to string content so the
compiler assigns a domain type (`SqlQuery`, `Regex`, `Uri`, `Json`,
`ShellCommand`, …) rather than plain `Text`. The grammar allows any
identifier as a tag, and about forty built-in tags are recognised by the
compiler out of the box.

The spelling is always the same:

```verum
tag#"content"          // single-line — escapes processed
tag#"""content"""      // raw, multi-line — no escapes
```

:::warning{title="Current validation and lowering scope across pipelines"}
Tagged literal handling differs between the default CLI pipeline and the
standalone macro-expansion pipeline:

- **Default CLI `CompilationPipeline` (`verum check`, `verum run`, `verum build`)**:
  - **Parse-time structural checks (`verum_fast_parser`)** run only for
    `json#` (valid leading JSON token and balanced `{}` / `[]` / quotes)
    and `sh#` (balanced quotes and no trailing backslash outside `${...}`).
    All other tags (`url#`, `ip#`, `d#`, `ver#`, `rx#`, `sql#`, …) are
    accepted without content validation.
  - **Type checking (`verum_types`)** assigns each recognised tag its
    nominal type (`Uri`, `IpAddr`, `DateTime`, `Version`, `Regex`,
    `SqlQuery`, `ShellCommand`, …), so type mismatches are rejected:

    ```verum
    fn main() {
        let a = url#"https://example.com/path";
        let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    }
    ```

    Malformed bodies in tags other than `json#` and `sh#` are not rejected
    by `verum check`:

    ```verum
    fn main() {
        let a = url#"ht!tp:// not a url ??";
        let b = ip#"999.999.999.999";
        let c = d#"not-a-date";
        let e = ver#"not-a-version";
        let f = rx#"[unclosed";
        let g = sql#"!!! not sql @@@";
    }
    ```

  - **Code generation (`verum_vbc`)**: **`sh#"..."`** lowers directly into
    `core.shell.command.ShellCommand.new(...)` with automatic POSIX
    escaping on `${expr}` via `core.shell.escape.Escaper.posix` and
    explicit `$unsafe{expr}` splices across Tier 0 and Tier 1 AOT. Other
    tagged literals currently lower to plain string constants at runtime.
- **`MacroExpansionPhase` + `LiteralRegistry` (`verum_compiler::api::compile_with_config`)**:
  Full compile-time content parsers for built-in tags (`d#`, `dur#`,
  `rx#`, `interval#`, `mat#`, `url#`/`uri#`, `email#`, `uuid#`/`guid#`,
  `json#`, `xml#`, `yaml#`/`yml#`, `sql#` + dialect tags, and `sh#`) live
  in `LiteralRegistry` (`crates/verum_compiler/src/literal_registry.rs`)
  and run when `MacroExpansionPhase` processes `LiteralKind::Tagged`
  nodes. See **[Literal handlers](/docs/language/meta/literal-handlers)**
  for the `LiteralRegistry` API and pass architecture.

Outside `sh#"..."`, construct runtime domain objects through each
standard-library type's constructor (for example `Regex.new`, `Url.parse`,
or `Uuid.parse`) when validation and domain methods are required at
runtime.
:::

## Why tagged literals?

A plain `Text` tells the compiler nothing about the domain of the bytes
it carries. Tagged literals attach a **domain tag**, a **nominal result
type**, and (through `LiteralRegistry`) a **compile-time parser**:

| You write                              | Nominal type (`verum_types`) | `LiteralRegistry` parser       |
|----------------------------------------|------------------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`                       | JSON parser (+ parse-time structural check) |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`                   | SQL dialect parser             |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`                      | regex validator                |
| `url#"https://example.com/path"`       | `Uri`                        | URI parser (RFC 3986)          |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`                   | ISO-8601 parser                |
| `ip#"2001:db8::1"`                     | `IpAddr`                     | *(type-only; no built-in parser)* |
| `ver#"1.2.3-rc.4"`                     | `Version`                    | *(type-only; no built-in parser)* |

Assigning distinct nominal types separates domain literals from untyped
`Text` during type checking, while `LiteralRegistry` provides the
compile-time parsers used in `MacroExpansionPhase`.

## The full tag registry

The parser lowers every `tag#"..."` / `tag#"""..."""` source literal
(except `contract#`, which uses `LiteralKind::Contract`) into
`LiteralKind::Composite`, and `verum_types` assigns the nominal types
shown below (`crates/verum_types/src/infer/env.rs`). Unrecognised tags
fall back to `Text` unless handled by a custom `@tagged_literal`
declaration.

### Data interchange

```verum
json#"..."     → Json            // basic structural check at parse time
json5#"..."    → Text            // not matched in Composite typing; falls back to Text
yaml#"..."     → Yaml            // alias: yml#
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json#` checks basic JSON structure at parse time (valid leading JSON
token and balanced braces, brackets, and quotes) and parses full JSON in
`LiteralRegistry`:

```verum
let cfg = json#"""
    {
        "name": "verum",
        "features": [
            "refinement",
            "dependent"
        ]
    }
""";
```

`json5#` is recognised by the lexer's tag grammar, but the parser's
`Composite` typing table does not assign it a separate nominal type, so
it falls back to `Text`. Prefer `json#` when you want nominal typing and
parse-time structural checks.

### Query languages

```verum
sql#"..."      → SqlQuery
gql#"..."      → GraphQLQuery    // alias: graphql#
cypher#"..."   → CypherQuery
sparql#"..."   → SparqlQuery
```

`verum_types` currently assigns the non-parameterized nominal type
`SqlQuery` to `sql#` literals. In `LiteralRegistry`, the SQL parser
(`sql#`, `sql.postgres#`, `pg#`, `psql#`, `sql.sqlite#`, `sqlite#`,
`sql.mysql#`, `mysql#`) validates dialect syntax, counts `${expr}`
parameter slots, and computes a 64-bit statement fingerprint.

### Pattern matching

```verum
rx#"..."       → Regex           // aliases: re#, regex#, regexp#
glob#"..."     → GlobPattern
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPath        // alias: jsonpath#
```

`LiteralRegistry` includes a compile-time regex validator for `rx#` and
`regex#` (run in `MacroExpansionPhase`). In the default CLI pipeline,
`rx#"..."` assigns the `Regex` type without validating or compiling the
pattern into a runtime `Regex` value — see
[Cookbook → Regex](/docs/cookbook/regex) and
[`text/regex`](/docs/stdlib/text) for constructing executable patterns
with `Regex.new(...)`.

:::danger{title="Nominal tag types vs concrete declarations in core/"}

Several tag types assigned by `verum_types` are symbolic nominal names
without a matching concrete `type` declaration in `core/`:

- **Declared in `core/`**: `Regex`, `GlobPattern`, `JsonPath`,
  `JsonValue`, `TomlValue`, `PathBuf`, `Url`, `IpAddr`, `Uuid`, `Time`,
  `Duration`, `Interval`, `Matrix`, `Vector`, `Tensor`, `SemVer`, and
  `ShellCommand` (note that `core.net.http.Version` is the HTTP protocol
  version enum rather than a semantic version type).
- **Nominal-only (no concrete `core/` type declaration)**: `CsvData`,
  `CypherQuery`, `DateTime`, `Email`, `GraphQLQuery`, `HtmlTemplate`,
  `MimeType`, `SparqlQuery`, `SqlQuery`, `Timezone`, `Uri`, `Urn`, `XPathExpr`,
  `Xml`, `Yaml`, `CssStyles`, `CidrRange`, `MacAddr`, `Hostname`,
  `Base64`, `HexBytes`, `PercentEncoded`, `LuaScript`, `Assembly`,
  `GeoCoord`, `ChemicalFormula`, and `MusicNotation`.

In addition, the type checker carries two separate tag tables: source
literals parsed as `LiteralKind::Composite` (`crates/verum_types/src/infer/env.rs`)
use `Uri`, `Json`, `Yaml`, `Xml`, `HtmlTemplate`, `CssStyles`,
`Hostname`, `ChemicalFormula`, `MusicNotation`, and `GeoCoord`, whereas
`infer_tagged_literal_type` for `LiteralKind::Tagged`
(`crates/verum_types/src/infer/modules.rs`) maps those tags to `Url`,
`JsonValue`, `YamlValue`, `XmlDocument`, `HtmlDocument`, `CssStylesheet`,
`Host`, `Chemical`, `Musical`, and `GeoPoint` (and also maps `json5#` to
`JsonValue` and `ratio#` to `Ratio`). Because source `url#"..."` takes
the `Composite` path, it types as `Uri` rather than `core.net.url.Url`.

Unlike the other tags—which currently lower to plain string constants at
runtime—**`sh#"..."` lowers directly into
`core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) with
automatic POSIX escaping on `${expr}` via `Escaper.posix` and explicit
`$unsafe{expr}` unescaped splices across both Tier 0 and Tier 1 AOT (see
[Script mode → `sh#` literals](/docs/getting-started/script-mode#top-level-statements)).
For other domains in executable code, construct values through each
standard-library type's own constructor (`Regex.new`, `Url.parse`,
`Uuid.parse`, etc.).
:::

### Identifiers

```verum
url#"..."      → Uri             // RFC 3986 (`Url` in infer_tagged_literal_type)
uri#"..."      → Uri             // generic URI (`Url` in infer_tagged_literal_type)
email#"..."    → Email           // alias: mail#
path#"..."     → PathBuf         // file-system path
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // alias: guid#
urn#"..."      → Urn
```

### Temporal

```verum
d#"2026-04-17"                → DateTime   // aliases: date#, datetime#, dt#
d#"2026-04-17T12:00:00Z"      → DateTime
time#"12:00:00"                → Time
dur#"2h30m"                   → Duration   // alias: duration#
tz#"Europe/Warsaw"            → Timezone   // alias: timezone#
```

All `d#`, `date#`, `datetime#`, and `dt#` literals assign the nominal
type `DateTime`; use `time#` for `Time`, `dur#`/`duration#` for
`Duration`, and `tz#`/`timezone#` for `Timezone`.

### Networking

```verum
ip#"192.168.1.1"              → IpAddr     // v4 or v6
ip#"2001:db8::1"              → IpAddr
cidr#"10.0.0.0/8"             → CidrRange
mac#"aa:bb:cc:dd:ee:ff"       → MacAddr
host#"api.example.com"        → Hostname   // `Host` in infer_tagged_literal_type
```

### Versioning, encoding

```verum
ver#"1.2.3"                   → Version    // aliases: semver#, version#
b64#"SGVsbG8="                → Base64     // alias: base64#
hex#"deadbeef"                → HexBytes
pct#"Hello%20World"           → PercentEncoded // alias: percent#
```

### Structured

```verum
mat#"1 2; 3 4"                → Matrix     // alias: matrix#
vec#"1, 2, 3"                 → Vector     // alias: vector#
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Text       // `Ratio` in infer_tagged_literal_type
tensor#"[[1, 2], [3, 4]]"     → Tensor<Int, [2, 2]>
```

### Code / script

```verum
sh#"..."                      → ShellCommand  // aliases: shell#, bash#; POSIX-escaped `${expr}` + `$unsafe{expr}`
css#"..."                     → CssStyles     // alias: style# (`CssStylesheet` in infer_tagged_literal_type)
lua#"..."                     → LuaScript
asm#"..."                     → Assembly
contract#"..."                → Text          // formal specification literal (`LiteralKind::Contract`)
```

### Scientific

```verum
chem#"H2O"                    → ChemicalFormula  // aliases: chemical#, formula#
music#"C major"               → MusicNotation    // aliases: note#, melody#
geo#"40.7128,-74.0060"        → GeoCoord         // `GeoPoint` in infer_tagged_literal_type
```

## Interpolation: `${expr}` inside tagged literals

Tagged literals support expression interpolation with `${expr}` — a
single `$` is literal.

In `sh#"..."`, the VBC code generator lowers `${expr}` splices directly
across both Tier 0 and Tier 1 AOT, escaping each interpolated value
through `core.shell.escape.Escaper.posix` (while `$unsafe{expr}` splices
unescaped text explicitly):

```verum
let dir = "/tmp/my reports";
let cmd = sh#"ls -la ${dir}";
```

In `sql#` and `json#`, `${expr}` marks parameter or value splice
positions for the domain parser:

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

```verum
let user = User { id: 42, email: "a@b" };

let payload = json#"""
    {
        "id":    ${user.id},
        "email": ${user.email},
        "admin": false
    }
""";
```

Note that `sql#` parameter slot extraction runs in `LiteralRegistry`
(`MacroExpansionPhase`), whereas in the default CLI pipeline only `sh#`
currently performs full `${expr}` runtime lowering.

## Single vs. triple quotes

| Form                 | Escapes? | Multi-line? | Closing-quote rule |
|----------------------|----------|-------------|--------------------|
| `tag#"..."`          | yes      | no          | `"` closes literal; escape inner quotes with `\"` |
| `tag#"""..."""`      | no       | yes         | embedded `"` and `""` are literal; `N >= 3` consecutive `"` close with `N - 3` literal trailing quotes |

Triple-quoted content is **raw** — no `\n`, no `\t`. Single `"` and
double `""` inside the body need no escaping; a run of three or more
consecutive `"` closes the literal, retaining `N - 3` quotes at the end
of the content:

```verum
let quoted = rx#""""bar"""";    // pattern is "bar" (4 closing quotes -> 1 literal " + """)
```

Interpolation (`${expr}`) works in both single and triple forms.

## Custom tags

User-defined tagged literal handlers are declared by attaching
`@tagged_literal("tag")` to a single-parameter `meta fn` with an
explicit return type:

```verum
mount core.meta.contexts.CompileDiag;
mount core.meta.span.MetaSpan;
mount core.meta.token.TokenStream;

@tagged_literal("kdl")
public meta fn kdl(raw: Text) -> TokenStream
    using [CompileDiag]
{
    // parse KDL at compile time and emit tokens constructing a KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Rules enforced during Pass 1 (`MetaRegistryPhase`):

1. The handler **must** carry `@tagged_literal("tag")` on a `meta fn`.
2. It **must** take exactly one parameter (the literal content) and
   declare an explicit return type.
3. Validation errors are reported via `CompileDiag.emit_error(...)` (or
   `@error(...)` in expression position).

See **[Literal handlers](/docs/language/meta/literal-handlers)** for the
full registration and dispatch status (`ParsedLiteral::Custom` vs
built-in `LiteralRegistry` parsers).

## Tagged literals in the type system

A tagged literal's nominal type composes with refinements and `const`
declarations:

```verum
// Refined value:
let even: Int { self % 2 == 0 } = 42;

// Tagged literal with its nominal type:
const ROUTE: Uri = url#"https://verum-lang.org/docs";
```

## Interaction with `@verify`

When verifying code that matches against regular expressions, construct
a compiled `Regex` with `Regex.new(...)` and call `.is_match(text)`
(`Text.matches` is a substring iterator, not a regex predicate):

```verum
mount core.text.regex.Regex;

@verify(formal)
fn route(req: Request, users_re: &Regex) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if users_re.is_match(p) => user_handler(req),
        _ => Response.not_found(),
    }
}
```

## Grammar

From the [grammar reference](/docs/reference/grammar-ebnf):

```ebnf
tagged_literal        = format_tag , '#' , tagged_content ;
tagged_content        = plain_string | raw_multiline ;

tagged_interpolated   = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolated_content
                      = raw_multiline_interpolated
                      | plain_string_interpolated ;

tagged_interpolation  = '${' , expression , '}' ;
```

## See also

- **[Syntax](/docs/language/syntax#tagged-literals)** — the lexical surface.
- **[Literal handlers](/docs/language/meta/literal-handlers)** — `LiteralRegistry`, `@tagged_literal`, and `@interpolation_handler`.
- **[Metaprogramming](/docs/language/meta/overview)** — compile-time programming and multi-pass registration.
- **[`text/regex`](/docs/stdlib/text)** — the `Regex` API.
- **[Security](/docs/guides/security)** — safe interpolation and injection defence.
