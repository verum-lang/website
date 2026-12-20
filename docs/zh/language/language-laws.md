---
sidebar_position: 34
title: 语言法则
description: 令整类缺陷无法表达的良构性规则——构造器可见性视界与布尔相等清晰性。
locale: "zh"
canonicalId: "language/language-laws"
canonicalSha256: "6eb710511af9503b"
slug: "/zh/docs/language/language-laws"
---

# 语言法则 {#language-laws}

Verum 的设计哲学认为，最有价值的保证是语言本身使其**无法违反**的保证——不是靠静态检查器事后捕捉，也不是靠编译器自动修补，而是根本不存在于语言表达之中。本页记录了*语言法则（language laws）*：即叠加在文法之上的良构性规则。法则绝不会改变运算符优先级或语法解析——它只拒绝那些语义会悄然偏离预期的程序。

法则分三个阶段逐步推行：**warn**（默认阶段——违反规则仍可通过编译并给出诊断警告）、**strict**（`VERUM_LANGUAGE_LAWS=strict`——违反规则直接报错），并最终演进为默认严格且保留文档化的遗留豁免开关。`VERUM_LANGUAGE_LAWS=legacy` 则会完全静默这些诊断。

:::caution{title="该模式仅通过环境变量控制"}
命令行中没有 `--language-laws` 标志。执行 `verum check --language-laws=strict` 会以 `error: unexpected argument '--language-laws' found` 退出；该环境变量在每个进程中仅读取一次，因此请在命令前直接设置：

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**`warn` 模式意味着程序依然会编译通过，且那个可疑的名称解析依然会发生。** 这正是该阶段的意义所在，在阅读下方各条法则前值得先看清这一点。下面这个文件什么都没声明，却提及了一个属于标准库类型但从未在本文件中挂载的构造器：

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

请注意 `strict` 模式实际做了什么以及没做什么：它撤回了跨视界解析，因此该名称没有任何绑定目标，报错也变成了一个普通的**未绑定变量（unbound variable）**错误。它不会报 `E430`，也不会附带法则给出的“请限定类型名或挂载它”的提示。当你需要知道在严格模式下某个名称*为何*变成未绑定时，请参考警告文本。

## 法则 1——构造器可见性视界 {#law-1-constructor-visibility-horizon}

裸（未限定类型名的）变体构造器仅当其所属的和类型位于当前文件的*挂载视界（mount horizon）*内时才合法：

* 该类型**声明在同一个文件中**，或
* 该类型被文件的**显式 `mount` 语句所具名引入**（直接引入，或通过花括号列表引入——挂载某个变体名称也会将其所属类型带入视界），或
* 该类型属于三个**预导入载体（prelude carriers）**之一：`Maybe`、`Result`、`Ordering`——它们的构造器（`Some`、`None`、`Ok`、`Err`、`Less`、`Equal`、`Greater`）在任何地方都可以裸写。

在视界之外，请使用限定形式编写构造器：`Type.Variant`。通配符挂载（`mount m.*`）会导入类型和函数，但**不会**扩展裸构造器的可见性视界。

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // 位于视界内：已显式挂载
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // 限定形式：始终合法
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430：裸构造器超出其所属类型的挂载视界——请写为
                                // `SomeOtherEnum.StrayCase` 或挂载该类型。
                                // 在默认阶段仅给出警告：此函数仍能编译，
                                // `StrayCase` 会绑定到名称解析碰巧选中的所属类型。
                                // 仅在 `VERUM_LANGUAGE_LAWS=strict` 下才会报错。
}
```

### 原因 {#why}

两个不同的库模块完全可能合法地复用相同的变体拼写（例如 `UoInsert` 既可以是更新钩子操作，*也可以*是审计事件；十几个类型都可能定义名为 `IoError` 的变体）。如果没有视界规则，解析裸构造器就需要全局消歧启发式规则——而任何启发式规则有时都会*静默地*选错所属类型，从而构造出错误类型或错误标签的值。视界规则使所属关系成为**文件局部的、确定性的事实**：要么当前挂载的类型中恰好有一个声明了该名称，要么程序已显式指明它。

诊断代码：`E430`（超出视界，附带列出候选所属类型的“你是不是指”提示）以及 `E431`（视界内有两个类型声明了同一构造器——请限定类型名以消歧）。

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: bare constructor 'Pending' is ambiguous between visible owners A, B
let y = A.Pending;    // 显式限定：无歧义
```

