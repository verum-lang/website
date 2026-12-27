---
sidebar_position: 3
title: From Go
description: For Go developers — mapping idioms to Verum.
---

# Migrating from Go

Go and Verum share a taste for small cores and explicit dependencies.
Verum goes further on the type-system axis (generics are first-class,
sum types are real, errors are values but better).

:::tip{title="First 5 compiler errors Go developers hit"}
1. **String literals vs `&Text` (`E400`):** `"hello"` has type `Text`; pass `&"hello"` when a function expects `&Text`.
2. **No implicit zero values or `nil`:** initialise every record field explicitly, and model absent values with `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Reserved short words (`E071`):** names like `view`, `checked`, `is`, and `match` cannot be used as local variable identifiers.
4. **Explicit error & dependency signatures:** propagate errors with `?` on `Result<T, E>` and declare runtime dependencies via `using [Logger, Database]` rather than hidden globals.
5. **Testing & verification:** put `@test` functions in `tests/*.vr` (`verum test`), and run `verum verify` to prove refinement and contract clauses.
:::

## Quick start {#quick-start}

Run this example to compare Verum's sum types, `Result<T, E>`, and exhaustive `match` against Go's `(T, error)` returns:

```verum
/// Sum types, `Result`, and pattern matching replacing Go's `(T, error)` pairs and sentinel errors.
type ParseErr is Empty | OutOfRange(Int);

fn validate_port(port: Int) -> Result<Int, ParseErr> {
    if port == 0 {
        return Result.Err(ParseErr.Empty);
    }
    if port < 1 || port > 65535 {
        return Result.Err(ParseErr.OutOfRange(port));
    }
    Result.Ok(port)
}

fn main() {
    let ok = validate_port(8080);
    let bad = validate_port(70000);
    assert(bad is Result.Err(ParseErr.OutOfRange(70000)));
    match ok {
        Result.Ok(port) => {
            assert_eq(port, 8080);
            print(f"validated port={port}");
        }
        Result.Err(_) => panic("unexpected error"),
    }
}
```

## Quick reference

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (named type) | `type MyInt is (Int);` (newtype) |
| `[]T`, slice | `List<T>` — dynamic; `&[T]` borrowed slice |
| `[N]T`, array | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (buffered) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (unbuffered) | closest is `bounded<T>(1)` — capacity must be positive |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (keyword expression) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | task cancellation via `nursery` |
| `defer` | `defer` (same); + `errdefer` for error-only cleanup |
| `panic` / `recover` | `panic` / `recover` block inside `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | `?` operator |
| `errors.Is` / `errors.As` | pattern matching on error sum types |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | `f"..."` format literal |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | module path determined by directory structure |
| `unsafe.Pointer` | `&unsafe T` or `*const Byte` |

---

## Structs & interfaces

```go
// Go
type User struct {
    ID    int
    Name  string
    Email string
}

type Stringer interface {
    String() string
}

func (u User) String() string {
    return fmt.Sprintf("User(%d, %s)", u.ID, u.Name)
}
```

```verum
// Verum
type User is { id: Int, name: Text, email: Text };

type Stringer is protocol { fn to_string(&self) -> Text; };

implement Stringer for User {
    fn to_string(&self) -> Text {
        f"User({self.id}, {self.name})"
    }
}
```

**Explicit `implement`** — Verum doesn't auto-satisfy interfaces by
method-set shape. This catches typos, documents intent, and makes
tooling dramatically faster.

---

## Sum types (the thing Go lacks)

In Go, tagged unions are simulated with interfaces or `interface{}`
payloads. In Verum, they're first-class:

```verum
type Shape is
    | Circle { radius: Float }
    | Rectangle { w: Float, h: Float };

fn area(s: Shape) -> Float {
    match s {
        Shape.Circle { radius }     => 3.14 * radius * radius,
        Shape.Rectangle { w, h }    => w * h,
    }
}
```

Match is **exhaustive** — the compiler rejects non-exhaustive `match`.

---

## Goroutines → tasks

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` returns a `JoinHandle<T>` (like a bounded Go channel of 1
value) that you can `.await` — recovering both value and panic info.

### Structured concurrency

This is the biggest upgrade. Go's `go f()` has fire-and-forget
semantics; Verum's `nursery` scopes task lifetimes:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ guaranteed: every spawned task has completed by this point.
}
```

No "context plumbing" — cancellation propagates through the nursery
scope automatically.

---

## Channels

```go
ch := make(chan int, 10)
go func() { ch <- 42 }()
val := <-ch
```

```verum
let (tx, mut rx) = bounded<Int>(10);
spawn { tx.send(42).unwrap(); };
let val = rx.recv().unwrap();
```

Unlike Go, the blocking and the suspending form are DIFFERENT METHODS —
nothing is implicitly async. `send` / `recv` block the thread the way a
Go channel operation blocks a goroutine; `send_async(v).await` and
`recv_fut().await` are the forms that yield to the executor instead:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

The constructors:

- MPSC — `bounded<T>(N)` bounded, `channel<T>()` unbounded. Both hand
  back `(Sender<T>, Receiver<T>)`; `bounded_channel` and
  `unbounded_channel` are aliases.
- Fan-out — `broadcast_channel<T>(N)` gives
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` hands
  out further receivers.
- Single-use — `oneshot<T>()` gives
  `(OneshotSender<T>, OneshotReceiver<T>)`.

### `select`

```go
select {
case v := <-ch1: handle(v)
case v := <-ch2: handle(v)
case <-time.After(5 * time.Second): timeout()
}
```

```verum
select {
    v = rx1.recv_fut().await => handle(v),
    v = rx2.recv_fut().await => handle(v),
    _ = sleep(5.secs()).await => timeout(),
}
```

---

## Errors are values

No `err != nil`. Use `Result<T, E>`:

```go
// Go
file, err := os.Open(path)
if err != nil {
    return err
}
defer file.Close()
```

```verum
// Verum
let file = File.open(path)?;
// file auto-drops (which closes it) at end of scope.
```

The `?` does the work. For resource cleanup that shouldn't fire on
error: `defer`. Error-only cleanup: `errdefer`.

---

## Error types

```go
// Go: string-typed or type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: match on the error sum type
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Generics

Go generics (1.18+) are close to Verum's. Differences:

- Bound syntax: `T Comparable` → `T: Eq + Ord`.
- Negative bounds: `T: Send + !Sync` — no Go equivalent.
- Higher-kinded: `<F<_>: Functor>` — no Go equivalent.
- Associated types: first-class in Verum.

---

## Packages

| Go | Verum |
|---|---|
| `package foo` | Implicit — determined by directory |
| `import "foo/bar"` | `mount foo.bar` |
| `init()` functions | Explicit init function called from `main()` (or lazy `OnceLock<T>`) |
| `go.mod` | `Verum.toml` (also accepts `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / lockfile resolution on `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Cogs (Verum's packages) follow the orphan rule: an implementation
should live in the cog that defines either the protocol or the
implementing type. Use newtype wrappers for cross-cog glue. Overlapping
implementations without `@specialize` are rejected with `error<E405>`
under default `strict` coherence; non-overlapping orphan implementations
currently emit a `[coherence]` warning.

---

## No `nil`

`nil` doesn't exist. Use `Maybe<T>` for optional values:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

No `nil`-pointer dereferences by construction.

---

## Performance

- **CBGR references (< 15 ns design budget, typically low single-digit
  nanoseconds per check)** are roughly the cost of a Go bounds-check —
  far cheaper than a refcount bump. Escape analysis eliminates the
  check entirely for references that can be promoted to `&checked T`.
- **Native binaries via LLVM** with aggressive optimisation — targeting
  native C parity.
- **No GC.** Memory management via RAII + CBGR. No GC pauses.
- **`Mutex<T>` is OS-backed (futex)**: `core.sync.mutex.Mutex<T>` blocks
  the OS thread on contention, with low uncontended overhead and no
  busy-spinning. Avoid holding a `Mutex<T>` guard across `.await`
  points; use async channels (`bounded<T>` / `channel<T>`) for
  non-blocking task coordination.

---

## Tooling

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Static data-race prevention via CBGR, `&mut` exclusivity, and `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (linter suite) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (compiler phase timing and static CBGR cost model) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (built in) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (instruments function counters; file export not yet implemented) |
| `delve` (debugger) | `verum dap` (DAP server) |

---

## Testing

Verum's testing primitives live in attributes, not naming
conventions:

```go
// Go
package mypkg

import "testing"

func TestAddCommutes(t *testing.T) {
    if 1+2 != 2+1 { t.Errorf("not commutative") }
}

func BenchmarkParse(b *testing.B) {
    for i := 0; i < b.N; i++ { Parse("foo") }
}
```

```verum
// Verum
@test
fn add_commutes() {
    assert_eq(1 + 2, 2 + 1);
}

@bench
fn parse_short() {
    let mut n: Int = 0;
    while n < 10_000 {
        let _ = parse(&"foo");
        n = n + 1;
    }
}
```

Property tests are first-class — no `testing/quick` boilerplate, no
`gopter` import:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Notable differences:

- **No `t *testing.T` parameter** — assertions panic, the runner
  catches the panic. The model is libtest-shaped, not `testing.T`-shaped.
- **`@test_case(args…)` instead of table-driven loops** — each row
  becomes its own test entry (`name[0]`, `name[1]`, …) so a failure
  points at the exact case.
- **Tests live under `tests/`**, not next to production code with a
  `_test.go` suffix.
- **CI output**: `verum test --format junit | tap | sarif | json`
  ships built in. No `gotestsum`-style adapter.

The full reference is at **[Tooling → Testing](/docs/tooling/testing)**;
the walkthrough at **[Tutorials → Testing walkthrough](/docs/tutorials/testing-walkthrough)**
mirrors the test-driven loop a Go dev would expect.

---

## Common first pain-points

1. **"Why protocols not duck typing?"** — explicit `implement` blocks
   make intent clear and catch typos.
2. **"Where's `context.Context`?"** — use Verum's context system:
   `using [Logger, Database, Clock]` in the signature, `provide` at
   the caller. No plumbing.
3. **"Where's `error` as the second return value?"** — `Result<T, E>`
   is a single return value; `?` is the error plumbing.
4. **"Why is `Sender<T>` cloneable?"** — Verum channels are MPSC
   (multi-producer, single-consumer); clone the sender, keep the
   receiver. Go's channels are MPMC by default (different tradeoff).

---

## See also

- **[Language tour](/docs/getting-started/tour)**
- **[Refinement types](/docs/language/refinement-types)** — types that
  do domain modelling for you.
- **[Structured concurrency](/docs/language/async-concurrency#nursery-structured-concurrency)**
  — the part Go is adding via experimental proposals; Verum has it now.
