---
sidebar_position: 16
title: 错误处理
description: "Verum 文档：错误处理。"
locale: "zh"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/zh/docs/language/error-handling"
---

# 错误处理 {#error-handling}

Verum 提供五层错误处理防线：

1. **通过类型预防** —— 精化类型让整类错误在类型层面上根本无法表达。
2. **静态验证** —— SMT 求解器在运行前证明约束义务。
3. **显式处理** —— `Result<T, E>` 与 `Maybe<T>` 都是普通的值。
4. **容错机制** —— 监督（supervision）、重启与熔断器（circuit breakers）。
5. **Panic 隔离** —— `panic` 作为最后手段，并被限制在隔离范围内。

## `Result<T, E>` {#result}

标准的错误类型：

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### 使用 `?` 传播错误 {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // 若为 Err，则提前返回
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?` 会解包 `Result.Ok` 或 `Maybe.Some`。在同一可调用对象（callable）的 `try` 块之外，失败会从最近的外围函数或闭包提前返回，其返回类型决定了所选用的 `FromResidual` 转换。记录字段、函数参数或带注解的局部变量可以为表达式提供期望类型，但不会改变这一返回边界。

诸如 `F: fn(Int) -> Result<Int, E>` 的回调约束会从所选调用中提供闭包的错误类型 `E`。嵌套闭包通过其自身的返回类型传播 `?`。

具名泛型函数也可以提供恢复操作。给定 `value: Result<T, ParseError>`，向 `value.or_else(recover)` 传入 `recover<X>(ParseError) -> Result<X, FrameError>` 会选中 `X = T` 并产出 `Result<T, FrameError>`。该具名函数的每个类型参数都必须能由调用确定。

当操作数与返回类型使用不同的错误类型时，`Result<_, F>` 会通过满足 `E: From<F>` 约束的 `E.from(error)` 传播为 `Result<_, E>`。将 `Maybe.None` 传播到 `Result` 需要 `E: Default` 并返回 `Result.Err(E.default())`。反之，将 `Result.Err` 传播到 `Maybe` 会返回 `Maybe.None` 并丢弃错误值。当缺失值需要对应特定错误时，请先使用 `ok_or` 或 `ok_or_else`，再使用 `?`。

关于 `Try` 与 `FromResidual` 契约，请参阅[标准库转换表](/zh/docs/stdlib/base#controlflow-and-try)。

### 收集与分区结果 {#collecting-and-partitioning-results}

`collect_results` 按顺序返回成功值，并在遇到第一个错误时立即停止。`partition_results` 会消费全部输入，并在其两个输出列表中各自保留原始顺序。

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

自定义的惰性数据源需要实现 `core.base.iterator.ConsumingIterator`，并将其 `Item` 声明为 `Result<T, E>`。每次调用 `into_next(self) -> Maybe<(Self.Item, Self)>` 都会消费当前游标：有元素时返回 `Maybe.Some((item, next_cursor))`，到达末尾时返回 `Maybe.None`。这使得收集器能够在推进或丢弃剩余游标的同时保留每个元素。返回的引用其所指对象（referent）的生命周期必须长于被消费的游标。可选的 `remaining_lower_bound` 方法提供容量提示，默认返回零。

## `throws` {#throws}

部分函数会声明类型化的错误边界：

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // 可能抛出 ParseError
    resolve(text_addr)?                    // 可能抛出 DnsError
}
```

- `throws(E)` 声明预期可能抛出的错误类型。在 `try/recover` 之外使用 `throw` 且缺失或不兼容 `throws` 声明时，当前会产生一条警告。该注解本身并不保证所有失败都已被处理。
- `throw ErrorValue` 构造并传播错误。
- 多种错误类型写作 `throws(A | B | C)` —— 编译器会自动合成和类型。

## `try` / `recover` / `finally` {#try-recover-finally}

结构化错误处理：

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` —— 可能抛出异常的代码块。
- `recover` —— 针对错误进行模式匹配。
- `finally` —— 总是执行（无论成功、失败还是提前返回）。

闭包风格的写法：

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

每个恢复处理分支都拥有其自身的模式绑定。这些绑定仅在该处理分支的守卫（guard）与分支体中可用，在兄弟分支或 `recover` 之后均不可用。无论外围表达式的类型是推断得出还是显式标注，守卫都必须具有 `Bool` 类型。处理分支可以遮蔽外层绑定，但不会在退出该分支后覆盖外层绑定的值。

当异常离开作用域时，清理逻辑会在外围处理程序收到该异常之前销毁存活的拥有者（owners）。如果同步的 `Drop.drop` 析构器在正常退出作用域期间引发显式 `throw`（无论是标量值还是单次所有权记录，包括 `Heap<T>` 析构与元组兄弟元素析构），抛出的值在源码与线格式 VBC 镜像上都会跨越 `try ... recover` 得以保留，且与 `panic(...)` 产生的运行时 `PanicInfo` 数据包相区分。转移进 `throw` 的命名所有权局部变量以及被 `recover` 捕获的所有权绑定均恰好干净析构一次。如果 `Drop` 方法在先前异常已经展开的过程中再次抛出异常，运行时会在标准错误输出中报告此次级故障、继续清理，并将最初的异常传递给 `recover`。

### 嵌套可调用对象与恢复 {#nested-callables-and-recovery}

在 `try` 块内部，`?` 会将失败路由到当前可调用对象中的恢复处理程序。嵌套函数或闭包拥有各自独立的恢复作用域：在外层 `try` 中声明闭包，并不会让外层的 `recover` 去捕获该闭包自身的 `?`。若没有局部 `try`，返回 `Result` 的闭包会将其错误返回给它的调用方——即使是在外围 `try` 已经执行完毕之后才调用该闭包也是如此。

闭包内部的 `try` 会在局部处理失败；外围可调用对象仍保留其自身针对后续表达式的处理程序。如果调用方在自己的 `try` 内部对闭包返回的 `Result` 使用 `?`，那次独立的传播才会使用调用方的恢复处理程序。

## 用精化类型预防错误 {#preventing-errors-with-refinements}

精化类型让整类错误成为不可达路径：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

这里不需要 `Err(DivByZero)` 分支，因为 `b` 不可能为零——使用可能为零的 `b` 调用 `divide` 属于类型错误。

## 监督 {#supervision}

对于长时间运行的并发系统，`SupervisorHandle`（在 `core.runtime.supervisor` 中实现了 `Supervisor` 协议）会根据 `SupervisionStrategy` 监督并重启失败的子任务：

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise` 接收一个 future 工厂函数（`fn() -> F`），以便监督器在每次重启时构造一个全新的 future，并与配置了 `SupervisorRestartStrategy`（`Permanent`、`Transient` 或 `Temporary`）的 `ChildSpec` 配对。调用 `sup.shutdown().await` 可以干净地停止监督器及其所有受监督的子任务。

