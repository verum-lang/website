---
sidebar_position: 10
title: 策略目录
description: 所有内置策略——签名、语义以及各自适用场景。
locale: "zh"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/zh/docs/reference/tactics"
---

# 策略目录 {#tactic-catalogue}

策略（Tactic）是 Verum 证明 DSL 中的动词。一个策略会将一个证明状态——零个或多个开放目标（每个目标都带有假设上下文）——转换为一个新的证明状态。当 `T` 将证明状态推进到零个目标时，`proof by T` 即告成功。

本页是所有**内置**策略的参考手册。关于 DSL 语法，请参阅 [证明 DSL](/zh/docs/language/proof-dsl)。

文法：

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## 快速开始 {#quick-start}

在 `theorem` 声明中使用 `proof by auto` 自动消解算术恒等式，并搭配可运行的 `fn main()`：

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## 平凡策略 {#trivial-tactics}

### `trivial` {#trivial}

求解定义上为真的目标：`true`、`0 <= 0`、`forall x: Unit. x == ()`，以及简单的自反等式。

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

如果目标**恰好**是当前假设之一，则关闭该目标。

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

如果假设中包含逻辑矛盾（例如 `h: False`，或同时存在 `a > b` 与 `a <= b`），则关闭任意目标。

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## 引入策略 {#introduction-tactics}

### `intro` {#intro}

从目标中引入一个变量或假设：

- `forall x: T. P(x)` → 变为 `P(x)`，且上下文中引入 `x: T`。
- `P -> Q` → 目标变为 `Q`，且上下文中引入 `h: P`。

```text
// 目标：forall n: Int. n == n
proof {
    intro n;
    // 现在：n: Int，目标：n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

重复执行 `intro`，直到目标不再是 `forall` 或蕴含式。常用的开局策略。

### `exact(term)` {#exact-term}

提供精确的证明项——当调用者手头已有见证（witness）时使用。

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

应用一个引理或假设。将目标与引理的结论进行匹配；其余前提成为新的子目标。策略后端会将同一组推断出的参数代入结论和每一个前提中。只有声明的引理参数可以被推断；函数名与谓词名保持固定。显式参数保留其表达式结构，且必须匹配声明的元数（arity），不能为了凑合目标而被替换为不同的推断值。存在量词绑定器不是可全称实例化的引理参数。

```text
// 目标：0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## 化简策略 {#simplification-tactics}

### `simp` {#simp}

基于重写的化简器。应用内置的化简引理集以及作用域内的等式，直至达到不动点。

```text
proof by simp
```

对于代数恒等式、平凡容器以及标准库引理，`simp` 是首选尝试的策略。

Verum 没有命名参数调用语法；如需向化简提供额外引理，请使用 `simp_with([lemma1, lemma2])`。在能够检查特定假设的变换之前，策略后端会拒绝 `simp at hypothesis`；它不会用展开或目标化简来替代所请求的操作。

### `unfold(name)` {#unfold-name}

将定义展开一步。当 `simp` 因不透明性（opacity）而拒绝展开时很有用：

