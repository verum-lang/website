---
sidebar_position: 1
title: "async（异步）"
description: Future、任务、通道、流、定时器、nursery、select 与并行辅助函数。
status: partial
status_detail: "一致性覆盖范围因 API 和后端而异。部分异步程序可在原生后端编译和运行，但这并不等同于证明所有执行器、截止时间、取消或清理路径均已实现一致。本页所述的 LocalExecutor 调用序列一旦需要驱动任务就会触发 panic，且 block_on 也会失败；使用 spawn 并等待句柄则可正常工作——参见 LocalExecutor 一节。"
locale: "zh"
canonicalId: "stdlib/async"
canonicalSha256: "46951bc403ce7c5f"
slug: "/zh/docs/stdlib/async"
---

# `core.async` — 异步执行 {#core-async-asynchronous-execution}

**后端检查：**解释器的 HTTP 检查覆盖二进制响应、请求头截止时间、读取前取消，以及针对慢速到达请求头的总截止时间。同一套完整 HTTP 路径尚未在原生后端得到验证。原生检查覆盖及早（eager）处理器成功返回、带类型错误与捕获 panic；它们并不证明通用取消或资源清理的正确性。参见[及早异步求值](/zh/docs/language/async-concurrency#async-functions)与[守卫生命周期](/zh/docs/language/async-concurrency#mutex-rwlock)。

完整的异步工具集：`Future` 协议、执行器、通道、异步流、定时器、结构化并发（`nursery`）、竞速（`select`）、熔断器、重试策略与并行辅助函数。

## 模块状态 {#module-status}

每个 `core.async.*` 模块都带有明确的一致性状态标识，便于您了解当前可依赖的功能与仍在开发中的部分。该状态是由 `core-tests/async/<module>/` 在 `verum test --interp`（Tier 0 VBC（Verum 字节码）解释器）和 `verum test --aot`（Tier 1 LLVM AOT，`--test-threads 1`）下对模块 API 表面进行测试所得的真值表。

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，并达到一致性清单为最高评级设定的覆盖门槛：代数定律由属性测试固定、跨标准库集成已验证，且模块的审计发现已落地或已有处理路径。达到完成状态还需在解释器与原生 AOT 后端均通过端到端检查；仅凭 **stable** 并不意味着这一点。 |
| **stable** | 所覆盖的测试套件已在解释器下通过。原生覆盖率必须单独说明；该状态不代表后端一致。参见[共享状态约定](./status-convention.md#status-keywords)。 |
| **partial** | 仅部分 API 拥有实测覆盖。使用前请查阅特定后端的限制说明；单个测试通过或未标忽略并不构成生产环境安全性保证。 |
| **regression-only** | 模块受限于上游标准库或语言级缺陷。公共 API 测试尚未通过——目前仅有 `@ignore` 回归测试用于锁定缺陷形态。在晋升状态前请勿用于生产环境。 |
| **undocumented** | 本参考文档具有权威性，但该模块尚未接入 `core-tests/` 一致性测试套件。当前页面是基于源码的最佳努力快照，可能与运行时行为存在偏差。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此本行不代表任何实测结果。与 **undocumented** 的区别在于：该模块已接入 `core-tests/`，但自引入要求记录结果的存活性检查以来尚未有结果记录。 |

| 模块 | 状态 | 一致性套件 |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — 42 个单元测试 + 21 个属性测试 + 14 个集成测试 + 7 个护栏回归测试（79 个通过，0 个钉住） |
| `waker.vr` | **partial** | `Waker.will_wake` 比较数据地址和两个唤醒回调。克隆体与其源比较相等。在解释器中，两个独立构造的 `noop_waker()` 值可能比较不等。[Waker 身份测试](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/address_backed_waker.vr) |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — 构造、`SelectResult` 变体以及与 `Maybe` 的互操作。自驱动的 future 可返回自有值或为调用方持有的引用。泛型 `join` 与 `select` 存在额外的所有权限制。 |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — 14 个通过（`BackoffStrategy` 变体 + match 穷尽覆盖）+ 7 个钉住的回归测试（`Backoff.<ctor>` 受限于与 `reservoir` 共享的上游 CSPRNG 内建原语缺失） |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — 任务标识与 join 错误代数已有专项覆盖；完整调度器执行仍受限于运行时集成。 |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — 15 个通过（`TaskLifecycleState` 6 变体生命周期 + 分区 + 终态分类 + `List` 直方图）。纯数据类型模块——无运行时依赖。 |
| `cancellation.vr` | **partial** | 挂起的观察者可以替换其 waker，或在被丢弃时注销。取消操作会唤醒已注册的观察者，并在调用回调前发布取消原因。[取消观察者测试](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/observer_lifecycle.vr) |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — 12 个通过（`TrySendError` + `TryRecvError` 变体代数 + 载荷恢复 + 重试信号分类）。 |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — 18 个通过（`BroadcastRecvError` + `TryRecvResult<T>` 4 变体 + `LagPolicy` 3 变体 + `Maybe` 互操作）。 |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — 12 个通过（`Either<A,B>` + `SelectError` + 竞速结果记账）。 |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — 8 个通过（`NurseryErrorBehavior` 3 策略 + 优先级/严重性排序）。 |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — 21 个通过（`RestartPolicy` + `IsolationLevel` + `Priority` 4 级排序 + `will-restart` 分类）。 |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — 10 个通过（`CircuitState` 3 变体熔断器生命周期 `Closed → Open → HalfOpen → Closed` + `can-attempt` 分类）。 |
| `executor.vr`      | **partial**（配置表面） | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — 整个配置表面已在解释器下经过测试且全部通过：`RuntimeBuilder` 构造及其 setter 与完整构建器链、`AsyncRuntimeConfig` 预设（`default` / `cpu_bound` / `io_bound`）与 setter 表面、批量构建器容器，以及预设所遵循的代数定律。实时的 `block_on(future)` 往返测试尚待提前编译支持。 |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — 单元、属性、集成和回归测试套件在解释器下全部通过。已钉住的行为包括 `empty` / `once` / `repeat` 边界上的 `size_hint` 定律、轮询循环耗尽粘滞性、通过 `stream_from_fn` 驱动的生成器终止、通过手动轮询驱动器排空 `List`，以及泛型元素类型的克隆。链式适配器（彼此叠加的 `map` / `filter` / `take`）的覆盖需等待受约束 `implement` 块的分派支持。 |
| `generator.vr`     | unverified   | — 绑定到运行时；暂缓以等待执行器测试平台 |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — `Sleep`、`SleepUntil` 和 `Delay` 的构造表面、`TimerInterval` 的立即触发与首次滴答分区、防抖（debounce）与节流（throttle）状态机往返、对非单调时间点的拒绝、在代表性间隔下重置再获取，以及 `TimeoutError` 相等性。回归测试覆盖已知限制中描述的 `Duration.from_millis` 错误路由问题。 |
| `parallel.vr` | **partial**（解释器） | 集合辅助函数按顺序处理元素。解释器支持所有权捕获，并拒绝访问器中的可变栈捕获。[集合测试](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial**（解释器） | 使用 `panic_safe(future)` 包装显式 future。未就绪（Pending）的轮询可以重试。就绪的轮询返回 `Result.Ok(value)`，而内部轮询期间发生 panic 则返回包含消息和可选位置的 `Result.Err(info)`。两种结果都会使围栏完成。再次轮询它会触发 panic。围栏会保留其内部 future 直至围栏被丢弃，因此就绪值可以借用它。[Panic 围栏生命周期测试](https://github.com/verum-lang/verum/blob/main/vcs/specs/core/async/panic_fence_lifecycle.vr) |
| `semaphore.vr` | **permit lifecycle**（解释器） | 已针对标准库测试排队获取、取消、许可归还和关闭行为。[信号量生命周期测试](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/semaphore_waiters.rs) |
| `async_iterator.vr`| **complete**（协议表面） | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — 4 个单元测试 + 3 个属性测试 + 2 个集成测试 + 1 个回归测试在解释器下全部通过。已钉住行为：两个协议（`AsyncIterator`、`IntoAsyncIterator`）均可干净挂载而不会触发归档加载 panic；受协议约束的泛型函数可编译（`A: AsyncIterator`、`B: IntoAsyncIterator + Clone`）；`IntoAsyncIterator` 自转换一揽子实现通过 `@inline-identity` 函数体编译；关联类型投影 `B.IntoAsyncIter` 在函数边界处正确解析；`List<A: AsyncIterator>` 往返签名可编译。`Stream→AsyncIterator` 一揽子实现因上游协议解析器的投影归约工作而延后（在解析器就绪前，每个具备 Stream 形态的类型在其所属模块中携带各自的直接 `AsyncIterator` 实现）。 |
| `intrinsics.vr`    | **partial**  | [轮询测试](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics)覆盖就绪载荷、未就绪 future 以及调用方提供的唤醒通知。spawn 与 sleep 操作需要已配置的执行器。 |

### 后端覆盖情况 {#backend-coverage}

基本的及早异步程序可以编译为原生可执行文件：

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` 会生成一个原生二进制文件，其记录输出为 `async=42`。
该对照测试仅验证了基本的及早异步执行，并不代表完整的执行器或资源清理正确性。

获取一个信号量许可会消耗一个槽位。显式释放与作用域退出都会将该槽位归还一次。等待者按队列顺序获取许可。如果已通知的等待者在领取许可前被丢弃，则会唤醒下一个存活的等待者。关闭信号量会以 `SemaphoreError.Closed` 唤醒所有挂起的获取者。

## `Poll<T>` — 二态代数 {#poll-the-two-state-algebra}

> **状态：complete。**
> 在 Tier 0（解释器）和 Tier 2（LLVM AOT，`--test-threads 1`）下均具备完整的公共 API 一致性。包含 42 个单元测试 + 21 个属性测试 + 14 个集成测试 + 7 个护栏回归测试；`Functor` 形态上的每条代数定律（恒等律、复合律、`Pending` 作为吸收元）、`Maybe` 同构往返，以及 `Eq` / `Clone` / `Default` 协议均在代表性 `Int` 载荷域上得到穷尽钉住。一致性套件：[core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll)。

基础的轮询状态代数。标准库中的每个异步表面（`Future.poll`、`Stream.poll_next`、`AsyncIterator.poll_next`、取消检查等）都返回 `Poll<T>` 作为其热路径完成信号。

```verum
public type Poll<T> is
    | Ready(T)      // 计算已完成并产生值
    | Pending;      // 尚未完成 — 调用方必须重新轮询
```

### 谓词 {#predicates}

```verum
p.is_ready() -> Bool         // O(1)，已内联
p.is_pending() -> Bool       // O(1)，已内联；对任意 p 有 is_ready ⊕ is_pending = true
```

### 函子映射 {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` 是吸收元：对任意 `f`，都有 `Pending.map(f) == Pending`；闭包绝不会被调用。`Ready(t).map(f)` 具象化为 `Ready(f(t))`。

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### 值提取 {#extraction}

```verum
p.unwrap(self)            -> T                  // 若为 Pending 则 panic
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` 是通往 `Maybe<T>` 的规范桥梁：`Ready(t) ↔ Some(t)` 且 `Pending ↔ None`。反方向是下方的 `From<Maybe<T>>` 实现；两者共同在可观测表面上构成了 `Poll<T>` 与 `Maybe<T>` 之间的结构同构。

### 类型转换 {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **已移除的一揽子实现。** 早先的 `From<T> for Poll<T>` 一揽子实现已被删除：在任何 `T = Maybe<U>` 的替换下，它会与 `From<Maybe<T>>` 重叠，导致实现一致性选择器静默地将 `Poll.from(non_maybe_value)` 路由到 `Maybe` 分支——无论输入为何，结果都会坍缩为 `Poll.Pending`。请直接编写 `Poll.Ready(value)`；这是显式且无歧义的形式，并生成字节级完全相同的代码。

### `Poll<Result<T, E>>` — 异步结果组合 {#poll-async-result-composition}

`map_ok` / `map_err` 位于 `Poll<Result<T, E>>` 形态上，使 `Output` 为 `Result<T, E>` 的异步函数无需中间解构即可直接组合。

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // Ready(Ok(t)) 的简写
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // Ready(Err(e)) 的简写

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` 在两个分支上仍保持为吸收元：`Pending.map_ok(f) == Pending` 且 `Pending.map_err(f) == Pending`。`Ready(Err(e)).map_ok(f) == Ready(Err(e))`（无重新包装）；`map_err` 同理对称。

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### 协议实现 {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // 按 Ready/Pending 结构比较
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### 代数定律 {#algebraic-laws}

均由 `core-tests/async/poll/property_test.vr` 钉住：

| 定律 | 陈述 |
|---|---|
| **函子恒等律** | `p.map(\|x\| x) == p` |
| **函子复合律** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending 吸收 map** | `Pending.map(f) == Pending` |
| **Maybe 往返律** | `Poll.from(p.ready()) == p` |
| **Result 分支保留** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`；`map_err` 对称 |
| **Eq 自反/对称/传递律** | 二变体载体上的标准相等定律 |
| **Default 不变性** | 对所有载荷类型均有 `Poll.default() = Pending` |

### 模式匹配 {#pattern-matching}

`Poll<T>` 在两个分支上是穷尽的；可与 `Maybe` 或 `Result` 嵌套以实现常见的复合模式：

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## `Future` 协议 {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` 在输入 future 产生 `Ready` 时调用一次回调。例如，假设 `reading` 产生两次 `Pending`，然后产生 `Ready(41)`。如果 `adjust` 为整数加 `32`，则 `reading.map(adjust).await` 返回 `73`。

`FutureExt.block()` 会消耗该 future，并使用空操作（no-op）waker 对其进行轮询。在返回 `Pending` 后，它会让出当前线程并再次轮询。请将其用于能够在连续轮询中推进进度的 future。对于需要 I/O 事件、定时器或通道来唤醒的 future，请使用异步运行时。

future 可以返回由其调用方提供的引用。例如，持有 `source: &Int` 的 future 可以在更新 `Bool` 字段时返回 `Pending`，随后返回 `Poll.Ready(self.source)`。调用方在使用结果期间必须保持原整数存活。指向被消耗 future 自身字段或临时轮询上下文的引用无法逃逸出 `block()`。

当具体 future 返回调用方提供的引用时，`.await` 会在 `Pending` 和 `Ready` 之间保留该引用的生命周期。如果 `poll` 返回 `&self.value`，请将该 future 保存在局部绑定中，并在再次轮询或修改该 future 之前使用该引用。

在解释器中，等待一个临时 future 会在轮询返回 `Ready` 或抛出异常时将其丢弃一次。调用方会收到原始抛出的值。等待一个具名 future 则会使其保持存活，直到其所有者将其丢弃。

等待类型为 `F: Future` 的参数会调用其选定的 `poll` 方法。泛型异步函数可以转发该 future 并返回 `F.Output`。对于借用了调用方值的结果，需将该值保持存活直至结果的最后一次使用。在原生代码中，解引用由 `select` 分支捕获的引用目前可能会返回其地址。

泛型函数可以公开它所等待的 future。例如，`async fn finish<F: Future>(job: F) -> F.Output { job.await }` 可以被导入，并使用返回调用方提供引用的 future 来调用。调用方需要证据证明所选 `poll` 返回的是该引用。指向被消耗 future 或其临时轮询上下文的结果会触发 `E312`。仅返回独立后备值的函数可以在不轮询它的情况下接受同一个 future。

若导入的实现其归档文件仅提供了 `poll` 的声明，那么包括 `Poll.Ready(self.source)` 返回的结果在内，引用结果都可能触发 `E312`。检查器需要该引用的来源信息。

### 工厂函数 {#factories}

```verum
ready(value) -> ReadyFuture<T>             // 立即完成
pending<T>() -> PendingFuture<T>         // 永不完成
lazy(|| compute()) -> Lazy<F, T>           // 延迟求值闭包
```

### 组合子（同样位于 `FutureExt` 上） {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // 用于返回 Result<T, E> 的子任务
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // 遇 Err 快速失败
select(fut1, fut2)             -> Select2                 // 先完成者胜出
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // 胜出者；落败者被取消
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(fut, duration)         -> Result<T, TimeoutError>
```

`core.async.select.select_all` 按输入顺序轮询各 future，直到其中一个就绪。其 `value` 与从零开始的 `index` 标识胜出者。`remaining` 列表按原顺序将其他 future 转移给调用方。空输入返回 `SelectError.EmptyInput`。

`core.async.select.try_first` 按输入顺序依次等待每个 future，直到其中一个成功。它返回该值并释放未轮询的 future。如果所有 future 均失败，则以 `TryFirstError.LastError` 返回最后一个错误。空输入返回 `TryFirstError.EmptyInput`。

`try_join_all(futures).await` 按输入顺序轮询子 future。当某个子 future 返回错误时，该调用立即返回该错误并释放其余子 future。若全部成功，即使后面的子 future 先完成，返回值也按输入顺序排列。空输入成功返回空列表。

`join(left, right).await` 保留两个输入的顺序。如果每个子 future 返回一个由调用方提供的引用，返回的二元组将持有这两个引用。两个引用仍指向原始整数。例如，解引用指向 `41` 和 `32` 的输入结果并求和，会得到 `73`。

未就绪的轮询会保持两个子 future 存活。当两者在下次轮询中均完成时，`join` 返回它们的输出并各自释放一次。对于 `select`，如果左子 future 处于 pending 状态而右子 future 返回 `73`，结果将为 `SelectResult.Right(73)`。此次轮询返回时，两个子 future 均已被释放。

`core.async.future.select(left, right).await` 会先轮询左子 future。如果两者均已就绪，则返回 `SelectResult.Left` 并丢弃右子 future。胜出的子 future 可以返回指向调用方自有值的引用。每个子 future 都必须将指向自身字段和轮询上下文的引用限制在其自身的 `poll` 内部。如果检查器无法确立该生命周期，该调用会收到 `E312`。

---

## 任务 {#tasks}

任务 API 声明在 [`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr) 中。`TaskId` 是不透明类型：可通过 `Task.id()` 或 `JoinHandle.id()` 获取，使用 `PartialEq` / `Eq` 比较标识符，并使用 `as_int()` 读取其数值标识。它的字段与构造函数均为私有。`JoinError` 同样支持 `PartialEq` 和 `Eq`；其变体为 `Cancelled` 和 `Panicked`。

| 操作 | 结果 / 行为 |
| --- | --- |
| `spawn(future)` | 返回对应所提供 future 的 `JoinHandle<F.Output>` |
| `spawn_blocking(f)` | 返回对应返回 `T` 的阻塞函数的 `JoinHandle<T>` |
| `spawn_detached(future)` | 启动一个不带 join 句柄的任务 |
| `yield_now()` | `YieldNow`，一个协作式调度 future |
| `h.cancel()` | 请求取消 `JoinHandle` |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | 通过句柄的 `Future` 实现返回 `Result<T, JoinError>` |

阻塞回调可以将自有值转移给其工作线程。请向 `spawn_blocking` 直接传递具名同步函数或 `move` 闭包。所捕获的值及结果都必须实现 `Send`。例如，如果 `input` 拥有一个 `n` 等于 `74` 的 `Send` 记录，则 `spawn_blocking(move || { input.n + 3 })` 生成的句柄在完成时返回 `Result.Ok(77)`。捕获指向调用方局部变量的引用无法通过转移检查。

其 `Future` 实现会叠加一层 join 结果：对于 `T` 为 `Result<Value, WorkError>` 的任务，其 `Output` 为 `Result<Result<Value, WorkError>, JoinError>`。应用层错误与 join 错误分属不同层级；`Cancelled` 和 `Panicked` 不携带载荷。

**已知限制：**`spawn` 关键字还存在一条编译器任务句柄路径，会直接产生任务体的结果。不应假定每个关键字句柄都具备该库记录的方法与 `Future.Output`，也不应试图通过添加注解来获得它们。在将句柄存入集合或泛型包装器之前，请先参阅[任务完成契约](/zh/docs/cookbook/async-basics#task-results-and-join-errors)。

### `JoinSet<T>` — 动态任务集合 {#joinset-dynamic-task-collection}

```verum
let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` 本身就是 future —— `implement<T> Future for JoinSet<T>`
// 其 `Output = Result<T, JoinError>`。等待它会产出最先完成的任务结果，
// 并将其从集合中移除，因此循环条件就是判空。没有 `join_next`。
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // 无载荷
    }
}
```

---

## 通道 {#channels}

### MPSC（多生产者单消费者）— `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

每个端点都是仿射（affine）的。将发送端移入记录会将其所有权转移给该记录。当需要两个所有者共同发送时，请调用 `tx.clone()`。丢弃一个发送端时，其余发送端仍保持连接。当最后一个发送端被丢弃后，接收端可以排空已入队的消息，随后 `try_recv()` 会报告 `TryRecvError.Disconnected`。丢弃接收端会使 `try_send(value)` 在 `TrySendError.Disconnected(value)` 中退回未发送的值。

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // 无界通道
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)
unbounded_channel<T>()                                  // channel() 的别名
bounded_channel<T>(cap)                                 // bounded() 的别名

// 同步 API
tx.send(value)  -> Result<(), SendError<T>>               // 有界通道满时阻塞（futex）
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // 带截止时间

// 异步 API —— 可等待，支持基于 waker 的背压
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token)                        // Future；令牌触发时返回 Err(Cancelled)
tx.closed() -> ChannelClosed<T>                           // Future<()>；关闭时完成

