---
title: "证明诚实性审计"
sidebar_position: 18
description: "使用 verum audit --proof-honesty 按证明体形态对顶层公理、定理、引理和推论进行分类。"
locale: "zh"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/zh/docs/verification/proof-honesty"
---

# 证明诚实性审计 {#proof-honesty-audit}

`verum audit --proof-honesty` 按证明体形态对顶层公理、定理、引理和推论进行分类。它有助于定位缺失的证明体、浅层包装以及集中的依赖关系。它不会对所报告的证明项进行类型检查，也不会确立形式化语句是否忠实表达了源定理。

冗长的证明体可能证明了错误的命题；一行的证明项也可能证明了正确的命题。请使用步数统计来组织评审。证书回放属于另一项独立检查。

## 配套审计 {#companion-audits-v2--v3-trusted-boundary-surfaces}

| 标志 | 观测到的证据 |
|---|---|
| `--proof-honesty` | 声明种类及语法层面的证明体形态。 |
| `--kernel-discharged-axioms` | 内置原语标注、诊断性计算与引用文献。 |
| `--apply-graph` | 具名依赖及其解析情况。 |
| `--reflection-tower` | 声明的宇宙足迹与有限反射样本。 |
| `--bridge-admits` | 已注册的桥接假设及其溯源信息。 |
| `--framework-soundness` | 框架引用元数据及其分类。 |
| `--coord-consistency` | 分配给声明及其依赖项的坐标。 |

### 证据，而非证明权威 {#evidence-not-just-a-count}

`--kernel-discharged-axioms` 使用第 3 版架构（schema version 3）。它报告
`proof_status: "structural_only"`、`discharge_count: 0` 以及单独的
`citation_count`。其 `evidence_breakdown` 保留了证据的来源：

- `computed`：运行了诊断性计算；仅凭此项不能为被标注的定理提供证明项。
- `cited`：记录了一项文献引用；引用本身并未检查其内容及形式化翻译。
- `needs_structural_args`：分发器缺乏执行诊断所需的输入结构参数。

当该命令遇到这些未验证的内置原语义务或格式错误的标注时，会以非零状态退出。历史命令名称不改变这一契约。

类似地，`--apply-graph` 将 `dependencies_resolved` 与 `proof_status` 分开报告，统计 `unverified_theorems`，并在存在这些义务时使证明门控失败。解析出的名称并不会检查某个应用、它的参数或其前提。

通用内核裁决 `StructuralOnly` 在聚合过程中保留了这一边界。关于正样本与证明消解之间的类似区分，请参阅[反射塔](./reflection-tower.md)。

## 标准库证明覆盖率 {#standard-library-proof-coverage}

通过统计 `theorem` 声明数量或减去 `axiom` 声明数量，无法得出可靠的覆盖率估计。请对照每个声称结果的数学语句、量化对象、假设以及实际证明进行审查。载体访问器、数值界、引用年份或声明标记可以表达有用的元数据，但并不能证明所命名的定理。

源码级覆盖率清单必须区分未检查的语句、假设的语句、在显式假设下经检查的判断，以及与源码建立已验证对应关系的经检查判断。请为每个被接受的结果保留其假设与检查器标识。

## 快速开始 {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

使用该结果筛选需要人工检查的声明。请单独运行实际的证明认证；此命令不会隐式执行认证。

### 可运行的实质性契约 {#runnable-substantive-contract}

编写将输出与输入关联起来的实质性（非空洞）后置条件，使证明诚实性检查器在不触发重言式诊断的情况下接受该定理：

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## 分类语义 {#classification-semantics}

| 种类 | 审计发现的情况 |
|---|---|
| `axiom-placeholder` | 公理声明，包括私有公理声明。 |
| `theorem-admitted` | 证明体中存在 `admit` 或 `sorry`，即使位于嵌套策略中也是如此。 |
| `theorem-vacuous` | 契约检查标记了该语句，例如结论重复了前提。 |
| `theorem-no-proof-body` | 该声明没有证明体。 |
| `theorem-trivial-true` | 证明体不包含任何计步。该标签不说明命题本身的真假。 |
| `theorem-axiom-only` | 唯一的证明头名称匹配同一文件中的某个公理声明。同名定理参数优先。 |
| `theorem-single-application` | 面向另一个目标的单次应用，包括未解析的名称。 |
| `theorem-single-step` | 其他单步证明，例如求解器策略或单个裸假设。 |
| `theorem-multi-step` | 多于一个计步。 |

