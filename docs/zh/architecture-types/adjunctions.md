---
sidebar_position: 12
title: "架构伴随"
description: "分析器在设计操作中识别的四种规范伴随：Inline ⊣ Extract、Specialise ⊣ Generalise、Decompose ⊣ Compose、Strengthen ⊣ Weaken。"
slug: "/zh/docs/architecture-types/adjunctions"
locale: "zh"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "7faa7b8403c3c4e9"
---

# 架构伴随 {#architectural-adjunctions}

架构意义上的**伴随（adjunction）**是指一对*在保持/增益清单意义下互为逆操作*的设计迁移。ATS-V 伴随分析器可在项目的设计图中识别四种规范伴随对，并为每个实例报告其保持的不变量以及解除或新增的义务。

该分析器是审计流水线（`verum audit --adjunctions`）的一部分，它会生成一份结构化报告，列出每一个被识别的伴随对、所涉及的 cog 以及保持/增益清单。伴随属于*可恢复的反事实（recoverable counterfactuals）*——它们标识出项目在不破坏关键承载性审计裁决的前提下可以撤销或重做的设计操作。

## 1. 四种规范伴随 {#1-the-four-canonical-adjunctions}

| 左伴随 | 右伴随 | 操作所表达的含义 |
|--------------|---------------|------------------------|
| **Inline（内联）** | **Extract（提取）** | 将函数内联至调用处 vs 将方法提取到独立模块 |
| **Specialise（特化）** | **Generalise（泛化）** | 将泛型接口实例化为具体类型 vs 将具体接口提升为泛型 |
| **Decompose（分解）** | **Compose（组合）** | 将一个 cog 拆分为多个子 cog vs 将多个子 cog 合并为一个 |
| **Strengthen（强化）** | **Weaken（弱化）** | 收紧前置条件 vs 放宽前置条件 |

每一对都满足伴随性质：先执行左伴随再执行右伴随，会回到一个*在保持/增益意义下等价*的 `Shape`。其中的“模去（modulo）”部分——即保持了什么、获得了什么、失去了什么——正是分析器的输出内容。

## 2. 保持/增益清单 {#2-the-preservation-gain-manifest}

对于每一个识别出的伴随实例，分析器都会报告：

- **保持的不变量（Preserved invariants）** —— 在伴随两侧同样成立的架构不变量。
- **解除的义务（Lifted obligations）** —— 一侧需要承担而另一侧无需承担的证明义务。
- **新增的义务（Acquired obligations）** —— 该操作新引入的证明义务。
- **净增量（Net delta）** —— 解除的义务与新增的义务之间的差值。

“自由（free）”伴随（净增量为零）是最强的分类——该操作是可逆的，不会改变项目的审计裁决。“有损（lossy）”伴随（任一方向上存在正的净增量）则标识出改变了项目关键承载面的操作。

## 3. Inline ⊣ Extract {#3-inline-extract}

Inline / Extract 伴随是最常见的一种：

- **Inline（内联，左伴随）** —— 将函数体折叠进其调用点。移除一层间接调用；该函数不再作为独立的编译单元存在。
- **Extract（提取，右伴随）** —— 将一段代码片段提升为独立 cog 中的独立函数。增加一层间接调用；引入一个新的编译单元。

伴随性质：*先内联再提取*会将函数恢复到其原始形态，模去在内联过程中捕获、因而在提取时需要重新绑定的自由变量。

**保持的不变量**：行为、返回类型、能力集（内联不会引入新的能力；提取不会移除已有能力）。

**新增/解除的义务**：提取会新增 `composes_with` 边和 Lifecycle 声明；内联则会解除这些义务。

**完整示例**：

```verum
// 修改前 — 已提取
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.format.user;

public fn format_user(u: &User) -> Text {
    f"User({u.id}, {u.email})"
}

// 修改后 — 已内联至唯一调用点
fn render_dashboard(users: &List<User>) -> Text {
    users.iter()
         .map(|u| f"User({u.id}, {u.email})")     // <-- 已内联
         .collect<Text>()
         .join("\n")
}
```

分析器会识别该操作并报告：