// 检查方法
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// 接收端
rx.recv() -> Maybe<T>                                     // 同步阻塞
rx.recv_fut() -> RecvFut<T>                               // 显式异步 Future
rx.recv_cancellable(&token)                               // Future；令牌触发时返回 Err(Cancelled)
rx.recv_many(&mut buf, max) -> Int                        // 单锁批量排空
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected

// Receiver 实现了 Stream<Item = T> —— 可用于 `for await msg in rx { ... }`
// 以及所有 StreamExt 组合子（map、filter、take 等）。
```

### 异步背压 {#async-backpressure}

发送端可以克隆。接收端只有一个所有者且可被移动。当有界通道仍有空间时，`send_async(value)` 会立即接收该值。就绪的发送无需克隆其 waker 即可完成。当队列已满时，轮询会注册发送端的 waker。如果在注册期间腾出了空间或接收端关闭，发送端会调度另一次轮询。取出消息会唤醒等待中的发送端进行重试。丢弃处于 pending 状态的发送操作会移除其注册。

每次调用 `rx.recv_fut()` 都会创建一个带有各自唤醒注册的 future。多个接收 future 可以同时等待同一个端点。丢弃其中一个会取消它的等待，而其他读取者仍保持注册。再次轮询一个未就绪的接收操作会替换其 waker。缓冲中的消息仅投递一次；已关闭且排空的通道返回 `Maybe.None`。两条就绪路径都会跳过克隆 waker。

关闭接收端会唤醒处于等待状态的发送操作。下一次轮询会返回 `Result.Err(SendError(value))`，其中包含原始未发送的值。消息中存储的引用会保持其所指对象的生命周期。队列中已有的消息仍可供接收端读取。同步的 `send(value)` 使用操作系统等待字（OS wait word）等待同一容量条件。

### 取消集成 {#cancellation-integration}

两个异步变体均通过 `*_cancellable` 接受一个 `&CancellationToken` 参数——当令牌触发时，future 会立即以 `Err(CancellationError)` 或 `Err(CancellableSendError.Cancelled(..))` 结算，注销其 waker，并交回控制权。常见模式：

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // 通道已关闭
        Err(_)      => return,   // 关闭信号已触发
    },
    _ = idle_timeout.await => return,
}
```

