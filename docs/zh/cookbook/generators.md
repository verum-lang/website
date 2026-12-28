---
title: 生成器（同步与异步）
description: "fn* 与 async fn* — 使用 yield 的惰性序列、组合子、错误传播与背压。"
locale: "zh"
canonicalId: "cookbook/generators"
canonicalSha256: "34add1fc59528001"
slug: "/zh/docs/cookbook/generators"
---

# 生成器 {#generators}

生成器是一种**惰性**生成序列的函数，它在产出各个值之间挂起，而不是预先一次性计算出所有结果。Verum 提供两种形式：

- `fn*` — 同步生成器，生成迭代器（`Iterator<Item = T>`）。
- `async fn*` — 异步生成器，生成异步迭代器（`AsyncIterator<Item = T>`，使用 `for await` 消费）。标准库中更底层的基于轮询的对应接口是 `Stream<Item = T>`（`core.async.stream`），其 `StreamExt` 协议提供了流组合子。

当 `fn*` 生成器带有值参数时，字节码解释器可能会在其首次 `yield` 之前的第一次恢复时拒绝执行。标准库还提供了基于回调的迭代器和流，它们支持让出执行权、报告待处理工作以及在完成时释放自身状态。详见[标准库生成器构造器](/zh/docs/stdlib/async#generators)。

关于余归纳（面向观察）的对偶形式，请参阅 [language/copatterns](/zh/docs/language/copatterns)。生成器是命令式的——你通过 `yield` 驱动它们；`cofix` 函数是观察式的——消费者通过请求 `.head` / `.tail` 来驱动它们。

## 同步生成器 — `fn*` {#sync-generator-fn}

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

`fn* name() -> T` 声明一个生成器。`yield value` 产出下一项并挂起；当下次调用迭代器的 `.next()` 时，执行将从挂起点恢复。

### 带状态的生成器 {#with-state}

```verum
fn* parser_tokens(src: &Text) -> Token {
    let mut i = 0;
    while i < src.len() {
        let tok = lex_one_token(src, &mut i);
        yield tok;
    }
}
```

在内部，编译器会将生成器编译为一个**状态机**——每个 `yield` 都是一个挂起点，生成器的局部变量则会成为状态中的字段。

### 参数化生成器 {#parameterised}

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

生成器可以接收参数，并与其他迭代器协同工作。

## 消费同步生成器 {#consuming-sync-generators}

使用 `for` 驱动生成器，或不断调用 `next()` 拉取值直到耗尽：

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

生成器本身就是迭代器，因此适配器链同样适用——下面是在生成器表达式上通过 `collect` 物化的示例：

```verum
let ten: List<Int> = gen{ x * 2 for x in 0..1_000_000 }
    .take(10)
    .collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

应在源头处限制无界序列——例如在生成器体中使用带退出条件的 `while`，或在 `gen{…}` 中使用有界范围——而不要依赖下游适配器来终止它。

整个 `Iterator` 协议均适用——`.map`、`.filter`、`.flat_map`、`.zip`、`.chain`、`.cycle`、`.step_by` 等。请参阅 [`stdlib/base`](/zh/docs/stdlib/base)。

## 异步生成器 — `async fn*` {#async-generator-async-fn}

适用于涉及挂起（网络、文件、流）的序列：

```verum
async fn* lines_from(path: &Path) -> Result<Text, IoError>
    using [FileSystem]
{
    // `AsyncFile.open` 接受 `&Text` 形式的路径，而非 `&Path`。
    // `BufReader<R: Read>` 通过 `into_inner()` 包装底层的 `File`。
    let file = match AsyncFile.open(&path.to_text()).await {
        Result.Ok(f)  => f,
        Result.Err(e) => {
            yield Result.Err(e);
            return;
        }
    };
    let mut reader = BufReader.new(file.into_inner());

    loop {
        // `next_line_async` 返回 `IoResult<Maybe<Text>>` — 文件末尾（EOF）是
        // `Maybe.None`，而不是零字节计数。不存在 `read_line_async`。
        match reader.next_line_async().await {
            Result.Ok(Maybe.None)       => return,                  // EOF
            Result.Ok(Maybe.Some(line)) => yield Result.Ok(line.trim_end()),
            Result.Err(e)               => yield Result.Err(e),
        }
    }
}
```

### 使用 `for await` 消费 {#consume-with-for-await}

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

`for await` 是 `for` 的异步对应形式。每次迭代都会等待下一项，因此消费者和生产者能够协作交替执行。

### 流对组合子友好 {#streams-are-combinator-friendly}

`core.async.stream.StreamExt` 为 `Stream` 扩展了组合子与终端操作：

| 适配器 | 适配器 | 适配器 |
|---|---|---|
| `.map(\|x\| f(x))` | `.then(\|x\| future)` | `.filter(\|x\| pred(x))` |
| `.filter_map(\|x\| maybe)` | `.take(n)` | `.skip(n)` |
| `.chunks(size)` | `.window(duration)` | `.throttle(count, per)` |
| `.debounce(duration)` | `.sample(interval)` | `.buffered(capacity)` |
| `.flatten()` | `.flat_map(\|x\| stream_expr)` | `.chain(other)` |
| `.merge(other)` | `.zip(other)` | `.scan(init, \|state, x\| update)` |
| `.fold(init, \|acc, x\| next)` | `.for_each_concurrent(limit, \|x\| future)` | `.collect()` |

示例：使用 `Http1Client` 通过 `Stream` 管道获取一组 URL：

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

当你需要在进行中的 Future 之间实现有界并发而非顺序 `.then(...)` 时，请使用 `.for_each_concurrent(Maybe.Some(16), |url| ...)`。

## 关闭生成器 {#closing-a-generator}

语言层生成器（`fn*`）在被丢弃时释放其捕获的资源，不定义 `.close()` 方法。标准库 `core.async.generator` 中的生成器类型（`Generator`、`AsyncGenerator`、`FnGenerator`、`UnfoldGenerator`、`RangeGenerator`、`RepeatGenerator`、`SuccessorGenerator`）提供了显式的 `close()` 与 `has_next()` 方法，用于确定性地提前清理：

```verum
mount core.async.generator.generator_range;

let mut g = generator_range(0, 100);
print(f"{g.next().unwrap()}");         // 0
print(f"{g.next().unwrap()}");         // 1
g.close();                             // 释放状态并标记为已耗尽
assert(!g.has_next());
```

调用 `close()` 之后，后续的 `.next()` 调用都会返回 `Maybe.None`。

## 从生成器传播错误 {#error-propagation-from-generators}

产出 `Result<T, E>` 的 `async fn*` 很常见。来看一个辅助函数：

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

在 `async fn*` 上使用 `throws(E)` 时，生成器直接产出 `T` 值；发生错误时，错误传播会短路终止 `for await` 循环：

```verum
for await line in try_lines(path) {
    process(line);
}
// 如果生成器抛出了错误，`for await` 会返回该错误。
```

这等价于产出 `Result<T, E>` 的生成器，但写法更符合人体工程学。

## 背压 {#backpressure}

异步生成器会在 `.await` 点挂起。拉取较慢的消费者会自动节流产生较快的生产者——**内置背压**，无需额外通道。

```verum
async fn* source() -> Int { loop { yield fetch().await; } }

async fn consumer() {
    for await n in source() {
        slow_process(n).await;                  // 生产者会等待我们处理完成
    }
}
```

## 生成器表达式 — `gen { ... for ... in ... }` {#generator-expression-gen-for-in}

对于一次性使用的惰性序列，可以直接使用生成器表达式形式，无需定义函数：

```verum
let nums = gen{ x * 2 for x in 0..1_000_000 };
let first_ten: List<Int> = nums.take(10).collect();
// [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]
```

请参阅 [language/comprehensions](/zh/docs/language/comprehensions) —— `gen` 是五种推导式形式之一。

## 常见陷阱 {#gotchas}

### 在 `fn*` 函数体外使用 `yield` {#yield-outside-a-fn-body}

```verum
fn main() {
    yield 42;     // 编译错误：yield 仅在 fn* / async fn* 中有效
}
```

### 在生成器中使用 `return value;` {#return-value-in-a-generator}

生成器不能 `return` 一个值——只能使用不带值的裸 `return` 来结束序列。如果需要产出最终值，请先 `yield` 该值，然后再返回。

```verum
fn* until_zero(xs: &List<Int>) -> Int {
    for x in xs.iter() {
        if *x == 0 { yield 0; return; }
        yield *x;
    }
}
```

### 对无限生成器调用 `.collect()` {#infinite-generators-on-a-collect}

`fibonacci().collect<List<Int>>()` 会无限运行。如果你只需要有限前缀，请在 `.collect()` 之前加上 `.take(n)`。

### 仅在 `.await` 点响应取消 {#cancellation-only-at-await-points}

异步生成器仅在 `.await` 之间响应取消。`async fn*` 内部一段冗长的同步代码块会延迟取消。可插入 `yield_now().await` 来增加取消检查点。

## 编译期与运行期 — 生成器基于 VBC {#compile-time-vs-runtime-generators-are-vbc}

生成器会被编译为 VBC（Verum 字节码）中的状态机。生成器捕获的局部变量成为状态字段；`yield` 则变成“返回加恢复”。生成的代码速度很快——其开销与手写的迭代器记录大致相当。

## 延伸阅读 {#see-also}

- **[language/async-concurrency](/zh/docs/language/async-concurrency#generators-fn-and-async-fn)** — 语法规范。
- **[language/comprehensions](/zh/docs/language/comprehensions)** — `gen{ ... }` 表达式。
- **[language/copatterns](/zh/docs/language/copatterns)** — 作为观察式对偶的 `cofix`。
- **[`stdlib/base`](/zh/docs/stdlib/base)** — `Iterator`。
- **[`stdlib/async`](/zh/docs/stdlib/async)** — `Stream`。
