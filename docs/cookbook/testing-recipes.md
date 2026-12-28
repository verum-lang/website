---
sidebar_position: 35
title: Testing recipes
description: "Verum documentation: Testing recipes."
---

# Testing recipes

Short, copy-paste-ready snippets for the testing patterns that come
up most often. For the longer exposition see **[Guides → Testing
best practices](/docs/guides/testing-best-practices)**.

## Quick Start {#quick-start}

Verify an encode/decode round-trip invariant using Verum's built-in `assert`,
`assert_eq`, and `assert_ne` functions (no `!` macro suffix):

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## Attributes and assertions cheat sheet {#testing-cheat-sheet}

| Construct | Purpose |
|---|---|
| `@test` | Unit or integration test discovered under `tests/*.vr` |
| `@test_case(a, b, expected)` | Parametrised table-driven test row |
| `@property` | Randomised property test (default `256` cases + shrinking) |
| `@should_panic` / `@ignore("reason")` | Expected panic check / temporarily pinned test |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Built-in assertions (no `!` suffix) |
| `assert_approx_eq(left, right, eps)` | Positional floating-point tolerance assertion |

## Round-trip property (encode → decode = identity)

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Use this for every serialiser: JSON, BSON, Protobuf, your own binary
formats. The harness will throw negatives, MAX, MIN, and edge cases at
you for free.

## Algebraic laws

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Algebraic identities are the cheapest property tests in the world —
and they catch refactor regressions instantly.

## Reference-model differential

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // stdlib — trusted (sorts in place)
    assert_eq(mine, expected);
}
```

Test your code against a slow-but-obvious reference. Divergence is
the bug; the property covers the entire input space.

## Bounded refinement-driven inputs

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

The generator reads the refinement and stays in `[0, 8192]`; shrinker
respects the bound too. No `gen_len_in_range(...)` helper needed.

## Idempotence

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Anything that should converge to a canonical form: case folding,
URL normalisation, JSON canonicalisation, AST simplification.

## Inverse pairs

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — round-trip via AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Whenever you have `f` and `f_inv`, the property `f_inv(f(x)) == x`
(or `f(f_inv(y)) == y`) is free coverage.

## Async test with timeout

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

The runner handles `async fn` automatically; the `[test].timeout_secs`
manifest setting is the outer guardrail.

## Mocked context (DI)

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

`provide Ctx = value { ... }` blocks scope the mocks; production wiring is
restored on exit. Anything `using [X]` in production becomes injectable in
tests.

## Testing a panic path

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // The other polarity, in the same test: a legal withdrawal must NOT
    // be caught. A one-sided check passes just as well against a
    // `catch_unwind` that always answers `Err`.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` returns `Result<T, PanicInfo>` — never `Result<T, Text>` —
so you can inspect the caught `PanicInfo` and verify both the panicking
and non-panicking paths. For simple `Unit`-returning assertions that only
need to confirm a panic occurred, `core.base.panic.assert_panics(f)`
delegates directly to `catch_unwind(f)` and fails if `f` returns normally.

:::caution{title="Two pitfalls when catching panics"}
**A runtime trap is not a panic.** `catch_unwind(|| { let _ = 10 / 0; })`
does NOT return `Err` — division by zero aborts with
`Division by zero` before any unwind begins. Only an explicit `panic(…)`
(and the assertion helpers built on it, including `assert` and
`unreachable`) is catchable.

**A closure body that ends in a statement.** With generic
`catch_unwind<T, F: fn() -> T>`, a closure whose body ends in a semicolon
(`|| { something_bad(); }`) may fail to infer `T = Unit`. End the block
with an explicit `()`, or write the body as an expression —
`|| something_bad()`.
:::

## Parametrised regression

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // historic Unicode bug
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Add a row whenever a bug surfaces; `[6]` becomes the historic record.

## Snapshot via stdout

Capture rendered output and diff against a golden file checked into
the repo. Useful for any code whose contract is *“produce this exact
text”* — error formatters, codegen, pretty-printers, CLI help screens:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Update the golden when the output is intentionally changed:
`file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Locking down a flake

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* network call */ }
```

```bash
verum test                          # skips it
verum test --include-ignored        # runs it manually
verum test --ignored                # only the flaky/skip pile
```

Don't delete flaky tests — they're the only signal something is
wrong. Mark them, fix them later.

## Bench regression check in CI

```bash
# pre-change: lock in current numbers (writes target/bench/main.json)
verum bench --aot --save-baseline main

# post-change: print side-by-side table with significance check
verum bench --aot --baseline main --noise-threshold 5.0

# machine-readable JSON (verum-bench/v1) for a CI gate against target/bench/main.json
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

Regression = median moved slower by more than the threshold AND the 95 % CIs
do not overlap. Both conditions must hold.

## See also

- **[Guides → Testing best practices](/docs/guides/testing-best-practices)** — design rules and anti-patterns.
- **[Tutorials → Testing walkthrough](/docs/tutorials/testing-walkthrough)** — full developer journey.
- **[Tooling → Property testing](/docs/tooling/property-testing)** — generator and shrinker reference.
- **[Cookbook → Reflection-friendly predicates](/docs/cookbook/logic-functions)** — proofs over invariants vs PBT.