### 一次性通道 — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

每个端点只有一个所有者。如果在发送前丢弃发送端，会唤醒等待中的接收端，使其返回 `Err(RecvError)`。如果接收端已被丢弃，`send(value)` 会在 `Err(value)` 中退回未发送的值。

### 广播通道（MPMC）— `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// 发送端
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // 返回监听者数量
tx.clone() -> BroadcastSender<T>                           // 多生产者
tx.subscribe() -> BroadcastReceiver<T>                     // 从当前位置开始的新接收端
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// 接收端 —— 同时实现 Future 和 Stream
rx.recv() -> BroadcastRecv<T>                              // 可等待的 future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### 滞后策略 — `LagPolicy` {#lag-policies-lagpolicy}

当环形缓冲区覆盖了未读消息后，接收端会在下一次轮询或调用 `try_recv()` 时应用其滞后策略。

| 变体 | 语义 |
|---|---|
| `LagTolerant`（默认） | 返回 `BroadcastRecvError.Lagged(n)`；游标前进至最旧的可用消息。 |
| `DropOldest` | 静默前进；永不返回 `Lagged`。发送端永不阻塞。 |
| `DropSlowReceiver` | 关闭该订阅并将活跃接收端计数减一。后续接收均返回 `Closed`。 |

每个端点都是仿射的。将其赋值给新绑定会转移该句柄。如需第二个生产者请调用 `tx.clone()`，如需拥有独立游标的新接收端请调用 `tx.subscribe()`。新接收端从当前的发布位置开始接收。

