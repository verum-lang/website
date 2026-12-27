---
sidebar_position: 5
title: "语言导览"
description: "十分钟速览 Verum —— 类型、协议、精化类型、引用、上下文、并发、验证与元编程。"
locale: "zh"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/zh/docs/getting-started/tour"
---

# 语言导览 {#language-tour}

十分钟，十一项核心特性，直击重点。这是一次快速的语法概览 —— 每段代码都是真实的 Verum 语法，而非伪代码，不过后面几节为了聚焦单一特性做了精简。

## 30 秒快速上手 {#try-it-in-30-seconds}

将这段独立程序复制到 `tour.vr` 中并运行 `verum run --interp tour.vr`：

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

请将下方十一节视为导览地图；点击页面末尾链接的对应章节，即可查看每项特性的完整可运行版本。

## 1. 类型与函数 {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` 声明一个记录类型。
- 函数体即表达式；最后一个表达式的值作为返回值。
- 返回表达式末尾不加分号。

## 2. 和类型 {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` 声明一个和类型。
- `Heap<T>` 表示拥有所有权的堆分配。`Tree<T>` 是自引用类型，因此需要间接引用。
- 使用 `match` 匹配和类型，并支持通配字段绑定 `..`。

## 3. 泛型与协议 {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` 定义接口协议。
- `implement<T: Bound> P for X { ... }` 为类型提供协议实现。
- `&Self` 是接收者类型；没有 `self:` 那样的冗余语法噪声。

## 4. 精化类型 {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT 自动消解结果上的精化约束
}
```

精化谓词是类型的组成部分。当值从未受约束类型流入精化类型时，它们会在边界处接受检查；一旦证明成功，运行时便会将其擦除。SMT 能力路由器（`verum_smt::SmtBackendSwitcher`）会根据谓词所涉及的理论组合选择后端 —— 单一适配器或组合求解器阵列。

## 5. 三层引用 {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* < 15 ns 目标 CBGR 检查 */ }
fn proven (x: &checked T) { /* 0 ns —— 由编译器证明安全 */ }
fn escape (x: &unsafe T)  { /* 0 ns —— 需人工提供安全证明 */ }
```

从 `&T` 起步，然后进行性能剖析。当逃逸分析证明某个引用不可能悬垂时，将其提升为 `&checked T`。仅当你面对编译器无法验证的义务且愿意通过人工审查履行该义务时，才使用 `&unsafe T`。CBGR（基于能力与代际的引用）检查位于 `verum_cbgr` 中，设计预算为 `< 15 ns`。

## 6. 显式上下文 {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

没有全局状态，没有 `@Autowired`。上下文在函数签名中显式声明，沿调用图传播，并在静态解析确定后被擦除。

## 7. 异步与结构化并发 {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` 与 `.await`。
- `nursery { ... }` 是一个结构化并发作用域：在 `nursery` 返回之前，所有派生出的任务都会被 join 或取消。
- 上下文会自动跨 `spawn` 流动。

## 8. 验证 {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` 用于声明后置条件。
- `invariant` 与 `decreases` 使循环能够自动完成消解验证。
- `@verify(formal)` 请求 SMT 级别的形式化验证。Verum 沿着单调递增的阶梯提供了 **13 种验证策略** —— `runtime`、`static`、`fast`、`complexity_typed`、`formal`、`proof`、`thorough`、`reliable`、`certified`、`coherent_static`、`coherent_runtime`、`coherent` 和 `synthesize` —— 外加受审计追踪的 `assume` 逃逸舱门（使用 `verum audit --proof-honesty` 检查证明与公理清单，使用 `verum audit --framework-axioms` 检查外部公设）。参阅[渐进式验证](/zh/docs/verification/gradual-verification)。

## 9. 依赖类型与定理 {#9-dependent-types-and-theorems}

依赖类型允许类型依赖于值，而 `theorem` 声明则让你能够与普通代码并列陈述并检查代数性质：

