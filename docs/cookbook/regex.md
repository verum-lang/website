---
title: Regular-expression matching
description: Regular expressions with core.text.regex — match, find, captures, replace, split, and supported syntax.
---

# Regex

Regular expressions in Verum live in `core.text.regex`. Construct a compiled
pattern with `Regex.new(pattern)`, which validates the syntax and compiles a
reusable `RxProg` matching program once, returning `Result<Regex, RegexError>`.

:::caution{title="Use Regex.new rather than rx# literals in executable code"}

The `rx#"..."` tagged literal type-checks as `Regex` but lowers to a plain
`Text` constant at runtime rather than calling `Regex.new`. Calling `.find` on
an `rx#"..."` literal therefore dispatches to `Text.find` (searching the
pattern for the subject), and `.is_match` fails at runtime.

Always construct patterns with `Regex.new` in runnable code:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

For the lexical grammar of tagged literals, see
[language/tagged-literals](/docs/language/tagged-literals#pattern-matching).
:::

## Quick Start {#quick-start}

Compile regular expressions with `Regex.new` and check matches against input
strings:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Basic match

`is_match` tests whether the pattern matches anywhere in the input `Text`.
Anchor with `^` and `$` to require a full-string match.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true if line contains "error"
    let _b = at_start.is_match(line.clone());  // true if line starts with "error"
    let _c = at_end.is_match(line.clone());    // true if line ends with "error"
    Result.Ok(exact.is_match(line))            // true only if line equals "error"
}
```

## Find — first match

`find` returns `Maybe<Text>` containing the first matched substring, or
`Maybe.None` when no match exists:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Captures

`captures` runs the pattern against `text` and returns `Maybe<List<Text>>` for
the first match:

- `caps[0]` — the entire match.
- `caps[i]` (for `i >= 1`) — the *i*-th positional capture group (1-based).
- Non-participating optional groups appear as empty `Text` values (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // e.g. "2026"
        let month = caps[2];  // e.g. "04"
        let day = caps[3];    // e.g. "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Named captures

Named capture groups (`(?<name>...)` and `(?P<name>...)`) are rejected by the
pattern parser. The engine supports positional capture groups only, with group
`0` as the whole match and `1..N` as parenthesized groups read by index from
the `List<Text>` returned by `captures`.

## Iterate all matches

`find_all` eagerly scans the entire input and returns every non-overlapping
match as a `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` exposes nine methods: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split`, and `as_str`. Both `find_all`
and `split` allocate a `List<Text>` eagerly, and `captures` returns groups for
the first match only. To extract capture groups for every match, run `find_all`
and call `captures` on each matched substring.

## Replace

`replace` rewrites the first match and `replace_all` rewrites every
non-overlapping match. Both accept a replacement `Text` that supports 1-indexed
positional capture back-references (`$1`, `$2`, ...):

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Custom replacement logic

`Regex` provides string-based replacement only (`replace` and `replace_all`);
there is no closure-based replacement callback. For computed per-match rewrites,
iterate over the matches returned by `find_all` (or `captures`) and assemble
the output string in Verum code.

## Split

`split` partitions the input at every match and returns a `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Validating input strings

`Text.matches` iterates literal `Text` occurrences rather than evaluating a
regular-expression predicate, and compile-time refinement checking does not
discharge arbitrary runtime function calls in predicates. Validate structured
strings at program boundaries by constructing a `Regex` with `Regex.new` and
testing `is_match`:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Supported pattern syntax and flags

The pattern parser in `core.text.regex_engine` accepts:

- Literals and escaped literals (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Character classes `[a-z]` and negated classes `[^...]` with ranges and
  in-class escapes.
- ASCII shorthand classes `\d`, `\w`, `\s` and their negations `\D`, `\W`, `\S`.
- `.` matching any byte except `\n`.
- Greedy quantifiers `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` over any atom,
  including capture groups (with last-repetition capture semantics and
  zero-width repetition protection).
- Alternation `|` at top level and inside groups (leftmost-first).
- Line anchors `^` and `$`.
- Positional capture groups `(...)`.

Malformed or unsupported constructs return `Result.Err(RegexError)` reporting
the byte offset where parsing stopped.

:::caution{title="Inline flags are not supported"}

Inline flag directives (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`) are rejected
by `Regex.new`:

| Pattern | Result |
|---|---|
| `(?i)hello` | `Result.Err` (rejected) |
| `(?m)^start` | `Result.Err` (rejected) |
| `(?s).` | `Result.Err` (rejected) |
| `(?x)a b` | `Result.Err` (rejected) |
| `(?-u)\d+` | `Result.Err` (rejected) |
| `hello` | `Result.Ok` (matches) |

For case-insensitive matching, normalize the input casing before matching or
enumerate alternatives in a character class such as `[Hh]ello`.
:::

## Unicode support

The pure-Verum regex engine is **byte-oriented** and its shorthand classes
(`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) are **ASCII-only**. Unicode property
classes (`\p{...}`, `\P{...}`) are rejected by `Regex.new`, and `.` matches any
single byte other than `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

For non-ASCII matching, match explicit literals or normalize/classify
characters before calling the regex engine.

## Non-capturing groups

Non-capturing groups `(?:...)` are rejected by the pattern parser. Use ordinary
parenthesized groups `(...)` for grouping alternation or quantifiers when you
do not need the captured value:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Lookaround

Lookahead and lookbehind assertions (`(?=...)`, `(?!...)`, `(?<=...)`,
`(?<!...)`) are rejected by `Regex.new`. Express surrounding context as part of
the match and extract the inner capture group, or split the check into two
matches.

## Performance notes

- **Compiled once in `Regex.new`.** `Regex.new` parses the pattern once into an
  internal `RxProg` program; every method borrows `&self.program` without
  re-parsing. Construct `Regex` values once and reuse them across repeated
  searches.
- **Backtracking complexity.** The engine is a backtracking matcher with
  worst-case exponential time on patterns with nested or ambiguous quantifiers.
  Avoid running untrusted patterns or nested quantifiers over untrusted input.
- **Byte-oriented ASCII matching.** Shorthand classes match ASCII byte ranges.
- **Prefer literal `Text` operations.** When checking for a fixed substring or
  prefix, prefer `Text.contains`, `Text.starts_with`, or `Text.ends_with` over
  constructing a regular expression.

## Pitfalls

### Metacharacter escaping

Inside ordinary string literals (`"..."`), backslashes follow string-escape
rules, so regex escapes require doubled backslashes (`"\\d+"`, `"\\s+"`,
`"\\."`).

### Anchoring

- `Regex.new("\\d+")` matches digits **anywhere** in the string.
- `Regex.new("^\\d+$")` matches **only** when the entire string is digits.
- `Regex.new("^\\d+")` matches only when digits appear at the start.

### Structured formats

Do not parse nested HTML, JSON, or SQL with regular expressions. Use dedicated
parsers or the standard library's structured decoders for recursive grammars.

### Greedy quantifiers

Quantifiers (`*`, `+`, `?`, `{m,n}`) are greedy — `"<.+>"` matches from the
first `<` to the last `>` across `"<a><b>"`. Restrict the character class
instead, such as `"<[^>]+>"`.

## See also

- **[language/tagged-literals](/docs/language/tagged-literals)** — lexical
  syntax of tagged literals including `rx#`.
- **[`stdlib/text`](/docs/stdlib/text)** — `Text` operations and `Regex`.
- **[Validation](/docs/cookbook/validation)** — boundary validation patterns.
- **[Refinement patterns](/docs/cookbook/refinements)** — refinement types for
  validated domain values.
