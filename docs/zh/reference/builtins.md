---
sidebar_position: 8
title: 内置函数
description: "编译器提供的函数的完整注册表——`print`、`assert`、`panic`、`join` 等。"
locale: "zh"
canonicalId: "reference/builtins"
canonicalSha256: "847a9c509f72cf90"
slug: "/zh/docs/reference/builtins"
---

# 内置函数 {#built-in-functions}

有一小部分函数**由编译器直接提供**，而非来自标准库。它们在语法上写作普通的函数调用——Verum 没有类似 Rust 的 `!` 后缀宏——但它们的实现是编译器内置硬编码的。

本页是按类别组织的权威注册表。

语法参考：

```ebnf
builtin_call = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io            = 'print' | 'eprint' ;
builtin_assertion     = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow  = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async         = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
```

## I/O {#i-o}

### `print` {#print}

```verum
fn print(args: ...Display);
```

将其参数写入标准输出，参数之间以空格分隔，并在末尾输出换行符。接受任意数量实现了 `Display` 的值。

```verum
print("hello");                     // hello
print("x =", x, "y =", y);          // x = 3 y = 4
print(f"value: {x}");               // value: 3   （格式字符串）
```

`print` 是一个**内置函数**——调用它的函数**不需要** `using [...]` 子句。标准输出属于一小部分内置副作用（`print`、`eprint`、`println`、`assert`、`panic`、`unreachable`、`todo`、`unimplemented`），它们会绕过用户上下文（user-ctx）机制。用户声明的上下文（Logger、Database、Clock 等）仍需要显式的 `using [...]` 声明。

### `eprint` {#eprint}

```verum
fn eprint(args: ...Display);
```

与 `print` 相同，但写入标准错误输出。

```verum
eprint(f"Error: could not open {path}");
```

## 断言 {#assertions}

断言是在失败时调用 `panic` 的运行时检查。在 `@verify(static)` 或 `@verify(formal)` 下，SMT 引擎还会在编译期检查它们——能够构造出反例的失败断言会导致编译错误。

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, message: Text);
```

除非 `condition` 为 `true`，否则触发 panic。

```verum
assert(x > 0);
assert(list.len() > 0, "list must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T);
fn assert_ne<T: Eq + Debug>(left: T, right: T);
```

这两个断言都会按顺序对左操作数和右操作数各求值一次。它们使用与 `left == right` 相同的相等性判断操作。当操作数不相等时，`assert_eq` 失败；当它们比较相等时，`assert_ne` 失败。可以传入一个字符串字面量作为第三个参数，用于标识未满足的预期条件。当仅传入两个参数时，失败消息分别为 `assertion failed: left != right` 或 `assertion failed: left == right`。

```verum
assert_eq(result, expected);
assert_ne(connection_id, 0);
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, message: Text);
```

与 `assert` 相同，但在**发布构建中会被消除**（`verum build --release`）。适用于热路径上代价较高的不变量检查。

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

## 控制流 {#control-flow}

这些函数返回 **never 类型**（`!`）。编译器会将其调用方视为发散（diverging）——作用域内后续代码均不可达。

### `panic` {#panic}

```verum
fn panic(message: Text) -> !;
fn panic(args: ...Display) -> !;
```

附带一条错误消息终止当前任务或进程。在线程中会进行栈展开（如果启用了栈展开）并传播至 nursery；在 `#[no_std]` 环境下则直接中止（abort）。

```verum
panic(f"unexpected state {state}");
panic("not implemented for tagged variant");
```

### `unreachable` {#unreachable}

```verum
fn unreachable() -> !;
fn unreachable(message: Text) -> !;
```

以“unreachable code reached”消息触发 panic。用于那些在输入上已经穷尽、但无法向编译器证明其穷尽性的 match 分支，或用于不变量保证绝不会执行到的位置。

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented() -> !;
fn unimplemented(reason: Text) -> !;
```

以“not yet implemented”触发 panic。语义上等价于 `todo()`；当你计划将函数体留作未实现时（例如需要由用户填充的接口存根），请使用 `unimplemented`。

### `todo` {#todo}

```verum
fn todo() -> !;
fn todo(note: Text) -> !;
```

以“todo”触发 panic。用于在开发过程中留下占位符。`verum lint` 工具会将 `todo()` 调用报告为警告。

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

## 异步原语 {#async-primitives}

所有异步内置函数都需要异步运行时上下文；请参阅 [async-concurrency](/zh/docs/language/async-concurrency)。

### `join` {#join}

```verum
async fn join<A, B>(a: Future<A>, b: Future<B>) -> (A, B);
async fn join<A, B, C>(a: Future<A>, b: Future<B>, c: Future<C>) -> (A, B, C);
// ……最多支持 8 元
```

并发运行所有 future。当全部完成后，以元组形式返回它们的结果。如果其中任意一个 future 触发 panic，其余 future 会被取消，并将该 panic 重新抛出。

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(fetch_header(), fetch_body(), fetch_footer()).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E>(
    a: Future<Result<A, E>>,
    b: Future<Result<B, E>>,
) -> Result<(A, B), E>;
// ……最多支持 8 元
```

