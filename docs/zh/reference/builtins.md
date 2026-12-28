---
sidebar_position: 8
title: 内置函数
description: Verum 编译器提供的内置函数、基础类型与无宏语言构造的权威注册表。
locale: "zh"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/zh/docs/reference/builtins"
---

# 内置函数 {#built-in-functions}

Verum **没有带 `!` 后缀的宏**。诸如 `print`、`assert`、`panic` 和 `join` 等日常操作均使用普通函数调用语法，字符串插值使用 `f"..."` 字面量，模式测试使用 `is` 运算符，编译期元编程则使用 `@` 前缀（`@cfg`、`@const`、`@derive`、`@stringify`、`@concat`）。

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

语法参考（`grammar/verum.ebnf`，§2.20）：

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## I/O {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

格式化 `value` 并将其写入标准输出，随后换行。打印多个值或格式化字段时可使用 `f"..."` 格式化字面量：

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` 是带有编译期 `IO` **计算属性**的编译器内置函数（因此在 `pure fn` 中调用它会在编译期被拒绝）。它**不需要** `using [...]` 运行时上下文字句——用户声明的运行时上下文（`Logger`、`Database`、`Clock` 等）仍须通过 `using [...]` 和 `provide` 显式声明。

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

将 `value` 写入标准错误输出。与 `print` 一样，它带有 `IO` 计算属性，且不需要 `using [...]` 上下文字句。

```verum
eprint(f"Error: could not open {path}");
```

如需更底层的流句柄（`stdout()`、`stderr()`、`stdin()`、`read_line()`），请导入 `core.io.stdio`。

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

使用其 `Debug` 实现格式化 `value`，写入标准错误输出并换行，随后原样返回 `value`，以便直接插入表达式中。由 `core.base.panic` 导出并包含在 `core.prelude` 中。

```verum
let total = dbg(a + b) * 2;
```

---

## 断言 {#assertions}

断言在运行时检查不变量，并在失败时调用 `panic`。在 `@verify(static)` 或 `@verify(formal)` 下，验证器还会对其执行静态检查，从而在编译期捕获可证明的反例。

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

除非 `condition` 为 `true`，否则触发 panic。

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

这两个断言均按顺序对 `left` 与 `right` 各求值一次，并使用与 `left == right` 相同的相等比较。当两者不相等时 `assert_eq` 触发 panic；当两者比较相等时 `assert_ne` 触发 panic。传入第三个 `Text` 参数可覆盖默认的失败消息。

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

在调试构建中与 `assert` 完全相同，而在**发布构建**（`verum build --release`）中**会被完全消除**——当禁用调试断言时，条件本身也不会被求值。适用于热路径中开销较大的不变量检查。

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

`core.base.panic` 模块（在 `core.prelude` 中重新导出）还提供 `debug_assert_eq`、`debug_assert_ne`、`assert_some`、`assert_none`、`assert_ok`、`assert_err`、`assert_approx_eq`、`assert_between`、`assert_is_sorted`、`assert_contains`、`assert_panics`、`catch_unwind`、`catch_unwind_async`、`resume_unwind` 以及 `unsafe fn unreachable_unchecked`。

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

在编译期对 `condition` 求值（折叠字面量、算术运算、比较运算、`offset_of(T, field)` 以及 `T.size`、`T.alignment` 和 `T.stride` 等类型属性）。成功时不生成任何运行时代码；若条件为 `false` 或无法在编译期折叠，则编译失败。

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## 控制流 {#control-flow}

控制流内置函数返回 **never 类型**（`!`）并带有 `Divergent` 计算属性。编译器会将调用之后的任何代码视为不可达。

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

以一条错误消息（必要时通过 `f"..."` 格式化）终止当前任务或进程。在启用栈展开的宿主运行时中，panic 会传播至外层 nursery 或 `catch_unwind` 边界；在裸机配置（`@cfg(runtime = "embedded")` 或 `@cfg(runtime = "no_runtime")`）下，`panic` 会调用嵌入式 panic 处理器或直接中止。

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

标记一个由程序不变量保证绝不会执行的分支；若在运行时到达该分支，则触发 panic。

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

以 `"not implemented"`（或提供的消息）触发 panic。用于有意留空的协议或接口桩。

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

以默认消息 `"not yet implemented"`（或提供的消息）触发 panic。在开发期间用作未完成分支的占位符；`verum lint` 会标记遗留的 `todo()` 调用。

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## 异步原语 {#async-primitives}

异步组合子需要异步执行上下文；请参阅[异步与并发](/zh/docs/language/async-concurrency)。语法直接定义了六个内置异步名称（`join`、`try_join`、`join_all`、`select_any`、`ready`、`pin`），由编译器及 `core.async` / `core.base.memory` 提供支持。

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// 编译器内置实现支持 2 个及以上 future；core.async 还导出了 join3、join4、join_all（join5 位于 core.async.select 中）。
```

