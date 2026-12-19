---
title: 使用 nursery 的结构化并发
description: 将子任务分组，在块结束时汇合它们，并恢复带类型的失败。
locale: "zh"
canonicalId: "cookbook/nursery"
canonicalSha256: "147cefc9c448dbda"
slug: "/zh/docs/cookbook/nursery"
---

# 使用 `nursery` 的结构化并发 {#structured-concurrency-with-nursery}

**nursery** 用于将子任务分组。解释器会在代码块的所有退出路径上汇合（join）这些子任务，此时代码块内的局部变量仍然存活。子任务还可以向外部的 `recover` 块报告带有类型的失败。

Verum 的 nursery 语法如下：

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## 恢复子任务失败 {#recover-a-child-failure}

工作任务与调用者共享 `NurseryError` 声明。调用者检查实际消息并返回 `37`。

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

## 调度选项 {#scheduling-options}

整数类型的超时参数以毫秒为单位设置预算。当子任务让出执行权（yield）或等待工作（await）时，解释器会检查单调时钟截止时间。如果时间到期，nursery 会中断待处理的任务并等待它们退出。如果某个子任务自行处理了中断或阻塞了线程，这段等待时间可能会被延长。解释器还会记录 `max_tasks` 和 `on_error`，它们的调度行为在语言参考中有详细说明。[Nursery 选项](/zh/docs/language/async-concurrency#options)

## 有界并行 {#bounded-parallelism}

```verum
async fn process_bounded<T, U>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> Future<Output = Result<U, Error>>,
) -> Result<List<U>, Error>
{
    let sem = Shared.new(Semaphore.new(concurrency));
    let out = Shared.new(Mutex.new(Vec.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.acquire().await;
                let r = f(item).await?;
                out.lock().await.push(r);
                Result.Ok<(), Error>(())
            };
        }
    }

    Result.Ok(out.lock().await.drain().collect())
}

// 用法：
let results = process_bounded(urls, 16, |u| Http.get(u)).await?;
```

信号量负责提供并发数上限。在正常退出时，nursery 会汇合所有子任务。

## 带监督的即发即弃任务 {#fire-and-forget-with-supervision}

对于需要重启语义的长期运行后台任务——请使用 `Supervisor` 而非 `nursery`：

`Supervisor` 是一个在代码树中暂无实现者的**协议**；`SupervisorHandle` 才是具体的实现类型。子任务的启动函数是传给 `supervise` 的参数，而不是其规格中的字段——`ChildSpec` 仅携带策略配置：`name`、`restart`、`shutdown_timeout_ms`、`max_restarts`、`restart_window_secs`、`priority`。

```verum
async fn main() using [Logger] {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || publish_loop(),
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 每 60 秒最多重启 5 次
    ).await?;

    sup.supervise(
        || cache_sweep_loop(),
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

监督器（Supervisor）通过重启策略扩展了 nursery 语义——请参阅
[`stdlib/runtime`](/zh/docs/stdlib/runtime)。

## 处理器 {#handlers}

使用 `recover |error| { ... }` 来处理子任务失败。代码块主体与恢复表达式必须产生相同的类型。抛出的 `NurseryError` 会保留其变体及载荷。如果 nursery 没有恢复处理器，外层函数将收到该失败。

提前返回（early return）会在释放局部变量之前等待子任务完成。通过 `on_cancel` 响应外部取消则需要调度器支持。

## 常见陷阱 {#pitfalls}

### 不要越过 nursery 边界去访问它所管理的资源 {#don-t-reach-outside-the-nursery-for-resources-it-manages}

nursery 可能会在中途取消任务；伸向“外部”可能会泄漏构建到一半的状态：

```verum
// 错误：发生取消时，`result` 可能包含不一致的部分状态
let mut result = Vec.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// （语法上也会被拒绝：`result` 在没有 Mutex 的情况下被可变共享）

// 正确：将结果作用域限制在 nursery 代码块内部
let result = nursery {
    let m = Shared.new(Mutex.new(Vec.new()));
    for x in items {
        let m = m.clone();
        spawn async move { m.lock().await.push(transform(x).await); };
    }
    m
};
```

### 需要重启时请使用 `Supervisor` {#use-a-supervisor-for-restart}

`nursery` 中的任务在失败时不会重启。对于需要“如果工作任务崩溃就启动一个新任务”的长期运行服务，请使用 `Supervisor`。

### 不在 `nursery` 中的 `spawn` 依然合法 {#a-spawn-without-a-nursery-is-still-legal}

没有外层 nursery 包裹的裸 `spawn` 会返回一个 `JoinHandle`，调用者必须手动 await 它。这对于临时的双任务汇合（`let h = spawn work(); ...; h.await;`）是合理的——但这样就无法保证该任务不会比其调用者存活得更久。

### 嵌套 nursery {#nesting-nurseries}

内层 nursery 会汇合它自己的子任务。当某个子任务创建了自己的 nursery 时，外层作用域会将该子任务整体作为单个任务等待其结束。

## 另请参阅 {#see-also}

- **[async → nursery](/zh/docs/stdlib/async)** —— 完整 API。
- **[runtime → supervision](/zh/docs/stdlib/runtime)** —— `Supervisor`。
- **[language/async-concurrency](/zh/docs/language/async-concurrency)** ——
  语法与规范参考。
- **[弹性容错](/zh/docs/cookbook/resilience)** —— 构建在 nursery 之上的重试、熔断器与舱壁模式。
- **[通道](/zh/docs/cookbook/channels)** —— 用于 nursery 内部的任务间通信。
- **[异步流水线教程](/zh/docs/tutorials/async-pipeline)** ——
  贴近生产环境的示例。