与 `join` 类似，但会在遇到第一个 `Err` 时短路返回。所有元组元素必须具有相同的错误类型。

```verum
let (rows, meta) = try_join(db.rows(), db.meta()).await?;
```

### `join_all` {#joinall}

```verum
async fn join_all<T>(futures: List<Future<T>>) -> List<T>;
```

运行可变数量、结果类型相同的 future。以 `List<T>` 形式返回所有结果。任意 panic 都会传播。

### `select_any` {#selectany}

```verum
async fn select_any<T>(futures: List<Future<T>>) -> (T, Int, List<Future<T>>);
```

当**第一个** future 完成时即完成。返回该结果、获胜 future 的索引以及剩余（未轮询完）的 future 列表。

```verum
let (winner, idx, rest) = select_any([fast, medium, slow]).await;
print(f"task {idx} won with {winner}");
// `rest` 仍处于存活状态——可丢弃或继续 await。
```

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> Future<T>;
```

将一个同步值包装为立即就绪的 `Future<T>`。适用于需要 future 的存根（stub）和控制流。

```verum
let fut: Future<Int> = ready(42);
let x = fut.await;      // 42
```

### `pin` {#pin}

```verum
fn pin<T>(value: T) -> Pin<T>;
```

将值固定在其当前内存位置，以便安全地轮询自引用 future。大多数用户仅会通过 `async` 展开间接接触到 `pin`——很少需要手动使用。

## 时间与系统内建原语 {#time-system-intrinsics}

来自 `core.intrinsics.runtime.time`——会在每个 cog 中自动挂载。它们是操作系统时钟的直接封装；开销仅为一次系统调用，或在对应平台上单次调用 `mach_absolute_time` / `QueryPerformanceCounter`。

### `monotonic_nanos` {#monotonicnanos}

```verum
fn monotonic_nanos() -> UInt64
```

自某个不透明且单调递增的参考点（Linux 上为内核启动时间；macOS 上为 `mach_absolute_time`）起经过的纳秒数。返回值不具备 Unix 纪元（Unix-epoch）含义——仅用于计算*时间差*。

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

不受挂钟时间调整（NTP 跳变、夏令时、用户手动修改）的影响。是基准测试、超时和限流的唯一正确选择。

### `realtime_nanos` {#realtimenanos}

```verum
fn realtime_nanos() -> UInt64
```

自 Unix 纪元（1970-01-01T00:00:00Z UTC）起经过的纳秒数。用于时间戳和日志；**切勿**用于测量时间间隔——该时钟可能会倒退。

### `realtime_secs` {#realtimesecs}

```verum
fn realtime_secs() -> Int64
```

自 Unix 纪元起的整秒数。注意事项与 `realtime_nanos` 相同。

### `num_cpus` {#numcpus}

```verum
fn num_cpus() -> Int
```

内核所见的逻辑 CPU 数量。用于确定线程池大小或工作队列扇出规模。与 `async_worker_threads = 0` 时异步调度器自动选择的线程数一致。

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
fn sleep_ms(ms: Int);
fn sleep_ns(ns: Int);
```

阻塞当前线程（或在 `async` fn 中调用时阻塞当前任务）至少指定的时长。精度取决于操作系统——在 Linux 上 `sleep_ns` 解析为 `nanosleep`；在 macOS 上解析为 `mach_wait_until`。

在异步代码中请谨慎使用——优先选择异步运行时暴露的可取消休眠（`time.sleep(...).await`）。

## 格式字符串（`f"..."`） {#format-strings-f}

它不是一个函数，但与 `print` 紧密相关。`f"..."` 是一种字面量，其中的 `{expr}` 插值会经过类型检查。语法请参阅[带标签字面量](/zh/docs/language/tagged-literals)。

格式规范使用冒号分隔符：

```verum
f"{value:04}"                 // 用零填充至宽度 4
f"{price:.2}"                 // 保留 2 位小数
f"{p:>10}"                    // 右对齐，宽度 10
f"{msg:^.20}"                 // 居中，截断至 20
f"{bytes:#x}"                 // 带 0x 前缀的十六进制
f"{value:?}"                  // 调试格式
```

格式规范微语言：

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

## 哪些*不是*内置函数 {#what-is-not-a-built-in}

有几个看起来像内置函数的语法实际上是标准库或语法结构：

- `select { … }`——是一个表达式，而不是函数调用。请参阅 [async-concurrency](/zh/docs/language/async-concurrency)。
- `nursery { … }`——是一个带有选项和处理器（handler）的表达式。
- `format`——没有这个函数；请使用 `f"..."`。
- `matches!`——Verum 使用 `is` 运算符：`value is Some(x)`。
- `vec!` / `list!` / `hashmap!`——请使用字面量语法（`[1, 2]`、`{k: v, ...}`）或构造函数（`Set.from(...)`、`Map.from(...)`）。

## 另请参阅 {#see-also}

- **[元函数](/zh/docs/reference/meta-functions)**——以 `@` 为前缀的编译期对应机制（`@const`、`@cfg`、`@stringify`）。
- **[async-concurrency](/zh/docs/language/async-concurrency)**——`select`、`nursery`、`spawn`。
- **[带标签字面量](/zh/docs/language/tagged-literals)**——`f"..."`。