```
adjunction: Inline ⊣ Extract
  left  (inline):  my_app.dashboard
  right (extract): my_app.format.user

  preserved: [behaviour, return_type, capabilities]
  lifted:   [composes_with("my_app.format.user"),
             lifecycle("my_app.format.user", Definition)]
  acquired: []
  net delta: -2 (move reduces audit surface)
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Specialise / Generalise 伴随：

- **Specialise（特化，左伴随）** —— 在特定的具体类型上实例化泛型，生成非泛型的特化 cog。
- **Generalise（泛化，右伴随）** —— 对具体类型参数进行抽象，生成泛型 cog。

伴随性质：*先泛化再在原具体类型上特化*，会回到行为等价的 cog，模去泛型版本在运行时产生的额外派发开销。

**保持的不变量**：特化类型上的行为、能力集、以及不依赖于类型参数的精化类型谓词。

**新增的义务**（在泛化方向上）：泛型 cog 需要承担额外的义务，确保在项目可能用到的所有实例化类型下均满足类型参数约束。

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Decompose / Compose 伴随：

- **Decompose（分解，左伴随）** —— 沿自然接缝（边界、能力、生命周期）将一个 cog 拆分为更小的子 cog。
- **Compose（组合，右伴随）** —— 将子 cog 重新合并为一个整体。

伴随性质：*沿同一接缝先分解再组合*，会回到等价的 cog，模去各中间子 cog 的独立注解。

**保持的不变量**：聚合行为、聚合能力集、聚合边界不变量。

**新增的义务**（在分解方向上）：每个子 cog 都会获得各自独立的 `Shape` 注解和各自的 Lifecycle。

**解除的义务**（在组合方向上）：合并后 cog 的 Shape 变为单一注解；中间的 `composes_with` 边随之消失。

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Strengthen / Weaken 伴随作用于契约（contracts）：

- **Strengthen（强化，左伴随）** —— 收紧前置条件或放宽后置条件。
- **Weaken（弱化，右伴随）** —— 放宽前置条件或收紧后置条件。

此处的伴随性质更为微妙：该操作在任意时刻仅在单一方向上是可靠的（sound）。强化前置条件是可靠的（函数承担的责任更少）；放宽后置条件是可靠的（函数承诺的保证更少）。除非提供额外的证明消除（proof discharge），否则逆向操作是*不可靠的*。

因此，分析器在报告 Strengthen ⊣ Weaken 实例时会*附带方向性*——操作本身可被识别，但报告会标明所采取的方向是否可靠。

## 7. 审计门禁输出 {#7-the-audit-gate-output}

`verum audit --adjunctions` 会生成一份结构化报告：

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "instances": [
    {
      "adjunction": "Inline ⊣ Extract",
      "left_cog":  "my_app.dashboard",
      "right_cog": "my_app.format.user",
      "preservation": {
        "preserved": ["behaviour", "return_type", "capabilities"],
        "lifted":    ["composes_with", "lifecycle_definition"],
        "acquired":  [],
        "net_delta": -2
      }
    },
    ...
  ],
  "summary": {
    "total_instances":     4,
    "free_adjunctions":    2,
    "lossy_adjunctions":   1,
    "directional_only":    1
  }
}
```

若分析器发现了符合规范模式的伴随，门禁裁决即为 `recognised`；该裁决本身不会直接判定审计通过或失败（大多数项目都包含多个可识别的伴随）。该门禁的*活性探针（liveness pin）*是一对特意设计为*识别失败*的合成 Shape；分析器会将该合成样本报告为 `unrecognisable`，从而确认识别器并非空洞通过。

## 8. 伴随链 {#8-adjunction-chains}

真实代码库中通常包含伴随*链（chains）*——即一系列相关操作的序列。一条典型的伴随链如下：

```
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

分析器会识别这些伴随链，并将它们报告为一条 `adjunction_chain` 记录，其中汇总了整条链上每一步的保持/增益情况。

## 9. 为何重要 {#9-why-this-matters}

架构演进很少是孤立的单一操作；它往往是项目整个生命周期中一系列彼此关联的迁移。伴随分析器使每一次操作都成为*一等公民（first-class）*——每一对 Inline/Extract、Specialise/Generalise、Decompose/Compose、Strengthen/Weaken 都可被识别，并附有其保持/增益文档记录。

这带来两个重要结果：

1. **重构变得可审计。** 团队在重构前后分别运行 `--adjunctions`，即可看到精确的架构增量。一个“本应是自由的”重构若产生了正的净增量，说明该重构引入了架构债务。
2. **设计探索变得系统化。** 面对“应当提取这个方法还是将其内联？”的抉择时，团队只需对两个候选方案运行分析器并比较其保持清单即可。决策不再仅凭主观审美。

## 10. 交叉引用 {#10-cross-references}

- [反事实推理](./counterfactual.md) —— 非破坏性评估的底层机制。
- [MTAC](./mtac.md) —— `Counterfactually(P)` 与反事实引擎共享的模态时序词汇表。
- [审计协议](./audit-protocol.md) —— `--adjunctions` 门禁运行器。
- [反模式概览](./anti-patterns/overview.md) —— 与伴随分析器协同工作的反模式目录。