每次接收都会获取所发布值的带类型副本。`Text` 读取者拥有其文本的所有权，而 `Shared<T>` 的副本保留相同的底层分配。如需向多方扇出对某个仿射对象的访问，请发布指向它的 `Shared<T>` 句柄。从广播通道读取未包装的仿射值无法通过所有权检查。

`BroadcastReceiver<T>` 同时实现了 `Future<Output = Result<T, BroadcastRecvError>>`（可直接 `.await`）和 `Stream<Item = Result<T, BroadcastRecvError>>`（可用于 `for await` 循环与组合子）。丢弃最后一个发送端会关闭通道并唤醒处于挂起状态的接收端。每个接收端在观测到 `Closed` 之前，均可先排空其剩余的消息。Waker 会在通道释放发布锁与注册锁之后运行。

---

## 流 {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` 为下一个元素创建一个 future。在返回 `Pending` 轮询后，丢弃该 future 会释放它对流的借用。新的 future 可以继续轮询同一个流。

### 工厂函数 {#factories-1}

```verum
iter(iterable) -> Iter<I>                    // 任意 IntoIterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty
repeat(item) -> StreamRepeat<T>              // 无限流（T: Clone）
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn
poll_fn(|cx| ...) -> StreamFromFn
stream_unfold(initial, step) -> StreamUnfold
interval(duration) -> Interval
```

