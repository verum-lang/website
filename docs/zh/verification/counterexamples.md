---
sidebar_position: 8
title: 反例
description: "Verum 文档：反例。"
locale: "zh"
canonicalId: "verification/counterexamples"
canonicalSha256: "e4fa6f27de5470d3"
slug: "/zh/docs/verification/counterexamples"
---

# 反例 {#counterexamples}

> 当求解器无法证明某条验证义务时，它会对取反后的目标返回 `sat` —— 即一组违反该断言的具体赋值。Verum 将这些原始模型转化为**可操作的反例**，直接指向用户代码中的真实值。

反例在证明系统中的地位，相当于附带了复现输入的测试失败。理解反例包含哪些信息、如何提取以及如何最小化，决定了你是能迅速定位修复，还是要在原始求解器模型输出前耗费整个上午。

---

## 1. 何时生成反例 {#1-when-a-counterexample-is-emitted}

以下策略在验证失败时均会生成反例：

| 策略         | 失败时是否生成反例？                                                     |
|--------------|--------------------------------------------------------------------------|
| `Runtime`    | 否 —— 运行时断言会直接带着违规值触发 panic。                             |
| `Static`     | 是 —— 产生带有反例的构建错误。                                           |
| `Formal`     | 是 —— 产生带有反例的构建错误。                                           |
| `Fast`       | 是 —— 但跳过最小化阶段（以保持较短的构建时间）。                         |
| `Thorough`   | 是 —— 启用最小化与假设约简（hypothesis-reduction）阶段。                 |
| `Certified`  | 是 —— 启用最小化，并附带说明哪些后端达成一致的注释。                     |
| `Synthesize` | 综合器不返回候选实现；此处的“反例”指不存在闭式函数体的一类输入。         |

返回 `unknown`（求解器超时或达到资源限制）的验证义务**不会**生成反例——求解器未能作出判定，因此未构造出违规实例。`unknown` 结果会通过专门的诊断信息单独报告，以将其与 `sat` 区分开来。

---

## 2. 反例剖析 {#2-anatomy-of-a-counterexample}

在 `--counterexample=full` 下，一个完整的反例包含以下部分：

```text
error<E500>: contract violation — ensures clause failed
  --> core/math/arith.vr:42:5
   |
40 | fn safe_div(a: Int, b: Int) -> Int
41 |     requires b != 0
42 |     ensures result == a / b
   |     ^^^^^^^^^^^^^^^^^^^^^^^ this ensures clause is falsifiable
43 | {
44 |     a / b
45 | }
   |

Counterexample:
    a = -3
    b = 2
    result = -1   (expected: -2 for floor division, got -1 for truncation)

Contradiction:
    a / b computes via truncation: -3 / 2 == -1
    The ensures clause reads a / b symbolically as floor: -3 / 2 == -2
    The two disagree at negative dividends.

Source chain:
    - `result == a / b`   at line 42:13 (ensures clause)
    - body evaluates `a / b` via Int.div(a, b)  at line 44
    - Int.div is truncating; floor_div available as separate intrinsic

Suggested fixes:
  1. Use `a.floor_div(b)` if you meant floor division.
  2. Weaken the ensures to `a / b == result && (a < 0 && b > 0 ⇒ result * b >= a)`.
  3. Extract a pure helper that models truncation correctly, so it
     reflects.

help: run `verum verify --counterexample=minimal core/math/arith.vr`
      for the single-page version without source-chain detail.
```

这四个字段（自由变量赋值、矛盾点、源码链路、修复建议）由流水线的不同阶段按顺序生成；实现路径见 §4。

---

## 3. 模式 {#3-modes}

### 3.1 `none` {#3-1-none}

禁止打印反例；仍会触发错误报告。适用于单独收集产物（artefacts）的 CI 流水线。

### 3.2 `minimal`（`Fast` 模式下的默认值） {#3-2-minimal-default-in-fast}

仅包含自由变量赋值。每个变量占一至两行：

```text
Counterexample:
    a = -3, b = 2, result = -1
```

