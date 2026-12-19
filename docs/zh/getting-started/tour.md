---
sidebar_position: 3
title: 语言导览
description: "Verum 文档：语言导览。"
locale: "zh"
canonicalId: "getting-started/tour"
canonicalSha256: "ba56cf3486f03693"
slug: "/zh/docs/getting-started/tour"
---

# 语言导览 {#language-tour}

十二分钟，十二项特性，不掺水分。这是一份快速语法概览——每段代码都是真实的 Verum 语法，而非伪代码，但为突出当前介绍的特性，部分示例刻意做了精简（例如异步示例省略了其辅助类型定义）。请将本页视为一张导览地图，而非可直接复制粘贴的代码来源；需要完整、可运行的版本时，请查阅各节对应的专题章节。

## 1. 类型与函数 {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` 声明一个记录类型。
- 函数体本身即表达式，最后一个表达式的值将作为返回值。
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
- `Heap<T>` 表示独占所有权的堆分配。`Tree<T>` 是自引用类型，因此需要通过间接引用来表达。
- 使用 `match` 对和类型进行模式匹配，并支持通配字段绑定 `..`。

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
- `&Self` 用作接收者类型，无需冗余的 `self:` 标注。

## 4. 精化类型 {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT 消解结果上的精化约束
}
```

精化谓词本身就是类型的一部分。当值从无约束类型流入精化类型时，系统会在边界处进行检查；一旦证明通过，这些检查将在运行时完全擦除。SMT 能力路由器（`verum_smt.BackendSwitcher`）会根据谓词所涉及的理论组合，选择单个适配器或组合求解器作为后端。

## 5. 三层引用 {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* 1.2–1.7 ns CBGR 检查（实测） */ }
fn proven (x: &checked T) { /* 0 ns —— 编译器已验证 */ }
fn escape (x: &unsafe T)  { /* 0 ns —— 由你保证其安全 */ }
```

开发时优先使用 `&T`，再根据性能分析结果优化。当逃逸分析证明某个引用不可能悬垂时，可将其提升为 `&checked T`。仅当你面对编译器无法自动验证的安全义务，且愿意通过人工审查自行履行时，才应使用 `&unsafe T`。CBGR（基于能力与代际的引用）检查位于 `verum_cbgr` 中，对照 15 ns 的设计目标，当前实测开销为 1.2–1.7 ns。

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

fn handle(req: Request) -> Response;
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

没有全局隐式状态，也没有 `@Autowired`。上下文在函数签名中显式声明，沿调用图传播，并在静态解析完成时被擦除。

## 7. 异步与结构化并发 {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        handles.iter().map(|h| h.await).collect()
    }
}
```

- `async fn` 与 `.await`。
- `nursery { ... }` 是一个结构化并发作用域：所有派生出的任务都必须在 `nursery` 返回前完成汇合（join）或被取消。
- 上下文会自动跨 `spawn` 边界传播。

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

- `where ensures ...` 定义后置条件。
- `invariant` 和 `decreases` 使循环能够自动完成证明消解。
- `@verify(formal)` 请求 SMT 级别的形式化验证。

## 9. 依值类型与立方 HoTT {#9-dependent-types-and-cubical-hott}

```verum
/// 依值对：带长度索引的列表。
type Vec is n: Int, data: [Int; n];

/// 依值函数：返回类型取决于参数的值。
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