```text
proof {
    unfold is_sorted;          // 展开谓词
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

使用给定等式对目标从左到右重写（`rewrite` 或其短别名 `rw`）。若要从右到左（反向）重写，请在等式项之前放置 `<`（`rewrite < eq`）。在证明后端支持的情况下，可使用可选的 `at hyp` 子句指定目标假设：

```text
proof {
    rewrite add_comm(a, b);    // 将 `a + b` 替换为 `b + a`
    rewrite < add_zero(a);     // 反向重写
    simp
}
```

## 算术策略 {#arithmetic-tactics}

### `omega` {#omega}

**Presburger 算术**判定过程——包含 `+`、`−`、常量乘法 `<`、`≤`、`=`、`≠` 与量词的线性整数算术。

可求解：

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

**不能**求解非线性目标（`a * b == b * a` 可能失败，`a * a >= 0` 会失败）。这类目标请使用 `ring`。

### `ring` {#ring}

判定交换环中的等式——`Int`、`Float`、`Rational` 以及用户自定义环中的多项式恒等式。

```verum
proof by ring          // 适用于 (a + b)² = a² + 2ab + b²
```

### `field` {#field}

与 `ring` 类似，但作用于域（field）——允许除以非零元素。需要有前提假设表明分母非零。

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## 结构策略 {#structural-tactics}

### `induction(target)` {#induction-target}

旧版策略后端支持有符号整数归纳法。它在零处、对非负 `k` 在 `k + 1` 处、以及对非正 `k` 在 `k - 1` 处生成验证义务。定理的前置条件会按各目标替换代入；它们不会在一个无关的前驱处被无条件授予。

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

每个生成的义务都需要一个分支。无论原目标是否可自动判定，手写分支证明都会接受检查。`have` 必须从实际生成的上下文中证明；它不能凭空捏造归纳假设。具名构造器模式、一般结构归纳、强归纳以及良基归纳需要该后端尚未提供的受检类型化消除子（eliminator），因此会被显式拒绝。

### `cases(target)` {#cases-target}

具名策略可以拆分布尔参数或析取假设。结构化情形分析使用无绑定的字面量模式或显式谓词。它们必须证明守卫覆盖率，并在每个分支中确立原始结论。绑定器与构造器模式需要额外的类型化对应证据。

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

重型结构搜索——尝试 `intro`、`cases`、`simp`、`assumption` 以及有限次数的引理应用。当 `auto` 不够强，但目标仍属于命题逻辑或简单量化公式时最为适用。

## 自动化 {#automation}

### `auto` {#auto}

主力策略。组合了 `intros`、`simp`、`assumption`、`omega` 以及对作用域内引理的有界搜索。它是 `@verify(formal)` 函数未指定策略时的默认策略。

`auto` **不接受参数**——`tactic auto() { auto }`。没有任何可传入的 `depth`、`lemmas` 或 `timeout` 设置，语言中也完全不存在命名参数调用形式：`grammar/verum.ebnf` 中的 `arg_list` 只是表达式列表，因此 `auto(depth = 8)` 会把 `depth = 8` 解析为赋值并因 `unbound variable: depth` 而失败。

标准库改变策略行为的方式是提供**独立的策略**，而非选项集合——`simp()` 对应 `simp_with(lemmas)`，`intro()` 对应 `intro_as(name)`，`destruct(var)` 对应 `destruct_as(...)`。要将额外引理纳入搜索，请显式列出它们：

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

将目标交给 SMT 层——由路由器选定的单一适配器或求解器组合（portfolio）。请参阅 [verification/smt-routing](/zh/docs/verification/smt-routing)。

```text
proof by smt
```

`smt` 同样不接受参数——`tactic smt() { smt }`。后端、逻辑与超时时间由路由器决定，而非调用参数；关于由什么驱动路由决策，请参阅 [verification/smt-routing](/zh/docs/verification/smt-routing)。

## 立方类型论 {#cubical-type-theory}

### `cubical` {#cubical}

通过立方推理求解等式：立方类型论中的 `transport`、`hcomp` 以及相干律（coherence laws）。涉及 `HottPath<T>(a, b)` 路径的证明必须使用该策略。

请参阅 [verification/cubical-hott](/zh/docs/verification/cubical-hott)。

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## 范畴论 {#category-theory}

### `category_simp` {#categorysimp}

化简交换图与范畴恒等式。内置了 `id ; f = f`、`f ; (g ; h) = (f ; g) ; h`、函子律、单子律与伴随律。

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

在 `core.math.tactics` 中声明为 `tactic category_law<C: Category>()`（不带值参数）。它会根据范畴目标自动分派——应用单位律、结合律以及函子律/单子律，无需传入定律名称参数。

### `descent_check` {#descentcheck}

验证在覆盖范畴（category of covers）上的构造是否满足下降条件（coheres）——用于层论（sheaf-theoretic）与概形论（scheme-theoretic）验证上下文。

## 组合子 {#combinators}

### `;`（顺序执行） {#sequencing}

按顺序执行策略。常见惯用法：

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

如果 `t` 失败（使目标保持不变或报错），则改为运行 `t2`。

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

`try { t } else { trivial }` 的简写——即使 `t` 什么都没做也绝不失败。

### `repeat { t }` 与 `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` 会持续应用 `t`，直至它不再取得进展（`TacticExpr::Repeat(Heap<TacticExpr>)`）。带上限的 `repeat(n) { t }` 形式在 `grammar/verum.ebnf` 中为保留语法，目前尚不被 `verum_fast_parser` 或策略求值器接受。

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

按顺序尝试每个 `t_i`；第一个成功者胜出。如果全部失败，则 `first` 失败。

```text
proof by first {
    omega ;         // 开销低，通常有效
    ring ;
    smt             // 高开销的最后手段
}
```

### `all_goals { t }` {#allgoals-t}

将 `t` 应用于前一个策略生成的每一个子目标：

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

已实现的无索引形式将 `t` 应用于当前活动目标。该策略接口不支持跨显式目标栈的带索引选择；不要依赖 `focus(i)` 来选择分支。当不同分支需要不同的证明证据时，请使用显式的受检 `case` 分支体。

## 用户自定义策略 {#user-defined-tactics}

:::caution{title="tactic 函数体仅被解析而不会接受检查"}

名称解析与类型检查不会进入 `tactic` 函数体内部。同样的两行代码在 `fn` 中会被拒绝，而在 `tactic` 中会被接受：

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

只有语法破坏会被捕获——因为解析器确实会进入函数体。因此对包含策略的文件运行 `verum check` 且无报错，并不能说明该策略体引用的标识符是否有效或类型是否一致。请将本页中的策略体视为形态示例，在编写自己的策略时不要指望编译器提供检查帮助。

:::

`tactic name<generics>(params) { body }` 声明一个由内置策略与用户自定义策略组合而成的策略。策略是多态的、带类型的且结构化的——除了常规组合子外，它们还可以接受带默认值的类型化参数、开放类型变量，并使用 `let`、`match`、`if` 与 `fail` 来构建证明搜索。

### 最小形式 {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### 泛型策略 {#generic-tactics}

策略可以以类型为参数——这对于“编写一次，应用于某一理论的每个模型”至关重要：

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

在调用点通过尖括号传入类型实参：`category_law<C>()`、`functor_law<F.Source>()`。

### 类型化参数 {#typed-parameters}

参数既接受经典的*种类（kind）*形式（`Expr`、`Type`、`Tactic`、`Hypothesis`、`Int`、`Prop`），也接受任意具体类型。可选默认值通过 `= expr` 提供：

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle 并非已注册的元函数"}

`@llm_oracle` 未在 `verum_ast::meta_fn::REGISTRY` 中注册。在普通表达式位置调用未知的 `@name(...)` 会被拒绝并报错 `error<E0410>: unknown meta-function`。在 `tactic` 函数体内部（例如使用 `TacticProp` 的 `core/math/tactics.vr`），函数体仅经过解析而不进行类型检查。请将上面的代码块视为 oracle 策略的预期形态；下方的参数种类表不受影响。
:::

| 参数种类       | 含义                                                        |
|----------------|-------------------------------------------------------------|
| `Expr`         | 任意表达式——原样绑定，直接代入策略体中                      |
| `Type`         | 类型表达式                                                  |
| `Tactic`       | 高阶策略（接收策略作为参数的策略）                          |
| `Hypothesis`   | 引用作用域内某个假设的简单标识符                            |
| `Int`          | 整数字面量                                                  |
| `Prop`         | 一等命题                                                    |
| *任意类型*     | 任意类型化参数——`Float`、`List<T>`、`Maybe<U>` 等           |

### 结构化策略体 {#structured-tactic-bodies}

策略体不仅是组合子序列——它们还可以串行传递局部状态并按值分支：

- `let name: T = expr;`——局部绑定，类似于 Lean 中的单子绑定 `let x ← …`。绑定值在策略序列的其余部分可用。
- `match scrutinee { P => tactic, … }`——模式导向分支；每个分支都是一个完整的策略表达式。
- `if cond { t1 } else { t2 }`——条件策略执行。
- `fail("reason")`——附带诊断信息中止当前证明分支；可供外围 `try`/`first` 组合子捕获以进行恢复。

### 文法 {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## 速查表：何时选用哪种策略 {#cheat-sheet-when-to-reach-for-which}

| 目标类型                                    | 首选策略        | 备选策略           |
|---------------------------------------------|-----------------|--------------------|
| 平凡等式                                    | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| 线性整数算术                                | `omega`         | `smt`              |
| 多项式恒等式                                | `ring`          | `field`、`smt`     |
| 有符号整数归纳                              | `induction`     | 在每个生成的义务上使用 `auto` |
| 一次性情形拆分                              | `cases`         | `blast`            |
| 按已知引理重写                              | `rewrite`       | `simp_with([...])` |
| 展开具名定义                                | `unfold`        | `simp`             |
| 未知——通用 SMT 理论                         | `smt`           | `auto`             |
| 立方路径 / HoTT                             | `cubical`       | —                  |
| 范畴 / 函子 / 单子律                        | `category_simp` | `category_law`     |
| “我手头有见证”                              | `exact`         | `apply`            |
| “消除全称量词与蕴含式”                      | `intros`        | `auto`             |
| 不确定——交给引擎自动尝试                    | `auto`          | `smt`、`blast`     |

## 另请参阅 {#see-also}

- **[证明 DSL](/zh/docs/language/proof-dsl)** — 定理/引理/公理声明、`calc`、结构化证明。
- **[verification/smt-routing](/zh/docs/verification/smt-routing)** — `smt` 如何在单一适配器与求解器组合之间选择。
- **[verification/cubical-hott](/zh/docs/verification/cubical-hott)** — 深入讲解 `cubical` 策略。
- **[cookbook/calc-proofs](/zh/docs/cookbook/calc-proofs)** — `calc` 链式证明示例。