### 3.3 `standard`（`Static`、`Formal` 模式下的默认值） {#3-3-standard-default-in-static-formal}

自由变量赋值 + 一行矛盾陈述。不包含源码链路，也不包含修复建议。

### 3.4 `full`（`Thorough`、`Certified` 模式下的默认值） {#3-4-full-default-in-thorough-certified}

包含 §2 中展示的全部四个字段。

### 3.5 `json` {#3-5-json}

机器可读格式。其结构跨版本保持稳定（带模式版本号）。适用于 IDE 集成与 CI 仪表盘。

```json
{
  "schema_version": 1,
  "file": "core/math/arith.vr",
  "span": { "start": { "line": 42, "col": 5 }, "end": { "line": 42, "col": 28 } },
  "clause": "ensures",
  "assignments": [
    { "name": "a", "value": -3, "type": "Int" },
    { "name": "b", "value": 2, "type": "Int" },
    { "name": "result", "value": -1, "type": "Int" }
  ],
  "contradiction": "a / b computes via truncation; ensures reads a / b as floor division",
  "source_chain": [
    { "file": "core/math/arith.vr", "line": 42, "col": 13, "reason": "ensures clause body" },
    { "file": "core/math/arith.vr", "line": 44, "col": 5,  "reason": "body evaluates via Int.div" }
  ],
  "suggested_fixes": [ "use .floor_div", "weaken ensures", "extract a pure helper" ]
}
```

---

## 4. 提取流水线 {#4-extraction-pipeline}

反例通过三个步骤构建完成。本节涉及的所有内容均位于 `verum_smt::counterexample`。

### 4.1 第 1 步与第 2 步 — 模型提取与命名 {#4-1-steps-1-and-2-model-extraction-and-naming}

当 SMT 层返回 `sat` 时，`CounterExampleExtractor::new` 接收求解器的模型，并由 `extract(var_names, constraint)` 对其遍历一次，保留声明名称与所请求变量之一匹配的常量，并将每个解释值转换为 `CounterExampleValue`（`Int`、`Bool`、`Float`、`Text`、数组）。

提取与命名是**同一个遍历阶段**，而非两个独立阶段：`extract_value` 直接**按变量的 Verum 名称**在模型声明中查找常量，因此不存在需要回译的单独原始阶段。

实现位置：`verum_smt::counterexample::CounterExampleExtractor` —— 先调用 `new(&model)`，再调用 `extract(&var_names, constraint)`。

### 4.2 第 3 步 — 矛盾行 {#4-2-step-3-the-contradiction-line}

`CounterExample::new` 根据赋值与被违反的约束派生其 `description`：若赋值映射为空，则生成 `Constraint '<c>' is always false`；否则，描述文本会按排序后的顺序列出 `name = value` 对以及对应约束。

这是对模型进行格式化的步骤，而非对目标的抽象解释（abstract interpretation）。

实现位置：`CounterExample::new`（其私有方法 `generate_description`）；由 `CounterExample::format_with_suggestions` 负责面向用户的渲染输出。

### 4.4 第 4 阶段 — 最小化 {#4-4-stage-4-minimization}

Verum 分两阶段执行最小化——一阶段纯静态处理，一阶段由求解器支撑：

**阶段 4a：语法最小化**（始终启用）。这是一个无回调的纯静态阶段，会丢弃所有变量名未出现在被违反约束字符串中的赋值。SMT 求解器经常报告用户从未编写过的辅助谓词常量；语法最小化阶段会移除这些常量，使反例仅提及违反约束实际依赖的变量。

单词边界匹配：仅当约束中将 `x` 作为完整标识符标记（token）包含时才保留 `x` —— `xyz` 中的子串匹配**不计入**。这使裁剪器在漏报（false negatives）方面保持保守（误报代价很低——只是多保留一个未使用的变量；而漏报则是 bug——可能会隐藏一个真正相关的变量）。