```verum
/// 依赖对（Σ-类型）：长度索引的向量。
type SizedVec is n: Int, data: [Int; n];

/// 依赖函数（Π-类型）：返回类型依赖于参数的值。
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Σ-类型（`n: Int, data: [Int; n]`）与 Π-类型（`[Int; n]`）可与精化类型和普通泛型共存。
- `requires` / `ensures` 直接将可检查的契约附加到函数和定理上。
- `proof by ...` 调用内置策略 —— 包括 `trivial`、`assumption`、`contradiction`、`intro`/`intros`、`exact`、`apply`、`simp`、`unfold`、`rewrite`、`omega`、`ring`、`field`、`induction`、`cases`、`blast`、`auto`、`smt`，以及更高层的领域策略（`cubical`、`category_simp`、`category_law`、`descent_check`）。参阅[策略目录](/zh/docs/reference/tactics)。

## 10. 元编程 {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` 为 `Clone`、`PartialEq`、`Eq`、`Hash` 以及（对于非空记录）`Ord` 和 `Default` 生成确定性的协议实现。参阅[派生实现](/zh/docs/language/meta/derives)。
- `meta fn` 在编译期以相同的 Verum 语法和类型系统运行；`quote { ... }` 卫生地构造 AST 片段。
- 内置编译期元函数（`@file()`、`@line()`、`@stringify(...)`、`@const(...)`、`@cfg(...)`）统一使用 `@` 前缀 —— 绝不使用 Rust 风格的 `!`。

## 11. 可信内核 {#11-the-trusted-kernel}

所有证明工作 —— 策略、SMT 消解、立方体归约（cubical reductions），以及显式引用的 `@framework(id, "citation")` 公理 —— 都会生成由 `verum_kernel` 检查的证明项；`verum_kernel` 是 LCF 风格的内核，也是 Verum 技术栈中**唯一**的可信检查器。它严格控制在单人审阅 / 单次会话可审计的规模预算内，并附带全面的 lib 测试套件来锚定每条类型规则。

```bash
$ verum audit --framework-axioms    # 枚举所有假设的外部公理
$ cargo test -p verum_kernel        # 重新运行可信内核测试套件
```

可信内核之外任何地方的 bug 都只会表现为“拒绝有效程序”或“证书回放失败”，绝不会表现为“错误定理被接受”。参阅**[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)**。

## 深入探索：形式化证明与立方体 HoTT {#going-deeper-formal-proofs-cubical-hott}

当你熟悉了日常的 Verum（记录、协议、精化类型、上下文以及 `requires` / `ensures` 契约）后，只要领域有需要，便可以随时启用更深层的形式化验证能力：

- **[形式化证明](/zh/docs/verification/proofs)** —— 结构化归纳、演算链（`calc`）、`have` / `show` 步骤以及自定义策略。
- **[立方体类型论与 HoTT](/zh/docs/verification/cubical-hott)** —— 路径类型（`HottPath<T>(a, b)`）、`transport`、`hcomp` 以及用于高阶等式推理的计算泛等性（computational univalence）。
- **[框架公理](/zh/docs/verification/framework-axioms)** —— 带引用标注的外部数学公设，可通过 `verum audit --framework-axioms` 进行审计。

## 接下来去哪里 {#where-to-next}

上述每项特性都有对应的专门章节：

- **心智模型与对照速查**：[/docs/getting-started/mental-model](/zh/docs/getting-started/mental-model)
- **类型系统**：[/docs/language/types](/zh/docs/language/types)
- **精化类型**：[/docs/language/refinement-types](/zh/docs/language/refinement-types)
- **依赖类型**：[/docs/language/dependent-types](/zh/docs/language/dependent-types)
- **引用与内存模型**：[/docs/language/memory-model](/zh/docs/language/memory-model)
- **上下文系统**：[/docs/language/context-system](/zh/docs/language/context-system)
- **异步与并发**：[/docs/language/async-concurrency](/zh/docs/language/async-concurrency)
- **渐进式验证**（13 种策略 + `assume`，双层分发）：[/docs/verification/gradual-verification](/zh/docs/verification/gradual-verification)
- **形式化证明**：[/docs/verification/proofs](/zh/docs/verification/proofs)
- **立方体类型论与 HoTT**：[/docs/verification/cubical-hott](/zh/docs/verification/cubical-hott)
- **框架公理**（可信边界）：[/docs/verification/framework-axioms](/zh/docs/verification/framework-axioms)
- **可信内核**（LCF 风格 TCB）：[/docs/architecture/trusted-kernel](/zh/docs/architecture/trusted-kernel)
- **元编程**：[/docs/language/meta/overview](/zh/docs/language/meta/overview)