`once_future(fut)` 在收到 `Pending` 后会继续轮询同一个 future。一旦完成，它会产出一个元素。此后的轮询均返回流结束信号。所提供的 future 会一直保持存活，直到该流被丢弃。

`stream_repeat_n(item, n)` 会对前 `n - 1` 个元素调用 `clone()`，并在最后一次轮询时将存储的值移出。非正数计数会产生一个具有精确零大小提示（size hint）的空流。

`stream_unfold(initial, step)` 会以当前状态调用 `step`，并轮询它返回的 future。`Maybe.Some((item, next_state))` 产出该元素并保存下一个状态。每个游标在跨越 `Pending` 时都会保留各自当前的 `step`。丢弃游标也会一并丢弃其未就绪的 `step`。一旦某次 `step` 返回 `Maybe.None`，后续轮询将直接报告流已耗尽，而不会再次调用工厂函数。

### 适配器（返回新流） {#adapters-return-new-streams}

`first.chain(second)` 接受两个元素类型相同的流。当第一个流返回 `Pending` 时，第二个流保持空闲。此时丢弃该适配器会释放两个游标。一旦第一个流报告耗尽，适配器会丢弃它并在同一次调用中轮询第二个流。

可窥视（peekable）流会保留一个已就绪的元素，直到 `poll_next` 将其转移给调用方。重复调用 `peek` 会借用同一个元素。丢弃游标会释放已缓冲的元素。游标还会缓存流结束状态。在返回 `Pending` 后，下一次 `peek` 会再次轮询源流。

`then(make)` 一次只轮询一个映射后的 future。如果该 future 返回 `Pending`，下一次轮询会先恢复它，然后再请求下一个源元素。丢弃适配器会释放其处于未就绪状态的 future。

处于未就绪状态的源流不会改变跳过计数。对于输入 `3`、`5`、`7`、`9`，`skip(2)` 会产出 `7` 和 `9`。如果 `skip_while` 的谓词测试元素是否小于 `6`，它会检查 `3`、`5` 和 `7`，最终产出 `7` 和 `9`，并在三次谓词调用后结束跳过阶段。

`intersperse(separator)` 会在相邻元素之间产出分隔符的一个克隆。对于先产出 `2`、暂停、然后产出 `3` 和 `5` 的源流，以 `0` 作为分隔符会产生 `2, 0, 3, 0, 5`。在产出一个分隔符后，适配器会暂存下一个元素，直到调用方再次轮询或丢弃游标。

`fuse()` 会在首次遇到流结束时丢弃其源流。此后的轮询会立即返回 `Poll.Ready(Maybe.None)`。在源流处于 `Pending` 时丢弃游标也会一并释放源流。