**阶段 4b：增量调试最小化（delta-debugging minimization）**（`CounterExampleMinimizer::minimize`，通过 `CounterExampleAnalyzer::minimize` 进入）。它接收调用方提供的 `is_failing` 谓词并逐个尝试丢弃赋值，仅当移除某个变量会导致验证义务不再失败时才保留该变量。由于重新求解发生在谓词内部，因此求解开销归属于调用方而非本阶段。

流水线组合：`extract → minimize_syntactic → minimize`。语法阶段为增量调试阶段缩小输入域；未提供谓词的调用方仅运行语法最小化阶段（无重新求解开销）。

约简是以**每个赋值（per-ASSIGNMENT）**为单位进行的（丢弃一个变量并重新测试）。变量内部的值收缩——例如将整数二分搜索趋近于零，或逐元素收缩 `List<T>`——尚未实现，且该阶段也没有设置超时限制。

### 4.5 第 4 步 — 修复建议 {#4-5-step-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample, constraint)` 读取**约束文本**及赋值，并给出通俗语言的建议。它当前包含的规则有：

- 存在被见证值违反的数值比较 —— “Add precondition: require `x > 0`”，并指明从约束中提取的变量与边界；
- 约束包含 `/` —— 检查是否存在除零情形；
- 约束提及 `length` 或 `size` —— 验证索引是否在有效范围内；
- 其他情形下给出单一兜底建议：“Add stronger preconditions to rule out this case”。

输出结果由 `CounterExample::format_with_suggestions` 渲染。

规则库是一个基于约束字符串的固定 `if` 链，并非插件接口，也不由 AST 驱动；不存在可扩展的规则模块。

### 4.6 失败类别分类 {#4-6-failure-category-classification}

每个反例都携带一个结构化的 `FailureCategory` 标签，用于对运行时安全失败模式进行分类。该类别驱动 IDE 快速修复（quick-fix）分发、遥测计数器以及文档链接——消费方直接基于该类别分支处理，而非解析人类可读的矛盾字符串。

该分类体系是**封闭的**（共六个标签，新增标签属于语言版本事件），并通过分类器标志划分为三个正交维度。完整对照表如下：

| 类别                  | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

两条横切不变量由 `verum_smt::counterexample` 中的 `meta_pin_failure_category_round_trip_and_partitions` 漂移测试加以固定，若发生偏离将直接触发测试失败：

* **算术 ⊕ 内存** —— 每个类别要么属于算术失败，要么属于内存失败，要么两者皆非（兜底类别），绝不同时属于两者。固定此不变量是为了确保未来若出现混合类别（例如“指针算术溢出”）时强制进行显式重分类。
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** —— 严格等价。每个具名类别都对应 IDE 可提供的结构化守卫条件（如 `DivisionByZero` 对应 `x != 0`，`IndexOutOfBounds` 对应边界检查等）；唯独兜底类别 `Other` 没有。若新增一个缺少快速修复模式的具名类别，该检查会立即暴露问题。

每个变体都携带一个 `display_name` 字段（例如 `"Division by Zero"`、`"Index Out of Bounds"`），JSON 传输协议与人类可读输出器共用该字段——作为人类可读类别标签的单一真实来源。过去在内联代码中硬编码六个显示字符串的旧 `Display` 实现，现已简化为直接从 `FailureCategory::meta()` 表读取的一行代码。

该类别在 JSON 传输协议中作为 `category` 字段与各变体标志集合一同公开：

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

希望渲染“仅显示内存安全失败”过滤器的 IDE 插件，或希望单独统计算术域回归的 CI 仪表盘，都应基于分类器标志进行分支判断，而不是枚举变体名称。新类别在发布时即在 `core_metadata` 风格的事实包（fact-pack）表中预先确定了其分类器标志取值，这意味着消费方永远无需处理“未知类别”的回退路径——运行时发出的每一个 `FailureCategory` 值都拥有完整的事实包。

---

## 5. 量化义务的反例 {#5-counterexamples-for-quantified-obligations}

全称断言（`forall x in domain. P(x)`）需要特别处理。求解器返回一个使 `P` 为假的单个 `x`；反例框架会进一步展开说明：

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

