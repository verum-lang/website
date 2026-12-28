---
sidebar_position: 3
title: 最佳实践
description: 标准库与生产级 Verum 代码共同遵循的设计模式。
locale: "zh"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/zh/docs/guides/best-practices"
---

# 最佳实践 {#best-practices}

经验丰富的开发者共同沉淀出的惯用法与组织原则。简明、明确，并附带理由。

## 快速开始 {#quick-start}

使用简短的精化类型（`PositiveLimit`）对边界不变量建模，返回带类型的领域错误和类型（`ParseFailure`），并在不触发 panic 的情况下显式处理错误：

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## 问题到 Verum 惯用法对照表 {#problem-to-idiom}

| 问题 | 惯用 Verum 构造 | 延伸阅读 |
|---|---|---|
| 在边界处强制执行领域不变量 | 精化类型（`Int { self > 0 }`）+ 新类型 | [实战配方 → 精化类型](/zh/docs/cookbook/refinements) |
| 清晰传播带类型的错误 | `Result<T, E>` + `?` + `throws(...)` | [语言特性 → 错误处理](/zh/docs/language/error-handling) |
| 注入可模拟的 DB / Logger / Clock | `context` + `using [...]` + `provide` | [语言特性 → 上下文系统](/zh/docs/language/context-system) |
| 运行并发任务并保证清理 | `nursery { spawn ... }` + `join_all` | [标准库 → `core.async`](/zh/docs/stdlib/async) |
| 无需生命周期注解即可安全维护共享状态 | `&T`（CBGR）、`&checked T`、`Mutex<T>`、`Shared<T>` | [实战配方 → 引用](/zh/docs/cookbook/references) |
| 系统化地测试定律与边界情况 | `tests/` 下的 `@test`、`@test_case`、`@property` | [工具链 → 测试](/zh/docs/tooling/testing) |
| 穷尽式证明关键不变量 | `requires` / `ensures` / `invariant` + `verum verify` | [验证 → 契约](/zh/docs/verification/contracts) |

## 先对领域建模，再对数据建模 {#model-your-domain-then-your-data}

Verum 为你提供了精化类型、和类型、记录类型与新类型（newtype）。在塑造新领域模型时，按以下顺序选用：

1. **精化类型**用于刻画不变量：
   `type Port is Int { 1 <= self && self <= 65535 };`、
   `type NonEmpty<T> is List<T> { self.len() > 0 };`。
2. **和类型**用于刻画必须穷尽处理的分支选项：
   `type Outcome is Success(Data) | Failure(Reason);`。
3. **记录类型**用于打包具名字段：
   `type User is { id: UserId, name: Text, email: Text };`。
4. **新类型**用于区分结构相同但语义不同的基础类型：
   `type UserId is (Int) { self > 0 };`。

如果新类型就能胜任，就不要直接使用裸 `Int` / `Text`。

## 让无效状态无法表示 {#make-invalid-states-unrepresentable}

编译器只能阻止你在类型中明确表达出来的错误。用类型级编码替代防御性运行时检查：

```verum
// 较弱 —— 每个调用方都必须记得自行检查
fn process(user: User, is_authenticated: Bool) { ... }

// 较强 —— 类型本身就表明检查已完成
fn process(user: AuthenticatedUser) { ... }
```

## 保持精化谓词简短 {#keep-refinements-small}

简短且可判定的谓词只需 SMT 求解器耗费几毫秒；而包含量词、字符串操作和跨参数引用的复杂谓词可能需要数秒。如果精化条件不断膨胀，请提取为一个具名的纯辅助谓词——这样可以复用证明片段并加快求解速度。

## 从 `@verify(static)` 起步，按需升级 {#start-with-verify-static-upgrade-where-it-pays}

`application` 与 `systems` 配置文件默认采用 `@verify(runtime)`（而当你调用 `verum verify` 时，`[verify].default_strategy` 默认为 `"formal"`），因此在需要不依赖 SMT 的快速编译期数据流/CBGR 检查时，请显式启用 `@verify(static)`。对于契约真正涉及数值推演的函数，请使用 `@verify(formal)`；对于安全攸关的代码（密码学、协议不变量、内核），则使用 `@verify(thorough)`。

## 优先采用结构化并发 {#prefer-structured-concurrency}

任何应当在调用方返回前完成的 `spawn`，都应放在 `nursery` 内。即发即弃型任务（指标上报器、长驻循环）应归属 `Supervisor` 管理。裸 `spawn` 仅适用于生命周期极短、“现在去执行、无需关心结果”的工作。

## 将上下文写入类型签名 {#make-contexts-part-of-the-type-signature}

如果你的函数使用了 `Database`，请显式声明：`using [Database]`。不要将其隐藏在“全局配置”背后。编译器会自动将该声明跨 `spawn` 与 `.await` 传播；测试时无需任何 mocking 框架即可直接 `provide` 一个模拟实现。

