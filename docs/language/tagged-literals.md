---
sidebar_position: 25
title: Tagged Literals
description: Compile-time validated literals — sql#, json#, rx#, url#, d#, and more.
---

# Tagged Literals

Verum's tagged literals are the bridge between a string of bytes and a
strongly typed, compile-time validated value. The grammar allows any
identifier as a tag; about forty tags are recognised by the compiler out
of the box and produce real types (`SqlQuery`, `Regex`, `Uri`, …) rather
than `Text`.

The spelling is always the same:

```verum
tag#"content"          // single-line — escapes processed
tag#"""content"""      // raw, multi-line — no escapes
```

The compiler gives each tagged literal its own **type** at parse time —
that half works, and it is the half that matters for catching a `Uri`
used where an `Int` was wanted.

:::warning{title="The content is not validated"}
Clearly-invalid content is accepted by **every** tag. The whole probe is three files, and it travels with the
claim so you can re-run it:

```verum
// bad.vr — every literal below is nonsense for its tag
fn main() {
    let a = url#"ht!tp:// not a url ??";
    let b = ip#"999.999.999.999";
    let c = d#"not-a-date";
    let e = ver#"not-a-version";
    let f = rx#"[unclosed";
    let g = sql#"!!! not sql @@@";
    print("done");
}
```

`verum check bad.vr` exits **0** with no diagnostic. Replacing every
literal with a well-formed one exits 0 as well, which on its own would
prove nothing — a checker that ignored the file would also say 0 twice.
So the probe carries a third file that MUST fail:

```verum
// mustfail.vr — the control
fn main() {
    let a = url#"https://example.com/path";
    let n: Int = a;   // error<E400>: Type mismatch: expected 'Int', found 'Uri'
    print("done");
}
```

```
verum check mustfail.vr
error<E400>: Type mismatch: expected 'Int', found 'Uri'
# exit 101
```

That control does two jobs. It shows the checker really reads this file,
and it shows the tag DOES give the literal a type — `Uri`, not `Text`.
The type is assigned; only the content goes unexamined. So a malformed
literal is not a compile error today; plan for the failure where you
consume the value.
:::

## Why tagged literals?

A plain `Text` tells the compiler nothing about the shape of the bytes
it carries. Tagged literals attach a **grammar** and a **result type**:

| You write                              | You get            | Validated by                   |
|----------------------------------------|--------------------|--------------------------------|
| `json#"{\"k\": 1}"`                    | `Json`        | JSON5-relaxed parser           |
| `sql#"SELECT * FROM u WHERE id = 1"`   | `SqlQuery`         | SQL grammar                    |
| `rx#"\\d{3}-\\d{4}"`                   | `Regex`            | regex compiler                 |
| `url#"https://example.com/path"`       | `Uri`              | URL parser (RFC 3986)          |
| `d#"2026-04-17T12:00:00Z"`             | `DateTime`         | ISO-8601 parser                |
| `ip#"2001:db8::1"`                     | `IpAddr`        | IPv4/IPv6 parser               |
| `ver#"1.2.3-rc.4"`                     | `Version`           | semantic versioning parser     |

The important property: a malformed value **cannot exist** in a Verum
program. Validators run before any code is generated.

## The full tag registry

The grammar groups tags by category. Every category listed below is
accepted by the compiler; custom tags fall back to user-defined macros.

### Data interchange

Result types, checked by passing each literal where an `Int`
is required and reading the type the compiler names:

```verum
json#"..."     → Json
json5#"..."    → Text            // NOT a distinct type — see below
yaml#"..."     → Yaml
toml#"..."     → TomlValue
xml#"..."      → Xml
html#"..."     → HtmlTemplate
csv#"..."      → CsvData
```

`json5#` is the odd one: it produces plain `Text`, so it is an alias in
spelling only and carries none of the type discipline the others do. If
you want the checker's help, write `json#`.

`json#` implements a **relaxed** grammar — close to JSON5:

```verum
let cfg = json#"""
    {
        name: "verum",       // unquoted keys
        features: [
            "refinement",
            "dependent",     // trailing comma ok
        ],
        /* block comments ok */
        quoted_ok: 'single quotes too',
    }
""";
```

