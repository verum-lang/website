---
sidebar_position: 2
title: 关键字
description: Verum 中按用途分组的所有保留关键字与上下文关键字。
locale: "zh"
canonicalId: "reference/keywords"
canonicalSha256: "c6b5eaebb8c02abf"
slug: "/zh/docs/reference/keywords"
---

# 关键字 {#keywords}

Verum 区分**保留（reserved）**关键字——它们永远不能用作标识符——与**上下文（contextual）**关键字，后者仅在语法预期的位置作为关键字，在其他位置则作为普通标识符。

## 保留关键字 — 仅 3 个 {#reserved-only-3}

以下词法单元**绝不可**作为标识符出现：

| 关键字  | 用途                                                          |
|---------|---------------------------------------------------------------|
| `let`   | 变量绑定（`let x = ...`）。                                   |
| `fn`    | 函数定义（`fn foo() { ... }`）。                              |
| `is`    | 类型定义分隔符（`type T is …`）；模式测试。                   |

解析器会无条件识别这三个词法单元。

```verum
let let = 42;               // 语法错误 — `let` 是保留关键字
let fn = foo;               // 语法错误 — `fn` 是保留关键字
let is = true;              // 语法错误 — `is` 是保留关键字

let fn_pointer = foo;       // 合法 — 仅以关键字开头的名称
let is_valid = true;        // 合法，原因相同
```

关键字是指完整的词法单元。`fn_pointer` 和 `is_valid` 属于普通标识符，编译器会接受它们。

## 上下文关键字 — 109 个 {#contextual-109}

上下文关键字仅在语法预期的位置承担关键字角色。在任何其他位置，它们都是普通标识符。

例如，`async` 仅在紧邻 `fn` 之前或块表达式的开头才是关键字：

```verum
async fn fetch() { ... }        // 关键字
let async = 42;                 // 标识符 — 合法
print(async);                   // 标识符 — 合法
```

下文按用途分组列出了完整的上下文关键字列表。权威来源是词法分析器的词法单元表，其中包含 112 个 `#[token("…")]` 关键字，其中 3 个为保留关键字，因此其余 109 个为上下文关键字。本页列出了其中每一个。

### 可见性 {#visibility}

```
pub    public    internal    protected    private
```

用于条目声明的开头。`private` 为显式写法（与不加任何可见性修饰符等价）。

### 声明 {#declarations}

```
type    module    mount    link        implement   context   protocol
extends const     static   meta        ffi         extern    pattern
using   layer
```

每个关键字都用于引入顶层或内部条目；请参阅语法中对应的条目产生式。`link` 是 `mount` 的第二种拼写——语法中的 `mount_stmt` 两者皆可接受。`using [...]` 用于声明函数所需的上下文，是整个上下文系统的核心关键字；`layer` 将多个 `provide` 语句组合为一个具名层（`layer AppLayer { provide Ctx = expr; }`）。

`volatile` 是指针类型修饰符，而非条目关键字——例如用于 MMIO 的 `*volatile UInt32`——归属下文的类型系统类别。

### 控制流 {#control-flow}

```
if    else    match    return    for    while    loop    break    continue    in
```

`in` 出现在 `for p in iter`、`provide X = v in { ... }` 以及量词绑定（`forall x in S. P`）中。

### 异步与结构化并发 {#async-and-structured-concurrency}

```
async    await    spawn       defer    errdefer    try
yield    throws   select      nursery  recover     finally
biased   on_cancel
```

- `biased` — `select` 上的标记，用于指定按优先级排列的分支顺序。
- `on_cancel` — 附加到 `nursery` 块的取消处理程序。

### 函数修饰符 {#function-modifiers}

```
pure    mut    const    unsafe    move    ref    default    cofix
```