存在断言（`exists x. P(x)`）会报告“在搜索深度内未找到见证（no witness found within search depth）”并附带所使用的搜索深度；该断言在该深度之外仍可能成立——报告中会明确指出这一点。

---

## 6. 反例与框架公理 {#6-counterexamples-and-framework-axioms}

如果证明中使用了 `@framework(id, "citation")` 公理且证明失败，诊断信息会列出该框架依赖：

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan_hda::aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

这有助于用户区分“我遗漏了某个证明步骤”与“我引用了错误的公理”。

请参阅[框架公理](./framework-axioms.md)。

---

## 7. 当求解器返回 `unknown` 时 {#7-when-the-solver-returns-unknown}

这并非反例：求解器未能作出判定。常见原因与缓解措施如下：

| 原因                               | 缓解措施                                                          |
|------------------------------------|-------------------------------------------------------------------|
| 超时                               | 使用 `--timeout 120`（或采用 `Thorough` 策略）。                  |
| 非线性算术爆炸                     | 通过 `--solver smt-backend` 切换至更强的适配器；或手动分解目标。  |
| 无界量词实例化                     | 添加 `@trigger` 以辅助求解器选取匹配模式。                        |
| 谓词未被反射                       | 检查反射警告——被跳过的条目会指明具体叶子节点。                    |
| 处于理论组合的困难边界             | 使用 Certified 策略让两个后端并发竞争求解。                       |

`unknown` 的诊断信息与反例截然不同——它**并不**断言该命题为假，仅表示求解器无法在两个方向上得出结论。

---

## 8. 交互式反例探索 {#8-interactive-counterexample-exploration}

`verum verify --interactive` 会扫描项目，列出存在验证问题的文件，并围绕这些问题提供一个小型交互提示符：

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

因此，该交互循环是以**每个文件（per-FILE）**为单位提高超时预算后重新验证，并提供证明策略提示。针对单个反例的逐义务命令——例如 `show failed`、`explain <n>`、`reduce <var>`、`trace`——尚未实现；本页的早期修订版本曾将它们当作已实现功能加以记录。

实现位置：`verum_cli::commands::verify::execute_interactive`。

---

## 9. 反例不是什么 {#9-what-counterexamples-are-not}

- **不是测试。** 在反例值上运行该函数未必会导致崩溃；反例是针对*规范*的逻辑反例，而不一定是运行时崩溃。
- **不保证是最小的。** 最小化受时间限制（默认 30 秒）。对于大型验证义务，报告出的实例仍可能可以继续约简。
- **不是对所有其他 `x` 证明 `P(x)`。** 反例仅证明 `¬∀ P`，即存在一个证伪实例。它**并不**意味着“几乎所有输入都会证伪该命题”。
- **跨求解器版本不稳定。** 对于同一个可满足（非不可满足）查询，不同的求解器适配器可能挑选出不同的模型；报告的反例是在组合竞争中率先返回的那个模型。

---

## 10. 扩展功能 {#10-extensions}

- **AST 级别的增量调试**：不仅最小化输入，还对程序本身进行最小化，以隔离矛盾点。
- **反例差异对比**：当某个证明开始失败时，将新反例与最后一次已知成功的记录进行对比。
- **反例回放**：将反例作为基于属性的测试（property-test）种子；将其接入 `cargo run` / `verum run` 在真实机器上执行。
- **重度量化目标的反例**：改进 Skolem 化报告，使 `exists x` 失败时直接命名量词绑定变量，而非合成的 Skolem 常量。
- **IDE 集成**：在 VS Code 中以行内悬停提示（hover tooltips）形式展示反例（参见 [LSP](../tooling/lsp.md)）。

---

## 另请参阅 {#see-also}

- [SMT 路由](./smt-routing.md) —— 哪个后端产生了 `sat` 判定结果。
- [证明](./proofs.md) —— 当你编写证明脚本时，系统会改而显示失败的策略及其剩余目标。
- [性能调优](./performance.md) —— 如何剖析并加速验证过程。
- [CLI 工作流](./cli-workflow.md) —— 上下文中的反例命令行标志。