/// 来自立方 HoTT 的路径类型——命题相等即是一种类型。
mount core.math.hott.{ HottPath, refl, I };

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}
```

Σ 类型（`n: Int, data: [Int; n]`）、Π 类型（其中 `n` 为值的 `[Int; n]`）以及路径类型（`HottPath<T>(x, y)`——从 `x` 到 `y` 的路径类型）与精化类型及表层语言的其余部分和谐共存。证明内核的 HoTT 层（`Transport`、`HComp`、`Glue`）已对接至 `verum_smt.cubical_tactic` 中的归约规则。

:::caution{title="路径类型部分尚无法编译"}

上面的 `HottPath` / `refl` / `I` 代码块展示的是预期表层语法，目前还不是可运行的示例。若原样复制到文件中运行，会在类型检查阶段中止：

```
error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
  --> main.vr:8:5
 7 │ fn same_value<T>(x: T) -> HottPath<T>(x, x) {
 8 │     refl(x)
   │     ^^^^^^^
```

**问题出在随附发行的标准库，而非语言特性本身。** 在你自己的文件中写出相同形式的代码是可以编译并运行的：

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }
```

请将其视为*观察操作码运作*的途径，而非已经完备可用的路径类型：`let x: Int = myrefl(7);` 同样会被接受并运行——打印出 `nil`，而不是 `7`。（普通类型会拒绝相同的代码：对一个 `Wrapped` 记录类型写 `let x: Int = wrap(7);` 会报错 `expected 'Int', found 'Wrapped'`。）类型推断目前没有针对这些名称的处理分支，因此声明的返回类型从未与函数体进行校验——这正是导入版本报错的同一处缺失，只不过本地版本静默通过，而导入版本显式报错。

（上述代码编译时会在每个 `@builtin_*` 处产生 `warning<E0410>: unknown meta-function`——解析器的已知元函数名录尚未录入这些名称——但仍可继续运行。）

真正失败的是归档后的 `core.math.hott.refl`，其记录的返回类型变成了 `Unit`：直接用 `let x: Int = refl(7);` 测试它时，得到的错误便是 `expected 'Int', found 'Unit'`。其余机制均已就位——代码生成已将 `@builtin_*` 调用绑定到 `CubicalExtended` VBC（Verum 字节码）子操作，解释器实现了其中十二个子操作，而 `verum_smt.cubical_tactic` 也能够对这些类型进行推理。

同一代码块中的 Σ 类型、Π 类型、`Vec` 和 `replicate` 不受影响，均可正常运行。

此限制仅涉及归档后的 `core.math.hott.refl` 签名；仅凭源码中的声明尚无法确保导入时的返回类型得以保留。

:::

## 10. 框架公理 {#10-framework-axioms}

```verum
mount core.math.frameworks.lurie_htt.{ Site, sheafification_is_infinity_topos };
//                                            ^ 未在 core/ 中任何位置声明。
//                                              `Site` 是真实存在的；该公理名称不是。

/// 一个将 Lurie HTT 6.2.2.7 作为可信公设调用的定理。
/// 该依赖会在 `verum audit --framework-axioms` 中自动显现。
theorem sheaf_topos_on_bures<C: Site>(c: C) -> Bool
    requires c.is_presentable()
{
    proof by {
        apply sheafification_is_infinity_topos;
    }
}
```

`@framework(identifier, "citation")` 用于标记依据外部数学文献（Lurie HTT、Schreiber DCCT、Connes 重构定理、Petz 分类、Arnold–Mather 突变理论、Baez–Dolan 相干性）确立的公理。六个标准库包共随附了 36 条带引文标注的公理。运行 `verum audit --framework-axioms` 即可枚举任意证明语料库的可信边界——绝无隐藏公设。

## 11. 元编程 {#11-metaprogramming}

```verum
@derive(Eq, Ord, Hash, Debug, Clone)
type Version is { major: Int, minor: Int, patch: Int };

meta fn repeat(n: Int, body: TokenStream) -> TokenStream {
    quote { for _ in 0..${n} { ${body} } }
}

fn warmup() {
    @repeat(3, { print("warming"); })
}
```

- `@derive(...)` 生成具有可见、确定性展开结果的实例。
- `meta fn` 在编译期运行；`quote { ... }` 以卫生宏方式构建 AST。

## 12. 可信内核 {#12-the-trusted-kernel}

上述所有机制——策略、SMT 消解、立方归约、框架公理、derive 生成代码——最终都会产出一个证明项。该证明项将由 `verum_kernel` 重新检验；这个 LCF 风格的证明内核是 Verum 技术栈中**唯一**的可信检查器。它严格控制在单人评审 / 单次会话可审计的体量预算之内，并配备了详尽的库测试套件来锁定每一条类型规则。

```bash
$ verum audit --framework-axioms    # 枚举可信边界
$ cargo test -p verum_kernel        # 重新运行 TCB 测试套件
```

内核之外任何位置的缺陷只会表现为“拒绝了合法程序”或“证书回放失败”，绝不会表现为“错误定理被接受”。请参阅 **[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)**。

## 下一步 {#where-to-next}

上述每项特性都有对应的专题章节：

- **类型**：[/docs/language/types](/zh/docs/language/types)
- **精化类型**：[/docs/language/refinement-types](/zh/docs/language/refinement-types)
- **依值类型**：[/docs/language/dependent-types](/zh/docs/language/dependent-types)
- **引用与内存**：[/docs/language/memory-model](/zh/docs/language/memory-model)
- **上下文系统**：[/docs/language/context-system](/zh/docs/language/context-system)
- **异步**：[/docs/language/async-concurrency](/zh/docs/language/async-concurrency)
- **渐进式验证**（9 种策略，2 层分发）：[/docs/verification/gradual-verification](/zh/docs/verification/gradual-verification)
- **立方类型论与 HoTT**：[/docs/verification/cubical-hott](/zh/docs/verification/cubical-hott)
- **框架公理**（可信边界）：[/docs/verification/framework-axioms](/zh/docs/verification/framework-axioms)
- **可信内核**（LCF 风格 TCB）：[/docs/architecture/trusted-kernel](/zh/docs/architecture/trusted-kernel)
- **元编程**：[/docs/language/meta/overview](/zh/docs/language/meta/overview)