`join(...)` 是编译器处理的**可变参数**内置函数：它接受两个或更多个 future，并发轮询它们，并在每个 future 都完成后解析为具有对应元数（arity）的输出结果元组（不同于 `core.async` 重导出的定长元数辅助函数 `join3` 和 `join4`，以及 `core.async.select` 中的 `join5`）。

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

与 `join` 类似，但在遇到第一个 `Result.Err` 时立即短路返回。`core.async.select` 还提供了 `try_join3` 和 `try_join_all`。

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

并发运行一个同构 future 的动态列表，并按输入顺序以 `List<T>` 形式返回其输出。

### `select_any` / `select_all` {#selectany-selectall}

在语法中，`select_any` 保留了动态竞速（dynamic-race）调用名称；在 `core.async` 中，对 future 列表进行动态竞速由 `select_all` 提供（此外还有针对两个 future 的 `select_either` 和 `race`，以及针对异构分支的内置 `select { ... }` 表达式）：

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` 返回 `{ value, index, remaining }`，其中 `remaining` 保存未完成的 future。空列表会产生 `Result.Err(SelectError.EmptyInput)`。

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

将同步值包装为在首次轮询时即刻解析的 `Future<Output = T>`（由 `core.async` 导出）。

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// core.base.memory 中的 prelude 类型：
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

将值固定在稳定地址上，以便安全地轮询自引用 future 和生成器。`Pin<T>` 位于 `core.base.memory`（已包含在 `core.prelude` 中）；使用 `Pin.new(value)` 构造固定值。

---

## 基础类型与 prelude {#primitive-types-and-prelude}

### 语法基础类型 {#grammar-primitive-types}

语法（`grammar/verum.ebnf`）与解析器直接定义了以下内置类型：

| 类型 | 含义 |
|---|---|
| `Int` | 默认 64 位有符号整数（`Int64`）。 |
| `Float` | 默认 64 位 IEEE 754 浮点数（`Float64`）。 |
| `Bool` | 布尔值（`true` / `false`）。 |
| `Char` | Unicode 标量值（`'a'`、`'λ'`）。 |
| `Text` | 拥有所有权的 UTF-8 语义文本类型。 |
| `()` | 单元类型（唯一值 `()`）。 |
| `!` | Never / 底类型（发散表达式；所有类型的子类型）。 |
| `unknown` | 顶类型（所有类型的超类型；需要通过 `is` 或 `match` 进行窄化）。 |
| `Interval` | 带有端点 `i0` 与 `i1` 的立方区间类型。 |
| `Prop` | 证明无关命题的宇宙（`Prop : Type(1)`）。 |

### 定宽数值类型（`core.base.primitives`） {#fixed-width-numeric-types-core-base-primitives}

除 `Int` 与 `Float` 外，`core.base.primitives`（已包含在 `core.prelude` 中）还提供显式位宽的整数与浮点数类型：

- **有符号整数**：`Int8`、`Int16`、`Int32`、`Int64`、`Int128`、`ISize`
- **无符号整数**：`UInt8`（别名为 `Byte`）、`UInt16`、`UInt32`、`UInt64`、`UInt128`、`USize`
- **IEEE 754 浮点数**：`Float32`、`Float64`

### 精选 prelude（`core/mod.vr` 中的 `core.prelude`） {#curated-prelude-core-prelude-in-core-mod-vr}

每个 Verum 模块都会自动导入 `core.prelude`，其中仅包含语言自身依赖的名称：

- **核心载体**：`Maybe<T>`（`Some`、`None`）、`Result<T, E>`（`Ok`、`Err`）、`Ordering`（`Less`、`Equal`、`Greater`）、`Error`
- **语义集合与文本**：`Text`、`List<T>`、`Map<K, V>`、`Set<T>`
- **内存与单元**：`Heap<T>`、`Shared<T>`、`Pin<T>`、`Cell<T>`、`RefCell<T>`、`drop`
- **核心协议与迭代**：`Eq`、`PartialEq`、`Ord`、`PartialOrd`、`Clone`、`Copy`、`Default`、`Debug`、`Display`、`Hash`、`Send`、`Sync`、`Unpin`、`Iterator`、`IntoIterator`、`Range`、`RangeInclusive`、`range`、`range_inclusive`
- **Panic 与断言辅助函数**：`panic`、`abort`、`exit`、`assert`、`assert_eq`、`assert_ne`、`debug_assert`、`debug_assert_eq`、`debug_assert_ne`、`unreachable`、`unimplemented`、`todo`、`dbg`

其余所有功能——文件系统 I/O、同步原语、数学、网络、时间以及标准上下文——均需通过 `mount` 显式导入。

---

## 时间与系统内建函数 {#time-system-intrinsics}

声明于 `core.intrinsics.runtime.time`（并由 `core.intrinsics` 重新导出）。按需显式导入即可：

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

这些函数无需依赖 libc 即可直接降级为操作系统时钟原语：Linux 上为 VDSO `clock_gettime`，macOS 上为 `libSystem` `mach_absolute_time` / `gettimeofday`，Windows 上为 `kernel32` `QueryPerformanceCounter` / `GetSystemTimeAsFileTime`。

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

来自不透明单调递增时钟的纳秒数。仅用于计算经过时间差——不受挂钟时间调整（NTP 跳变、夏令时）影响：

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

自 Unix 纪元（`1970-01-01T00:00:00Z` UTC）以来的纳秒数。用于时间戳和日志记录；切勿用于测量时间间隔，因为挂钟时间可能向后跳变。

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

自 Unix 纪元以来的整秒数。注意事项与 `realtime_nanos` 相同。

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

操作系统报告的逻辑 CPU 数量。适用于确定工作线程池大小。

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

将当前操作系统线程至少阻塞所请求的时长。在 `async` 函数内部，应优先使用 `core.async.timer` 中的可取消定时器（`sleep_ms(...).await` / `sleep(...).await`），以避免阻塞执行器线程。

---

## 格式化字符串（`f"..."`） {#format-strings-f}

Verum 提供一等格式化字面量 `f"..."`（以及原始多行 `f"""..."""`），其中的 `{expr}` 插值会直接进行解析与类型检查。完整的字面量语法请参阅[标签字面量](/zh/docs/language/tagged-literals)。

格式说明符位于 `{...}` 内的冒号之后：

```verum
f"{value:04}"                 // 补零至宽度 4
f"{price:.2}"                 // 保留 2 位小数
f"{p:>10}"                    // 右对齐，宽度 10
f"{msg:^.20}"                 // 居中，截断至 20 个字符
f"{bytes:#x}"                 // 带 0x 前缀的十六进制
f"{value:?}"                  // 调试格式
```

格式说明符微语言：

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## 无宏语言构造 {#macro-less-language-constructs}

其他语言中需要用宏实现的多种构造，在 Verum 中均为原生语法形式或 `@` 前缀编译期函数：

| 需求 | Verum 语法 | 类别 |
|---|---|---|
| 格式化字符串 | `f"x = {x}, y = {y}"` | 格式化字符串字面量 |
| 模式谓词 | `value is Some(x)` | `is` 比较表达式 |
| 异步多路复用 | `select { a = f1.await => ..., b = f2.await => ... }` | `select` 表达式 |
| 结构化并发 | `nursery { spawn task_a(); spawn task_b(); }` | `nursery` 表达式 |
| 数组 / 集合字面量 | `[1, 2, 3]`、`[0; 100]`、`{k: v}`、`Set.from(...)`、`Map.from(...)` | 字面量与构造器 |
| 编译期元函数 | `@const(...)`、`@cfg(...)`、`@stringify(...)`、`@concat(...)`、`@file`、`@line` | `@` 前缀元函数（`verum_ast::meta_fn::REGISTRY`） |
| 编译期布局与身份属性 | `T.size`、`T.alignment`、`T.stride`、`T.bits`、`T.id`、`T.name`、`T.min`、`T.max` | 类型属性 |

表达式位置上的 `@name(...)` 调用会依据 `verum_ast::meta_fn::REGISTRY`（以及开放的 `@builtin_*` 命名空间）进行校验。状态为 `Status::Unimplemented` 的保留反射名称（例如 `@type_name`、`@type_fields`、`@type_of` 与 `@size_of`）会以 `E0442` 拒绝，而不会静默返回 `nil`；请改用类型属性（`T.name`、`T.size`、`T.alignment`、`T.id`）。

---

## 另请参阅 {#see-also}

- **[元函数](/zh/docs/reference/meta-functions)** — `@` 前缀的编译期对应项（`@const`、`@cfg`、`@stringify`、`@concat`、`@file`、`@line`）以及完整的 `meta_fn::REGISTRY` 状态表。
- **[异步与并发](/zh/docs/language/async-concurrency)** — `select`、`nursery`、`spawn` 与 `core.async`。
- **[标签字面量](/zh/docs/language/tagged-literals)** — `f"..."` 以及带标签字面量（`json#"..."`、`sql#"..."`、`rx#"..."`）。
- **[语法 (EBNF)](/zh/docs/reference/grammar-ebnf)** — 完整语法规范。