`filter`、`take_while`、`find`、`any` 和 `all` 会通过共享引用将每个可用元素传给谓词。源流处于 `Pending` 时不会触发谓词。对于包含 `41`、`6` 和 `8` 的流，判断偶数的谓词会使 `filter` 按顺序产出 `6` 和 `8`。使用相同输入时，`find` 在检查两个元素后返回 `6`。`take_while` 在 `41` 处停止，随后的轮询不会再调用谓词。

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(rate)           s.debounce(duration)      s.chunks(n)
```

`flatten()` 会为每个外层元素调用一次 `into_stream()`。它在跨越 `Pending` 时保留内层游标，并在推进外层流之前将内层游标轮询至完成。丢弃适配器也会丢弃其活跃的内层游标。`flat_map(f)` 对每个外层元素应用 `f`，将其结果转换为流，并在跨越 `Pending` 时保留该游标。

`inspect` 会观察每个就绪的元素，随后原封不动地将其产出。对于输入 `2`、`3` 和 `5`，以 `10` 为初始值、累加每个元素并返回 `Maybe.Some(total)` 的 `scan` 回调会产出 `12`、`15` 和 `20`。源流处于 `Pending` 时，两个回调均保持空闲。

`buffered(capacity)` 会最多预读 `capacity` 个元素，并按源顺序产出它们。`capacity` 必须为正数。即使源流返回 `Pending`，适配器仍可产出已缓冲的元素。它会在报告流结束前先排空缓冲区。

`StreamExt` 不提供 `buffer_unordered` 或 `timeout_each` 方法。如需按元素设置截止时间，请将每个 future 包装在 `timeout` 中。

### 消费者（终端操作） {#consumers-terminal}

```verum
s.next() -> Poll<Maybe<Item>>
s.try_next() -> Poll<Maybe<Result<T, E>>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> B
s.reduce(|a, b| ...) -> Maybe<Item>
s.collect<C>() -> C
s.find(|x| pred) -> Maybe<Item>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.last() / s.nth(n)
s.position(|x| pred) -> Maybe<Int>
```

`for_each_concurrent(limit, f)` 返回一个 future，它为每个元素调用 `f` 并轮询所产生的 future。每个 future 必须返回 `()`。使用带有正整数 `n` 的 `Maybe.Some(n)` 来限制未完成 future 的数量；`Maybe.None` 则不设上限。

即使当前没有运行中的子 future，只要源流返回 `Pending`，该消费者就会保持未就绪状态。当源流已结束且所有子 future 均已完成时，它才会完成。对于某些回调，编译器可能会以 `E312` 拒绝重复调用 `StreamForEachConcurrent.poll`。相关轮询逻辑位于 `core/async/stream.vr`。

### 示例 {#example}

```verum
async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .throttle_filter(|v| v.delta() > 0.01);

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(&f"reading: {reading}");
    }
}
```

---

## 生成器 {#generators}

`core.async.generator` 中的构造函数按需产出元素。传递给 `Generator.from_fn` 或 `generator_from_fn` 的同步回调会逐个产出 `Maybe.Some(item)`。首次返回 `Maybe.None` 时会释放该回调及其捕获的状态。`AsyncGenerator.from_fn` 接受签名为 `fn(&mut Context) -> Poll<Maybe<T>>` 的轮询回调。每次轮询都会收到调用方的上下文。`Pending` 保持回调存活，`Ready(None)` 结束流。`close()` 会提前释放活跃的回调，之后的轮询均报告流已耗尽。

| 构造函数 | 序列 |
| --- | --- |
| `generator_range(start, end)` | 从 `start` 到不含 `end` 的整数序列。空范围或降序范围不产出任何元素。 |
| `generator_repeat(value)` | 持续产出种子的克隆，直到 `close()` 释放它。 |
| `generator_successors(first, step)` | 先产出种子，随后产出 `step` 的连续结果。元素类型实现 `Copy`，且回调按值接收该元素。 |
| `generator_unfold(initial, step)` | 每次调用获取当前状态的所有权，并返回 `(item, next_state)`。这支持仿射状态。 |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` 返回 `15`。`for` 循环可以驱动携带回调的迭代器遍历多个元素。不过，对同一持有回调的局部变量执行两次独立的 `next()` 表达式，在生命周期检查期间仍可能被拒绝，即使该回调是无捕获的具名函数也是如此。

对于范围生成器，链式调用 `filter` 和 `map` 在方法查找期间可能会失败。在解释器中将 `take` 适配器收集到列表时，在解析 `FromIterator` 阶段也可能会失败。

### 生成器函数语法 {#generator-function-syntax}

使用 `fn*` 声明的生成器函数使用可挂起的语言栈帧。字节码解释器可能会在首次恢复类似 `fn* numbers(seed: Int) -> Int { yield seed; }` 的函数时以 `incompatible owned parameter calling conventions` 报错拒绝。上方的回调构造函数则通过常规的迭代器和流方法运行。[生成器语法与示例](/zh/docs/cookbook/generators)。

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — 同步生成器；返回 `Iterator<Item=T>`。
- `async fn* name(...) -> T` — 异步生成器；返回 `AsyncIterator<Item=T>`（即 `Stream<T>`）。

在生成器内部：

```verum
yield value;                // 产出值
// `return`（不带值）用于结束生成器
```

异步生成器支持 `.await`：

```verum
// `Http.get_streaming` 和 `body.next_chunk()` 并不存在 ——
// `Response` 将响应体保存为 `List<Byte>` 字段，因此当您持有响应时，
// 整个响应体已经接收完毕。生成器中能使用的 `.await` 就是请求本身。
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") using [Http] {
    handle(event);
}
```

---

## Nursery — 结构化并发 {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // 字段名与表面语法匹配
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // 单任务失败
    | Multiple(List<Heap<Error>>)            // WaitAll 收集到的多个失败
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// 构建器
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // new 的别名
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// 作用域化的标准库函数：
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` 会向回调传入一个 `Shared<Nursery>`。调用 `scope.get().try_spawn(future)` 即可向当前活跃的运行时提交子任务。future 及其输出均必须满足 `Send`。调用成功会返回一个 `TaskHandle<T>`，可用于等待结果或通过 `abort()` 请求取消。丢弃该句柄后，nursery 仍会继续对该子任务负责。

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

该句柄的所有副本观测到的准入状态完全一致。作用域正常结束后，`try_spawn` 返回 `NurseryError.Closed`。取消返回 `NurseryError.Cancelled`。达到配置的并发上限则返回 `NurseryError.TaskLimitExceeded { limit, attempted }`。便捷方法 `spawn` 在发生这些失败时会触发 panic。

### 词法 nursery 上的截止时间 {#a-deadline-on-a-lexical-nursery}

在解释器中，此函数返回 `504`。正在休眠的任务会在其下一个挂起点被中断，nursery 会在返回前等待其退出。预算使用整数毫秒。阻塞操作可能会延长等待时间。

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### 保证 {#guarantees}

- 作用域函数会一直等待，直到每个已准入的生产者任务完成、失败或确认取消。丢弃直接持有的 `Nursery` 会为其剩余子任务请求取消。
- `spawned_count()` 统计已准入数量。`pending_count()` 和 `completed_count()` 独立于结果消费情况，反映生产者的退出状态。
- `CancelAll` 在观测到首个失败时请求取消同级任务。`WaitAll` 收集所有失败。`FailFast` 保留首个观测到的失败，随后取消并排空其余子任务后再返回。
- 超时会记录未完成与已完成的数量，并启动取消流程。作用域函数随后等待剩余生产者退出。
- 派生的任务会继承上下文栈。

---

## 取消 {#cancellation}

协作式取消由 `core.async.cancellation` 实现。被取消的任务会继续运行，直到遇到*取消点*（cancel point）——即对可感知取消的 future 执行 `.await`、显式调用 `throw_if_cancelled` 检查，或退出 `CancelScope`。

### 核心类型 {#core-types}

```verum
// 取消标志的源。
CancellationTokenSource.new()
  .token()     -> CancellationToken                  // 观察者句柄（克隆成本低）
  .cancel()                                          // 使用默认的 CancelReason.Cancelled
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .linked_to(&parent)                                 // 子源，从父级传播取消