The relaxed-grammar example above is what the tag is *for*; note from the
warning at the top of this page that the content is not actually checked
against that grammar today, so a body that is not JSON at all also
compiles.

### Query languages

```verum
sql#"..."      → SqlQuery        // SQL-92 with common extensions
gql#"..."      → GraphQLDoc      // alias: graphql#
cypher#"..."   → CypherQuery     // Neo4j Cypher
sparql#"..."   → SparqlQuery
```

SQL literals participate in *structured query typing*: the compiler
infers the parameter types and the result row shape from the query's
bind variables.

```verum
let q = sql#"SELECT id, email FROM users WHERE age >= $1";
// q : SqlQuery<Params=(Int,), Row={id: Int, email: Text}>
```

### Pattern matching

```verum
rx#"..."       → Regex           // alias: re#, regex#
glob#"..."     → GlobPattern     // shell-style globbing
xpath#"..."    → XPathExpr
jpath#"..."    → JsonPathExpr    // JSONPath
```

Regex literals are validated at compile time. They are **not** compiled
into a regex — see the danger box on
[cookbook/regex](/docs/cookbook/regex), which measures what `rx#"..."`
actually does today. Their public API is
[`text/regex`](/docs/stdlib/text).

:::danger{title="Ten of the eighteen forms on this page name a type that does not exist"}