- `cofix` — 余归纳不动点（coinductive fixpoint）；请参阅[语言 → 余模式（Copatterns）](/zh/docs/language/copatterns)。
- `default` 是上下文关键字：在 `implement` 内部标记为 `default` 的方法可被特化覆盖。在其他地方——包括作为变量名——它都是普通标识符。

### 元编程 {#metaprogramming}

```
meta    quote    lift    stage
```

- `quote { ... }` — 准引用（quasi-quotation）。
- `lift(expr)` — 跨阶段提升（cross-stage lift）。
- `stage` — 仅出现在 `$(stage N){ expr }` 与 `quote(N){ ... }` 中。

### 路径与 self {#paths-and-self}

```
self    super    crate    Self
```

- `self` — 当前实例（小写），或在路径中表示当前模块。
- `Self` — 实现类型（大写），用于协议（protocol）与 impl 块内部。
- `super` — 父模块。
- `crate` — cog 的根模块。

### 契约与验证 {#contracts-and-verification}

```
where    requires    ensures    invariant    decreases    result
```

- `requires` — 前置条件。
- `ensures` — 后置条件；`result` 指代返回值。
- `invariant` / `decreases` — 循环契约。

### 证明 DSL {#proof-dsl}

```
theorem    lemma       axiom        corollary    proof
calc       have        show         suffices     obtain
by         qed         induction    cases        contradiction
forall     exists      tactic       from         implies
assumption
```

策略（tactic）名称同样是关键字，而非标识符：

```
auto    blast    simp    smt    ring    field    omega    trivial
```

请参阅[语言 → 证明 DSL](/zh/docs/language/proof-dsl) 与[参考 → 策略（Tactics）](/zh/docs/reference/tactics)。

### 类型系统 {#type-system}

```
some                  (* 存在类型：some T: Protocol                               *)
dyn                   (* 动态分发：dyn Protocol                                   *)
unknown               (* 顶类型 — `!` 的对偶                                      *)
universe              (* 宇宙多态：universe u                                     *)
Type                  (* 种类 / 类型的类型：Type、Type(0)、Type(u)                 *)
Prop                  (* 证明无关命题的宇宙                                       *)
Level                 (* 宇宙层级种类：u: Level                                   *)
max                   (* 层级算术：max(u, v)                                      *)
imax                  (* 指向 Prop 的 Π 类型的非直谓最大值                        *)
view                  (* 模式级视图运算符                                         *)
affine                (* 仿射类型修饰符：type affine Foo is …                     *)
linear                (* 线性类型修饰符：type linear Foo is …                     *)
stream                (* 流字面量 / 模式前缀                                      *)
tensor                (* 张量字面量与类型前缀：tensor<3, 4> Float32               *)
checked               (* &checked 引用，能力引用修饰符                            *)
with                  (* 能力类型：T with [Read, Write]                           *)
gen                   (* 生成器表达式前缀                                         *)
set                   (* 集合推导式前缀                                           *)
typeof                (* 表达式的运行时类型                                       *)
```

有关语义请参阅以下语言文档页面：

- [`affine` / `linear`](/zh/docs/language/linearity) — 资源种类类型。
- [`Prop` / `Type(n)` / `universe` / `Level` / `max`](/zh/docs/language/universes) — 宇宙层级体系。
- [依值函数（Dependent functions）](/zh/docs/language/dependent-types) — `Π` 是内核对该类型的命名，而非关键字：`Pi (x: A) . B` 会导致解析错误。依值函数使用普通的 `fn` 编写。
- [`tensor`](/zh/docs/language/tensor-types) — 带形状类型的张量类型与字面量。
- [行多态（Row polymorphism）](/zh/docs/language/row-polymorphism) — 使用 `| r` 的可扩展记录。

### 值 {#values}

```
true    false    null
```

- `null` — 原始指针类型的 `Maybe.None`；在安全代码中请使用 `Maybe.None`。

### 底类型 {#the-bottom-type}

```
!       (* never 类型 — 用于类型位置：`fn diverge() -> !` *)
```