// 用于观察或取消共享标志的句柄。
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // 同步回调；RAII 自动注销
  .child_source() -> CancellationTokenSource          // 传播树
  .combine(&[t1, t2, ...]) -> CancellationToken       // 任意一个触发即聚合触发（静态函数）
  .with_timeout(Duration) -> CancellationToken        // 自动取消（静态函数）
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // 哨兵；永不触发
```

`CancellationTokenSource.token()` 返回一个自有的观察者句柄。您可以将其与源一并返回，或在源离开作用域后继续保留它。`GracefulShutdown.token()` 返回的令牌同样共享该标志，且不借用控制器。

`CancellationToken` 实现了 `Clone`。原始令牌及其副本共享同一个取消标志，包括将令牌复制存储在 `Maybe<CancellationToken>` 内部的情况。对其中任意句柄调用 `cancel()`，都会使所有共享句柄的 `is_cancelled()` 变为 `true`。独立的 `CancellationToken.new()` 则拥有各自独立的标志。

### 结构化原因 {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

被取消父级的子令牌观测到的是 `ParentCancelled`，而不是父级自身的取消原因。这使得结构化溯源更加明确。

### 可等待集成 {#awaitable-integration}

`token.cancelled()` 返回一个 `CancelledFuture`，并在完成时产生该令牌的 `CancelReason`。可与 `select` 组合使用：

```verum
select {
    r   = work().await           => Ok(r),
    res = token.cancelled().await => Err(res),
}
```

使用等价的 waker 重复执行未就绪轮询只会保留一条注册。当数据地址或唤醒回调发生变化时，下一次轮询会替换之前的 waker。取消令牌会唤醒当前的 waker 一次。丢弃处于未就绪状态的 future 会移除其注册。

### 同步回调桥接 — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... 执行工作 ...
// 丢弃 `reg` 会在取消触发前完成注销。如果取消已经发生，
// 回调会在 `register()` 内部同步执行。
```

### 作用域取消 — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... 执行工作 ...
// 丢弃 `scope` 会取消 `token`（除非调用了 `scope.dismiss()`）。
```

作用域变体：

```verum
CancelScope.new()                              // 丢弃时自动取消
CancelScope.linked_to(&parent_token)           // 子源模式
CancelScope.with_timeout(Duration)             // 自动取消 + 超时
scope.dismiss()                                // 退出丢弃时取消
scope.cancel()                                 // 显式取消
```

### 传播规则（规范性） {#propagation-rules-normative}

1. **父级 → 子级**：`source.cancel()` 会传播到所有通过 `child_source()` / `linked_to()` 链接的令牌。子令牌以 `CancelReason.ParentCancelled` 触发。
2. **组合**：通过 `CancellationToken.combine(&inputs)` 创建的令牌会在任意输入触发时触发。
3. **幂等性**：在取消之后再次调用 `cancel_with()` 属于空操作；首次调用的原因胜出。
4. **已注册的回调与 waker** 会在持锁状态下排空，随后在释放锁后调用（避免重入）。
5. **已丢弃的注册 / future** 会自动注销。

## 异步信号订阅 — `core.signal` {#async-signal-subscription-core-signal}

在 Linux 和 macOS 上，`ctrl_c()`、`terminate()` 和 `hup()` 分别等待 SIGINT、SIGTERM 和 SIGHUP。三者均返回 `Result<(), SignalStreamError>`。需要处理多种关闭信号的服务可以根据返回的信号决定是重载配置还是退出。

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

对于重复通知，`signal_stream(&signals)?` 会创建一个产出 `Result<Signal, SignalStreamError>` 的 `AsyncIterator`。每个订阅者都可以独立观测一次投递，同一信号的多次到达可能会合并。参见[信号订阅参考](./signal.md)。

## 定时器 {#timers}

```verum
sleep(duration) -> Sleep                   // await 以挂起
sleep_ms(ms)                               sleep_secs(secs)
sleep_until(deadline: Instant) -> SleepUntil

delay(future) -> Delay<F>                  // 将 future 延迟指定时长
timeout(future, duration) -> Timeout<F>    // -> Result<T, TimeoutError>
debounce(future) -> Debounce<F>            // 抑制快速连续调用
throttle(future) -> Throttle<F>            // 限流

interval(duration) -> Interval              // 按计划周期触发的流
```

```verum
let mut ticker = Interval.new(500.millis());
loop {
    ticker.tick().await;
    update_ui();
}
```

---

## 运行时与执行器 {#runtime-and-executor}

```verum
type RuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type TimeoutError is ();
type ExecutionEnv is { ... };               // θ+ 上下文

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // 无带截止时间的变体
```

在运行中的 `AsyncRuntime` 内，对 `Future` 执行 `.await` 会为其提供 waker。当该 future 处于挂起状态时，运行时会服务排队中的任务和到期的定时器。任务在派生同级任务后可以立即等待其 `JoinHandle`。在已注册的运行时之外，等待独立的 future 会在协作式让出后继续轮询它。

### 全局辅助函数 {#global-helpers}

```verum
block_on(future) -> Output                 // 使用默认运行时
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

用于 `!Send` future 的单线程执行器：

```verum
let exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` 不接受 future 参数，
// 返回其驱动完成的任务数量。先派生所有任务，再统一驱动。
// 没有 `run_until` 方法。
let completed = exec.run_until_complete();
```

:::warning

**已知限制：**上述调用序列一旦有任务需要驱动就会立即触发 panic：

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

每个调用单独执行时都正常——`new()`、单独一次 `spawn_local`，以及在空执行器上调用 `run_until_complete` 都会正常返回。该 panic 只有在确实有已派生任务被驱动时才会触发，因此若探测未推进到那一步，就会误报该 API 处于健康状态。`block_on` 同样会失败，只是报错不同：`method 'poll' not found on receiver of runtime kind Int`。

**当前实际可驱动 future 的写法**（已实测运行才在此推荐）：

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` 返回一个句柄，等待该句柄即可驱动任务执行完成——在同步的 `fn main` 中也可使用 `.await`。这是随附异步示例所采用的形式，也是在本提示移除之前应当优先使用的写法。

