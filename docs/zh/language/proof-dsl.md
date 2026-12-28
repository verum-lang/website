---
sidebar_position: 27
title: 证明 DSL
description: "Verum 中的定理、引理、策略与演算式证明。"
locale: "zh"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/zh/docs/language/proof-dsl"
---

# 证明 DSL {#the-proof-dsl}

Verum 的证明 DSL 是超越精化类型与 `ensures` 子句的语言级
形式化验证表层。它允许你直接在源码中陈述并证明定理、
编写自定义策略，并提取可由机器检验的证书。

本页文档介绍 `theorem`、`lemma`、`axiom`、`corollary`、`tactic`、
`calc` 以及结构化证明（`have`/`show`）的语法与语义。策略目录见
**[reference/tactics](/zh/docs/reference/tactics)**。引擎如何选择后端
见 **[verification/smt-routing](/zh/docs/verification/smt-routing)**。

:::caution{title="tactic 主体会被解析但不会接受检查"}

名称解析与类型检查不会进入 `tactic` 主体。下面同样的两行代码
在 `fn` 中会被拒绝，而在 `tactic` 中则会被接受：

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // 通过，rc=0
    let best: Int = "not an int";                 // 通过，rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>，rc=101
}
```

仅语法损坏会被捕获——因为解析器确实会进入主体。因此，对包含
策略的文件运行 `verum check` 并通过，并不代表策略主体中的引用
或类型能够对齐。阅读本页中的策略主体时，请将其视为结构形态的
示例，编写自己的策略时不要指望编译器提供此类检查协助。

:::

## 快速开始 {#quick-start}

陈述一个通过 `proof by auto` 自动消解的 `theorem` 和 `lemma`，并附带一个可运行的 `fn main()` 在具体整数上检查这些恒等式：

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## 五种声明形式 {#five-declaration-forms}

### `theorem` —— 规范形式 {#theorem-the-canonical-form}

定理是一个带有证明的具名命题。

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- 参数列表给出了全称量化的变量。
- `requires` / `ensures` 陈述前置条件与后置条件。
- 如果一个或多个 `ensures` 子句后还有 `: P`，则必须在相同的假设下证明每个后置条件和 `P`。
- `proof` 主体是证明项——可以是一个策略表达式、一个显式项，
  或者一个结构化代码块。

### `lemma` —— 辅助结论 {#lemma-auxiliary-results}

语法上与 `theorem` 完全相同；用于仅在其他证明内部使用的辅助
结论。当引理名称处于作用域内时，它会参与策略搜索（`auto`、
`blast`、`smt`）。

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` —— 未经证明的假设 {#axiom-unproven-assumptions}

`axiom` 陈述一个不带证明的命题。编译器会接受它；而
**certified** 验证策略会拒绝在传递依赖于公理的证明上终止
（从而使公理的使用显式可见并接受审计）。

公理的主体即其断言的命题——对其参数进行全称量化。`ensures`
是编写公理的规范方式：

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  且  0 + a == a  且  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

语义：

| 存在的子句                      | 断言的命题                           |
|---------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`      | `R → E`                              |
| `requires R₁, …, Rₖ`（旧版）    | `R₁ ∧ … ∧ Rₖ`（视为 ensures）        |
| 均无                            | `true`                               |

请谨慎使用——每条公理都是信任模型中的一个缺口。

#### 协议级公理 {#protocol-level-axioms}

公理可以驻留在协议体内部。它们会成为该协议**理论（theory）**的
一部分——该协议的每一个 `implement` 块都对每条公理负有证明义务，
从而践行协议的模型论解释：

> 当且仅当 `P` 的每一条公理在 `T` 的具体操作上都成立时，
> `implement P for T` 块**才是**理论 `P` 的一个模型。

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

在验证期间，每个 `implement P for T` 块都会针对 `T` 的具体操作实例化 `P` 的每条公理，并以失效即拒绝（fail-closed）的方式进行检查：

- `implement` 块中显式的 `proof <name> by <tactic>;` 子句必须匹配 `P` 中声明的某条公理（未知名称会被拒绝），并在不使用被禁止的 `admit`/`sorry` 的前提下闭合所有子目标。
- 未给出显式 `proof` 子句的协议公理会由验证后端（`auto`）自动消解，对违反公理律的实现返回反例予以反驳，而非静默接受。

### `corollary` —— 推论 {#corollary-consequences}

推论将某一结果陈述为显式命题或后置条件。其证明使用与定理或
引理相同的受检机制；仅凭名称本身不会引入任何假设或对其他声明
的依赖。

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` —— 自定义证明策略 {#tactic-custom-proof-strategies}

用户自定义策略将已有策略组合为新策略：

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

之后具名策略即可出现在任何 `by` 位置：

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

策略是**泛型的**、**有类型的**且**结构化的**。单个 `tactic`
声明可以：

- 打开类型变量——`tactic category_law<C>() { … }`，
  通过 `category_law<F.Source>()` 调用；
- 接受带默认值的类型化参数——`oracle(goal: Prop, confidence: Float = 0.9)`；
- 在主体中使用 `let`、`match`、`if`/`else` 与 `fail`，以实现
  单子式组合和模式导向的证明搜索。

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle 不是已注册的编译器元函数"}

在类型推断之前，表达式位置上的每一个 `@name(...)` 都会依据单一的 `verum_ast::meta_fn::REGISTRY` 权威表进行检查。由于 `@llm_oracle` 既不是已注册的编译器元函数，也不是作用域内的 `meta` 声明，在受检代码中调用它将直接被拒绝并报错

    error<E0410>: unknown meta-function `@llm_oracle`

而不会被定型为 `Unit` 或降级为 `nil`（调用未展开的局部 `meta` 声明同样会被拒绝并报错 `error<E0441>`）。在 `tactic` 函数体内部，如上所述类型检查不会进入函数体，因此此处仅适用解析器的 `E0410` 警告。在 `core/math/tactics.vr` 中，`tactic oracle` 携带 `@verify(formal)`（而非 `@cfg` 特性门控）作为模板策略。请将上方的代码块视为神谕策略（oracle tactic）的预期形态，而非可运行代码。
:::

完整语法、参数种类表与组合子参考见
**[reference/tactics — 用户自定义策略](/zh/docs/reference/tactics#user-defined-tactics)**。

## 三种证明体形态 {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

紧凑形式。策略表达式可以是单个策略、序列（`t1; t2`），或任意
组合子。

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

结构化的 `proof by induction`、`proof by cases` 或
`proof by contradiction` 方法拥有其各分支的证明。在这类方法之后
紧接更多策略会被拒绝：不得丢弃任何尾部策略。请将分支证据放入
该方法内部。不带分支块（case block）的具名消去策略（例如
`induction path; exact(base)`）仍属于普通策略序列；具体支持情况
取决于所选的证明后端。

证明语法会在不丢弃所提供证据的前提下接受检查。强归纳（strong
induction）与良基归纳（well-founded induction）保留各自的独立
方法身份；良基归纳需要其 `ordered_by` 关系。旧版策略后端在缺少
受检消去子（eliminator）与良基性证据时会拒绝这两种方法；它不会用
普通归纳加以替代。未知的方法名会被拒绝。将嵌套方法或证明项体用作
单个结构化证明步骤、`using` 修饰符以及不受支持的策略配置块同样
会被拒绝。请使用普通的类型化定理参数表示具名假设，并显式陈述推论
的结论；`verum_fast_parser` 会拒绝旧版 `given` 与 `from` 子句（它们仅保留在较旧的 `grammar/verum.ebnf` 产生式中），并接受 `proof by cases on <expr> { case ... }`。

结构化证明 `let` 绑定上的类型注解会保留在语法树中。保留与验证
相互独立：旧版策略后端会拒绝局部定义、存在见证提取以及模式绑定操作，
因为它不检查这些操作的作用域、类型与可定义性。它不得将计算值
转化为假设命题，也不得引入关于已有自由名称的等式。[源码证明
配置文件](../tooling/proof-repl.md)规定了能够生成受检证书的
具体形式。

### `proof = term` {#proof-term}

证明项——命题类型的一个显式表达式。当你已经拥有构造性见证时
使用此形式。

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

证明项可与依赖类型互操作——其主体就是类型层面上的一个普通
表达式。

### 结构化证明 —— `proof { ... }` {#structured-proofs-proof}

人类可读的逐步证明，可为中间事实命名。

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` 在将中间命题加入上下文前对其进行检查。
  省略依据（justification）不会授予归纳假设。
- `show prop by ...` 检查所陈述的命题；外层证明还必须闭合其自身的
  结论。
- 裸策略（bare tactic）会针对实际的活动目标进行检查。即使
  存在其他能够证明该定理的策略，失败仍会报错。
- `obtain` 可被解析，但旧版后端会拒绝它，因为带作用域的见证引入
  未经过检查。

### 分支覆盖与归纳义务 {#case-coverage-and-induction-obligations}

带守卫的分支首先证明其守卫条件覆盖了原始上下文，然后在每个守卫下
检查原始结论。模式与 `where` 守卫以合取方式组合。允许守卫重叠；
不允许覆盖缺失。

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

对于旧版策略后端，整数归纳使用三个义务：零、非负后继步以及非正
前驱步。对于定理 `H(n) → P(n)`，步进假设为 `H(n) → P(n)`；前置条件
会在该步的实际目标处接受检查。这覆盖了整个数学整数域，包括负值，
但并不建立与定宽机器算术的对应关系。

生成的归纳义务按顺序接受通配符分支。具名构造器模式需要类型化对应
证据，并会被该后端拒绝。完整示例见[策略参考](/zh/docs/reference/tactics#induction-target)。
旧版后端报告的是策略/SMT 消解结果，而非经过回放的原生内核证书。
源码证明配置文件仍保留各自受支持的片段与独立的回放要求。

## 演算式证明 —— `calc` {#calculational-proofs-calc}

一条关系链，每一步均有依据，适用于代数推演：

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

关系可以是 `==`、`!=`、`<`、`<=`、`>`、`>=` 中的任意一种。每一步的
依据都会传递给具名策略或引理。

## 策略组合子 {#tactic-combinators}

策略文法支持五种组合子，用于构建更复杂的策略：

| 组合子                               | 含义                                                      |
|--------------------------------------|-----------------------------------------------------------|
| `t1 ; t2`                            | 先应用 `t1`，再对剩余目标应用 `t2`。                      |
| `try { t } else { t2 }`              | 运行 `t`；失败时回退到 `t2`。                             |
| `try { t }`                          | 运行 `t`；失败时不执行任何操作。                          |
| `repeat { t }`                       | 反复应用 `t` 直至其失败，或使用有界的 `repeat(n) { t }`。 |
| `first { t1 ; t2 ; t3 }`             | 应用第一个成功的 `t*`。                                   |
| `all_goals { t }`                    | 将 `t` 应用于每一个未闭合目标。                           |
| `focus(i) { t }`                     | 仅将 `t` 应用于第 *i* 个未闭合目标。                      |

示例：

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## 内置策略目录 {#built-in-tactic-catalogue}

简要汇总——签名与反例见 [reference/tactics](/zh/docs/reference/tactics)。

| 分组           | 策略                                                                    |
|----------------|-------------------------------------------------------------------------|
| 平凡           | `trivial`, `assumption`, `contradiction`                                |
| 引入           | `intro`, `intros`, `exact`, `apply`                                     |
| 化简           | `simp`, `unfold`, `rewrite`                                             |
| 算术           | `omega`（Presburger 算术）、`ring`（交换环）、`field`                   |
| 结构           | `induction`, `cases`, `blast`                                           |
| 自动化         | `auto`, `smt`                                                           |
| 立方           | `cubical`                                                               |
| 范畴           | `category_simp`, `category_law`, `descent_check`                        |

`auto` 是主力策略——它组合了 `simp`、`assumption`，以及在作用域内
假设和引理上的有界搜索。

`smt` 会将目标分派给在**能力路由器（capability router）**中胜出的
后端求解器执行——参见 [verification/smt-routing](/zh/docs/verification/smt-routing)。

## 与 `@verify` 的交互 {#interaction-with-verify}

带有 `@verify(formal)` 与 `ensures` 子句的函数，等价于在函数边界处
生成一个匿名定理：

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

在验证器看来，它与以下声明相同：

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

当 `@verify(formal)` 失败时，你可以退回到显式的 `theorem` 形式，
编写结构化证明，并诊断 `auto` 为何无法闭合该目标。

### 定理上的 `@verify` 放置位置 {#verify-placement-on-theorems}

除了位于 `theorem` 之前的声明级属性放置位置外，属性还可以放在
**参数列表与契约子句之间**——这是 HoTT / ∞-topos 标准库所使用的写法：

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

该示例取自 Day 卷积模块内部。其契约检查交换两个预层（presheaf）后，
所存储的基范畴句柄保持不变。

解析器会将声明中段的 `@attr(args)` 属性与前置属性一同附加到声明的
属性列表中，因此验证准入在两种放置位置下均以相同方式遵循所请求的
模式（`formal | certified | runtime`）。

## 量词 {#quantifiers}

量词表达式可以出现在任何期望表达式的位置——包括规约、精化类型
以及策略参数中。

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

这些是由求解器消解的语句。存在量词前提仅提供其所陈述的约束：存在
一个非负见证并不意味着存在一个小于任意上界的见证。当后端实例化一条
引理时，带类型或带守卫的量词同样不能被擦除。

完整语法见[量词](/zh/docs/language/quantifiers)。

## 信任边界与证书 {#trust-boundaries-and-certificates}

验证注解只是请求一种模式；它并非证明已被检查的证据。求解器消解、
原生证明检查、外部翻译以及与可执行代码之间的一致性具有不同的
信任边界。

[原生源码配置文件](/zh/docs/tooling/native-proof-replay)使用两种原生
检查器算法来检查受支持的源码判断。逻辑配置文件保留依赖类型与同一性
证明；有限函数配置文件连接受支持的函数体、辅助调用与契约。每个配置
文件都有明确的准入限制。不受支持的语法与耗尽的资源不计为已证明
语句。独立的 Lean 回放提供对受支持证书的独立检查，但并非对整个
Rust 编译器的证明。

项目导出器会拒绝外部证明目标，因为它不能保留完整的类型化源码语句。
不存在受支持的 `verum check --export-proofs` 证书捷径。保留的渲染器
组件会保留受支持的显式参数，并拒绝其无法翻译命题、绑定或泛型实例化
的证明体。回退机制或未完成的脚手架不构成证书。关于产物含义及外部
证明目标所需的条件，请参阅[证明导出](/zh/docs/verification/proof-export)。

## 另请参阅 {#see-also}

- **[reference/tactics](/zh/docs/reference/tactics)** —— 策略目录。
- **[verification/gradual-verification](/zh/docs/verification/gradual-verification)** —— 完整验证阶梯。
- **[verification/smt-routing](/zh/docs/verification/smt-routing)** —— 求解器适配器的选择方式。
- **[verification/proofs](/zh/docs/verification/proofs)** —— 实战教程。
- **[verification/cubical-hott](/zh/docs/verification/cubical-hott)** —— 立方策略与路径类型。
- **[language/quantifiers](/zh/docs/language/quantifiers)** —— `forall`、`exists`。
