---
sidebar_position: 2
title: Keywords
description: Complete 3-tier reference of Verum's reserved, unbindable, and contextual keywords.
---

# Keywords

Verum keeps its core grammar compact while giving everyday identifiers room to
breathe. Understanding which words you can use as variable names comes down to
**three tiers**:

1. **Core reserved keywords (3)** — `let`, `fn`, `is`. Reserved everywhere.
2. **Refused in binding position (51 additional; 54 total unbindable)** —
   tokens that cannot be bound as a plain variable in `let <name> = ...`,
   function parameters, or pattern bindings (`45` more `E071` keywords plus
   `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **Contextual keywords** — words that carry special meaning only in specific
   grammar slots and remain valid identifiers elsewhere.

```verum
// Tier 1 & Tier 2 — refused in binding position
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Tier 3 — contextual keywords usable as ordinary variables
let protocol = 6;        // fine
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Whole-token matching"}
Keywords are matched as whole tokens. Any longer identifier starting with a
keyword — such as `fn_pointer`, `is_valid`, `view_id`, or `match_count` — is an
ordinary identifier everywhere.
:::

---

## Quick Start {#quick-start}

See Verum's three core reserved keywords (`let`, `fn`, `is`) together with
sum-type matching and contextual identifiers (`status`, `ready`):

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Tier 1 — Core reserved keywords (3)

These three tokens form the structural backbone of Verum syntax and may
**never** appear as identifiers in any position:

| Keyword | Role |
|---|---|
| `let` | Variable and pattern binding (`let x = ...;`). |
| `fn` | Function and generator definition (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Unified type definition separator (`type T is ...;`) and pattern test operator (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // valid — whole-token match only
let is_ready = true;        // valid
```

---

## Tier 2 — Refused in binding position (51 additional; 54 total unbindable)

Alongside `let`, `fn`, and `is`, the live parser
(`crates/verum_fast_parser/src/pattern.rs`) refuses **51 additional tokens** in
variable-binding position (`let <name> = ...`, function parameters, and
destructured pattern bindings), making **54 unbindable identifiers total**.

### 45 additional `E071` keywords

Attempting to bind any of the following 45 words (or the 3 Tier 1 keywords
above — **48 `E071` words in total**) fails with
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`:

| Category | Keywords |
|---|---|
| **Control flow (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Bindings, casts & patterns (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Declarations & visibility (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Async, errors & cleanup (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **Safety, FFI & injection (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Types, linearity & recursion (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Verification & staging (3)** | `decreases`, `quote`, `lift` |

:::warning{title="Everyday English words that trigger E071"}
Watch out for short English nouns and adjectives in the table above when naming
variables or loop bindings: `view`, `checked`, `match`, `in`, `as`, `async`,
`move`, `type`, `where`, `with`, `try`, `mount`, `lift`, `quote`, `linear`,
`unknown`, and all control-flow keywords (`if`, `else`, `for`, `while`, `loop`,
`break`, `continue`, `return`) fail with `E071` in binding position. Rename
them with a descriptive noun or suffix (for example `view_slice`, `is_checked`,
`entry`, `kind`).
:::

### 6 special binding, literal, and receiver tokens

Six additional lexer tokens cannot be bound as plain variables because they
have dedicated pattern, literal, or receiver meanings:

| Token | Why it cannot bind a plain variable |
|---|---|
| `mut` | Mutable binding modifier (`let mut x = 1;`); requires an identifier after it. |
| `ref` | By-reference binding modifier (`let ref x = v;`); requires an identifier after it. |
| `true` | Boolean literal; parses as a literal pattern rather than a variable binding. |
| `false` | Boolean literal; parses as a literal pattern rather than a variable binding. |
| `self` | Method receiver value and current-module path segment; not a `let` binding pattern. |
| `Self` | Implementing type inside `protocol` and `implement` blocks; not a `let` binding pattern. |

```verum
// All 6 fail in plain `let` binding position:
// let mut = 1;     // expects binding name after `mut`
// let ref = 1;     // expects binding name after `ref`
// let true = 1;    // refutable literal pattern (E429)
// let self = 1;    // unexpected `self` in pattern
// let Self = 1;    // unexpected `Self` in pattern
```

---

## Tier 3 — Contextual keywords

Contextual keywords take their keyword meaning only in the grammar slots that
expect them. They fall into two groups: dedicated lexer tokens that the pattern
parser admits as binding names, and parser-only contextual identifiers that are
ordinary `Ident` tokens to the lexer.

### Contextual lexer keywords (58 tokens)

These 58 tokens are declared in `crates/verum_lexer/src/token.rs` and admitted
in binding position by `crates/verum_fast_parser/src/pattern.rs`:

| Group | Keywords |
|---|---|
| **Visibility (2)** | `internal`, `protected` |
| **Modules & declarations (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Modifiers & staging (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Async, streams & comprehensions (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Contracts & verification (4)** | `requires`, `ensures`, `invariant`, `result` |
| **Proof DSL & quantifiers (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Built-in proof tactics (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Expression-position caveat for statement and clause starters"}
Although all 58 tokens above pass pattern parsing in `pattern.rs`, a subset of
declaration and clause starters — `await`, `axiom`, `corollary`, `implement`,
`lemma`, `module`, `provide`, `pure`, `theorem`, and `using` — are **not**
parsed as bare primary expressions, and `spawn`, `yield`, `forall`, and
`exists` initiate their expression forms when they appear at the start of an
expression. Avoid using those 14 words as local variable names; everyday
contextual names such as `protocol`, `context`, `meta`, `result`, `layer`,
`pattern`, `field`, `stage`, `link`, `set`, `gen`, `stream`, `select`,
`nursery`, `recover`, `internal`, `protected`, `volatile`, `cases`, `proof`,
`ring`, `auto`, and `requires` work cleanly as both bindings and expressions.
:::

Notes on key contextual tokens:

- **`cog`**: canonical root-module keyword (`cog.math.Vector`, `public(cog)`).
  The lexer also accepts `crate` as a compatibility alias producing the same
  `TokenKind::Cog` token, though `cog` is the canonical Verum spelling.
- **`link`**: accepted synonym for `mount` in `mount_stmt`; prefer `mount` in
  new code.
- **`layer`**: groups `provide` statements into composable context layers
  (`layer AppLayer { provide Db = db; }`, `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: pointer-type modifier for memory-mapped I/O (`*volatile UInt32`,
  `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: comprehension and stream prefixes
  (`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`); usable as
  ordinary identifiers whenever not followed by `{` or `[`.
- **`select`, `nursery`, `calc`**: expression forms when followed by `{` (or
  options and `{`), and ordinary identifiers otherwise (e.g. `select(fd)`).
- **`result`**: refers to the return value inside `ensures` postconditions, and
  remains a legal local variable name elsewhere.

### Parser-only contextual identifiers

These words are **ordinary identifiers** (`TokenKind::Ident`) to the lexer. The
parser checks them by spelling only in one specific syntactic position, so they
are completely unrestricted variable, parameter, and function names everywhere
else:

| Word | Grammar slot where it acts as a keyword |
|---|---|
| `default` | Overridable item modifier inside `implement` blocks (`default fn fmt(&self) -> Text`). |
| `codata` | Record-style coinductive type definition (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Contextual alias for `implement` in static protocol types (`fn f(x: impl Display)`). |
| `biased` | Priority-ordered `select` expression (`select biased { ... }`). |
| `on_cancel` | Cancellation handler attached to a `nursery` block (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Custom proof tactic declaration (`tactic my_tactic(...) { ... }`). |
| `from` | Premise or witness source in `obtain`, `corollary`, and theorem contracts. |
| `given` | Hypothesis clause in `theorem` and `lemma` declarations. |
| `ghost` | Proof-only erased contract clause prefix in `theorem` and `lemma` declarations. |
| `some` | Existential type prefix (`some I: Iterator<Item = Int>`). |
| `dyn` | Dynamic protocol object type prefix (`dyn Display`). |
| `universe` | Universe-level parameter in generics (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Type universe (`Type`, `Type(0)`, `Type(u)`) and kind annotation (`F: Type -> Type`). |
| `Prop` | Universe of proof-irrelevant propositions (`Prop : Type(1)`). |
| `Level` | Universe-level kind annotation (`u: Level`). |
| `max` | Universe-level maximum (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // ordinary identifier outside `implement`
let tactic = "greedy";  // ordinary identifier outside tactic declarations
let from = 0;           // ordinary identifier outside proof clauses
```

---

## Built-in prelude variant tokens (4)

Four uppercase prelude variant names are also lexed as dedicated tokens in
`crates/verum_lexer/src/token.rs` so `Maybe<T>` and `Result<T, E>` patterns and
expressions parse directly without ambiguity:

```
Some    None    Ok    Err
```

Together, the lexer's `TokenKind` enum defines **116** keyword and variant
tokens: **3** core reserved + **51** additional unbindable + **58** contextual
lexer keywords + **4** prelude variant tokens.

---

## Tokens that are not keywords

Several symbols and words familiar from other languages are **not** keywords in
Verum:

- **`!`**: operator token (logical NOT in expressions) and never/bottom type in
  type position (`fn diverge() -> !`). Verum has no `!`-suffix macros.
- **`null`**: not a keyword. Use `Maybe.None` in safe code, or
  `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` for raw pointers.
- **`Pi`**: not a keyword. Dependent functions are written as ordinary `fn`
  declarations (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: not supported in universe level expressions (use `max(u, v)`).
- **`struct`, `enum`, `trait`**: not Verum keywords — Verum uses unified
  `type Name is ...;` definitions (`type Point is { ... };`, `type Option<T> is None | Some(T);`,
  `type Display is protocol { ... };`).

---

## Grammar reference

The authoritative keyword productions live in the
[Grammar (EBNF)](/docs/reference/grammar-ebnf) specification:

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## See also

- **[Grammar (EBNF)](/docs/reference/grammar-ebnf)** — full lexical and syntactic productions.
- **[Syntax](/docs/language/syntax)** — guided tour of Verum syntax.
- **[Operators](/docs/reference/operators)** — operator precedence and associativity.
- **[Built-in Functions](/docs/reference/builtins)** — compiler-provided functions without `!`.
