---
sidebar_position: 14
title: 上下文系统
description: "Verum 文档：上下文系统。"
locale: "zh"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/zh/docs/language/context-system"
---

# 上下文系统 {#context-system}

上下文系统用显式声明的强类型能力（capability），取代全局变量、线程局部存储、单例以及“隐式魔法”依赖注入等隐式环境状态。

## 两个层级 {#two-levels}

Verum 提供两种互补的依赖注入机制。

:::info{title="哪些上下文已经存在"}
上下文必须先**声明**，然后才能在 `using [...]` 中使用——否则编译器会报错 `error<E605>: undefined context`。

日常代码中最常用的十个上下文是 `Logger`、`Database`、`Auth`、`Config`、`Cache`、`Metrics`、`Tracer`、`Clock`、`FileSystem`（均位于 `core/context/standard.vr`）以及 `Random`（位于 `core/context/random.vr`）。详见[标准库 → context](/zh/docs/stdlib/context#the-10-standard-contexts)。

**还有其他内置上下文可用。** 可通过以下命令列出它们的声明：

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

一共三十四项声明，分布在十个文件中。除上述十个标准运行时上下文（包括 `core/base/log.vr` 中的 `context type Logger is protocol` 以及 `core/context/standard.vr` 中的 `context Logger`）之外，还包括：`core/meta/contexts.vr` 中的十四个编译期上下文——`TypeInfo`、`AstAccess`、`CompileDiag`、`Hygiene`、`StageInfo`、`MacroState`、`MetaRuntime`、`MetaBench`、`BuildAssets`、`CodeSearch`、`DepGraph`、`ProjectInfo`、`Schema`、`SourceMap`；三个用于自动微分的上下文（`AutodiffContext`、`GradientTape`、`GradientAccumulation`）；两个用于分布式计算的上下文（`RdmaContext`、`Supervision`）；以及 `PrecisionMode`、`ComputeDevice`、`AllocationContext` 和 `Benchmark`。在确认这些内置上下文都不满足需求后，再自行声明新的上下文。

在这些文档页面中遇到的所有其他名称——如 `IO`、`Http`、`Store`、`Network` 等——都是**示例自行声明的**上下文。它们仅用于演示，并非标准库内置提供：若作用域内没有 `context Http { ... }` 声明，直接写 `using [Http]` 会触发编译错误。声明一个上下文只需一行代码：

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

另请注意，在这些示例中的 `IO` 是上下文名称，而不是计算属性 `IO`。计算属性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）由编译器推断，永远不会出现在 `using` 子句中。
:::

### 第 1 层：静态 `@injectable` {#level-1-static-injectable}

零运行时开销的编译期依赖注入。

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

`inject Logger` 表达式在编译期解析。编译器会遍历注入器依赖图，按作用域（singleton / request / transient）装配好实例，并将已经构建完成的 `&Logger` 直接交给 `process`。

### 第 2 层：动态 `provide` / `using` {#level-2-dynamic-provide-using}

函数通过 `using` 声明其运行时依赖，调用方则通过 `provide` 选择具体的实现。对于上下文协议（context protocol），所提供的值必须实现该协议。泛型提供者可以通过其声明的约束条件来满足这一要求。

上下文可以使用 `unsafe fn` 声明操作。调用该操作或将其作为函数值获取时，需要处于 unsafe 块或 unsafe 函数体内。通过 `provide` 提供该上下文时，这一安全约束依然有效；同一提供者上的安全操作仍可从安全代码中调用。

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

在此例中，内层调用从 `Mirror` 读取数据；离开该代码块后，下一次调用又恢复从外层 `Local` 读取。如果向 `provide Store` 提供一个数字或带有不相关 `read` 方法的类型，会在编译期报错。

诸如 `context Storage { fn read(key: Int) -> Int; }` 这样的普通上下文会使用具体提供者上可访问的方法。编译器会针对该提供者的类型参数、接收者权限、参数与返回类型以及声明的依赖，逐一检查每个必需方法。

通过上下文别名发起的调用会使用在 `provide` 处选定的方法。在下例中，`lookup()` 在进入内层块前返回 `12`，在块内返回 `22`，离开块后再次返回 `12`；`scoped_reads()` 返回 `46`。

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

提供者可以是泛型类型的具体实例化。引入自身类型参数的方法（例如 `echo<T>(value: T) -> T`）在安装到普通上下文中时，可能会通过源码检查，但在字节码验证阶段失败。

提供者具有词法作用域。`provide Context = value;` 的生效范围持续到外围代码块结束；`provide Context = value in { ... }` 仅在该代码块体内生效。内层提供者会遮蔽外层值，并在退出时恢复外层值（包括提前 `return` 的情况）。同一作用域内的重复提供者以及未声明的上下文名称都会被编译器拒绝。

嵌套的命名函数会通过自身的 `using [...]` 声明依赖，或在其自身函数体内安装提供者。函数声明所在位置处于激活状态的提供者不会成为该函数契约的一部分；函数调用时使用的是调用点当前激活的提供者。

## 如何在两者之间选择 {#choosing-between-the-two}

| 适用静态 `@injectable` | 适用动态 `provide`/`using` |
|--------------------------|------------------------------|
| 单例 / 已知固定后端 | 请求级作用域或运行时选择 |
| 要求零运行时开销 | 可接受灵活的晚绑定 |
| 仅有一个合理实例的协议 | 存在多个可行实例的协议 |

两者可以混合使用。例如，`Database` 上下文可以按请求动态提供，而 `Metrics` 上下文可以是编译期单例。

## 上下文子句语法 {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // 必需的上下文
fn f_neg() using [A, !Network] { /* ... */ }       // 需要 A，禁止 Network
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // 条件上下文
fn f_tr()  using [A.readonly()] { /* ... */ }      // 经转换的能力
fn f_als() using [A as primary] { /* ... */ }      // 别名上下文
fn f_nam() using [db: Database] { /* ... */ }      // 命名绑定（标识符绑定）
```

完整文法允许上下文列表中出现五种条目：

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### 否定上下文 {#negative-contexts}

`!Ctx` 表示“本函数不得使用 `Ctx`，其调用的任何函数也不得使用 `Ctx`”。如果一个声明了 `using [!Ctx]` 的函数调用了 `using` 子句中包含 `Ctx` 的函数，就违反了该契约，编译器会报告如下错误：

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="编译器如何处理该违约"}
这是一项**错误**，会导致构建失败。`Verum.toml`（或历史小写文件名 `verum.toml`）中的 `[context] unresolved_policy` 控制严重级别：

| `unresolved_policy` | 退出码 | 诊断级别 | 消息输出 |
|---|---|---|---|
| 未设置（默认） | 非零 | error | 显示 |
| `"error"` | 非零 | error | 显示 |
| `"warn"` | 0 | warning | 显示 |
| `"allow"` | 0 | none | 静默 |

被排除的名称也必须是真实存在的上下文：`using [!Databse]` 会触发 `error<E605>: undefined context`，而不是被静默忽略，从而防止拼写错误被误认为有效保证。
:::

负向上下文排除的是已声明的运行时上下文（例如 `Network` 或 `Database`）；它们**不能**替代编译期纯度。请使用 `pure fn`（一种编译期计算属性）标记无副作用的函数，并使用负向上下文组来禁止特定的已注入运行时依赖：

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### 上下文组 {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

上下文组本质上就是命名列表，可以相互组合。

### 经转换的上下文 {#transformed-contexts}

`using` 条目可以在上下文上调用方法，此时函数体看到的是这些调用的**结果**，而非最初提供的上下文：

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

每个片段都是上下文上的普通方法，其实际降级（lowering）方式也正是如此：编译器取出提供的上下文，调用指定的转换方法，并将返回值安装为函数体作用域内的上下文。多个片段从左到右链式调用：

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

转换方法没有固定清单——上下文声明了什么方法就可以使用什么方法。因此转换的语义完全由声明它的上下文决定：上面的 `readonly()` 返回一个 `write` 为空操作或 panic 的 `Store`，语言本身并不会替你强制执行这一承诺。

:::info{title="上下文方法会在编译期受到检查"}
调用上下文未声明的方法会在编译期以 `error<E606>` 拒绝：

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### 命名与别名上下文 {#named-and-aliased-contexts}

写成 `Database as db` 或 `db: Database` 的上下文需求会绑定局部名称 `db`。通过该名称发起的调用会使用为所选上下文声明注册的提供者。

同一声明的两个别名指向同一个运行时槽位。若要同时提供两个相互独立的提供者，请为每个角色分别声明一个上下文。为同一声明嵌套使用 `provide` 会临时替换其提供者，并在退出作用域时恢复外层绑定。

### 条件上下文（特性开关） {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

在 `using [...]` 内部，`cfg.<flag>` 是由 `Verum.toml` `[features]` 支撑的编译期条件；在函数体内部，请使用 `@cfg(feature = "...")`（参见[属性 → 条件编译](/zh/docs/language/attributes#conditional-compilation-cfg)）。使用 `--features analytics_enabled` 编译会启用该条件能力；未启用时，既不要求提供该上下文，也不会生成相关代码。

条件还可以是：

- `identifier` —— 编译期常量。
- `cfg.identifier` —— 构建特性开关。
- `platform.linux`、`platform.windows` 等 —— 目标平台。
- `T: Bound` —— 类型约束条件。
- 以上条件的任意布尔组合（使用 `&&`、`||`、`!`、`(…)`）。

## 跨异步边界传播 {#propagation-across-async-boundaries}

上下文栈是**任务局部（task-local）**的。异步与结构化并发原语会保持它们：

- **`spawn`** 会克隆父任务的上下文栈。
- **`.await`** 会在挂起期间保留上下文栈。
- 生成器中的 **`for await`** 会在每次 yield 时保留上下文栈。
- **`nursery`** 会将上下文栈继承到子任务中。
- **通道（Channel）的 `send`/`recv`** *不会*传播上下文——通道是数据管道，而不是能力管道。

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // 继承 Database + Logger
        primary_flow(req).await
    }
}
```

## 上下文协议 {#context-protocols}

`context protocol` 既是协议（类型可以实现它），也是上下文（函数可以请求它）。正是这种双重角色，使得 `Logger` 可以同时出现在 `implement Logger for Console {}` 和 `using [Logger]` 中。

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

等价的类型定义形式是 `context type Clock is protocol { ... };`。这两种形式保留相同的泛型参数、关联类型、约束条件和上下文方法契约。普通的上下文记录不是协议，不能作为 `implement` 声明中的协议；反过来，未带 `context` 声明的普通约束协议也不能在 `using [...]` 子句中请求。上下文协议的方法既可以直接调用，也可以绑定为方法值。

重命名挂载会保留所选协议的身份。通过其 `using` 绑定发起的调用会检查声明的参数与返回类型，包括该方法所需的任何额外上下文。导入一个类型并不会连带挂载其字段所使用的类型或上下文；请在自己的源码中显式挂载所使用的每一个名称。

## 元上下文——编译期镜像 {#meta-contexts-the-compile-time-mirror}

上下文系统也延伸到了编译期编程：`meta fn` 函数使用与运行时函数**完全相同的 `using [...]` 语法**声明其能力，但这些上下文由编译器提供，并在编译期执行，零运行时开销。

```verum
// 运行时上下文——在调用点显式指定提供者
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// 元上下文——提供者是编译器，隐式提供
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

语言内置了十四个元编程专用上下文：`BuildAssets`、`TypeInfo`、`AstAccess`、`CompileDiag`、`MetaRuntime`、`MacroState`、`CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph`、`MetaBench`、`StageInfo`、`Hygiene`。像 `MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` 这样的复合组对应运行时上下文的 `using WebRequest = [...]` 模式。完整的 API 界面请参阅 **[标准库 → meta](/zh/docs/stdlib/meta)**。

## 上下文在何处被擦除 {#where-contexts-are-erased}

静态提供的上下文（通过编译期解析的 `@injectable`，或在单态化调用图中的 `provide`）会被**完全擦除**——生成的代码会直接调用具体函数。

动态提供的上下文每次访问的开销为从任务局部存储中加载一次指针（约 5–30 ns）。

## 上下文*不是*什么：刻意选择的代数效应替代方案 {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Verum 的上下文系统是**基于能力的依赖注入（capability-based dependency injection）**，而不是代数效应系统。这一区分是有意识的设计抉择，由于这两种机制经常被混为一谈，值得展开说明。

### 效应系统的传统 {#the-effect-system-tradition}

在 **Koka**、**Effekt**、**Eff**、**Frank** 和 **OCaml 5** 等语言中，与外部世界的所有交互（日志、I/O、非确定性、可变状态、异常）都被建模为一种*效应操作（effect operation）*，由外围的*处理程序（handler）*进行解释。处理程序可以用某个值恢复被挂起的计算、中止它、多次运行它（以支持非确定性搜索），或与其他处理程序组合以叠加不同的解释。这用单一而优雅的机制统一了依赖注入、异常处理、协程、生成器、事务性状态以及逻辑编程。

```koka
// Koka —— 将 Logger 作为代数效应
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // 这里可能会挂起！
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // 由处理程序决定如何执行
  }
  greet("world")
}
```

### 为什么 Verum 不采用这种方式 {#why-verum-does-not-do-this}

效应操作并非普通的函数调用。原则上，一次操作可能捕获自身的续延（continuation），因此每个调用点都必须按“可能发生栈切换”来编译。Koka 的证据传递变换（evidence-passing transform）、Effekt 的能力传递风格以及 OCaml 5 基于纤程（fibre）的运行时都在尽力降低这一开销，但即便某个操作从未真正恢复续延，全功能效应机制的代价也依然存在。

驱动 Verum 设计的经验观察是：在真实代码中，**绝大多数“有效应的”操作其实就是普通的依赖注入**。“给我一个 `Logger`。”“给我一个 `Database`。”“给我一个 `Clock`。”这些调用并不需要捕获续延；它们需要的是虚表分发，以及在测试中能够被模拟替换的能力。

### Verum 所做的权衡 {#the-tradeoff-verum-makes}

Verum 的上下文系统用每一位系统程序员都已经熟悉的机制来满足这一最常见的需求：

| 维度                  | 代数效应（Koka、Effekt、OCaml 5）              | Verum 上下文（`using [...]`）                      |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **表达能力**          | 处理程序可以 `resume`、`abort`、多次恢复       | 普通虚表分发；不支持续延恢复                        |
| **编译方式**          | 证据传递 / CPS / 纤程栈切换                    | 基于任务局部存储的虚表分发                          |
| **单次调用开销**      | 即使平凡操作也需数十纳秒                       | 动态约 5–30 ns，单态化后为零开销                    |
| **成本模型**          | 每次效应操作都可能挂起                         | 函数调用成本，与操作次数无关                        |
| **测试方式**          | 替换处理程序                                   | 替换提供者（`provide X = mock`）                    |
| **与异步的交互**      | 效应涵盖异步                                   | 异步与上下文正交，干净组合                          |
| **心智模型**          | 学习处理程序代数 / 自由单子                    | “就是具备语言级语法的依赖注入”                      |

对于其余 **5%** 真正需要重新解释控制流的情况——非确定性搜索、概率编程、回溯解析器、证明搜索——Verum 提供了元编程、策略组合子以及显式续延（`async`/`await`、协程风格的生成器）。这些特性都不会给程序中的每一个普通函数强加运行时开销。

### 这在实践中的意义 {#what-this-means-in-practice}

- **`Logger.info` 调用是一次虚表分发**，而不是挂起点。
- **上下文提供者通过词法作用域组合**，而不是通过堆叠的处理程序。
- **向函数签名添加上下文不会改变其 ABI**（除了增加一项能力要求外）；生成的代码路径保持相同的形状。
- **编译期与运行时依赖注入共享同一套语法界面**——均使用 `using [...]`。效应系统不会以这种方式统一编译期元编程与运行时依赖注入。

如果你来自 Koka 或 OCaml 5，需要调整的心智模型是：**Verum 的上下文是刻意做减法的**。你放弃了 `resume`，但换来了一个随着程序规模增长依然保持平坦的成本模型、将上下文栈传递给 `spawn` 即可自然工作的能力，以及完整的依赖注入代数——而无需像缺乏语言级 DI 机制的语言那样在外部叠加一层繁琐的框架仪式感。

## 语法 {#grammar}

节选自[文法参考](/zh/docs/reference/grammar-ebnf)：

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## 综合示例——装配一个 Web 服务 {#worked-example-wiring-a-web-service}

典型的顶层入口点会一次性分层装配所有上下文。下面展示的是一个结构示意，而非可独立运行的完整程序：`ConsoleLogger`、`PrometheusMetrics`、`HttpServer`、`Request`/`Response` 和 `ok_response` 需要由应用自行提供——`core` 提供了 `PgConfig`、`PgAdapter`、`LogLevel` 以及 `SystemClock`（通过 `core.database.sqlite.native.l0_vfs.clock.system_clock()`）。

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

多绑定形式的 `provide` 接收逗号分隔的绑定列表以及一个**强制的代码块**——这些绑定仅在该块的作用域内有效。单个绑定可以使用 `provide X = v;` 使其持续到外围作用域结束，也可以使用 `provide X = v { ... }`。

`handle` 函数在签名中声明了它所需的每一项能力。在未声明所需能力（或未通过 `provide` 提供）的情况下调用上下文操作或需要上下文的函数，编译器会以 `error<E613>: context 'Database' used but not declared in function signature` 拒绝。

该能力义务会向上传播。在未声明任何上下文的函数中调用 `handle(req)` 会被拒绝：

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

声明*其他*上下文也无法蒙混过关——编译器检查比对的是上下文名称，而不是仅仅检查是否存在 `using` 子句。因此，无法通过将调用包裹在另一个函数中来丢失能力约束，这正是“无隐式状态”真正具有约束力的体现。

在测试中则可以直接换入模拟实现（mock）：

```verum
@test
async fn test_handler() {
    // 同时提供多个上下文：逗号分隔的绑定，共用一个代码块。
    // `in` 仅用于限定单个绑定的作用域，不能链式串联。
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="这四个之中哪些由标准库提供，哪些由你编写"}
`core/` 提供了标准运行时上下文——`Logger`、`Clock`、`Database`、`Metrics` 以及另外五个在 `core/context/standard.vr` 中，外加 `core/context/random.vr` 中的 `Random`（以及 `core/` 其余模块中的 24 个领域与元上下文）——以及上述测试替身中的一个：`NullLogger`（`core/base/log.vr`）。其余三个需要由你针对自己的应用数据模式自行定义：

```verum
// 示例中换入的这三个类型由测试代码自行声明，而非来自 core。
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

无需模拟框架，无需依赖注入容器。上下文是声明的能力接口（而非普通的值类型）；`provide` 为词法作用域绑定具体实现，其余验证工作全部由编译器完成。

完整构建示例请参阅 [HTTP 服务教程](/zh/docs/tutorials/http-service)。

## 延伸阅读 {#see-also}

- **[标准库 → context](/zh/docs/stdlib/context)** —— `Provider`、`Scope` 与 `ContextError` 类型。
- **[异步与并发](/zh/docs/language/async-concurrency)** —— 上下文如何在任务间流动。
- **[架构 → 执行环境 (θ+)](/zh/docs/architecture/execution-environment)** —— 上下文如何与内存 / 恢复 / 并发模型交互。
- **[架构 → 运行时层级](/zh/docs/architecture/runtime-tiers)** —— 运行时如何实现任务局部存储。
- **[HTTP 服务教程](/zh/docs/tutorials/http-service)** —— HTTP 服务中端到端的上下文注入与模拟测试。
- **[实践指南 → 共享状态](/zh/docs/cookbook/shared-state)** —— 何时适合用 `Mutex` 包装上下文。