`!` 既是表达式位置（逻辑非 / 按位取反）的词法单元，也是类型位置（never）的词法单元。解析器会根据上下文进行区分。

## 伪关键字 {#pseudo-keywords}

### `default` {#default}

`implement` 块内部的上下文关键字：

```verum
implement Display for T {
    default fn fmt(&self) -> Text { ... }       // `default` 在此处为关键字
}

let default = 42;                               // `default` 在此处为标识符
```

### `self` / `Self` {#self-self}

小写 `self` 是值参数；`Self` 是实现类型。

```verum
implement Foo for Bar {
    fn method(&self) -> Self { ... }           // Self = Bar
}
```

### `in`、`as` {#in-as}

两者均为上下文关键字。`in` 出现在模式 / 量词 / `provide` 中；`as` 出现在类型转换、别名与 mount 重命名中。

两者在所有位置均被视作关键字，而不仅限于语法预期之处：

```verum
let as = 5;                    // error<E071>: `as` is a reserved keyword
let in = 5;                    // error<E071>: `in` is a reserved keyword

for x in 0..10 { ... }         // `in` 作为关键字
let y = 3.0 as Int;            // `as` 作为类型转换运算符
```

将它们列在此处是因为上述产生式未显式命名它们——请参阅下方的[词法分析器保留词](#reserved-by-the-lexer)。

## 词法分析器保留词 {#reserved-by-the-lexer}

还有二十个词由词法分析器占用并拒绝作为标识符，尽管上文中的产生式并未将它们列为保留关键字。语法将其归为 `lexer_only_reserved`：

`as` · `checked` · `cofix` · `coinductive` · `extern` · `false` · `in` ·
`inductive` · `inject` · `lift` · `move` · `private` · `quote` · `ref` ·
`throw` · `true` · `typeof` · `unknown` · `view` · `with`

```verum
let move = 5;               // error<E071>: `move` is a reserved keyword
let view = 5;               // error<E071>: `view` is a reserved keyword
let other = 5;              // 合法
```

因此，“三个保留关键字”指的是语法中的 `reserved_keyword` 产生式，而非作者可绑定的标识符范围。在绑定位置共有二十三个词会被拒绝。

## 为何保留关键字如此之少？ {#why-so-few-reserved}

只有最核心的三个词法单元（`let`、`fn`、`is`）被完全保留。其余所有词在语法不预期其出现的上下文中都可以作为标识符使用。这是一项有意为之的设计选择：**关键字会随语言的词汇表增长而增加，但作者的命名自由度不应因此受限。**

你可以将变量命名为 `async`、`impl`、`move` 或 `pattern`，无需任何引号或转义语法——编译器会根据位置消除歧义。

## 形似关键字的运算符 {#operators-that-look-like-keywords}

这些词法单元**并非**关键字——它们是拼写形似关键字的运算符：

| 词法单元         | 类别                                       |
|------------------|--------------------------------------------|
| `is`             | 保留关键字；模式测试运算符。               |
| `as`             | 上下文关键字；类型转换运算符。             |
| `.await`         | 后缀运算符（点号 + 关键字）。              |
| `in`             | 上下文关键字；非运算符。                   |

## 语法参考 {#grammar-reference}

权威的关键字列表位于[语法参考](/zh/docs/reference/grammar-ebnf)中的 `keyword` 产生式：

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

此外还包括用于类关键字字面量（`true`、`false`、`null`）的 `token` 产生式，以及用于类型系统关键字（`Self`、`Type`、`Level`、`unknown`）的 `type` 产生式。

## 另请参阅 {#see-also}

- **[语法](/zh/docs/language/syntax)** — 关键字如何在上下文中出现。
- **[运算符](/zh/docs/reference/operators)** — 类运算符词法单元。
- **[完整语法](/zh/docs/reference/grammar-ebnf)** — 完整语法规范。