:::

---

## 派生配置 {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` 向当前活跃的运行时提交一个 future，并返回其输出的 `JoinHandle`。future 及其输出都必须实现 `Send`。调度采用活跃运行时的默认策略。通过此函数传入的优先级、隔离级别、恢复策略、重启策略、超时和名称设置当前不会产生调度效果。

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## 重试与熔断器 {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` 调用一个返回 `Result<T, Text>` 的同步操作。每次失败后，它会等待基础延迟乘以已失败次数的时长。它返回第一个成功的结果或最后一个错误。空尝试预算会立即返回错误。

`execute_with_retry_config(f, config)` 应用指数退避。`RetryConfig.new` 接收总尝试次数、初始延迟（毫秒）、最大延迟（毫秒）和整数增长因子。最大延迟适用于包括首次在内的每一次延迟。默认配置允许三次尝试，初始延迟 100 ms，增长因子为 2，上限为 5 s。

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### 熔断器 {#circuit-breaker}

`CircuitBreakerConfig.new` 接收触发熔断的连续失败次数、冷却时间（毫秒）以及恢复期间允许的最大试探调用次数。这三个值都必须为非负数。失败阈值为零会在第一次失败时就打开熔断器。试探上限为零会阻止处于开启状态的熔断器放行任何恢复试探调用。

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

冷却时间过后，每次返回成功的 `is_call_allowed()` 检查都会预留一次试探名额。一旦达到试探上限，后续检查将返回 `false`。一次成功的试探会关闭熔断器；一次失败的试探则会开启新一轮冷却。在熔断器已经打开时报告成功调用，仍会使其保持开启状态。

---

## 并行辅助函数 {#parallel-helpers}

这些辅助函数按输入顺序消费列表。`parallel_map` 为每个输入返回一个值，`parallel_filter_map` 保留每个 `Some` 载荷，而 `parallel_for_each` 对每个元素调用一次访问器。映射器可以返回自有值，也可以返回指向存活足够久的外部参数的引用。解释器支持按值捕获 `Shared<AtomicInt>` 的访问器，但会拒绝修改已捕获栈变量的访问器。

`parallel_reduce` 执行左折叠，对于空列表返回 `Maybe.None`。对于任意工作线程数（包括零），这四个辅助函数均按顺序处理输入。

`parallel_scan_exclusive` 接收一个满足结合律的操作和一个初始值。其第一个输出为初始值，后续每个输出均包含其前面的输入。空列表产生空列表。非空列表的长度必须是二的幂；其他长度会触发 panic。

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## 底层内建原语（`intrinsics.vr`） {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { ... };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>

async_sleep_ms(ms) / async_sleep_ns(ns)
```

`future_poll_sync` 轮询一个 `Future` 一次。完成时返回 `Maybe.Some(output)`，未就绪时返回 `Maybe.None`。future 会接收来自调用方 `Context` 的 waker。对于手动轮询循环，请保持 waker 存活并在每次轮询时据此创建上下文。借用的输出遵循其源对象的生命周期。

---

## `Waker` 与 `Context` {#waker-and-context}

```verum
type Waker is { ... };
type Context<'a> is { waker: &'a Waker };
type RawWaker     is { ... };
type RawWakerVTable is { ... };

noop_waker() -> Waker
Context.from_waker(&waker) -> Context<'a>

waker.wake()         // 消耗自身，将任务入队
waker.wake_by_ref()  // 不消耗自身而将任务入队
waker.clone()
```

克隆体拥有其自身的通知句柄，并且其生命周期可以超过原始 waker 或轮询上下文。实现底层回调的适配器通过 `unsafe { Waker.from_raw(raw) }` 构造 waker。调用方需转移一个存活句柄，并保证每个克隆体均保留有效的数据与回调。`wake_by_ref` 保留该句柄；`wake` 或 `drop` 则会消耗它。

---

## 跨越 `.await` 与 `spawn` 的上下文继承 {#context-inheritance-across-await-and-spawn}

- `.await` 原样保留当前的上下文栈。
- `spawn` 在派生时刻对父任务的上下文栈拍取快照。
- `nursery { spawn ... }` — 任务继承 nursery 的上下文。
- 通道**不会**传播上下文（它们是纯数据管道）。

规则请参阅 **[语言 → 上下文系统](/zh/docs/language/context-system)**。

---

## `semaphore` — 协作式任务限流器 {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

使用 `try_acquire()` 进行非等待式尝试获取。可将许可转移给拥有该槽位的操作，或调用 `permit.release()` 提前归还。`add_permits(n)` 增加可用容量。关闭信号量会拒绝新的获取请求，并唤醒所有处于等待中的任务。

典型部署场景：

  - 有界出站扇出（N 个并发 HTTP 请求）
  - 数据库连接池借出
  - 对异步 CPU 密集型任务限流（N 个并行推理）
  - 无需通道的生产者/消费者背压

## `backoff` — 重试延迟策略 {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Ok(r)    => return r,
        Err(_)   => match bo.next_delay() {
            Some(d) => async_sleep(d).await,
            None    => return Err(MaxAttemptsReached),
        },
    }
}
```

四种业界标准策略：

| 策略 | 公式 | 说明 |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | 确定性 |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | AWS 默认策略 |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | AWS 白皮书；最适合大规模集群 |
| `FibonacciFullJitter` | `base × F(n+1)` 加抖动 | 更平缓的增长曲线 |

基于微秒的防溢出整数算术。一旦 `base × 2^attempt` 将导致 UInt64 溢出，原始值会饱和截断至 `cap_us`——极端的 `max_attempts` 值会停留在配置上限处，而不会发生回绕。

---

## 另请参阅 {#see-also}

- **[sync](/zh/docs/stdlib/sync)** — 异步代码使用的原子类型、互斥锁与条件变量。
- **[runtime](/zh/docs/stdlib/runtime)** — `ExecutionEnv`、监督机制。
- **[time](/zh/docs/stdlib/time)** — `Duration`、`Instant` 与时间内建原语。
- **[语言 → 异步与并发](/zh/docs/language/async-concurrency)** — 表面语法（`async fn`、`.await`、`spawn`、`nursery`、`select`）。
- **[架构 → 运行时层级](/zh/docs/architecture/runtime-tiers)** — 执行器内部实现。
