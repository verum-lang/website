---
sidebar_position: 15
title: 异步与并发
description: "Verum 文档：异步与并发。"
locale: "zh"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/zh/docs/language/async-concurrency"
---

# 异步与并发 {#async-and-concurrency}

Verum 提供了 `async` / `.await` 语法、显式 future、派生任务（spawned task）以及结构化并发。要正确地组合这些机制，必须区分“已经执行完毕的操作”与“仍需要轮询（poll）的值”。

## `async` 函数 {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

调用一个 `async fn` 会立即（eagerly）执行其函数体并返回所声明的结果。这是该语言在解释器与原生降级（native lowering）中的调用模型。`async` 标记不会将结果包装进 future，对直接调用添加 `.await` 也不会推迟已经执行完成的工作。

`async { … }` 代码块遵循相同的立即执行规则：它会立即执行，并具有其函数体结果的类型。它允许在块内使用 `.await`，而无需让外层函数处于异步上下文中。代码块返回的引用保留其常规借用与生命周期限制；`async` 不会延长局部变量的生命周期。当工作必须属于独立任务时，请使用 `spawn { … }`。

显式 future 与派生任务拥有各自独立的完成机制。它们的调度、取消与跨执行层限制将在下文说明；立即调用规则并不意味着这些机制已经完备。

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // 立即调用会直接提供 Int。
    print(takes_int(answer()));
}
```

当把工作传递给超时控制、取消边界或 panic 处理器时，这一点尤为关键：参数会在接收函数运行之前被求值。收到一个已计算好的 `Result` 的包装函数，无法中断或捕获产生该结果的工作。当边界必须包围操作本身时，请使用该 API 的延迟操作形式（闭包或显式 future）。推迟调用仅仅是实现超时的第一步：一个阻塞的闭包仍可能一直占用线程直到返回。操作本身与超时 API 必须支持协作式轮询或其他显式中断机制。

## `.await` {#await}

`.await` 存在三种不同情况：

| 被 await 的表达式 | 驱动完成的机制 |
|---|---|
| 实现 `Future` 的显式值 | 其 `poll` 方法返回 `Poll.Pending` 或 `Poll.Ready(value)`；`.await` 产出所声明的 `Output`。 |
| 由 `spawn` 关键字推断出的句柄 | 派生任务完成，产出其主体结果。 |
| 直接调用 `async fn` | 立即计算得到的结果；调用本身不会创建 future。 |

显式协议声明在 `core.async.future` 中。其 `Output` 是一个关联类型，因此 future 可以产出标量、记录类型或 `Result<T, E>`。`Poll.Ready(Result.Err(error))` 表示该 future 已完成并带有错误；它与 `Poll.Pending` 不同。

来自归档模块且其 `Output` 经由泛型或重命名类型别名展开的所有权型 future（例如产出 `IoResult<Int>` 的 `WriteFuture<TcpStream>`）会在 `.await` 处直接解析其所有权输出布局；而跨挂起或返回边界携带借用引用的 future 会被借用检查（`E312`）拒绝。

**已知限制：** 在已验证的所有权包装器之外，任意嵌套泛型 future 输出和自定义关联类型组合需要在你的应用程序所使用的执行模式下验证。

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` 会产出一个任务句柄。当操作本身必须在子任务内执行时，请使用代码块形式：

```verum
let handle = spawn { fetch(url).await };
```

句柄完成机制与显式 `Future.poll` 机制独立于直接 `async fn` 调用的立即降级之外。

