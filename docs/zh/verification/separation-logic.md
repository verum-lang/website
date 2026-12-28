---
sidebar_position: 10
title: "分离逻辑"
description: "精确的堆所有权、受支持的分离断言，以及 SMT 蕴含检查与程序验证之间的边界。"
slug: "/zh/docs/verification/separation-logic"
locale: "zh"
canonicalId: "verification/separation-logic"
canonicalSha256: "e8338af9d44f4fb7"
---

# 分离逻辑 {#separation-logic}

分离逻辑描述程序在内存中拥有什么。
指向（points-to）断言拥有单个单元；分离合取（separating conjunction）则组合位于互不相交单元上的断言。
这使得局部推理成为可能：一个操作可以保持不相关区域不变，而无需描述该区域中的每一个单元。

Verum 的 SMT 分离编码器用于检查堆断言之间的蕴含关系。
它本身既不验证函数体的执行，也不生成经过内核检查的证明。
在为内存安全主张选择所需证据时，这一区别至关重要。

## 快速开始 {#quick-start}

仅通过单一 `&mut` 引用（`swap_slots`）就地修改互不相交的字段，确保零别名冲突：

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## 与 Verum 标准库及验证层级的关联 {#relationship-to-stdlib}

| 层级 | 位置 | 提供的能力 |
|---|---|---|
| 代数分离逻辑模型 | [`core.logic.separation`](/zh/docs/stdlib/logic) | 面向用户工具与测试的纯 Verum 数据类型（`HeapPredicate`、分离合取、帧规则模型） |
| SMT 蕴含编码器（本页） | `verum_smt::separation_logic::SepLogicEncoder` | 基于 `PartialHeap` 断言的自动化求解器检查（`Valid` / `Invalid` / `Unknown`） |
| 程序级堆三元组 | `verum_verification::separation_logic::verify_triple` | 在同一套空间代数上进行单个显式堆命令检查 |
| 可信证明接纳 | `verum_kernel` | 认证证明主张所需的独立内核重检 |

## 堆断言 {#heap-assertions}

蕴含检查后端为 `verum_smt::separation_logic::SepLogicEncoder`。
其空间操作使用共享的 `verum_smt::partial_heap::PartialHeap` 代数。
它使用值数组和布尔分配映射来表示部分堆（partial heap），两者均以 64 位地址为索引。
值为 64 位字（word）。
只有已分配的单元才属于该堆。

下表记号描述的是逻辑语义，而非可执行 Verum 语法。

| 断言 | 含义 |
|-----------|---------|
| `emp` | 所拥有的域为空。 |
| `x ↦ v` | 所拥有的域恰好包含 `x`，且其值为 `v`。 |
| `P ∗ Q` | 整个所拥有的域划分为两个互不相交的部分，分别满足 `P` 和 `Q`。 |
| `P ∧ Q`、`P ∨ Q` | 同一堆上的普通合取或析取。 |
| `pure(b)` | 独立于堆所有权的布尔命题。不要求空堆。 |
| `∃x. P`、`∀x. P` | 对字值的量化，遵循词法绑定与遮蔽规则。 |
| `P −∗ Q` | 任意满足 `P` 的不相交扩展，都会使合并后的堆满足 `Q`。 |
| 具名谓词 | 由名称、所有参数及所拥有堆构成的不透明关系。不能检查未拥有的值。 |

例如，`x ↦ a ∗ y ↦ b` 要求两个地址互不相同且恰好拥有两个单元。
它并不蕴含 `x ↦ a`：该结论会丢弃第二个已拥有的单元。
相反，`P ∗ emp` 与 `emp ∗ P` 均与 `P` 含义相同。
划分见证（partition witnesses）对于每个断言都是局部的，包括结论中的断言。

重复出现的自由变量在整个验证义务中保持同一性。
绑定变量仅在其量词作用域内遮蔽外部同名变量。
具名谓词没有隐式定义：假设一个谓词成立，并不会确立另一个不同名称、不同参数或某种特定形态的谓词。

## 标量表达式与不支持的布局 {#scalar-expressions-and-unsupported-layouts}