监督策略（`SupervisionStrategy`）：
- `OneForOne` —— 仅重启失败的子任务，保持兄弟任务继续运行。
- `OneForAll` —— 重启失败的子任务及其所有兄弟任务。
- `RestForOne` —— 重启失败的子任务及其之后启动的所有子任务。

## 熔断器 {#circuit-breakers}

用于应对不稳定的下游依赖：

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// 熔断器不直接包裹闭包——在调用前先检查是否允许执行。
// 它负责回答当前是否允许调用，并接收调用结果的反馈。
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()` 与上述默认配置等价。连续失败达到 `failure_threshold` 次后熔断器打开；在经过 `reset_timeout_ms` 毫秒前，`is_call_allowed` 返回 `false`，之后允许 `half_open_max_calls` 次探测请求，随后再次闭合。

将决策与结果报告拆分开是刻意的设计：熔断器从不持有 future 的所有权，因此无论是异步调用、阻塞调用还是自行计数的批处理调用，工作方式都完全一致。

## 重试 {#retries}

以可变引用传递策略，并提供一个在每次尝试时创建一个 future 的函数。该 future 返回本次尝试的结果值或错误。

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic` 与 `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- 当 `cond` 为假时，`assert(cond)` 会触发 panic（或在配合 `@cfg(release)` + `@verify(static)` 证明的发布构建中被消除）。
- `panic(msg)` 会展开（unwind）当前任务。在受监督的上下文中，由监督器决定如何响应；在监督器之外，`panic` 会中止进程。

`unreachable()` 和 `todo()` 也是 panic，具有各自约定俗成的语义。

## 不要用 panic 控制流程 {#don-t-use-panic-for-control-flow}

panic 用于表示“这绝不应该发生”；对于“这可能不会成功”的情况，请使用 `Result` / `Maybe`。

## 错误与 `Drop` {#errors-and-drop}

在 API 设计中应将 `Drop.drop` 视为不会失败的清理操作。尽管普通同步析构期间显式抛出的 `throw` 会传播至外围 `recover` 处理程序（而展开过程中的次级析构故障会在保持原始异常为主异常的前提下报告至标准错误输出），但可能正常失败的清理仍应暴露返回 `Result` 的可失败 `close()` 方法，以便调用方显式处理错误。

## 综合示例——组合五个层级 {#worked-example-composing-the-five-layers}

一个面向不稳定远程服务的弹性客户端按正确顺序触及每一层：

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // Retry 是一个接收配置的自由函数，而非 `retry` 对象上的方法：
        // 即 `core.async.spawn_with` 中的 `execute_with_retry_config(f, config)`。
        // 它在达到 `max_retries` 后返回，因此耗尽本身就是 `Err`——
        // 无需询问 `retry.exhausted()` 谓词，重试逻辑在内部完成。
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

逐层解析：

1. **预防** —— `events: NonEmpty<Event>` 在调用边界消除了空批次的边界情况。
2. **验证** —— 重试预算携带在 `RetryConfig` 中，编译器从而知道仅当重试预算耗尽时才会到达该分支。
3. **处理** —— 显式传递 `Result`，不使用可能掩盖熔断器打开信号的 `?` 捷径。
4. **容错** —— `CircuitBreaker` 与 `RetryConfig` 相互组合；位于该函数上层的监督器会在其发生 panic 时重启它。
5. **隔离** —— 任何地方都不使用 `panic`；调用方始终获得强类型的 `Error`。

关于围绕此函数的监督树装配方式，请参阅 **[实践指南 → 弹性设计](/zh/docs/cookbook/resilience)**。

## 延伸阅读 {#see-also}

- **[函数](/zh/docs/language/functions)** —— `throws`、`ensures`、`requires`。
- **[标准库 → base](/zh/docs/stdlib/base)** —— `Result`、`Maybe`、错误类型。
- **[验证 → 契约](/zh/docs/verification/contracts)** —— 契约如何将错误转化为编译期义务。
- **[实践指南 → 弹性设计](/zh/docs/cookbook/resilience)** —— 在完整管线中组合重试、熔断器与监督。
- **[异步与并发](/zh/docs/language/async-concurrency)** —— 结构化并发及取消机制如何与错误流交互。