标准库中的 `core.async.task.JoinHandle<T>` 将 `Future.Output` 声明为 `Result<T, JoinError>`。关键字的任务表示与这个库记录类型并不共享同一套受检查的完成路径：由关键字推断得到的句柄可以直接产出 `T`。库类型注解既不保证支持取消，也不会插入 join-error 层。关于其区别——尤其是当 `T` 本身也是 `Result` 时——请参阅[任务结果边界](/zh/docs/cookbook/async-basics#task-results-and-join-errors)。

**已知限制：** 对同一个句柄进行两次 await 目前会被接受。不要依赖检查器来强制执行单消费者句柄纪律。在收集任务结果时，请按值消耗句柄。

### 上下文转发 {#context-forwarding}

默认情况下，派生任务**会继承父任务的上下文栈**——子任务会看到父任务在调用 `spawn` 时所拥有的相同的 `Database`、`Logger`、`Http` 等上下文。

显式转发可以指定哪些上下文跨越边界进入子任务；其余上下文将被丢弃：

```verum
spawn using [Database, Logger] async { ... }
// ─ 子任务仅能看到 Database 与 Logger，看不到 Http / Clock / ...
```

这既是一项安全特性（防止能力跨越任务边界泄漏），也是一项审计工具（每个 `spawn` 都明确列出子任务可以使用的上下文）。

## `select` {#select}

`select` 会轮询显式 `Future` 值或由 `spawn` 关键字生成的句柄。就绪的分支会将其结果提供给分支体。处于 pending 状态的分支不会阻碍其他分支被轮询。

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

此示例输出 `7`：当第二个分支就绪时，第一个分支仍处于 pending 状态。每个操作数都必须使用 `.await`。直接立即执行的 `async fn` 结果不能参与其中，除非其返回值本身实现了 `Future`。

进入 `select` 时，守卫条件会按源码顺序执行一次。守卫为假会阻止构造该分支的 future。若某个已完成的结果不匹配其模式，则会使该分支在本次选择中永久停用，不再被轮询。如果在所有启用分支完成一轮扫描后仍无匹配的就绪结果，则会执行 `else` 分支。若没有 `else` 分支，当所有符合条件的分支都耗尽时会引发错误。

使用 `biased` 时，每轮扫描都会从第一个分支开始。否则，选择会随机挑选一个起始分支并循环访问各分支。随机顺序不提供确定性的公平性或延迟保证。

具名 future 以及通过字段或引用访问的 future 会被借用：`poll` 所做的修改（包括替换接收者）对其所有者依然可见。临时 future 归属于本次 `select`。它们的清理会在所选分支体执行之前运行，而被丢弃的就绪结果会使用其声明的输出类型进行清理。不受支持的所有权元数据会被拒绝；该清理路径不支持递归的拥有型声明图。

**执行限制：** 驱动器在 pending 扫描之间进行协作式让步，不会挂起等待就绪通知。阻塞的 `poll` 方法会阻塞驱动器，而永久处于 pending 状态的 `select` 会持续轮询。对于通用的可扩展异步执行，需要完整的异步状态机降级与 reactor 集成。

## `nursery` —— 结构化并发 {#nursery-structured-concurrency}

`nursery` 为在其主体中派生的任务限定作用域。在解释器中，每次退出都会在释放主体局部变量之前等待所有子任务完成。这包括提前 `return`、循环退出以及异常。子任务内部的普通 `spawn` 也属于该作用域。嵌套的 `nursery` 会追踪各自的子任务，并继承更早的截止时间。

`recover` 参数的类型为 `core.async.nursery.NurseryError`。下例返回 `37`，由子任务提供父任务所检查的消息。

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

### 选项 {#options}

| 选项 | 可接受的源码类型或值 | 解释器行为 |
|---|---|---|
| `timeout` | `Duration` 或整数毫秒 | 整数用于设定以毫秒为单位的单调截止时间。超时会在协作式挂起点中断处于 pending 状态的子任务，并在它们退出后报告 `NurseryError.Timeout`。 |
| `max_tasks` | `Int` | 记录配置的上限。解释器调度器可能会启动更多任务。 |
| `on_error` | `cancel_all`、`wait_all`、`fail_fast` | 记录错误处理策略。在主体结束时，解释器会等待所有子任务，包括某任务失败后剩余的同级任务。默认值为 `cancel_all`。 |

### 完成与恢复 {#completion-and-recovery}

成功完成的 `nursery` 会返回其主体的值。当子任务发生失败时，父任务会收到一个 `NurseryError`。`recover` 块可以返回一个与主体类型相同的替代值。没有 `recover` 块的 `nursery` 会向上传播该失败。从子任务逃逸出的源码 `throw 37` 会呈现为带有消息 `unhandled exception: 37` 的 `NurseryError.Panic`。

超时会记录在调度器观测到过期时有多少直接子任务处于 pending 状态、以及有多少已成功完成。阻塞自身线程或捕获中断的任务可能会延长等待时间。主体原有的异常会在清理后保留。`on_cancel` 语法需要外部调度器的取消支持，而该支持在解释器中不可用。

## 生成器：`fn*` 与 `async fn*` {#generators-fn-and-async-fn}

Verum 将生成器作为一等语言特性，且与异步正交。**同步生成器** `fn*` 产出迭代器；**异步生成器** `async fn*` 产出异步迭代器。

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### 消费方式 {#consumption}

```verum
// 同步生成器 → 普通 for 循环：
for i in range(10) { print(i); }

// 异步生成器 → `for await`：
for await page in fetch_pages(&base) {
    process(&page);
}
```

### 语法 {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` 仅在 `fn*` 或 `async fn*` 函数体内有效。
- 生成器不能使用 `return expr`（仅可使用不带值的 `return` 来停止）。
- 所有 `yield` 表达式必须产出兼容的类型。

### 生成器与 `cofix` 的对比 {#generators-vs-cofix}

生成器是*命令式*（imperative）的生产者形式；`cofix` 是*观测式*（observational）的生产者形式。关于何时选用哪一种，请参阅[余模式（Copatterns）](/zh/docs/language/copatterns)。

## 取消 {#cancellation}

取消是协作式的。任务会被标记为已取消；下一个 `.await`（或取消检查点）会观测到该标志并向上传播。结构化并发契约包含清理逻辑与 `on_cancel` 处理器。原生资源清理存在[Mutex / RwLock](#mutex-rwlock)一节所述的限制；仅靠取消语法本身并不保证守卫（guard）已被释放。

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`、`join3`、`join4`、`join5` 和 `join_all` 等待所有 future 完成；`try_join`、`try_join3` 和 `try_join_all` 会在第一个 `Err` 出现时快速失败。

## 通道 {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

按构造器划分的通道类型：
- `bounded<T>(n)` / `channel<T>()` —— MPSC（多生产者单消费者）：多个生产者，**单个**消费者。返回对为 `(Sender<T>, Receiver<T>)`；`Sender` 可克隆，而 `Receiver` 刻意不可克隆。
- `broadcast_channel<T>(n)` —— 多生产者、多消费者（每个接收者都会收到每条消息）。返回对为 `(BroadcastSender<T>, BroadcastReceiver<T>)`，且 `tx.subscribe()` 可分发出更多接收者。
- `oneshot<T>()` —— 单次发送、单次接收：`(OneshotSender<T>, OneshotReceiver<T>)`。发布、发送端丢弃、接收端轮询与接收端丢弃在单一状态锁下同步，确保发送的值最多被消费一次且不产生虚假 `RecvError`，丢弃任一端点都会立即清理待处理唤醒器与未消费的值，且所有唤醒器回调与析构均在互斥锁守卫之外执行。

`Channel<T>` 本身是底层的普通有界环形缓冲区——当你希望使用单个对象而非发送端/接收端配对时，可用 `Channel.new(capacity)` 构造它。

当 `T: Send` 时，通道是 `Send` 安全的。

## Send / Sync {#send-sync}

- `Send` —— 该类型的值可以跨线程移动。
- `Sync` —— `&T` 可以跨线程共享（等价于 `&T: Send`）。

两者均会自动派生。使用 `!Send` / `!Sync` 可以显式选择退出。

## 原子操作 {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` 暴露了带有显式内存序（`Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst`）的标准原子类型。

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` 是一个**同步、阻塞**操作。它返回 `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`；在调用后面加上 `.await` 并不会使其变成异步操作。在等待竞争锁时，应避免阻塞协作式执行器线程。

守卫通过 `Deref` 提供对其受保护值的访问。访问权限与资源生命周期是两个不同的契约：通过守卫成功读取值，并不说明丢弃（drop）它就一定会解锁互斥锁。

**已知限制：** 两个后端中的守卫生命周期均不完整。解释器可能在守卫仍处于作用域内时就报告互斥锁已解锁；原生代码清理则可能在退出作用域后仍保持锁持有状态。在使用守卫期间以及释放时都请验证所有权状态；通用的原生 RAII 与取消清理并未确立。请参阅[引用与资源生命周期](/zh/docs/language/references#resource-lifetime)。

## 工作窃取执行器 {#work-stealing-executor}

运行时包含一个工作窃取调度器以及平台 I/O 驱动。这些组件不会使立即执行的函数体变成可挂起的。一个操作若要参与协作式轮询，其 API 必须实际返回一个 future，并通过该 future 报告就绪状态。

解释器与原生后端需要针对所选 API 分别验证。请参阅[执行模式](/zh/docs/architecture/runtime-tiers#axis-1-execution-mode)。

## 运行时配置 {#runtime-configurations}

调度器配置使用 `[runtime]` 配置节：

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # 自动确定工作线程数
```

执行模式通过 `[codegen].tier` 或 CLI 标志单独选择。拟定的运行时配置文件（profile）见[运行时配置文件](/zh/docs/architecture/runtime-tiers#axis-3-runtime-profiles)；`[runtime] kind = "full"` 不是受支持的配置选择器。

## 实战模式 {#worked-patterns}

### 带有限并发的扇出 / 扇入 {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

更多内容见 **[实用指南 → nursery](/zh/docs/cookbook/nursery)**。

### 带背压的生产者 / 消费者 {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // 通道满时挂起
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

完整流水线见**[异步流水线教程](/zh/docs/tutorials/async-pipeline)**。

### 带超时的竞速 {#racing-with-timeout}

超时计时应从延迟操作的外围开始。如果 `fetch(url)` 是一个立即执行的 `async fn`，那么将 `fetch(url)` 传给超时辅助函数会在该辅助函数启动前就先对 fetch 求值。仅当该辅助函数的 API 能够接收并驱动它时，传递闭包或显式 future 才有效。仅仅作为回调传入，并不会让一个不让步的阻塞闭包变得可中断。

对于多步骤操作，需要明确截止时间覆盖的是整个操作还是单次尝试。例如，每收到一个字节就重置一次超时，可能会让一个缓慢的对端无限延长总请求时间。

组合词汇表见[实用指南 → 韧性模式](/zh/docs/cookbook/resilience)，使用前请核对每个 API 的求值契约。

## 另请参阅 {#see-also}

- **[标准库 → async](/zh/docs/stdlib/async)** —— future、执行器、定时器。
- **[标准库 → sync](/zh/docs/stdlib/sync)** —— 原子操作、锁、屏障。
- **[上下文系统](/zh/docs/language/context-system)** —— 上下文传播。
- **[运行时层级](/zh/docs/architecture/runtime-tiers)** —— 工作原理。
- **[架构 → 执行环境 (θ+)](/zh/docs/architecture/execution-environment)** —— 每任务上下文结构。
- **[实用指南 → 异步基础](/zh/docs/cookbook/async-basics)**
- **[实用指南 → 通道](/zh/docs/cookbook/channels)**
- **[实用指南 → 生成器](/zh/docs/cookbook/generators)**
- **[实用指南 → nursery](/zh/docs/cookbook/nursery)**
- **[实用指南 → 调度器](/zh/docs/cookbook/scheduler)**
- **[异步流水线教程](/zh/docs/tutorials/async-pipeline)**
