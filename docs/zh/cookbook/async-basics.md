---
title: Async / await 基础
description: 及早求值的 async 调用、显式 Future、派生任务以及正确处理完成状态。
locale: "zh"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/zh/docs/cookbook/async-basics"
---

# Async / await 基础 {#async-await-basics}

当前实现针对 `async fn` 调用、实现了 `Future` 的显式值，以及通过 `spawn` 创建的任务采用了不同的完成路径。将它们组合使用时，必须留意下述限制。有关语法细节，请参阅[异步与并发](/zh/docs/language/async-concurrency)。

## `async fn` {#an-async-fn}

**当前实现限制：** 调用 `async fn` 会立即执行（eagerly）其函数体并直接返回结果。当前的降级（lowering）过程不会创建一个等待 `.await` 才开始执行的挂起态 future。`async` 修饰符允许在函数内部使用 await 挂起点，但不会延迟该调用本身的副作用。

`spawn` 代码块会将操作放入子任务中执行。对关键字返回的任务句柄执行 await 即可获取该任务的结果：

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

预期输出：

```text
before call
double ran
after call
double ran
async-basics: ok
```

第一次调用 `double` 会在打印 `after call` 之前执行；第二次则在派生出的任务块内部执行。对直接的 async 调用使用 `.await` 只是围绕已及早计算好的值设置一个让出点（yield point）；而对 `spawn` 关键字返回的句柄使用 `.await` 则会真正等待子任务完成。请参阅[异步调用语义](/zh/docs/language/async-concurrency#async-functions)以及[关键字 await 处理器](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs)。

## 驱动显式 Future {#driving-an-explicit-future}

显式 future 实现了 `core.async.future.Future`。当工作仍在进行时，其 `poll` 方法返回 `Poll.Pending`；完成时返回 `Poll.Ready(output)`。`.await` 会产出其关联类型 `Output`，而该输出本身也可以是一个 `Result`。

这与将及早求值的 async 调用结果赋值给变量完全不同。添加 `Future` 协议标注并不会推迟及早求值的 `async fn` 调用。

`block_on`（`core.async.executor.block_on`）是用于驱动显式 future 的执行器（executor）API。不要把已经计算完毕的异步结果传给它并指望执行器再去执行早先的副作用。在选择该路径前，请先查阅[执行器限制](/zh/docs/stdlib/async#localexecutor)；`block_on` 与显式执行器 API 尚未具备与上方关键字示例同等的已验证覆盖度。

## 任务结果与 join 错误 {#task-results-and-join-errors}

当前实现暴露了两条不同的完成路径：

| 被 await 的值 | 完成返回值 |
|---|---|
| 从 `spawn` 关键字推断出的句柄 | 在当前关键字路径下为任务体的结果 `T`。若任务体返回 `Result<T, E>`，则收到的就是该结果。 |
| 标准库 `core.async.task.JoinHandle<T>`（通过其声明的 `Future` 实现） | `Result<T, JoinError>`。如果 `T` 本身已经是 `Result<Value, WorkError>`，则完成值会包含两层 `Result`。 |

标准库中的 `core.async.task.spawn(future)` 会将传入的 `Future + Send` 值调度到当前活跃的 `AsyncRuntime`（`current_runtime()`）上，并返回 `JoinHandle<F.Output>`。在没有活跃 `AsyncRuntime` 的情况下调用 `core.async.task.spawn` 会显式触发 panic。相比之下，上方可执行的示例使用的是 `spawn { ... }` 关键字，它运行在编译器的关键字任务路径上并直接产出 `T`。

就标准库 `JoinHandle<T>` 契约而言，`Result.Ok(Result.Ok(value))` 表示应用层成功，`Result.Ok(Result.Err(error))` 表示应用层拒绝/错误，而 `Result.Err(JoinError.Cancelled)` 或 `Result.Err(JoinError.Panicked)` 则表示 join 失败。`JoinError` 的这两个变体均不携带负载。其取消方法为 `cancel()`。

**已知限制：** 关键字任务表示与标准库中的 `JoinHandle<T>` 记录类型并不能互换。显式类型标注、记录字段以及导入的泛型包装类型可能会选择不同的类型检查或 await 路径。请勿向关键字任务添加标准库句柄标注以试图获取取消能力或额外的错误层。特别需要指出的是，不能仅仅因为标准库声明了 `JoinError` 变体，就认为关键字任务的失败一定会以 `JoinError` 的形式返回。这一差异可在[检查器 await 规则](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs)、[await 降级实现](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)以及[标准库任务实现](https://github.com/verum-lang/verum/blob/main/core/async/task.vr)中看到。

关键字句柄可以收集到推断类型的列表中，例如使用 `let mut pending = List.new()` 初始化的列表。请保留推断出的句柄类型，不要将该集合标注为毫不相干的标准库记录类型。

收集任务结果时，每个句柄应仅消费一次。如果操作要求在提交数据前必须等待所有子任务结束，请在 join 其余子任务的同时保留出现的错误，随后再决定是否提交。在遇到第一个应用层错误时立即返回，并不能保证兄弟任务已经结束。仅覆盖成功路径的示例无法验证 panic 或取消清理逻辑；请务必在目标部署的执行模式下验证这些路径。

## 超时与取消 {#timeouts-and-cancellation}

函数参数会在函数接收之前完成求值。将及早求值的 async 调用直接传给 `timeout`、`join` 或其他 future 组合子，并不会使该调用变为惰性求值。当边界必须包裹整个操作时，请使用显式 future 或 API 文档中说明的延迟操作形式。即便是延迟执行的阻塞调用，也同样需要中断机制或协作式轮询，超时才能真正中止其工作。

`.await` 并非通用的取消检查点。取消行为与清理保证取决于具体的操作、执行器以及后端。请将阻塞操作移出临界区，并避免在等待无关 I/O 时持续持有锁。请参阅[取消 API](/zh/docs/stdlib/async#cancellation)和[守卫生命周期限制](/zh/docs/language/async-concurrency#mutex-rwlock)。

## 丢弃结果 {#discarded-results}

丢弃及早求值的 async 调用结果，仍然会执行其函数体。丢弃显式 future 不会驱动其 `poll` 实现，而丢弃任务句柄也无法保证其子任务已经完成。请妥善处理应用结果，并持续保留相关的 future 或任务句柄，直到满足操作的完成条件为止。

## 另见 {#see-also}

- [异步与并发](/zh/docs/language/async-concurrency) — 语法与执行边界。
- [`core.async`](/zh/docs/stdlib/async) — API 签名与后端限制。
- [Nursery](/zh/docs/cookbook/nursery) — 任务作用域。
- [通道](/zh/docs/cookbook/channels) — 任务间通信。
- [生成器](/zh/docs/cookbook/generators) — `fn*` 与 `async fn*`。