遍历器会统计证明项和 `exact` 表达式中的嵌套调用与闭包。它将 `apply`（连同其参数）计为一步策略。即使某次执行可能跳过某些分支，遍历器仍会访问所有分支。承认标记（admission）的优先级高于其他所有证明体分类。

证明头名称只是语法线索。该审计无法确定调用解析到哪一个导入声明，也无法确定证书传递使用了哪些公理。参数可以提供证据，`requires` 子句可以使结果带有条件，但两者均不确立见证项（witness）的存在性。

## JSON 模式（v3） {#json-schema-v3}

| 字段 | 内容 |
|---|---|
| `schema_version`、`evidence`、`kernel_replayed` | `3`、`"syntax-only"`、`false`。 |
| `scanned_files`、`parsed_files` | 已检查的文件数及具有可用语法树的文件数。 |
| `parse_errors`、`parse_error_details` | 清单无法读取或解析的文件数，以及路径和原因。 |
| `rejected_files`、`source_errors`、`source_error_details` | 存在阻塞性诊断的已解析文件数、诊断数量及其详情。这些文件的行仍保持可见。 |
| `totals`、`by_lineage` | 按种类统计的计数。路径组件 `msfs` 与 `diakrisis` 定义了两个谱系分组。 |
| `rows` | 文件、声明名称、种类、步数统计、`parameter_count` 与 `requires_count`。 |

对于单个具名步骤，`head` 给出名称，`head_origin` 描述匹配的声明或参数。未匹配的名称其来源为 `unresolved`。当不存在单个裸名称时，这两个字段为 null。`review_required` 标志用于高亮浅层或缺失的证明体、承认标记、契约发现以及公理声明；该值为 false 并不意味着证明已获验证。

即使 JSON 清单中包含结果行，失败的文件检查也会产生非零退出状态。在使用统计计数前，请同时检查退出状态和诊断数组。

## CI 门控模式 {#ci-gate-pattern}

项目可以使用该清单来拒绝缺失的证明体或意外引入的公理声明。此类检查用于强制执行源码规范（source hygiene）。切勿将更多的证明步数作为正确性的代理指标：那只会诱使人把证明项拆分成毫无意义的中间绑定。

若要准入证明，请要求匹配的形式化语句、显式假设以及成功的证书回放。添加反例对照测试（negative controls），通过修改结论、前提或绑定变量来验证门控能够将其拒绝。语法清单与证书门控服务于不同的目的。

## 将 `axiom` 提升为 `theorem` {#promoting-axiom-to-theorem}

1. 完整陈述原始数学命题及其全部作用域与假设。
2. 定义赋予这些术语形式化意义的载体（carriers）与关系（relations）。
3. 构造该精确语句的证明项。任何残留的前提都属于所得条件定理的一部分，必须保持可见。
4. 检查该证明项，保留其源码对应关系，并验证对结论做出实质性修改后能够被拒绝。

将断言替换为返回 `true` 的访问器、直接假设结论，或堆砌 `apply` 步骤，都无法完成这一过程。一个有用的抽象定理可以对接口进行量化，但将其应用到具体模型时，仍然需要确立该接口的各项条件。

## `core.math` 中附带的载体协议 {#carrier-protocols-shipped-in-core-math}

诸如 `core.math.s_definable.class_s_s`、`core.math.absolute_layer`、`core.math.strata` 与
`core.math.diakrisis_primitive` 等模块提供了载体接口。它们的名称和布尔访问器并不认证相应的数学结果。例如，非负的闭包深度字段在没有表示证明与闭包证明的情况下，并不能确立其属于某语义闭包类。

## 聚合型 `theorem` 声明 {#aggregator-theorem-declarations}

组合多个具名结果需要检查它们在应用处的精确类型与前提。解析 `apply` 图中的每一项依赖固然有用，但并不能证明聚合后的结论。当部分依赖项已经拥有有效的原生证书时，同样适用此规则：它们的判断必须与聚合证明所使用的语句相匹配。

## 相关接口 {#related-surfaces}

- [证明导出](./proof-export.md)：准入格式与关联源码的认证。
- [框架公理](./framework-axioms.md)：显式信任清单。
- [内核模块映射](./kernel-module-map.md)：检查器与诊断模块。
- [审计协议](../architecture-types/audit-protocol.md)：各门控的证据与退出行为。