使用 `using Name = [...]` 将常用集合分组：

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## 优先使用 `&T`，其次 `&checked T`，最后 `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **默认使用 `&T`。** 逃逸分析会提升其中绝大多数引用。
- **仅当连 `< 15 ns` 的 CBGR 检查也至关重要**且你希望编译器证明可以跳过检查时，显式请求 `&checked T`。
- **仅当需要 FFI 或底层原语时才使用 `&unsafe T`**，并务必附上 `// SAFETY: ...` 注释。

## 返回 `Result<T, E>`，并使用 `?` 传播错误 {#return-result-propagate-with}

不要对可恢复错误触发 panic。在遇到无效输入时直接 panic 的库，远不如返回 `Result` 的库易于组合。

## 在库边界使用带类型的错误和类型 {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

调用方可以精确地进行 `match`；下游实现变更也不会破坏调用处的错误处理。

## 使用 `Maybe` 替代哨兵值 {#embrace-maybe-over-sentinel-values}

作为占位值，`Maybe.None` 比 `-1`、`""` 或 `List.new()` 清晰得多。编译器会强制你处理缺失情形，而哨兵值极易腐化出错。

## 保持函数简短；果断拆分提取 {#keep-functions-short-extract-ruthlessly}

Verum 详尽的类型签名会让冗长的函数变得笨重。这其实是一种有意为之的特性——它促使你拆分为小巧、可组合的单元。追求契约清晰明确的函数，让类型系统本身成为文档。

## 优先使用迭代器而非索引循环 {#prefer-iterators-to-index-based-loops}

```verum
// 不要这样写
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// 应该这样写
for x in xs.iter() {
    process(x);
}
```

迭代器易于组合、具备边界安全性，且无需重构即可切换至并行或惰性变体。

## 将 `@test` 测试套件统一组织在 `tests/` 下 {#write-test-near-the-code-under-test}

`verum test` 会递归发现 `tests/` 目录下 `.vr` 文件中的顶层 `@test`、`@test_case` 与 `@property` 函数（`src/` 内部的内联 `@cfg(test)` 模块不会被 `verum test` 发现）。请在 `tests/` 中镜像 `src/` 的模块结构——例如 `src/date.vr` 对应 `tests/date_test.vr`——这样既能轻松定位单元测试，又不会把仅限测试的辅助代码混入生产源码。

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## 为具有代数性质的功能编写属性测试 {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Verum 的测试运行器内置了基于属性的测试。请用它来验证数据结构不变量、解析器往返一致性，以及任何规范可表达为数学恒等式的逻辑。

## 保持 `@bench` 测试套件聚焦 {#keep-bench-harnesses-focused}

`verum bench` 会发现 `benches/`、`tests/` 与 `src/` 下的零参数 `@bench` 函数（将它们放在 `benches/` 中可以将基准测试配置与库代码分离开来）：

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

使用 `verum bench` 运行。确保基准测试有意义：除非你专门要测量构造函数的开销，否则不要让基准测试比较大量构造对象的代码。

## 文档是一等交付物 {#documentation-is-a-first-class-deliverable}

为每个 `public` 项编写 `///` 文档注释。当函数签名不能自明其意时，附上一个简短示例。文档生成器（`verum doc`）会将它们提取并构建为可浏览的站点。

## 组织 cog 包结构 {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # 公开 API 重导出
│   ├── types.vr           # 核心类型
│   ├── parser.vr          # 每个文件聚焦一个概念
│   ├── serde.vr
│   └── internal/          # 非公开辅助模块
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## 命名风格——按词性优先级 {#naming-surface-in-order}

1. **名词** —— `User`、`Request`、`Connection`。
2. **形容词** —— `Sorted<T>`、`Validated`、`NonEmpty<T>`。
3. **动词** —— `process`、`validate`、`connect`。
4. **副词**（罕用） —— `eagerly_collect`、`lazily_map`。仅在同时保留低开销与高开销两种变体且均有必要时使用。

## 不要过度参数化 {#don-t-over-parameterise}

一个接收 `Collection<Display + Hash + Ord>` 的函数往往承担了过多职责。在多态真正带来收益之前，倾向于使用具体类型。当你至少有两个具体调用方时再引入泛型。

## 先性能剖析，再做优化 {#optimise-after-profiling}

`verum profile` 和 `verum bench` 才是你的事实依据。在测量之前不要过早手写微优化——CBGR（基于能力与代际的引用）逃逸分析的效果往往出人意料地好，而 LLVM 更是如此。两者的结合常常胜过手写的“高速”代码。

## 另请参阅 {#see-also}

- **[代码风格指南](/zh/docs/guides/style-guide)** —— 更底层的编码细则。
- **[精化类型模式](/zh/docs/cookbook/refinements)**。
- **[Nursery](/zh/docs/cookbook/nursery)**。
