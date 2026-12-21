---
sidebar_position: 1
title: "async（异步）"
description: "Future、任务、通道、流、定时器、nursery、select 与并行辅助函数。"
status: partial
status_detail: "一致性覆盖范围因 API 和后端而异。部分异步程序可以原生编译并运行，但这并不代表对每个执行器、截止时间、取消或清理路径都已实现等价支持。本页给出的 LocalExecutor 调用序列一旦有任务需要驱动就会发生 panic，block_on 也会失败；通过 spawn 并 await 其句柄可以正常工作——参见 LocalExecutor 一节。"
locale: "zh"
canonicalId: "stdlib/async"
canonicalSha256: "f9cb314fd35ca4bc"
slug: "/zh/docs/stdlib/async"
---

# `core.async` — 异步执行 {#core-async-asynchronous-execution}

**后端检查：** 解释器的 HTTP 检查覆盖了二进制响应、响应头截止时间、读取前取消以及针对缓慢到达响应头的总体截止时间。同一套完整的 HTTP 路径缺乏原生 AOT 验证。原生后端检查覆盖了及早（eager）处理器成功执行、类型化错误与被捕获的 panic；它们并不代表通用取消或资源清理的正确性。参见[及早异步求值](/zh/docs/language/async-concurrency#async-functions)与[守卫生命周期](/zh/docs/language/async-concurrency#mutex-rwlock)。

完整的异步工具集：`Future` 协议、执行器、通道、异步流、定时器、结构化并发（`nursery`）、竞速（`select`）、熔断器、重试策略以及并行辅助函数。

## 模块状态 {#module-status}

每个 `core.async.*` 模块都带有明确的一致性状态，用于说明各 API 表面的实测覆盖范围和后端支持范围。该状态是对模块 API 接口在 `core-tests/async/<module>/` 下通过 `verum test --interp`（Tier 0 VBC（Verum 字节码）解释器）和 `verum test --aot`（Tier 1 LLVM AOT，`--test-threads 1`）执行结果的真值表。

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，并达到一致性清单为其最高等级设定的覆盖标准：代数定律由属性测试固定、跨标准库集成已验证，且该模块的审计发现已落地或已归档追踪。达到 complete 还要求在解释器与原生 AOT 后端均完成端到端检查；仅凭 **stable** 并不意味着这一点。 |
| **stable** | 所覆盖的测试套件在解释器下通过。原生覆盖情况必须单独说明；此状态不代表后端等价性。参见[共享状态约定](./status-convention.md#status-keywords)。 |
| **partial** | 仅部分 API 拥有实测覆盖。使用前请查阅特定后端的限制说明；单个测试通过或未被忽略本身并不构成生产环境安全性保证。 |
| **regression-only** | 模块受限于上游标准库或语言级缺陷。公共 API 测试未通过；仅存在标记为 `@ignore` 的回归测试用于固定已知故障形态。请勿用于生产环境。 |
| **undocumented** | 本参考手册中的文档具有权威性，但该模块未接入 `core-tests/` 一致性测试套件；运行时细节请查阅源码声明。 |
| **unverified** | 一致性测试套件未针对该模块运行，因此本行中的任何内容均不构成实测结果。与 **undocumented** 不同：该模块已经接入 `core-tests/`，但一致性清单中无记录结果。 |

| 模块 | 状态 | 一致性套件 |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — 单元测试、属性测试、集成测试与作为护栏的回归测试覆盖了二态代数。 |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` 比较数据地址和两个唤醒回调。克隆体与其源比较相等。在解释器中，两个独立构造的 `noop_waker()` 值可能比较为不相等。[Waker 身份测试](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/address_backed_waker.vr) |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — 构造、`SelectResult` 变体及 `Maybe` 互操作。自驱动的 future 可以返回所有权值或为调用方持有的引用。泛型 join 和 select 存在额外的所有权限制。 |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — `BackoffStrategy` 变体、匹配覆盖以及基于 `random_u64` 的 `Backoff` 抖动延迟生成器（`exponential_no_jitter`、`exponential_full_jitter`、`exponential_decorrelated`、`fibonacci_full_jitter`）在 `--interp` 下均已通过。 |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — 任务标识和 join 错误代数已有定向覆盖；完整的调度器执行仍受限于运行时集成。 |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — `TaskLifecycleState` 生命周期变体、分区、终止状态分类与 `List` 直方图。纯数据类型模块——无运行时依赖。 |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — 处于等待中的观察者可以替换其 waker，或在被丢弃时注销。取消操作会唤醒已注册的观察者，并在调用回调前发布取消原因。[取消观察者测试](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/observer_lifecycle.vr) |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — `TrySendError` 与 `TryRecvError` 变体代数、载荷恢复及重试信号分类。 |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`、`TryRecvResult<T>`、`LagPolicy` 与 `Maybe` 互操作。 |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`、`SelectError` 与竞速结果记账。 |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — `NurseryErrorBehavior` 策略与优先级/严重度排序。 |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`、`IsolationLevel`、`Priority` 排序及重启分类。 |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — `CircuitState` 熔断器生命周期（`Closed` → `Open` → `HalfOpen` → `Closed`）及尝试分类。 |
| `executor.vr`      | **partial**（配置接口） | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — 配置接口在 `--interp` 下通过，涵盖 `RuntimeBuilder` 构造、其设置器与完整构建器链、`AsyncRuntimeConfig` 预设（`default` / `cpu_bound` / `io_bound`）与设置器接口、构建器批量容器以及预设遵守的代数定律。实际的 `block_on(future)` 往返测试缺乏原生运行时对等支持。 |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — 单元、属性、集成与回归测试套件在 `--interp` 下通过，覆盖 `empty` / `once` / `repeat` 边界处的 `size_hint` 定律、轮询循环耗尽的粘滞性、通过 `stream_from_fn` 实现的生成器驱动终止、通过手动轮询驱动排空 `List` 以及泛型元素克隆。链式适配器（如将 `map` / `filter` / `take` 互相嵌套）的覆盖在受约束 `implement` 分派下仍处于部分支持状态。 |
| `generator.vr`     | unverified   | — 绑定运行时；需要执行器测试平台覆盖 |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — `Sleep`、`SleepUntil` 与 `Delay` 的构造接口、`TimerInterval` 的立即触发与首次滴答（first-tick）划分、防抖与节流状态机往返、对非单调时间点的拒绝、跨代表性时间间隔的重置后获取，以及 `TimeoutError` 相等性。回归测试固定了已知限制中描述的 `Duration.from_millis` 误路由问题。 |
| `parallel.vr` | **partial**（解释器） | 集合辅助函数按顺序处理元素。解释器支持所有权捕获，并拒绝在访问器（visitor）中捕获可变的栈变量。[集合测试](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial**（解释器） | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — 使用 `panic_safe(future)` 包装显式 future。处于等待中的轮询可以重试。就绪的轮询返回 `Result.Ok(value)`，而内部轮询期间发生 panic 则返回携带消息和可选位置的 `Result.Err(info)`。这两种结果都会完成隔离栅（fence）。再次轮询它会触发 panic。隔离栅会保留内部 future 直到隔离栅被丢弃，因此就绪值可以借用它。[Panic 隔离栅生命周期测试](https://github.com/verum-lang/verum/blob/main/vcs/specs/core/async/panic_fence_lifecycle.vr) |
| `semaphore.vr` | **permit lifecycle**（解释器） | 已针对标准库验证排队获取、取消、归还许可与关闭操作。[信号量生命周期测试](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/semaphore_waiters.rs) |
| `async_iterator.vr`| **complete**（协议接口） | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — 单元测试、属性测试、集成测试与回归测试在解释器下通过。覆盖挂载 `AsyncIterator` 与 `IntoAsyncIterator`、协议约束泛型（`A: AsyncIterator`、`B: IntoAsyncIterator + Clone`）、`IntoAsyncIterator` 自转换覆层实现（blanket impl）、函数边界处的关联类型投影 `B.IntoAsyncIter` 以及 `List<A: AsyncIterator>` 往返签名。未提供 `Stream`→`AsyncIterator` 覆层实现；每个 `Stream` 形状的类型都在其所属模块中自带直接的 `AsyncIterator` 实现。 |
| `intrinsics.vr`    | **partial**  | [轮询测试](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics)覆盖了就绪载荷、等待中的 future 以及调用方提供的唤醒通知。spawn 与 sleep 操作需要已配置的执行器。 |

### 后端覆盖 {#backend-coverage}

基本的及早异步程序可以编译为原生可执行文件：

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` 会生成一个原生二进制文件，其记录输出为 `async=42`。
此对照示例仅验证了基本的及早异步执行，并不代表完整的执行器或资源清理正确性。

获取到的信号量许可会消耗一个槽位。显式释放与作用域退出都会将该槽位归还一次。等待者按队列顺序获取许可。如果已获通知的等待者在领取许可前被丢弃，则会唤醒下一个存活的等待者。关闭信号量会唤醒待处理的获取者并返回 `SemaphoreError.Closed`。

## `Poll<T>` — 二态代数 {#poll-the-two-state-algebra}

> **状态：partial。**
> 在解释器（`--interp`）和 AOT（`--aot --test-threads 1`）下由单元测试、属性测试、集成测试以及作为护栏的回归测试套件覆盖。
> 覆盖了 `Functor` 形态定律（单位元、组合律、`Pending` 作为吸收元）、`Maybe` 同构往返，以及在代表性 `Int` 载荷域上的 `Eq` / `Clone` / `Default` 协议。
> 一致性套件：[core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll)。

基础的轮询状态代数。标准库中的每一处异步接口（`Future.poll`、`Stream.poll_next`、`AsyncIterator.poll_next`、取消检查等）都返回 `Poll<T>` 作为其热路径完成信号。

```verum
public type Poll<T> is
    | Ready(T)      // 计算完成并产生值
    | Pending;      // 未完成——调用方必须重新轮询
```

### 谓词 {#predicates}

```verum
p.is_ready() -> Bool         // O(1)，内联
p.is_pending() -> Bool       // O(1)，内联；is_ready ⊕ is_pending = true ∀ p
```

### 函子映射 {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` 是吸收元：对于任何 `f`，都有 `Pending.map(f) == Pending`；闭包永远不会被调用。`Ready(t).map(f)` 会具体化为 `Ready(f(t))`。

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### 提取 {#extraction}

```verum
p.unwrap(self)            -> T                  // 若为 Pending 则 panic
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` 是通往 `Maybe<T>` 的规范桥梁：`Ready(t) ↔ Some(t)` 且 `Pending ↔ None`。反向转换则是下文的 `From<Maybe<T>>` 实现；两者在可观测表面上共同构成了 `Poll<T>` 与 `Maybe<T>` 之间的结构同构。

### 转换 {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **构造 `Poll.Ready`。** 仅提供 `From<Maybe<T>> for Poll<T>`，以确保从 `Maybe<U>` 的转换永远不会与泛型 `From<T>` 覆层实现重叠。包装具体值时请直接编写 `Poll.Ready(value)`；它显式、无歧义，并直接降级为变体构造器。

### `Poll<Result<T, E>>` — 异步结果组合 {#poll-async-result-composition}

`map_ok` / `map_err` 定义在 `Poll<Result<T, E>>` 形态上，使 `Output` 为 `Result<T, E>` 的异步函数无需中间解构即可组合。

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // Ready(Ok(t)) 的简写
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // Ready(Err(e)) 的简写

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` 在两个分支上依然是吸收元：`Pending.map_ok(f) == Pending` 且 `Pending.map_err(f) == Pending`。`Ready(Err(e)).map_ok(f) == Ready(Err(e))`（不会重新包装）；`map_err` 对称同理。

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### 协议实现 {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // 按 Ready/Pending 的结构相等性
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### 代数定律 {#algebraic-laws}

均已由 `core-tests/async/poll/property_test.vr` 固定：

| 定律 | 陈述 |
|---|---|
| **函子单位律** | `p.map(\|x\| x) == p` |
| **函子结合律** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending 吸收 map** | `Pending.map(f) == Pending` |
| **Maybe 往返律** | `Poll.from(p.ready()) == p` |
| **Result 分支保持律** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`；`map_err` 对称成立 |
| **Eq 自反 / 对称 / 传递律** | 二变体载体上的标准相等性定律 |
| **Default 不变性** | 对每种载荷类型均有 `Poll.default() = Pending` |

### 模式匹配 {#pattern-matching}

`Poll<T>` 在两个分支上是穷尽的；可与 `Maybe` 或 `Result` 嵌套以处理常见的复合模式：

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

`FutureExt.map` 会在输入 future 产生 `Ready` 时调用一次其回调。例如，假设 `reading` 产生两次 `Pending`，然后产生 `Ready(41)`。如果 `adjust` 为整数加上 `32`，则 `reading.map(adjust).await` 返回 `73`。

`FutureExt.block()` 会消耗该 future 并使用空操作（no-op）waker 对其进行轮询。在返回 `Pending` 后它会让出当前线程并再次轮询。请将其用于仅靠连续轮询就能推进的 future。需要由 I/O 事件、定时器或通道唤醒的 future 请使用异步运行时。

future 可以返回由其调用方提供的引用。例如，持有 `source: &Int` 的 future 可以在更新 `Bool` 字段时返回 `Pending`，随后返回 `Poll.Ready(self.source)`。调用方必须在使用结果期间保持原始整数存活。指向被消耗 future 自身字段或临时轮询上下文的引用无法逃逸出 `block()`。

当具体 future 返回由其调用方提供的引用时，`.await` 会在 `Pending` 和 `Ready` 之间保持该引用的生命周期。如果 `poll` 返回 `&self.value`，请将该 future 保存在局部绑定中，并在再次轮询或修改该 future 之前使用该引用。

在解释器中，await 一个临时 future 会在轮询返回 `Ready` 或抛出异常时将其丢弃一次。调用方接收原始抛出的值。await 一个具名 future 会使其保持存活，直到其所有者将其丢弃。

await 一个类型为 `F: Future` 的参数会调用其选定的 `poll` 方法。泛型异步函数可以转发该 future 并返回 `F.Output`。对于借用调用方值的结果，请在最后一次使用该结果期间保持该值存活。在原生代码中，解引用被 `select` 分支捕获的引用可能会返回其地址。

泛型函数可以公开其所 await 的 future。例如，`async fn finish<F: Future>(job: F) -> F.Output { job.await }` 可以被导入，并传入一个返回由调用方提供引用的 future 来调用。调用方需要证据表明选定的 `poll` 返回该引用。指向被消耗 future 或其临时轮询上下文的结果会收到 `E312`。仅返回独立后备值的函数可以接受同一个 future 而不对其进行轮询。

如果导入的实现所在归档文件仅提供了 `poll` 的声明，则引用结果可能会产生 `E312`，包括由 `Poll.Ready(self.source)` 返回的引用。检查器需要该引用的来源信息。

### 工厂函数 {#factories}

```verum
ready(value) -> ReadyFuture<T>             // 立即完成
pending<T>() -> PendingFuture<T>         // 永不完成
lazy(|| compute()) -> Lazy<F, T>           // 延迟闭包
```

### 组合子（同样在 `FutureExt` 上可用） {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // 用于返回 Result<T, E> 的子任务
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // 遇到 Err 快速失败
select(fut1, fut2)             -> Select2                 // 先完成者胜出
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // 胜出者；取消失败者
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(fut, duration)         -> Result<T, TimeoutError>
```

`core.async.select.select_all` 按输入顺序轮询各 future，直到其中一个就绪。其 `value` 和从零开始的 `index` 标识胜出者。`remaining` 列表将其余 future 按原始顺序转移给调用方。空输入返回 `SelectError.EmptyInput`。

`core.async.select.try_first` 按输入顺序 await 每个 future，直到其中一个成功。它返回该值并释放未轮询的 future。如果每个 future 都失败，则返回携带最后一个错误的 `TryFirstError.LastError`。空输入返回 `TryFirstError.EmptyInput`。

`try_join_all(futures).await` 按输入顺序轮询各子任务。当某个子任务返回错误时，调用会立即返回该错误并释放其余子任务。成功时，即使后面的子任务先完成，各值仍按输入顺序出现。空输入会成功并返回一个空列表。

`join(left, right).await` 保留两个输入的顺序。如果每个子任务都返回由调用方提供的引用，则返回的元组持有这两个引用。两个引用仍指向原始整数。例如，对于指向 `41` 和 `32` 的输入，解引用其结果可得和为 `73`。

返回 pending 的轮询会让两个子任务保持存活。当两者在下一次轮询中均完成时，`join` 返回它们的输出并将每个子任务释放一次。对于 `select`，如果左侧子任务处于 pending 而右侧子任务返回 `73`，则结果为 `SelectResult.Right(73)`。当此轮询返回时，两个子任务均已被释放。

`core.async.future.select(left, right).await` 会先轮询左侧子任务。如果两者均已就绪，则返回 `SelectResult.Left` 并丢弃右侧子任务。胜出的子任务可以返回指向调用方所拥有值的引用。每个子任务都必须将指向自身字段以及轮询上下文的引用限制在其 `poll` 内部。如果检查器无法确立该生命周期，该调用会收到 `E312`。

---

## 任务 {#tasks}

任务 API 声明在 [`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr) 中。
`TaskId` 是不透明类型：可通过 `Task.id()` 或 `JoinHandle.id()` 获取，使用 `PartialEq` / `Eq` 比较标识符，并使用 `as_int()` 读取其数字标识。其字段和构造函数均为私有。`JoinError` 也支持 `PartialEq` 和 `Eq`；其变体为 `Cancelled` 和 `Panicked`。

| 操作 | 结果 / 行为 |
| --- | --- |
| `spawn(future)` | 为传入的 future 返回 `JoinHandle<F.Output>` |
| `spawn_blocking(f)` | 为返回 `T` 的阻塞函数返回 `JoinHandle<T>` |
| `spawn_detached(future)` | 启动一个不带 join 句柄的任务 |
| `yield_now()` | `YieldNow`，一个协作式调度 future |
| `h.cancel()` | 请求取消某个 `JoinHandle` |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | 通过句柄的 `Future` 实现返回 `Result<T, JoinError>` |

阻塞回调可以将所有权值转移给其工作线程。可以直接向 `spawn_blocking` 传入具名同步函数或 `move` 闭包。所捕获的值和结果都必须实现 `Send`。例如，如果 `input` 拥有一个 `n` 等于 `74` 的 `Send` 记录，那么 `spawn_blocking(move || { input.n + 3 })` 会生成一个以 `Result.Ok(77)` 完成的句柄。捕获调用方局部变量的引用将无法通过转移检查。

它的 `Future` 实现会叠加 join 结果：对于 `T` 为 `Result<Value, WorkError>` 的任务，其 `Output` 为 `Result<Result<Value, WorkError>, JoinError>`。应用错误与 join 错误分属不同层级；`Cancelled` 和 `Panicked` 不携带载荷。

**已知限制：** `spawn` 关键字还具有一条直接产生任务体结果的编译器任务句柄路径。不能假定每个关键字句柄都具备库记录的方法和 `Future.Output`，也不能通过添加注解来获得它们。在将句柄存入集合或泛型包装器之前，请参阅[任务完成契约](/zh/docs/cookbook/async-basics#task-results-and-join-errors)。

### `JoinSet<T>` — 动态任务集合 {#joinset-dynamic-task-collection}

```verum
let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` 本身就是 future —— `implement<T> Future for JoinSet<T>`
// 其 `Output = Result<T, JoinError>`。await 它会产出最先完成的任务
// 并将其从集合中移除，因此循环条件是判断集合是否为空。没有 `join_next`。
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

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

每个端点都是仿射（affine）类型。将发送端移动到记录中会将该发送端的所有权转移给该记录。当需要两个所有者同时发送时，请调用 `tx.clone()`。丢弃其中一个发送端后，其余对等端仍保持连接。当最后一个发送端被丢弃后，接收端可以排空队列中的剩余消息，之后 `try_recv()` 会报告 `TryRecvError.Disconnected`。丢弃接收端会使 `try_send(value)` 通过 `TrySendError.Disconnected(value)` 退回未发送的值。

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // 无界通道
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)
unbounded_channel<T>()                                  // channel() 的别名
bounded_channel<T>(cap)                                 // bounded() 的别名

// 同步 API
tx.send(value)  -> Result<(), SendError<T>>               // 若有界队列已满则阻塞（futex）
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // 带截止时间

// 异步 API —— 支持 await 与基于 waker 的背压
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token)                        // Future；token 触发时返回 Err(Cancelled)
tx.closed() -> ChannelClosed<T>                           // Future<()>；关闭时完成

// 检查状态
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// 接收端
rx.recv() -> Maybe<T>                                     // 同步阻塞
rx.recv_fut() -> RecvFut<T>                               // 显式异步 Future
rx.recv_cancellable(&token)                               // Future；token 触发时返回 Err(Cancelled)
rx.recv_many(&mut buf, max) -> Int                        // 在单次加锁内批量排空
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected

// Receiver 实现了 Stream<Item = T> —— 可用于 `for await msg in rx { ... }`
// 以及所有 StreamExt 组合子（map、filter、take 等）。
```

### 异步背压 {#async-backpressure}

发送端可以被克隆。接收端只有一个所有者并可被移动。当有界通道仍有空间时，会立即接受 `send_async(value)`。就绪的发送无需克隆其 waker 即可完成。当队列已满时，轮询会注册发送方的 waker。如果在注册期间腾出了空间或接收端关闭，发送方会调度下一次轮询。移除一条消息会唤醒等待中的发送方以进行重试。丢弃处于等待中的发送操作会移除其注册。

每次调用 `rx.recv_fut()` 都会创建一个带有独立唤醒注册的 future。多个接收 future 可以同时等待同一个端点。丢弃其中一个会取消其等待，同时保持其他读取者处于已注册状态。再次轮询处于等待中的接收操作会替换其 waker。缓冲中的消息只会被投递一次，而已关闭且排空的通道会返回 `Maybe.None`。两种就绪路径都会跳过克隆 waker。

关闭接收端会唤醒等待中的发送操作。下一次轮询会返回带有原始未发送值的 `Result.Err(SendError(value))`。存储在消息中的引用会保持其所指对象的生命周期。已在队列中的消息对接收端依然可用。同步 `send(value)` 会使用操作系统等待字（wait word）在相同的容量条件上等待。

### 取消集成 {#cancellation-integration}

两种异步变体都通过 `*_cancellable` 接受 `&CancellationToken` 参数——当令牌触发时，future 会立即以 `Err(CancellationError)` 或 `Err(CancellableSendError.Cancelled(..))` 结束，注销其 waker 并交还控制权。典型模式：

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

每个端点只有一个所有者。`oneshot<T>()` 在单一状态锁下同步发布（`OneshotSender.send`）、发送端丢弃关闭（`Drop for OneshotSender<T>`）、接收端轮询（`Future for OneshotReceiver<T>`）以及接收端丢弃（`Drop for OneshotReceiver<T>`），因此并发调用方不会在发送端发布期间观察到虚假的 `RecvError`，且发送的值最多被消费一次。丢弃未发送的发送端会以 `Err(RecvError)` 唤醒等待中的接收端。如果接收端已被丢弃，`send(value)` 会在 `Err(value)` 中退回未发送的值。丢弃 `OneshotReceiver` 会立即释放所有待处理的唤醒器与任何未消费的已发送值，且所有唤醒器回调以及载荷或唤醒器的析构均在互斥锁守卫之外执行。

### 广播通道（MPMC）— `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// 发送端
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // 返回监听者数量
tx.clone() -> BroadcastSender<T>                           // 多生产者
tx.subscribe() -> BroadcastReceiver<T>                     // 从此刻起订阅的新接收端
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// 接收端 —— 同时实现 Future 与 Stream
rx.recv() -> BroadcastRecv<T>                              // 可 await 的 future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### 滞后策略 — `LagPolicy` {#lag-policies-lagpolicy}

当环形缓冲区覆盖了未读消息后，接收端会在下一次轮询或调用 `try_recv()` 时应用其滞后策略。

| 变体 | 语义 |
|---|---|
| `LagTolerant`（默认） | 返回 `BroadcastRecvError.Lagged(n)`；前进到最旧的可用消息。 |
| `DropOldest` | 静默前进；永不返回 `Lagged`。发送端从不阻塞。 |
| `DropSlowReceiver` | 关闭该订阅并将活跃接收端计数减一。后续接收返回 `Closed`。 |

每个端点都是仿射类型。将其赋值给新的绑定会转移该句柄。调用 `tx.clone()` 获取第二个生产者，调用 `tx.subscribe()` 获取带有独立游标的接收端。新接收端从当前发布位置开始接收。

每次接收都会获取所发布值的类型化副本。`Text` 读取者拥有自己的文本，而 `Shared<T>` 的副本会保留同一份分配。若要扇出对仿射对象的访问，请向其发布一个 `Shared<T>` 句柄。从广播通道直接读取未包装的仿射值将无法通过所有权检查。

`BroadcastReceiver<T>` 同时实现了 `Future<Output = Result<T, BroadcastRecvError>>`（可直接 `.await`）和 `Stream<Item = Result<T, BroadcastRecvError>>`（可用于 `for await` 循环和组合子）。丢弃最后一个发送端会关闭通道并唤醒等待中的接收端。每个接收端在观察到 `Closed` 之前，仍可排空其剩余的值。waker 会在通道释放发布锁和注册锁之后运行。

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

`StreamNext.new(&mut stream)` 为下一个元素创建一个 future。在返回 pending 轮询后，丢弃该 future 会释放其对流的借用。新的 future 可以继续轮询同一个流。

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

`once_future(fut)` 在收到 `Pending` 后会继续轮询同一个 future。它在完成时产出一个元素。之后的轮询会返回流结束标志。传入的 future 会一直保持存活，直到流被丢弃。

`stream_repeat_n(item, n)` 会为前 `n - 1` 个元素调用 `clone()`，并在最后一次轮询时将存储的值移出。非正数计数会生成一个空流，其精确大小提示为零。

`stream_unfold(initial, step)` 使用当前状态调用 `step` 并轮询其返回的 future。`Maybe.Some((item, next_state))` 会产出该元素并保存下一个状态。每个游标在 `Pending` 期间都会保留各自的步骤。丢弃游标也会丢弃其处于等待中的步骤。一旦某一步返回 `Maybe.None`，后续轮询将报告流已耗尽，而不会再次调用工厂函数。

### 适配器（返回新的流） {#adapters-return-new-streams}

`first.chain(second)` 接受两个具有相同元素类型的流类型。当第一个流返回 `Pending` 时，第二个流保持空闲。若此时丢弃该适配器，则会同时释放两个游标。一旦第一个流报告耗尽，适配器会丢弃它并在同一次调用中轮询第二个流。

可窥视（peekable）流会保留已就绪的元素，直到 `poll_next` 将其转移给调用方。重复调用 `peek` 会借用同一个元素。丢弃游标会释放已缓冲的元素。游标还会缓存流结束状态。在收到 `Pending` 后，下一次 `peek` 会再次轮询源流。

`then(make)` 每次只轮询一个映射后的 future。如果该 future 返回 `Pending`，下一次轮询会在请求下一个源元素之前恢复该 future。丢弃适配器会释放其等待中的 future。

源流返回 pending 时会保持跳过计数不变。对于输入 `3`、`5`、`7`、`9`，`skip(2)` 产出 `7` 和 `9`。一个测试元素是否小于 `6` 的 `skip_while` 谓词会检查 `3`、`5` 和 `7`。它产出 `7` 和 `9`，并在三次谓词调用后结束。

`intersperse(separator)` 会在相邻元素之间产出分隔符的克隆。对于一个产出 `2`、暂停、然后产出 `3` 和 `5` 的源流，使用 `0` 作为分隔符会产生 `2, 0, 3, 0, 5`。在产出一个分隔符后，适配器会持有下一个元素，直到调用方再次轮询或丢弃游标。

`fuse()` 在第一次遇到流结束时便丢弃其源流。之后的轮询会立即返回 `Poll.Ready(Maybe.None)`。在源流处于等待中时丢弃游标也会释放源流。

`filter`、`take_while`、`find`、`any` 和 `all` 会通过共享引用将每个可用元素传递给谓词。源流处于等待中时不会触发谓词。在包含 `41`、`6` 和 `8` 的流上，偶数谓词会使 `filter` 按顺序产出 `6` 和 `8`。使用相同输入时，`find` 在检查两个元素后返回 `6`。`take_while` 在 `41` 处停止，随后的轮询不再触发谓词。

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(rate)           s.debounce(duration)      s.chunks(n)
```

`flatten()` 会为每个外层元素调用一次 `into_stream()`。它在 `Pending` 期间保留内层游标，并将其轮询至完成后再推进外层流。丢弃适配器也会丢弃其活跃的内层游标。`flat_map(f)` 将 `f` 应用于每个外层元素，将结果转换为流，并在 `Pending` 期间保留该游标。

`inspect` 观察每个就绪元素后原样产出。对于输入 `2`、`3` 和 `5`，一个从 `10` 开始累加每个元素并返回 `Maybe.Some(total)` 的 `scan` 回调会产出 `12`、`15` 和 `20`。源流处于 pending 的轮询会让这两个回调都保持空闲。

`buffered(capacity)` 会预读最多 `capacity` 个元素并按源顺序产出它们。容量必须为正数。如果源流返回 `Pending`，适配器仍可产出已缓冲的元素。它会在报告流结束前排空缓冲区。

`StreamExt` 没有 `buffer_unordered` 或 `timeout_each` 方法。若需要单元素截止时间，请将每个 future 包装在 `timeout` 中。

### 消费者（终结操作） {#consumers-terminal}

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

`for_each_concurrent(limit, f)` 返回一个 future，它为每个元素调用 `f` 并轮询生成的 future。每个 future 都必须返回 `()`。使用带有正数 `n` 的 `Maybe.Some(n)` 来限制未完成 future 的数量。`Maybe.None` 则不设上限。

如果源流返回 `Pending`，即使此时没有子 future 在运行，该消费者仍保持等待状态。当源流结束且所有子 future 完成后，它才会完成。对于某些回调，编译器可能会以 `E312` 拒绝重复调用 `StreamForEachConcurrent.poll`。轮询逻辑位于 `core/async/stream.vr` 中。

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

`core.async.generator` 中的构造函数按需生成元素。传递给 `Generator.from_fn` 或 `generator_from_fn` 的同步回调会产出每个 `Maybe.Some(item)`。首次返回 `Maybe.None` 时会释放该回调及其捕获内容。`AsyncGenerator.from_fn` 接受签名为 `fn(&mut Context) -> Poll<Maybe<T>>` 的轮询回调。它在每次轮询时接收调用方的上下文。`Pending` 会使回调保持存活，而 `Ready(None)` 会结束该流。`close()` 会提前释放活跃的回调。后续轮询将报告流已耗尽。

| 构造函数 | 序列 |
| --- | --- |
| `generator_range(start, end)` | 从 `start` 到不包含 `end` 的整数序列。空范围或降序范围不产出任何元素。 |
| `generator_repeat(value)` | 持续产出种子值的克隆，直到 `close()` 将其释放。 |
| `generator_successors(first, step)` | 先产出种子，然后依次产出 `step` 的连续结果。元素需实现 `Copy`，且回调按值接收该元素。 |
| `generator_unfold(initial, step)` | 每次调用获取状态的所有权并返回 `(item, next_state)`。这支持仿射（affine）状态。 |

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

`first_four_powers()` 返回 15。`for` 循环可以驱动携带回调的迭代器遍历多个元素。对同一个携带回调的局部变量执行两次独立的 `next()` 表达式在生命周期检查期间可能会被拒绝，即使对于没有捕获的具名函数也是如此。

对于范围生成器，链式调用 `filter` 和 `map` 在方法查找期间可能会失败。在解释器中将 `take` 适配器收集到列表时，解析 `FromIterator` 可能会失败。

### 生成器函数语法 {#generator-function-syntax}

使用 `fn*` 声明的生成器函数使用挂起的语言栈帧。字节码解释器可能会以 `incompatible owned parameter calling conventions` 拒绝恢复诸如 `fn* numbers(seed: Int) -> Int { yield seed; }` 这类函数的第一次执行。上文的回调构造函数则通过普通的迭代器和流方法运行。[生成器语法与示例](/zh/docs/cookbook/generators)。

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
// 无值的 `return` 结束生成器
```

异步生成器支持 `.await`：

```verum
// `Http.get_streaming` 和 `body.next_chunk()` 并不存在 ——
// `Response` 将响应体作为 `List<Byte>` 字段持有，在您拿到响应时
// 它已经完全接收完毕。生成器可以使用的 `.await` 就是请求本身。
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
    on_error:  NurseryErrorBehavior,         // 字段名与表层语法一致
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

`with_nursery` 向回调传入一个 `Shared<Nursery>`。调用 `scope.get().try_spawn(future)` 可向活跃运行时提交一个子任务。该 future 及其输出都必须满足 `Send`。成功调用会返回一个 `TaskHandle<T>`，用于 await 结果或通过 `abort()` 请求取消。丢弃该句柄后，nursery 仍会负责该子任务的生命周期。

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

句柄的所有副本都观察到相同的准入状态。作用域正常完成后，`try_spawn` 返回 `NurseryError.Closed`。取消后返回 `NurseryError.Cancelled`。达到配置的并发上限时返回 `NurseryError.TaskLimitExceeded { limit, attempted }`。便捷方法 `spawn` 在发生这些失败时会触发 panic。

### 词法 nursery 上的截止时间 {#a-deadline-on-a-lexical-nursery}

在解释器中，此函数返回 504。处于休眠状态的任务会在其下一个挂起点被中断，并且 nursery 会等待其完成后再返回。预算使用整数毫秒。阻塞操作可能会延长等待时间。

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

- 作用域化函数会一直等待，直到每个已准入的生产者完成、失败或确认取消。丢弃直接拥有的 `Nursery` 会为其剩余子任务请求取消。
- `spawned_count()` 统计准入次数。`pending_count()` 和 `completed_count()` 独立于结果消费情况反映生产者的退出状态。
- `CancelAll` 在首次观察到失败时请求取消同级任务。`WaitAll` 会收集所有失败。`FailFast` 会保留首次观察到的失败，随后取消并排空其余子任务再返回。
- 超时会记录待处理和已完成计数并启动取消。作用域化函数随后等待其余生产者退出。
- 派生的任务会继承上下文栈。

---

## 取消 {#cancellation}

协作式取消由 `core.async.cancellation` 实现。被取消的任务会继续运行，直到遇到一个*取消点*——对支持取消的 future 执行 `.await`、显式调用 `throw_if_cancelled` 检查，或退出 `CancelScope`。

### 核心类型 {#core-types}

```verum
// 取消标志的源头。
CancellationTokenSource.new()
  .token()     -> CancellationToken                  // 观察者句柄（克隆开销低）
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
  .combine(&[t1, t2, ...]) -> CancellationToken       // 任一触发聚合（静态函数）
  .with_timeout(Duration) -> CancellationToken        // 自动取消（静态函数）
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // 哨兵；永不触发
```

`CancellationTokenSource.token()` 返回一个拥有所有权的观察者。您可以将其与源一起返回，或在源离开作用域后继续保留它。`GracefulShutdown.token()` 返回的令牌也共享该标志，而无需借用控制器。

`CancellationToken` 实现了 `Clone`。原始令牌及其副本共享同一个取消标志，包括当令牌在 `Maybe<CancellationToken>` 内部被复制时也是如此。在其中任何一个句柄上调用 `cancel()` 都会使所有这些句柄的 `is_cancelled()` 变为 true。单独创建的 `CancellationToken.new()` 拥有各自的独立标志。

### 结构化原因 {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

被取消父级的子任务看到的是 `ParentCancelled`——而不是父级自身的原因。这使得结构化的可追溯性更加明确。

### 可 await 集成 {#awaitable-integration}

`token.cancelled()` 返回一个以令牌的 `CancelReason` 完成的 `CancelledFuture`。可与 `select` 组合使用：

```verum
select {
    r   = work().await           => Ok(r),
    res = token.cancelled().await => Err(res),
}
```

使用等价的 waker 重复进行处于等待中的轮询只会保留一条注册记录。当数据地址或唤醒回调发生变化时，下一次轮询会替换先前的 waker。取消令牌会唤醒当前的 waker 一次。丢弃等待中的 future 会移除其注册。

### 同步回调桥接 — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... 执行工作 ...
// `reg` 被丢弃时会在取消触发前注销。如果取消已经发生，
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
scope.dismiss()                                // 取消丢弃时的自动取消
scope.cancel()                                 // 显式取消
```

### 传播规则（规范性） {#propagation-rules-normative}

1. **父级 → 子级**：`source.cancel()` 会传播到所有通过 `child_source()` / `linked_to()` 链接的令牌。子级以 `CancelReason.ParentCancelled` 触发。
2. **组合**：来自 `CancellationToken.combine(&inputs)` 的令牌在任一输入触发时即触发。
3. **幂等**：取消之后再次调用 `cancel_with()` 为空操作；首次调用的原因生效。
4. **已注册的回调与 waker** 会在持锁期间排空，然后在不持锁的情况下调用（避免重入）。
5. **已丢弃的注册 / future** 会自动注销。

## 异步信号订阅 — `core.signal` {#async-signal-subscription-core-signal}

在 Linux 和 macOS 上，`ctrl_c()`、`terminate()` 与 `hup()` 分别等待 SIGINT、SIGTERM 与 SIGHUP。三者均返回 `Result<(), SignalStreamError>`。处理多种关闭信号的服务可以根据返回的信号决定是重载配置还是退出。

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

对于重复通知，`signal_stream(&signals)?` 会创建一个 `AsyncIterator`，其元素类型为 `Result<Signal, SignalStreamError>`。每个订阅者都可以独立观察到信号投递，且同一信号的多次到达可能会合并。参见[信号订阅参考](./signal.md)。

## 定时器 {#timers}

```verum
sleep(duration) -> Sleep                   // await 以挂起
sleep_ms(ms)                               sleep_secs(secs)
sleep_until(deadline: Instant) -> SleepUntil

delay(future) -> Delay<F>                  // 将 future 延迟一段时长
timeout(future, duration) -> Timeout<F>    // -> Result<T, TimeoutError>
debounce(future) -> Debounce<F>            // 抑制高频连续调用
throttle(future) -> Throttle<F>            // 速率限制

interval(duration) -> Interval              // 按计划触发的流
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
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.select` 同时将 `SelectTimeoutError` 别名为 `TimeoutError`
type ExecutionEnv is { ... };              // θ+ 上下文

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // 不存在带截止时间的变体
```

在运行中的 `AsyncRuntime` 内，对 `Future` 执行 `.await` 会向其提供一个 waker。当该 future 处于等待状态时，运行时会处理队列中的任务和到期的定时器。任务在派生同级任务后可以立即 await 其 `JoinHandle`。在已注册的运行时之外，await 一个独立的 future 会在协作式让出后继续轮询它。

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
// `run_until_complete(&mut self) -> Int` 不接受 future 参数，并返回
// 它所驱动的任务数量。先派生所有任务，再统一驱动。
// 不存在 `run_until`。
let completed = exec.run_until_complete();
```

:::warning

**已知限制：** 上述调用序列一旦有任务需要驱动就会发生 panic。

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

每次单独调用均无问题——`new()`、单独一次 `spawn_local`，以及在空执行器上调用 `run_until_complete` 都能正常返回。只有在确实存在需要驱动的已派生任务时才会触发该 panic，因此未深入到此步的探测会误报该 API 正常。`block_on` 同样会失败，但报错不同：
`method 'poll' not found on receiver of runtime kind Int`。

**通过 `spawn` 与 `.await` 驱动 future：**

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

`spawn` 会返回一个句柄，而 await 该句柄会驱动任务执行至完成——在同步 `fn main` 中即可进行 await。这是受支持的驱动异步任务的入口方式。

:::

---

## 派生配置 {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` 向活跃运行时提交一个 future 并为其输出返回 `JoinHandle`。该 future 及其输出都必须实现 `Send`。调度采用活跃运行时的默认设置。优先级、隔离级别、恢复策略、重启策略、超时与名称设置通过此函数不会产生调度效果。

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## 重试与熔断器 {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` 会调用一个返回 `Result<T, Text>` 的同步操作。每次失败后，它会等待基础延迟乘以已失败次数的时长。它返回第一次成功的结果或最后一次错误。空的尝试预算会立即返回错误。

`execute_with_retry_config(f, config)` 会应用指数退避。`RetryConfig.new` 接受总尝试次数、初始延迟（毫秒）、最大延迟（毫秒）和整数增长因子。最大延迟适用于每一次等待，包括第一次。默认配置允许三次尝试，初始延迟为 100 ms，增长因子为 2，上限为 5 s。

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### 熔断器 {#circuit-breaker}

`CircuitBreakerConfig.new` 接受触发熔断器打开的连续失败次数、冷却时间（毫秒）以及恢复期间允许的最大试探调用次数。这三个值都必须为非负数。失败阈值为零时会在首次失败后即打开熔断器。试探上限为零时会阻止处于打开状态的熔断器放行任何恢复调用。

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

冷却期结束后，每次成功的 `is_call_allowed()` 检查会预留一次试探机会。一旦达到试探上限，后续检查将返回 `false`。一次成功的试探会关闭熔断器。一次失败的试探会开启新一轮冷却期。当熔断器已经处于打开状态时报告成功，熔断器仍保持打开。

---

## 并行辅助函数 {#parallel-helpers}

这些辅助函数按输入顺序消费列表。`parallel_map` 为每个输入返回一个值，`parallel_filter_map` 保留每个 `Some` 载荷，而 `parallel_for_each` 为每个元素调用一次其访问器。映射器可以返回所有权值，或返回指向生命周期足够长的外部参数的引用。解释器支持按值捕获 `Shared<AtomicInt>` 的访问器，拒绝修改已捕获栈变量的访问器。

`parallel_reduce` 执行左折叠，对于空列表返回 `Maybe.None`。对于包括零在内的任意工作线程数，这四个辅助函数都会按顺序处理输入。

`parallel_scan_exclusive` 接受一个结合律运算和一个初始值。其第一个输出为初始值，随后的每个输出都包含之前的所有输入。空列表产生空列表。非空列表的长度必须是 2 的幂；其他长度会触发 panic。

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## 底层内建函数（`intrinsics.vr`） {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // 重新导出自 core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` 通过 `core.sys.common.ctx_get(0_u8)` 读取线程局部上下文槽位 `0`（`SLOT_RUNTIME = 0`），当线程上存在活跃的 `AsyncRuntime` 时返回 `Maybe.Some(ExecutorHandle { handle: ptr as Int })`，否则返回 `Maybe.None`。`ExecutorHandle.in_async_context()` 返回 `ExecutorHandle.current().is_some()`。

`future_poll_sync` 轮询一次 `Future`。完成时返回 `Maybe.Some(output)`，处于等待状态时返回 `Maybe.None`。该 future 从调用方的 `Context` 中接收 waker。在手动轮询循环中，请保持 waker 存活并在每次轮询时从中创建上下文。借用的输出遵循其源对象的生命周期。`yield_now()` 返回一个 `IntrinsicsYieldNow` future，其在首次轮询时调用 `cx.waker().wake_by_ref()` 并返回 `Poll.Pending`，在下一次轮询时返回 `Poll.Ready(())`。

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
waker.wake_by_ref()  // 不消耗自身直接入队
waker.clone()
```

克隆体拥有自身的通知句柄，其生命周期可以超过原始 waker 或轮询上下文。实现原始回调的适配器可以通过 `unsafe { Waker.from_raw(raw) }` 构造 waker。调用方转移一个存活的句柄，并保证每个克隆体都保有有效的数据和回调。`wake_by_ref` 会保留该句柄。`wake` 或 `drop` 都会消耗该句柄。

---

## 跨 `.await` 与 `spawn` 的上下文继承 {#context-inheritance-across-await-and-spawn}

- `.await` 原封不动地保留当前上下文栈。
- `spawn` 在派生时刻对父级的上下文栈拍摄快照。
- `nursery { spawn ... }` — 任务继承 nursery 的上下文。
- 通道**不会**传播上下文（它们是纯数据管道）。

规则详情参见**[语言 → 上下文系统](/zh/docs/language/context-system)**。

---

## `semaphore` — 协作式任务限制器 {#semaphore-cooperative-task-limiter}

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

使用 `try_acquire()` 可在不等待的情况下尝试获取许可。可将许可转移给拥有该槽位的操作，或调用 `permit.release()` 提前归还。`add_permits(n)` 会增加可用容量。关闭信号量会拒绝新的获取请求并唤醒等待中的请求方。

典型部署场景：

  - 有界出站扇出（N 个并发 HTTP 获取）
  - 数据库连接池借出
  - 对异步 CPU 密集型任务限流（N 个并行推理任务）
  - 无需通道的生产者/消费者背压控制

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

四种行业标准策略：

| 策略 | 公式 | 说明 |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | 确定性退避 |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | AWS 默认策略 |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | AWS 白皮书策略；最适合大规模集群 |
| `FibonacciFullJitter` | `base × F(n+1)` jittered | 更平缓的爬坡曲线 |

以微秒为单位进行防溢出整数运算。一旦 `base × 2^attempt` 将会溢出 UInt64，原始值就会饱和在 `cap_us`——极端的 `max_attempts` 值会停留在配置的上限平台，而不会发生回绕。

---

## 另见 {#see-also}

- **[sync](/zh/docs/stdlib/sync)** — 异步代码所使用的原子操作、互斥锁、条件变量。
- **[runtime](/zh/docs/stdlib/runtime)** — `ExecutionEnv`、监督机制。
- **[time](/zh/docs/stdlib/time)** — `Duration`、`Instant` 与时间内建函数。
- **[语言 → 异步与并发](/zh/docs/language/async-concurrency)** — 表层语法（`async fn`、`.await`、`spawn`、`nursery`、`select`）。
- **[架构 → 运行时层级](/zh/docs/architecture/runtime-tiers)** — 执行器内部原理。