Census across every type declared in `core/`, with comments
stripped so a name inside one cannot be mistaken for a declaration:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b' core/ --include='*.vr'   # nothing
```

Absent: `csv` → `CsvData`, `cypher` → `CypherQuery`, **`d`/`date` →
`DateTime`**, `email` → `Email`, `gql` → `GraphQLQuery`, `mime` →
`MimeType`, `sparql` → `SparqlQuery`, `sql` → `SqlQuery`, `urn` →
`Urn`, `xpath` → `XPathExpr`.

Present and usable as types: `Regex`, `GlobPattern`, `JsonPath`,
`JsonValue`, `PathBuf`, `Url`, `Uuid`, `Duration`, and `ShellCommand`.
Unlike the other tags—which currently store a plain string at runtime so method
calls dispatch against `Text`—**`sh#"..."` lowers directly into
`core.shell.command.ShellCommand`** (`ShellCommand.new(...)`) with automatic
POSIX escaping on `${expr}` via `Escaper.posix` and explicit `$unsafe{expr}`
unescaped splices across both Tier 0 and Tier 1 AOT (see
[Script mode → `sh#` literals](/docs/getting-started/script-mode#top-level-statements)).
For the other tags, the regex page documents the current plain-string behavior.

The two halves of the compiler also disagree about `url#`: one table
says `Url`, another says `Uri`, and `Uri` is declared nowhere — the
checker will report a missing method "for type `Uri`" on a type that
does not exist.

Except for `sh#"..."`, treat the tag registry below as the intended surface and
construct typed values through each type's own constructor when running code.
:::

### Identifiers

```verum
url#"..."      → Url             // RFC 3986
uri#"..."      → Uri             // generic URI (superset of URL)
email#"..."    → EmailAddress    // RFC 5321 local+domain
path#"..."     → Path            // file-system path, platform-aware
mime#"..."     → MimeType        // RFC 6838
uuid#"..."     → Uuid            // RFC 4122 (v1–v8)
urn#"..."      → Urn
```

### Temporal

```verum
d#"2026-04-17"                → Date
d#"2026-04-17T12:00:00Z"      → DateTime
d#"12:00:00"                  → Time
dur#"2h30m"                   → Duration
tz#"Europe/Warsaw"            → TimeZone
```

Aliases: `date#`, `time#`, `datetime#`. The compiler disambiguates
`d#"..."` by inspecting the content — no explicit kind is needed.

### Networking

```verum
ip#"192.168.1.1"              → IpAddress    // v4 or v6
ip#"2001:db8::1"              → IpAddress
cidr#"10.0.0.0/8"             → CidrBlock
mac#"aa:bb:cc:dd:ee:ff"       → MacAddress
host#"api.example.com"        → HostName
```

### Versioning, encoding

```verum
ver#"1.2.3"                   → SemVer        // alias: semver#
b64#"SGVsbG8="                → Bytes         // base64-validated
hex#"deadbeef"                → Bytes
pct#"Hello%20World"           → Text          // percent-encoded → Text
```

### Structured

```verum
mat#"1 2; 3 4"                → Matrix        // row-major matrix
vec#"1, 2, 3"                 → Vector
interval#"[0, 1)"             → Interval
ratio#"3/4"                   → Ratio
tensor#"..."                  → Tensor
```

### Code / script

```verum
sh#"..."                      → ShellCommand  // POSIX-escaped `${expr}` + `$unsafe{expr}` splice
css#"..."                     → CssDoc
lua#"..."                     → LuaScript
asm#"..."                     → AsmBlock
contract#"..."                → Contract      // formal spec
```

### Scientific

```verum
chem#"H2O"                    → ChemFormula
music#"C major"               → MusicExpr
geo#"POINT(-74.006 40.7128)"  → GeoShape      // WKT
```

## Interpolation: `${expr}` inside tagged literals

Tagged literals support expression interpolation with **capture-safe**
substitution. The escape is always `${expr}` — a single `$` is literal.

```verum
let table = "users";
let id    = 42;

let q = sql#"""
    SELECT *
    FROM ${table}
    WHERE id = ${id}
""";
```

The generated SQL is **parameterised** — string concatenation does not
happen. `${table}` is interpreted by the SQL validator as an identifier
position; `${id}` is inferred as a parameter. This is how tagged
literals neutralise injection: the validator, not the programmer,
decides where splices are safe.

For JSON:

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

The JSON validator requires `${...}` splices at positions where a JSON
value is expected; splicing raw bytes into a key position is an error:

```verum
// Error: ${user.field_name} at a JSON key position
let bad = json#"{\"${user.field_name}\": 1}";
```

## Single vs. triple quotes

| Form                 | Escapes? | Multi-line? | Doubling rule for `"""` |
|----------------------|----------|-------------|-------------------------|
| `tag#"..."`          | yes      | no          | n/a                     |
| `tag#"""..."""`      | no       | yes         | `""""..."""" `          |

Triple-quoted content is **raw** — no `\n`, no `\t`. The only escape is
the quadruple-quote rule: `"""`-inside-content is written as `""""`.

```verum
let literal = rx#""""bar"""";   // regex that matches the string bar"""
```

Interpolation (`${expr}`) works in both single and triple forms.

## Custom tags

The tag registry is closed for the compiler's validators, but open for
user code. A user-defined macro (`meta fn foo`) whose name matches an
unknown tag intercepts the literal at parse time:

```verum
meta fn kdl(input: tt) -> meta TokenStream {
    // parse KDL at compile time, emit a KdlDoc
}

let doc = kdl#"""
    node "greeting" {
        say "hello"
    }
""";
```

Rules for custom tags:

1. The macro **must** be declared `meta fn` and return a `TokenStream`.
2. The macro name is the tag.
3. The body receives the literal's content as a `tt` (token tree — raw
   UTF-8 bytes wrapped).
4. Validation errors are reported via `@error(...)`; the compilation
   aborts with the macro's diagnostic.

## Tagged literals in the type system

A tagged literal's result type interacts with the full type system:

```verum
// Refined tagged literal:
let even: Int { self % 2 == 0 } = 42;

// A regex with refined length (compile-time):
let short_id: Regex { self.as_str().len() <= 16 } = rx#"[A-Z]{4}";

// Tagged literals as const context:
const ROUTE: Url = url#"https://verum-lang.org/docs";
```

Refinements on the result are checked after validation.

## Interaction with `@verify`

Tagged literals are particularly valuable for SMT-verified code:

```verum
@verify(formal)
fn route(req: Request) -> Response
    where ensures result.status != 400
{
    match req.path {
        p if p.matches(rx#"/api/v1/users/\d+") => user_handler(req),
        _ => Response.not_found(),
    }
}
```

The regex is compiled once at verification time. The SMT engine
reasons about the pattern set, not over arbitrary strings.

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

- **[Syntax](/docs/language/syntax#tagged-literals)** — the lexical registry.
- **[Metaprogramming](/docs/language/meta/overview)** — defining custom tags.
- **[`text/regex`](/docs/stdlib/text)** — the `Regex` API.
- **[Security](/docs/guides/security)** — tagged literals as a defence
  against injection.
