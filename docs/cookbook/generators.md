---
title: Generators (sync and async)
description: 'fn* and async fn* — lazy sequences with yield, combinators, error propagation, backpressure.'
---

# Generators

A generator is a function that produces a sequence **lazily**,
suspending between values instead of computing them all up front.
Verum has two flavours:

- `fn*` — sync generator, produces an iterator (`Iterator<Item = T>`).
- `async fn*` — async generator, produces an async iterator (`AsyncIterator<Item = T>`, consume with `for await`). The lower-level poll-based counterpart in the standard library is `Stream<Item = T>` (`core.async.stream`), whose `StreamExt` protocol supplies stream combinators.

The bytecode interpreter can reject a `fn*` generator's first resume when it
has a value parameter, before its first `yield`. The standard library also
provides callback-based iterators and streams that can yield, report pending
work, and release their state at completion. [Standard-library generator
constructors](/docs/stdlib/async#generators).

For the coinductive (observation-oriented) counterpart, see
[language/copatterns](/docs/language/copatterns). Generators are
imperative — you drive them with `yield`; `cofix` functions are
observational — consumers drive them by asking for `.head` / `.tail`.

## Sync generator — `fn*`

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        let next = a + b;
        a = b;
        b = next;
    }
}

for n in fibonacci().take(10) {
    print(f"{n} ");
}
// 0 1 1 2 3 5 8 13 21 34
```

`fn* name() -> T` declares a generator. `yield value` produces the
next item and suspends; execution resumes on the next call to the
iterator's `.next()`.

### With state

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

Internally, the compiler compiles the generator to a **state
machine** — each `yield` is a suspension point. The generator's
local variables become fields of the state.

### Parameterised

```verum
fn* take_from<I: Iterator<Item = Int>>(n: Int, iter: I) -> Int {
    let mut i = 0;
    for x in iter {
        if i >= n { return; }
        yield x;
        i += 1;
    }
}
```

Generators can take arguments and interact with other iterators.

## Consuming sync generators

Drive one with `for`, or pull values with `next()` until it is spent:

```verum
fn* three() -> Int { yield 1; yield 2; yield 3; }

for n in three() {
    print(f"{n} ");            // 1 2 3
}

let mut g = three();
while let Maybe.Some(n) = g.next() {
    print(f"{n} ");            // 1 2 3
}
```

Generators are iterators, so the adapter chain applies as well —
here on a generator expression, materialised with `collect`:

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

Bound an unbounded sequence at the source — a `while` with an exit
condition in the generator body, or a bounded range in a `gen{…}` —
rather than relying on a downstream adapter to stop it.

The entire `Iterator` protocol applies — `.map`, `.filter`,
`.flat_map`, `.zip`, `.chain`, `.cycle`, `.step_by`, …. See
[`stdlib/base`](/docs/stdlib/base).

## Async generator — `async fn*`

For sequences involving suspension (network, files, streams):

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` takes the path as `&Text`, not `&Path`.
    // `BufReader<R: Read>` wraps the underlying `File` via `into_inner()`.
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` answers `IoResult<Maybe<Text>>` — EOF is
        // `Maybe.None`, not a zero byte count. There is no
        // `read_line_async`.
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### Consume with `for await`

```verum
async fn print_file(path: &Path) using [FileSystem] {
    for await result in lines_from(path) {
        match result {
            Result.Ok(line) => print(line),
            Result.Err(e)   => { eprint(&f"{e:?}"); break; }
        }
    }
}
```

`for await` is the async analogue of `for`. Each iteration awaits
the next item, so the consumer and producer take turns cooperatively.

### Streams are combinator-friendly

`core.async.stream.StreamExt` extends `Stream` with combinators and sinks:

| adapter | adapter | adapter |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

Example: fetching a list of URLs through a `Stream` pipeline with `Http1Client`:

```verum
mount core.async.stream.{iter, StreamExt};
mount core.net.http1_client.Http1Client;

async fn fetch_all(client: &Http1Client, urls: List<Text>) -> List<List<Byte>> {
    iter(urls.into_iter())
        .then(|url| client.get(url))
        .filter_map(|res| res.ok())
        .map(|resp| resp.into_body())
        .collect<List<List<Byte>>>()
        .await
}
```

Use `.for_each_concurrent(Maybe.Some(16), |url| ...)` when you need bounded
parallelism across in-flight futures instead of sequential `.then(...)`.

## Closing a generator

Language generators (`fn*`) release captured resources when dropped and do not
define a `.close()` method. Standard-library generator types in
`core.async.generator` (`Generator`, `AsyncGenerator`, `FnGenerator`,
`UnfoldGenerator`, `RangeGenerator`, `RepeatGenerator`, `SuccessorGenerator`)
provide explicit `close()` and `has_next()` methods for deterministic early
cleanup:

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // release state and mark exhausted
assert(!g.has_next());
```

After `close()`, subsequent calls to `.next()` return `Maybe.None`.

## Error propagation from generators

An `async fn*` that yields `Result<T, E>` is common. A helper:

```verum
async fn* try_lines(path: &Path) throws(IoError) -> Text
    using [FileSystem]
{
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());
    loop {
        match reader.next_line_async().await? {
            Maybe.None       => return,                 // EOF
            Maybe.Some(line) => yield line.trim_end(),
        }
    }
}
```

With `throws(E)` on an `async fn*`, the generator yields `T` values;
on error, propagation short-circuits the `for await` loop:

```verum
for await line in try_lines(path) {
    process(line);
}
// If the generator threw, the `for await` returns the error.
```

Equivalent to a generator that yields `Result<T, E>`, but more
ergonomic.

## Backpressure

Async generators suspend on `.await` points. A consumer that pulls
slowly throttles a producer that produces fast — **built-in
backpressure**. No channel needed.

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // source waits for us
    }
}
```

## Generator expression — `gen { ... for ... in ... }`

For one-shot lazy sequences, use the generator expression form —
no need to define a function:

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

See [language/comprehensions](/docs/language/comprehensions) — `gen`
is one of five comprehension forms.

## Gotchas

### `yield` outside a `fn*` body

```verum
fn main() {
    yield 42;     // COMPILE ERROR: yield only valid in fn* / async fn*
}
```

### `return value;` in a generator

Generators cannot `return` a value — only a bare `return` to end the
sequence. If you need a final value, yield it and then return.

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### Infinite generators on a `.collect()`

`fibonacci().collect<List<Int>>()` runs forever. Add a `.take(n)`
before `.collect()` if you want a finite prefix.

### Cancellation only at `.await` points

Async generators honour cancellation only between `.await`s. A long
synchronous block inside an `async fn*` delays cancellation.
Insert `yield_now().await` to add cancellation checkpoints.

## Compile-time vs runtime — generators are VBC

Generators compile to a state machine in VBC. The generator's
captured locals become fields; `yield` becomes a return-plus-resume.
The resulting code is fast — the overhead is roughly the same as a
hand-written iterator record.

## See also

- **[language/async-concurrency](/docs/language/async-concurrency#generators-fn-and-async-fn)** —
  the grammar.
- **[language/comprehensions](/docs/language/comprehensions)** —
  `gen{ ... }` expressions.
- **[language/copatterns](/docs/language/copatterns)** — `cofix` as
  the observational dual.
- **[`stdlib/base`](/docs/stdlib/base)** — `Iterator`.
- **[`stdlib/async`](/docs/stdlib/async)** — `Stream`.