无论声明顺序如何，都会触发 `E431`——对调 `A` 和 `B` 会产生相同的歧义诊断，而不会静默选择其中一个所属类型。在默认的 **warn** 阶段，类型检查器会报告 `E431`，且字节码降级仍会拒绝未消歧的构造器；在 `VERUM_LANGUAGE_LAWS=strict` 下，`E431` 会成为硬错误。提供期望的所属类型（例如通过函数参数或返回类型标注）或显式限定构造器（`A.Pending`）即可明确解析。

## 法则 2——布尔相等清晰性 {#law-2-boolean-equality-clarity}

在裸 `&&` / `||` 链中，当 `==` 或 `!=` 的**两个操作数均为 `Bool`**，且相邻的合取/析取项也是一个布尔原子时，必须用括号括起：

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // 显式括号：合法
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432：按 `a && (a == a)` 解析，
                                // 实际上等价于 `a`——当操作数为 Bool 时，
                                // 两种解析结果都能通过类型检查，
                                // 导致误解析悄无声息
{
    a
}
```

普通比较不受影响——`x == a || x == b` 和 `n >= 0 && flag == true` 保持原样即可。

### 原因 {#why-1}

在 Verum 中（如同大多数语言一样），`==` 的绑定优先级高于 `&&`，这一点不会改变——改变优先级会静默地改变既有程序的语法解析，这是比任何报错都更糟的迁移风险。问题其实更聚焦：当操作数为布尔值时，*两种*读法都能通过类型检查，于是没有任何提示告诉你程序的实际含义与你的想法不符。在 `requires`/`ensures` 子句中，这是最危险的失败模式——写错的布尔定律可能变成重言式，从而*空洞地通过证明（prove vacuously）*。这条法则将该静默偏差转化为 `E432`，把实际解析结构连同两种加括号的读法一并打印出来。

## 法则 3——不可反驳绑定 {#law-3-irrefutable-binding}

有三个位置会针对单个值精确绑定一次，因此在其中使用的模式必须每次都能匹配成功：**函数参数**（针对调用方传入的任何值进行匹配）、普通 **`let`** 以及**推导式的 `let` 子句**（每一行绑定一次）。

```verum
let n = 5;
let 7 = n;                       // E429：字面量只匹配众多可能值中的一个
let 1..=9 = n;                   // E429：范围模式同理
let 1 | 2 = n;                   // E429：备选模式可能匹配失败

set{ y for x in xs let 7 = x }   // E429：该子句每一行绑定一次
```

可反驳情况拥有专门的语法产生式——`let … else { … }`——而推导式应在绑定*之前*使用 `if` 子句进行过滤：

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### 原因 {#why-2}

未匹配成功的模式不会绑定任何值，却又没有任何提示。参数场景最早被实测发现：当向 `fn handle(Event.Keypress(code): Event)` 传入 `Event.Click(999)` 时，声明返回 `Int` 的函数竟返回了一个原始变体句柄——既没有 panic，也不是负载数据，而是错误类型的错误值。推导式场景更为严重，因为它的降级实现是无条件绑定且不做匹配测试：绑定持有的是一个未经检查的负载槽位，首次读取其字段便会解引用空指针。

与法则 1 和法则 2 不同，法则 3 不设过渡阶段——在这三个位置上 `E429` 一律直接报错，没有 `warn` 模式，因为该程序在任何解读下都不可能按预期工作。

:::caution{title="变体这一半情况尚未强制检查"}
不带 `else` 的 `let Maybe.Some(x) = v;` 目前仍然会被接受，并继续绑定未经检查的负载。判断变体模式是否可反驳需要解析后的类型信息——在单变体新类型上的 `let UserId(n) = id;` 总是匹配成功，必须保持合法——而触发 `E429` 的检查目前只读取模式的语法结构。代码库中实际上完全没有不带 `else` 的限定形式 `let Type.Variant(…)`，所有五处解构此类变体的地方都已经使用了 `let … else`。只需一行统计命令就能看清关键数字：

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

向标准错误输出五行，计数为 `0`——没有一处缺少 `else`。只要类型拥有不止一个变体，请务必这样编写。
:::

## 与验证系统的交互 {#interaction-with-verification}

法则 1 和法则 2 首先服务于证明界面。空洞成立的 `ensures` 比失败的 `ensures` 更危险；绑定到错误所属类型的构造器则会针对错误的类型生成证明义务。在 `@verify(thorough)` 和确定性配置文件（deterministic profile）下，这些法则默认隐含启用严格模式。法则 3 无需分阶段推行——一个根本没有发生的绑定不可能携带关于其自身值的证明义务。
