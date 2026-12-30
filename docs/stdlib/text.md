---
sidebar_position: 3
title: text
description: Text, Char, format strings, regex, tagged literals, case-fold, TextBuilder, numeric text representations.
status: partial
status_detail: "Text and character APIs have partial interpreter and native coverage. Covered module controls include core text, characters, case folding, the builder, formatting, regular expressions, tagged literals, bytes, copy-on-write and storage. Numeric formatting and process-shared regression cases retain limitations."
status_defects:
  - area: "text"
    summary: "Two pins remain and both appear only when several tests share a process: sorting through a comparison that answers Less, and a fold that builds a formatted string. Neither reproduces in a program of its own."
  - area: "char"
    summary: "Two probes are retained for a case-insensitive ASCII comparison and for one general-category classification."
  - area: "numeric"
    summary: "decimal is the weakest module in the tree — negation on an integer receiver does not dispatch, and the failures downstream of it follow from that. bigint is complete."
---

# `core.text` — UTF-8 text, Char, formatting, regex

> **Status legend.** See [stdlib status badge system](/docs/stdlib/overview#stdlib-status-badge-system).
>
> The Text receiver is the most-used type in the standard library after `Int`,
> so any defect in Text propagates broadly. The conformance suite at
> `core-tests/text/` pins every public API behaviour with `@test`, every
> algebraic law with `@property`/exhaustive sweeps, every cross-stdlib
> integration with `@test`, and every active defect with an `@ignore`d
> regression test. When a defect closes, removing the `@ignore` should
> immediately turn the test green.

`Text` is Verum's UTF-8 string type: mutable in-place via `&mut`, with
small-string storage for short values. Its source fields are
`{ptr: &unsafe Byte, len: Int, cap: Int}`. The runtime also tracks storage
ownership; capacity alone does not identify the allocator or permit freeing
the buffer. These fields do not define a portable external ABI.

- **Ring placement (`core/rings.toml`):** `text.text`, `text.char`, and `text.binary64` (IEEE 754 decimal-to-binary64 parsing) sit in **Ring 0 (`primitive`)**, and `Text` is re-exported automatically by `core.prelude`. The `core.text` umbrella along with `format`, `regex`, `builder`, `case_fold`, `tagged_literals`, and `numeric` sit in **Ring 2 (`data`)**.
- **Mount path:** `Text` is available without a mount; mount additional helpers from `core.text.{...}`, `core.text.prelude.*`, or specific submodules (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`).

### Choosing a text API {#choosing-a-text-api}

| Need | API / Submodule | Why |
|---|---|---|
| General UTF-8 strings | `Text` (`core.prelude`) | In-place `&mut` mutation, small-string storage, full UTF-8 slicing and iterators |
| Incremental assembly in loops | `TextBuilder` (`core.text.builder`) | Pre-allocated buffer that avoids quadratic reallocations when appending |
| Pattern matching and extraction | `Regex` (`core.text.regex`) | Pure-Verum tier-agnostic regular expression engine |
| Interpolation and custom formatting | `f"..."` / `core.text.format` | Compile-time format literals plus `Formatter`, radix conversion, and `Display`/`Debug` helpers |
| ASCII case-insensitive comparison | `core.text.case_fold` | SQLite-compatible ASCII `NOCASE` folding and comparison |
| Arbitrary-precision numeric strings | `core.text.numeric.{bigint, decimal, rational}` | Exact integers (`BigInt`), decimals (`Decimal`, `BigDecimal`), and rationals |

## Quick start {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Conversions at a glance {#text-conversions}

| From → To | Idiomatic expression | Notes |
|---|---|---|
| `Text` → `&Text` | `&s` (or `&"literal"`) | Zero-copy borrow; required by `&Text` parameters |
| `Text` → `&[Byte]` | `s.as_bytes()` | UTF-8 byte slice without allocation |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Validates UTF-8 |
| Repeated concatenation → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Avoids quadratic reallocations in loops |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Checked parsing returning `Result` |
| Arbitrary-precision integers / decimals | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) and `Decimal` |

| File | What's in it | Status |
|---|---|---|
| [`text.vr`](#text) | `Text` UTF-8 API, iterators (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` classification, UTF-16 encoding, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — seven operations on the pure-Verum engine (`regex_engine.vr`), tier-agnostic | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | `validate_json` / `validate_sql` / `validate_uri` runtime validators | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (ASCII-only SQLite `NOCASE`) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — incremental string construction | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational` stable; `Decimal`, `BigDecimal` partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Status vocabulary — shared with the conformance inventory (`core-tests/INVENTORY.md`); every module row above and in [Conformance and known limitations](#conformance-defects) links directly to its conformance suite folder:

| Status | Meaning |
|---|---|
| **complete** | Everything **stable** requires, plus the coverage bar the conformance inventory sets for its top mark: algebraic laws pinned by property tests, cross-stdlib integration verified, and the module's audit findings landed or routed. A **stable** module graduates to **complete** when those land — the two are not synonyms. |
| **stable** | Every public method is conformance-tested. Algebraic laws are pinned by exhaustive or large-domain property tests. Cross-stdlib integration is verified. Interpreter and AOT agree on every test. Safe to depend on in production. |
| **partial** | Subset of the public API is conformance-tested and stable. The rest is exercised in `regression_test.vr` via `@ignore`d tests pinning the specific defects that block coverage. The non-ignored API surface is safe; everything else is documented per-module under "Conformance and known limitations". |
| **regression-only** | Module is gated by upstream stdlib / language-level defects. Public-API tests do not pass yet — only `@ignore`d regressions exist to lock the bug shapes. Avoid in production until promoted. |
| **undocumented** | Documentation in this reference is authoritative, but the module has not yet been routed through the `core-tests/` conformance suite. The current page is a best-effort snapshot of the source; it may drift from runtime behaviour. |
| **unverified** | The conformance suite has not been run against this module, so nothing on its row is a measurement. Distinct from **undocumented**: the module IS routed into `core-tests/`, but no result has been recorded since the liveness check that began demanding one. |

`Text` implements: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (and `FromStr` for every primitive type via `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text`

### Construction

```verum
let s: Text = "hello";                 // static literal (cap = 0)
let s2 = Text.new();                   // empty
let s3 = Text.with_capacity(64);       // pre-allocate; len() == 0
let s4 = Text.try_with_capacity(1024); // fallible counterpart
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // alias for from_utf8 (compat alias)
let s6 = Text.from_utf8_lossy(bytes);  // replaces malformed UTF-8 with U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD on unpaired surrogates
let s9 = Text.from_char('A');          // single-char Text
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // format literal
```

### Length & Capacity

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` counts initialized UTF-8 bytes, including embedded NUL bytes.
`char_count()` counts Unicode scalar values. `as_bytes()` borrows the initialized
bytes. Spare capacity and the trailing NUL terminator are outside that view.

#### Capacity tracking

`capacity()` is the number of bytes the current storage can hold. A fixed text
value reports its byte length. `Text.with_capacity(n)` produces empty text
with room for at least `n` bytes when `n` is positive. Nonpositive requests
produce empty text with zero capacity.

Appending past the reserved capacity grows the same text value. For example,
pushing the bytes for `a` and `b` into `Text.with_capacity(1)` leaves the
value equal to `"ab"` with a byte length of two.

`Text.try_with_capacity(n)` reports allocation failures through `AllocError`.
When adding the terminator would overflow, it returns
`AllocError.CapacityOverflow { requested: n }` before allocating.
`Text.with_capacity(n)` panics on allocation failure.

An owned copy preserves the initialized bytes. Spare capacity belongs to the
particular buffer. Use `reserve` on the copy when it needs room for more bytes.

Native copying assumes a live, valid Text record and backing buffer; it
does not validate arbitrary unsafe pointers. Owned locals and parameters
use typed cleanup with storage ownership supplied by the allocating operation.
Assignments to owned locals and record fields release their previous storage; pooled literal bytes
remain shared. Complete reclamation across all containers and exceptional exits
is still unverified. See
[copying owned values](../language/references.md#copying-owned-values).

### Indexing (byte- and char-based)

```verum
s.byte_at(i)         -> Maybe<Byte>            // raw byte
s.char_at(byte_idx)  -> Maybe<Char>            // char starting at byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-th Unicode scalar
s.byte_index_of_char(n) -> Maybe<Int>          // byte offset of n-th char
s.is_char_boundary(idx) -> Bool                // safe byte-split point
```

`Text` is **not** character-indexed — `s[i]` would be ambiguous over UTF-8
and is deliberately not provided.

### Iteration

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (split on '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — see below
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — see below
s.to_chars()     -> List<Char>     // collect-to-list shortcut, MATERIALISED
```

The list contains one element per Unicode scalar value, in source order. For example, `"Aλ🙂".to_chars()` yields `['A', 'λ', '🙂']`. Empty text produces an empty list.

:::danger{title="matches and match_indices answer EMPTY at Tier 0"}
Checked, and it is a wrong answer rather than a crash:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // runs zero times
```

Driving the iterator by hand shows the first `next()` already answering
`Maybe.None`, while the two steps its body performs — `slice` then
`find` — both succeed when written at the call site in the same
programme. So a caller counting occurrences gets zero and carries on.

Use `find` in a loop, advancing past each hit, until it lands.
:::

`lines`, `matches` and `match_indices` yield OWNED `Text`, not `&Text` —
`Lines.next` returns `Maybe<Text>`. Each line is a fresh allocation, so
splitting a large file into lines costs the file over again. The
receiver is `&self` and stays borrowed for the iterator's lifetime; it
is the ITEMS that are owned.

The four core iterator types (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
implement `Iterator`, `IntoIterator`, and `FusedIterator`; `TextMatches`
and `TextMatchIndices` implement `Iterator` and `IntoIterator`.

### Slicing

```verum
s.slice(start_byte, end_byte) -> Text          // byte range
s.substring(start_byte, end_byte) -> Text      // byte range (delegates to slice)
s.split_at(mid: Int) -> (Text, Text)           // byte split
```

`slice(start_byte, end_byte)` validates both the byte range (`0 <= start <= end <= s.len()`) and UTF-8 character boundaries on both endpoints, panicking if either index is out of bounds or falls inside a multi-byte code point:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Predicates

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // every char is_numeric
s.is_alphabetic() -> Bool              // every char is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // every char is_whitespace; "" → false
s.is_blank() -> Bool                   // empty or whitespace-only
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Searching

```verum
s.find(needle: &Text) -> Maybe<Int>            // first byte index (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // last byte index
s.find_char(ch: Char) -> Maybe<Int>            // first byte of char
s.index_of(needle: &Text) -> Maybe<Int>        // alias for find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // non-overlapping count
s.count_matches(pattern: &Text) -> Int         // alias of count
```

### Splitting

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // parts RIGHTMOST-FIRST
s.rsplitn(n: Int, sep: &Text) -> List<Text> // rightmost-first; unsplit
                                            //   remainder is the LAST element
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // keep separator
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // split_whitespace alias
s.lines() -> Lines
```

> **`rsplit` order contract.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` and
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — the industry-standard
> rightmost-first order, pinned by the `regression_z_rsplit*` controls in
> `core-tests/text/text/regression_test.vr`.

### Trimming & Stripping

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // single-Char without allocating a 1-char Text
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(rest) on match, None otherwise
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // rest on match, self otherwise
s.remove_suffix(suffix: &Text) -> Text
```

### Case Conversion

```verum
s.to_uppercase() -> Text                       // full Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // alias
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // faster; ASCII-only
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // first char uppercase
s.to_title_case() -> Text                      // every word uppercase
s.swapcase() -> Text                           // upper↔lower
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // in-place, &mut self
s.make_ascii_lowercase()
```

> **In-place case conversion.** `make_ascii_*` is implemented as
> rebuild-and-assign (`*self = self.to_ascii_*()`), which is correct
> for every Text form (SSO-inline value, static literal, heap record).
> Coverage distinguishes each representation through
> `regression_z_make_ascii_*` (one guard per representation class).

### Replacement

`Text.replace` searches from left to right and skips past each match.
For example, `"ababa".replace(&"aba", &"X")` returns `"Xba"`. An empty
pattern preserves the input. If the allocator rejects the size of the
replacement text, the call raises an allocation panic.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // all matches
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Mutation (`&mut self`)

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Appends signed decimal digits to the current buffer. |
| `s.push_byte(b: Byte)` | assumes valid UTF-8 context |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Padding & Centering

`pad_left`, `pad_right` and `pad_center` measure width in Unicode scalar
values. Each padding position holds one full `Char`. Padding `é7` on the
left to a width of four with `界` produces `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // right-align, fill on left
s.pad_right(width: Int, fill: Char) -> Text    // left-align, fill on right
s.pad_start(width: Int, fill: Char) -> Text    // alias for pad_left
s.pad_end(width: Int, fill: Char) -> Text      // alias for pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // zero-pad numerically
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size spaces
```

### Concat / Join / Repeat / Reverse

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // by Unicode scalar
```

### Parsing & Conversion

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // panics on invalid
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // consumes
s.encode_utf16() -> List<Int>
```

`parse_float()` accepts a complete signed decimal with an optional point and
exponent. It rounds to the nearest binary64 value, choosing the even
significand at an exact midpoint. For example, `"0.75"` is represented
exactly and `"5e-324"` rounds to the smallest positive subnormal. Values
beyond the overflow threshold round to signed infinity.

`to_float()` reads a decimal prefix after leading whitespace. For example,
`"  +.75tail".to_float()` returns `0.75`. The same input gives a
`ParseError` with `parse_float()`.

`FromStr` is implemented for `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool`, and `Text` itself (`Int64`/`ISize`, `USize`, and `Float64`
inherit `FromStr` through their protocol-coherence aliases `Int`,
`UInt64`, and `Float`).

### Building (incremental)

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // via AddAssign

// Heavy concatenation: prefer TextBuilder (see below)
```

### Pitfalls

- **byte index ≠ char index** — `s.find(&"…") -> Maybe<Int>` returns a
  byte offset. Slicing by a char offset requires `byte_index_of_char`
  or `char_indices()`.
- **Literal storage is shared** — `truncate` creates owned storage before
  shortening a literal-backed value. It preserves UTF-8 character boundaries
  and rejects negative lengths. `clear` uses the same truncation operation.
- **Inserting / popping on a mutable Text** — character insertion and
  removal methods involving `&mut Char` dereferencing have known limitations
  on some dispatch paths; prefer `TextBuilder` or slice-based construction
  when building strings incrementally.

### Error types

```verum
public type Utf8Error  is { public valid_up_to: Int }; // implements Display, Debug, Eq
public type Utf16Error is { index: Int };              // implements Display, Debug, Eq
public type ParseError is { public message: Text };    // implements Display, Debug, Eq
```

---

## `Char`

`Char` is a Unicode scalar value (up to `U+10FFFF`, excluding
surrogates).

### ASCII Classification

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Unicode Classification

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Conversion

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // full Unicode
c.make_ascii_uppercase()                                        // &mut self, in-place
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### UTF-8 / UTF-16 Encoding

```verum
c.len_utf8() -> Int                  // 1, 2, 3, or 4
c.len_utf16() -> Int                 // 1 or 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // returns bytes written
c.encode_utf16(buf: &mut [Int])  -> Int     // returns code units written
```

### Unicode Categories

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory`

`Char.general_category()` returns one of the 30 categories defined by Unicode 17.0.
For example, `'ǅ'` is a titlecase letter (`GeneralCategory.Lt`), and `'Ⅻ'` is a
letter number (`GeneralCategory.Nl`). The `Cs` category describes surrogate code
points, which are outside the range of valid `Char` values.
[Unicode General_Category data](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Letter
    | Mn | Mc | Me                                // Mark
    | Nd | Nl | No                                // Number
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Punctuation
    | Sm | Sc | Sk | So                           // Symbol
    | Zs | Zl | Zp                                // Separator
    | Cc | Cf | Cs | Co | Cn;                     // Other
```

Group predicates (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Implements `Debug`.

### `CharPattern` — character predicate protocol

`CharPattern` is implemented by `Char` (matches itself), `fn(Char) -> Bool`
(arbitrary predicate), `AnyChar` (built from `char_any_of(&[c1, c2, ...])`),
and `CharRange` (built from `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // alias
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Testing individual characters with CharPattern:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches takes &Text; use trim_matches_char for a single Char:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Format strings — `f"..."`

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Debug format
let hex = f"{byte:02X}";                 // 2-char uppercase hex
let pct = f"{ratio:.2%}";                // 2-decimal percent
let pad = f"{name:>20}";                 // right-align width 20
let lz  = f"{n:05}";                     // zero-padded width 5
```

### Format specifier grammar

```
[fill][align][sign][#][0][width][.precision][type]
```

| Field | Values |
|---|---|
| `fill` | any char (default: space) |
| `align` | `<` left, `>` right, `^` centre |
| `sign` | `+` always, `-` only negative (default), space for leading space |
| `#` | alternate form (`0x` for hex, `0b` for binary, ...) |
| `0` | zero-pad numerics |
| `width` | integer; or `*` to read from next argument |
| `precision` | integer; controls float digits / string truncation |
| `type` | `?` Debug, `x`/`X` hex, `o` octal, `b` binary, `e`/`E` scientific, `%` percent |

### Examples

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // truncate to 5 chars
```

---

## Formatting {#formatting-write}

:::note{title="Byte-sink Write protocol"}
`core.text.format` does not define a separate `Write` protocol — [`core.io.protocols.Write`](/docs/stdlib/io) is the single byte-sink protocol across the standard library. `core.text.format` provides `WriteError` / `WriteErrorKind`, re-exports the canonical formatting types from `core.base.protocols`, and defines specialized numeric formatting protocols and print helpers.
:::

### `WriteError` & `WriteErrorKind`

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` and `WriteError.buffer_full()` are public constructors.
`WriteErrorKind` and `WriteError` both implement `PartialEq`, `Eq`, `Display`, and `Debug`.

### `TextAlignment` / `Sign`

```verum
public type TextAlignment is Left | Center | Right;       // default Left
public type Sign is Minus | Plus | Space;                 // default Minus
```

### `FormatSpec`

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| Operation | Result |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Left alignment, space fill, a minus sign for negative numbers and decimal integer output. |
| `spec.with_width(w)` | Sets the minimum field width. |
| `spec.with_precision(p)` | Sets the precision. |
| `spec.with_align(a)` | Selects left, right or center alignment. |
| `spec.with_fill(c)` | Selects the padding character. |
| `spec.zero_padded()` | Selects right alignment and a zero fill. |
| `spec.with_type(t)` | Selects the integer radix with `'b'`, `'o'`, `'x'` or `'X'`. |
| `spec.alternate_form()` | Includes the radix prefix, even for zero. |

Each builder returns the updated specification. For example, a formatter using
`FormatSpec.new().with_type('x').alternate_form()` writes `0x0` for zero and
`-0x8000000000000000` for `Int.MIN`.

### `Formatter` / `TextFormatter`

The receiver in every `Display` / `Debug` implementation (`TextFormatter` is an alias for `Formatter`, defined in `core.base.protocols` and re-exported by `core.text.format`). `Formatter` provides inherent writing methods (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), spec accessors (`width`, `precision`, `align`, `fill`, `alternate`), and structured debug builders (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`).

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Specialized formatting protocols

`core.text.format` defines six specialized formatting protocols for alternate numeric representations:

| Protocol | Format spec | Method | Built-in impl |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Convenience formatting functions in `core.text.format`:

```verum
int_to_text(n: Int) -> Text                      // decimal; handles Int.MIN safely
int_to_text_radix(n: Int, radix: Int) -> Text    // radix 2..=36, lowercase digits
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // default precision 6
format_upper_exp(value: &Float) -> Text          // default precision 6
```

### Debug helpers

A builder borrows its destination until formatting finishes. Use `field` for
a struct or tuple, `entry` for a list or map, and `finish()` to write the
representation. The member order is the order in which you added the values.

| Builder | Members | Example output |
|---|---|---|
| `DebugStruct` | Labeled fields | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Positional fields | `Pair(12, 7)` |
| `DebugList` | Values | `[start, a, bc]` |
| `DebugMap` | Key/value pairs | `{left: 1, right: 2}` |

For example, a function can take a mutable tuple builder and format both
coordinates through their `Debug` implementations.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Create the builder with `let mut fields = out.debug_tuple("Pair")`, then pass
`&mut fields` and the two coordinates to `pair_fields`.

`DebugList.entries` accepts an `Iterator` whose item implements `Debug`.
Map builders format each key before its value. When a member returns a
`FormatError`, the builder preserves that error, skips subsequent members
and returns it from `finish()`. The destination retains its previous text.
On success the destination formatter applies its active format specification
to each component it writes.

### Print functions (require `[IO]`)

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // pure
format_debug_text(s: &Text) -> Text                   // pure; quoted/escaped Text
format_display<T: Display>(value: &T) -> Text         // pure
dbg<T: Debug>(value: T) -> T                          // prints to stderr, passes through
```

`FmtResult` is `Result<(), FormatError>` — the canonical return type of
`Display.fmt` and `Debug.fmt_debug`.

### Module constants and `core.text.prelude`

Defined in `core/text/mod.vr`:

```verum
public const SSO_CAPACITY: Int = 23;                // inline small-string byte capacity
public const MAX_UTF8_BYTES: Int = 4;               // maximum UTF-8 bytes per Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

For files doing heavy formatting and stdout/stderr output, `mount core.text.prelude.*;` brings `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter`, and `FormatSpec` into scope in one mount.

---

## Regex

`Regex.new(pattern)` compiles a pattern once. It returns `Result<Regex, RegexError>`. A parse error reports the byte offset where parsing stopped. Keep the `Regex` value to search multiple texts or apply several operations to the same text.

| Method | Result | Meaning |
|--------|--------|---------|
| `is_match(text)` | `Bool` | Whether a match exists |
| `find(text)` | `Maybe<Text>` | First match |
| `find_all(text)` | `List<Text>` | All non-overlapping matches |
| `replace(text, replacement)` | `Text` | Replace the first match |
| `replace_all(text, replacement)` | `Text` | Replace every match |
| `split(text)` | `List<Text>` | Text segments between matches |
| `captures(text)` | `Maybe<List<Text>>` | Whole match followed by numbered captures |
| `as_str()` | `Text` | Original pattern |

### Engine

All seven matching operations borrow the same compiled program. The [matcher is written in Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

The matcher supports the following constructs.

| Feature | Notes |
|---------|-------|
| literals, `\.` `\$` `\\` `\n` `\t` `\r` | escaped literals |
| `[a-z]`, `[^…]` | ranges + in-class escapes |
| `\d \w \s` / `\D \W \S` | ASCII semantics |
| `.` | any byte except `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | greedy, over ANY atom incl. groups |
| `(…)` | positional captures; group quantifiers use last-repetition capture |
| `a\|b` (top level and grouped) | leftmost-first alternation |
| `^` `$` | anchors |

The matcher uses backtracking. Ambiguous repetitions can take exponential time in the length of the input.

### Replacement syntax

Both replacement methods read `$0` as the whole match, `$1`, `$2`, and subsequent numbers as capture groups, and `$$` as one literal dollar. They consume all consecutive decimal digits in a group number. A missing or non-participating group contributes an empty string. A dollar followed by ordinary text, such as `$x`, stays literal.

### Capture groups

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

A group that did not participate contributes an empty string.

---

## Tagged literals

Compile-time and runtime validators for tagged string literals.
Recognised tags (each compiles to a `validate_<tag>(literal_text)`
runtime check; panic on `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (escape-by-default)
url#"https://example.com/search?q=${q}"        // → Url (URL-encoded)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Runtime validators

```verum
public fn validate_json(s: Text) -> Bool   // must start { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // must start with SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (case-insensitive);
public fn validate_uri(s: Text)  -> Bool   // must contain ://;
```

These validators are **structural shape** checks, not full parsers —
they reject obviously-malformed input but do not guarantee
syntactic validity. For full validation, route the value through a
purpose-built parser (`json.parse(&t)`, `sql.parse(&t)`, ...).

Unknown tags become user-defined via `@meta_macro` — see
[metaprogramming](/docs/language/meta/overview).

---

## `TextBuilder`

Incremental text construction without repeated allocation. Backed by a
single growing `Text` buffer; amortised O(1) per byte.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // appends '\n'

let s = b.build();                       // clones the buffer (builder reusable)
let s2 = b.into_text();                  // consumes the builder
```

### API

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // appends text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // clone
b.into_text() -> Text                      // consume
b.clone()     -> TextBuilder
```

Implements `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Case-folded comparison

ASCII-subset case folding — matches SQLite's documented `NOCASE`
collation semantics. Non-ASCII bytes pass through unchanged; for full
Unicode case folding (`CaseFolding.txt`, status = C+S+T) opt in to
the `cog.verum.collation-icu` package.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Folding
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Comparison — does not allocate; byte-wise case-insensitive
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Function | Behaviour |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; identity otherwise |
| `fold_byte_ascii(b)` | Byte variant — caller pre-verified ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Whole-string ASCII lowercase; non-ASCII untouched |
| `compare_ascii_nocase(a, b)` | `Ordering` — lexicographic over folded bytes |
| `equal_ascii_nocase(a, b)` | Boolean equality, early-exit |

Used by `core.database.sqlite.native.l2_record.collation.NOCASE`,
which is the collation the native SQLite port exposes out-of-the-box.

---

## Numeric text representations

Five sub-modules under `core.text.numeric` (see [`core.text.numeric`](./decimal.md) for the full reference):

| Module | Type | Purpose |
|---|---|---|
| `decimal` | `Decimal` *(private `coefficient`, `scale`)* | Fixed-precision (scale 0..=18, 64-bit signed `Int` coefficient). PG `NUMERIC` codec. Financial workloads. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Arbitrary-precision signed integer (base `10^9` chunks, little-endian). |
| `bigdecimal` | `BigDecimal` *(private `coefficient`, `scale`)* | Sibling of Decimal with BigInt coefficient. Scale up to 1024. |
| `rational` | `Rational` *(private `numerator`, `denominator`)* | Exact-rational arithmetic in canonical reduced form (Euclidean GCD). |
| `modular` | (free fns) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

Standard protocol coverage across `core.text.numeric`:

- `Decimal` implements `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq`, and `Ord`.
- `RoundingMode` implements `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, and `Eq`.
- `BigInt`, `BigDecimal`, and `Rational` each implement `Clone`, `Display`, `Debug`, `PartialEq`, `Eq`, and `Ord`.
- All five error types (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) implement `Clone`, `Display`, `Debug`, `PartialEq`, and `Eq`.

### `Decimal`

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode` is `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` is one of:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt`

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Constants: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
Multiplication is schoolbook O(N×M); division uses Knuth Algorithm D.

### `BigDecimal`

Same surface as `Decimal` but with BigInt coefficient. `MAX_SCALE_BIG = 1024`.

### `Rational`

Exact-rational arithmetic. Always canonical (gcd-reduced). API includes
`add` / `sub` / `mul` / `div` / `reciprocal` plus `parse_rational`.

### `modular`

Number-theoretic free functions over BigInt:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) with a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Implementation notes

- **Storage**: the interpreter can encode up to six UTF-8 bytes directly in
  a value. Larger values use a descriptor and byte storage. Native storage
  has a separate representation; neither layout is a portable source-level ABI.
- **UTF-8 decoding.** On failure, `from_utf8` returns an `Utf8Error` whose
  `valid_up_to()` gives the length in bytes of the valid prefix.
  `from_utf8_lossy` emits one U+FFFD for each maximal subpart of an ill-formed
  sequence. For example, `E2 82 41` decodes to `�A`, and `FF FF` decodes to
  `��`. The public `push_byte` method expects the caller to preserve valid
  UTF-8. Use a byte collection for arbitrary input.
  [Unicode Standard, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` vs `Text`**: `&Text` is the borrowed form (cheap to pass);
  `Text` is owned. Protocols like `AsRef<Text>` let most APIs take either.
- **Concatenation cost**: `s + &t` allocates a new `Text`. For heavy
  building, use `TextBuilder`.

## Example — word-frequency counter

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Conformance and known limitations {#conformance-defects}

The `core-tests/text/` suite pins the contract across each submodule:

| Submodule | Status | Conformance suite & current notes |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — mount-scoped name disambiguation for `core.text.ParseError` vs `core.cli.error.ParseError` remains limited in AOT user code. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — core Unicode classification and encoding pass under the interpreter; minor edge-case regressions remain tracked. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — ASCII-only case folding (SQLite `NOCASE` semantics; non-ASCII bytes pass through unchanged) passes under the interpreter. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — incremental text construction passes under the interpreter. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — uses explicit local dereference bindings for `&Primitive` formatting helpers (see below). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — pure-Verum regex compilation, search, capture, split, and replacement pass under the interpreter. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — structural validators for JSON, SQL, and URI tagged literals pass under the interpreter. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — arithmetic negation and dependent operations remain partial. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — arbitrary-precision integer arithmetic passes under the interpreter. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — constructors and sign guards pass; addition and multiplication remain partial. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — exact reduced rational arithmetic passes under the interpreter. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — GCD, modular exponentiation/inverse/square-root, primality, and CRT pass under the interpreter. |

### Key compiler and runtime limitations {#highest-leverage-open-defects}

Two compiler-level limitations affect downstream `core.text` users:

| Area | Current limitation |
|---|---|
| AOT mount-scoped name resolution | In native AOT builds, unqualified `ParseError` in user code can collide between `core.text.ParseError` and `core.cli.error.ParseError`; qualify the path explicitly when both modules are mounted. |
| Reference auto-dereference on primitives | Calling a value-receiver method directly on a `&Primitive` parameter (`value.to_hex()`) can pass reference bits instead of the dereferenced scalar; `core.text.format` avoids this via explicit local dereference bindings. |

#### Formatting contract {#formatting-contract}

Standard-library free functions of shape `public fn f(value: &Primitive)` that
call a value-self method on `value` materialise the dereference through a
local binding:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // materialises into a fresh Int register
    v.to_hex()
}
```

Calling `value.to_hex()` directly passes the CBGR reference register rather
than the dereferenced `Int` value, and `(*value).to_hex()` folds back into
the same dispatch form in the interpreter. Materialising `let v: Int = *value;`
ensures the scalar value is passed cleanly (the same pattern used by
`format_lower_exp` and `format_upper_exp` via `float_to_exp(*value, 6, false)`).

#### Primitive method dispatch contract {#architectural-rule-pinned-by-the-b-close}

Primitive types that share an underlying NaN-boxed runtime kind (`Char → Int`,
`Byte → Int`, `Float32 → Float`) require explicit method-dispatch handlers for
`&mut`-argument methods whose `@intrinsic("...")` lowering does not trigger at
ordinary user method-call sites (such as `ch.encode_utf8(...)`), because
dynamic method dispatch keys on the receiver's runtime kind.

## See also

- [`base`](/docs/stdlib/base) — `Display`, `Debug`, `FromStr`, `ToString` protocols.
- [`io`](/docs/stdlib/io) — `Read` / `Write` for streaming text I/O.
- [`collections`](/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Language → refinement types](/docs/language/refinement-types) — e.g. `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