编码器支持布尔逻辑、字相等与有符号比较，以及字的加、减、乘与取负运算。
算术按 64 位字长取模。
整数字面量必须落在有符号 64 位范围内，且无后缀或显式带有 `i64` 后缀。
其他位宽、无符号后缀、单位后缀、任意函数调用以及不支持的表达式形式均会产生编码错误。
同一验证义务中，一个变量不能同时用作布尔值和字值。
这些是编码器本身的语义，并不构成对任意源类型或受检算术的翻译保证。

空链表段（empty list-segment）的基础情形要求端点相等且堆为空。
非空链表段、树、内存块以及数组段在此编码器中缺少精确的布局/域定义，因此会被拒绝。
增大展开预算（unfolding budget）无法补足缺失的定义。
达到工作上限绝不会把未完成的断言替换为 `true`。

## 结果与证据 {#results-and-evidence}

`verify_entailment` 查询前件与结论的否定是否能同时成立：

| 结果 | 解释 |
|--------|----------------|
| `Valid` | 求解器发现编码后的反例条件不可满足。 |
| `Invalid` | 求解器找到了编码后蕴含式的反例。 |
| `Unknown` | 求解器无法判定，包括超时或理论支持不完备。 |
| 编码错误 | 断言使用了编码器无法表示的语义。 |

`verum_smt::separation_recognizer` 中的显式 AST 解释 API 会将编码错误映射为 `Unknown`。
它不解析源码声明。
求解器结果是关于已编码断言的证据。
要获得内核认证，还必须提供同一命题的证明并由内核完成检查。

## 显式堆命令 {#explicit-heap-commands}

Rust 兼容 API `verum_verification::separation_logic::verify_triple` 及其由求解器支撑的诊断变体使用同一套空间代数检查单个显式堆命令。
该前端使用数学整数作为地址和值。
它不会静默将其转换为回绕机器字（wrapping machine words），也不建立与任意 Verum 函数体之间的对应关系。

写入操作更新目标地址的值并保持其余单元不变。
读取操作先求值地址，再将所选值赋给目标变量；释放操作将该单元从所拥有的域中移除。
即使后置条件为 `true`，每一项操作也必须确立所有权。
分配操作要求存在可用地址，保留已占用单元，并对每一个新鲜地址选择检查后置条件。
资源耗尽不能使义务空洞通过（pass vacuously）。

受支持的标量项包括整数字面量与变量、加、减、乘、取负、绝对值以及基于受支持整数比较的条件表达式。
空间量词按词法作用域绑定整数。
字段需要声明的布局；结构体与布尔堆值需要显式表示。
该 API 会拒绝缺失这些解释的形式以及不受支持的纯公式。
求解器的不确定结果仍视为错误。
旧的符号化公式生成辅助函数不在这条命令验证路径的覆盖范围内。

## 源码集成与局部推理 {#source-integration-and-local-reasoning}

源码定理与通用 SMT 翻译保留函数调用的声明形式。
诸如 `emp` 和 `points_to` 等名称并不具备特殊的逻辑权威。
定理验证器检查的是实际命题及其证明体；匹配的前置条件与后置条件不能替代该命题，也无法绕过失败的策略。

编译器返回一个 `ProofSummary`，其中包含繁饰后的目标、初始假设以及证据种类：假设、策略消解或显式承认。
该元数据并非内核证书。
基于声明绑定的空间谓词繁饰以及面向分离逻辑的源码到内核证明链目前尚未实现。
请仅按照文档所述的解释语义使用显式 SMT 断言 API。

`core/logic/separation.vr` 与 `verum_kernel::separation_logic` 中的 `HeapPredicate` 和 `HoareTriple` 载体用于描述断言与三元组。
它们的存在并不意味着实现了文本载荷的无损繁饰、函数体验证或证明回放。
不透明文本并不是可执行的堆模型。

帧规则（frame rule）在操作无法修改某不相关堆区域时保持该区域不变。
将该规则应用于真实程序需要完整的所有权足迹以及该操作的实际内存访问信息。
现有的足迹辅助函数尚无法为任意布局或具名谓词确立这一点。
不应由本文所述的基础蕴含支持假定已具备通用的自动帧推理与数组区域证明能力。

对于普通程序契约，请从[契约](./contracts.md)开始阅读。
有关证明证据及其信任边界，请参阅[可信内核](./trusted-kernel.md)。
