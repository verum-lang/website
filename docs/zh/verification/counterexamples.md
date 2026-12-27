---
sidebar_position: 8
title: 反例
description: "Verum 文档：反例。"
locale: "zh"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
slug: "/zh/docs/verification/counterexamples"
---

# 反例 {#counterexamples}

> 当求解器无法证明某条验证义务时，它会对取反后的目标返回 `sat` —— 即一组违反该断言的具体赋值。Verum 将这些原始模型转化为**可操作的反例**，直接指向用户代码中的真实值。

反例在证明系统中的地位，相当于附带了复现输入的测试失败。理解反例包含哪些信息、如何提取以及如何最小化，决定了你是能迅速定位修复，还是要在原始求解器模型输出前耗费整个上午。

---

## 快速开始 {#quick-start}

使用 `@verify(formal)` 验证一个全定义的非负差值函数（`non_negative_diff`），确保对于 `ensures result >= 0` 不存在任何反例：

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. 何时生成反例 {#1-when-a-counterexample-is-emitted}

| 策略 | 失败时是否生成求解器反例？ |
|---|---|
| `runtime` | 否 —— 运行时断言会在执行期间直接带着违规值触发 panic。 |
| `static` | 无 SMT 模型 —— 不调用求解器，直接报告语法/数据流诊断信息。 |
| `fast` / `complexity_typed` / `formal` | 是 —— 当求解器对取反后的目标返回 `sat` 时，`verum verify` 报告提取出的反例。 |
| `proof` | 无 SMT 模型，除非某条策略委派给了 SMT；策略失败会报告失败的策略和剩余目标。 |
| `thorough` / `reliable` / `certified` | 是 —— 在 `sat` 时报告提取出的反例（并标记任何交叉验证分歧）。 |
| `coherent_static` / `coherent_runtime` / `coherent` | 在经 SMT 消解的 α-义务上生成；ε-监视器 / 一致性失败会报告其自身的一致性诊断信息。 |
| `synthesize` | 无反例模型；综合器会在没有候选函数体满足规约时报告失败。 |

返回 `unknown`（求解器超时或达到资源限制）的验证义务**不会**生成反例——求解器未能作出判定，因此未构造出违规实例。`unknown` 结果会通过专门的诊断信息单独报告，以将其与 `sat` 区分开来。

---

## 2. 反例剖析 {#2-anatomy-of-a-counterexample}

当 `verum verify` 遇到可证伪的契约或安全验证义务时，会通过 `CounterExample::format_with_suggestions` 渲染提取出的模型：

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

每个渲染后的反例最多包含三个区块：

1. **变量赋值（`Counterexample:`）** —— 从求解器模型中提取并排序的 `name = value` 对（当被违反的验证义务仅包含常量时省略）。
2. **违反的约束（`Violates:`）** —— 被该模型证伪的验证义务文本。
3. **修复建议（`Suggestions:`）** —— 基于违反的约束与赋值推导出的可选通俗语言修复建议。

---

## 3. CLI 与 JSON 报告 {#3-cli-and-json-reporting}

`verum verify` 在失败时会直接于终端报告中打印反例（退出码为 `105`）。若要在 CI 仪表盘或编辑器集成中捕获相同的机器可读 JSON 结果，可在验证文件时传入 `--export <PATH>`：

```bash
verum verify src/arith.vr --function quotient --export report.json
```

`results[]` 中的每个失败条目都会在其 `counterexample` 文本字段中携带渲染后的模型：

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

`inconclusive` 或 `timeout` 条目不携带反例，因为求解器未生成证伪模型。完整的 `--export` 报告模式参见 [CLI 工作流](./cli-workflow.md)。

在 Rust 库层（`verum_smt::counterexample`），调用方可以直接检查 `CounterExample` 上的结构化字段（`assignments: Map<Text, CounterExampleValue>`、`description: Text`、`violated_constraint: Text`），并通过 `FailureCategory::meta()` 对运行时安全违例进行分类。

---

## 4. 提取流水线 {#4-extraction-pipeline}

反例在 `verum_smt::counterexample` 中分五个阶段构建。

### 4.1 模型提取与命名 {#4-1-model-extraction-and-naming}

当 SMT 层返回 `sat` 时，`CounterExampleExtractor::new` 接收求解器的模型，并由 `extract(var_names, constraint)` 对其遍历一次，保留声明名称与所请求变量之一匹配的常量，并将每个解释值转换为 `CounterExampleValue`（`Int`、`Bool`、`Float`、`Text`、`Array`、`Record` 或 `Unknown`）。

提取与命名是**同一个遍历阶段**，而非两个独立阶段：`extract_value` 直接**按变量的 Verum 名称**在模型声明中查找常量，因此不存在需要回译的单独原始阶段。

实现位置：`verum_smt::counterexample::CounterExampleExtractor` —— 先调用 `new(&model)`，再调用 `extract(&var_names, constraint)`。

### 4.2 描述格式化 {#4-2-description-formatting}

`CounterExample::new` 根据赋值与被违反的约束派生其 `description`：若赋值映射为空，则生成 `Constraint '<c>' is always false`；否则，描述文本会按排序后的顺序列出 `name = value` 对以及对应约束。

这是对模型进行格式化的步骤，而非对目标的抽象解释（abstract interpretation）。

实现位置：`CounterExample::new`（其私有方法 `generate_description`）；由 `CounterExample::format_with_suggestions` 负责面向用户的渲染输出。

### 4.3 最小化 {#4-3-minimization}

Verum 分两阶段执行最小化——一阶段纯静态处理，一阶段由求解器支撑：

**阶段 1：语法最小化**（始终启用）。这是一个无回调的纯静态阶段（`CounterExample::minimize_syntactic`），会丢弃所有变量名未出现在被违反约束字符串中的赋值。SMT 求解器经常报告用户从未编写过的辅助谓词常量；语法最小化阶段会移除这些常量，使反例仅提及违反约束实际依赖的变量。

单词边界匹配：仅当约束中将 `x` 作为完整标识符标记（token）包含时才保留 `x` —— `xyz` 中的子串匹配**不计入**。这使裁剪器在漏报（false negatives）方面保持保守（误报代价很低——只是多保留一个未使用的变量；而漏报则是 bug——可能会隐藏一个真正相关的变量）。

**阶段 2：增量调试最小化（delta-debugging minimization）**（`CounterExampleMinimizer::minimize`，通过 `CounterExampleAnalyzer::minimize` 进入）。它接收调用方提供的 `is_failing` 谓词并逐个尝试丢弃赋值，仅当移除某个变量会导致验证义务不再失败时才保留该变量。由于重新求解发生在谓词内部，因此求解开销及任何单次查询超时均归属于调用方，而非 `CounterExampleMinimizer` 本身。

流水线组合：`extract → minimize_syntactic → minimize`。语法阶段为增量调试阶段缩小输入域；未提供谓词的调用方仅运行语法最小化阶段（无重新求解开销）。

约简是以**每个赋值（per-ASSIGNMENT）**为单位进行的（丢弃一个变量并重新测试）。变量内部的值收缩——例如将整数二分搜索趋近于零，或逐元素收缩 `List<T>`——尚未实现，最小化阶段本身也没有单独的内置超时限制。

### 4.4 修复建议 {#4-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample, constraint)` 读取**约束文本**及赋值，并给出通俗语言的建议。它当前包含的规则有：

- 存在被见证值违反的数值比较 —— “Add precondition: require `x > 0`”，并指明从约束中提取的变量与边界；
- 约束包含 `/` —— 检查是否存在除零情形；
- 约束提及 `length` 或 `size` —— 验证索引是否在有效范围内；
- 其他情形下给出单一兜底建议：“Add stronger preconditions to rule out this case”。

输出结果由 `CounterExample::format_with_suggestions` 渲染。

规则库是一个基于约束字符串的固定 `if` 链，并非插件接口，也不由 AST 驱动；不存在可扩展的规则模块。

### 4.5 失败类别分类 {#4-5-failure-category-classification}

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
    proof required framework axiom: baez_dolan.aut_o_is_g2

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
| 非线性算术爆炸                     | 切换至 `--solver portfolio` 或 `--mode thorough`；或手动分解目标。  |
| 无界量词实例化                     | 限制量词域（`forall i in 0..n`），将表达式包裹在纯反射辅助函数中以使自动模式提取得到非解释头部，或使用 `have` 步骤手动分解。 |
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

因此，该交互循环是以**每个文件（per-FILE）**为单位提高超时预算后重新验证，并提供证明策略提示。针对单个反例的逐义务交互子命令（`show failed`、`explain <n>`、`reduce <var>`、`trace`）尚未实现。

实现位置：`verum_cli::commands::verify::execute_interactive`。

---

## 9. 反例不是什么 {#9-what-counterexamples-are-not}

- **不是测试。** 在反例值上运行该函数未必会导致崩溃；反例是针对*规范*的逻辑反例，而不一定是运行时崩溃。
- **不保证是最小的。** 语法最小化仅丢弃未被引用的变量，而按赋值的增量调试（delta-debugging）不会将单个标量或列表值向零收缩（任何重新求解均受调用方 `--timeout` 控制）。对于大型验证义务，报告出的值仍可能可以继续约简。
- **不是对所有其他 `x` 证明 `P(x)`。** 反例仅证明 `¬∀ P`，即存在一个证伪实例。它**并不**意味着“几乎所有输入都会证伪该命题”。
- **跨求解器版本不稳定。** 对于同一个可满足（`sat`）的可证伪查询，不同的求解器适配器可能挑选出不同的模型；报告的反例是在组合竞争中率先返回的那个模型。

---

## 10. 扩展功能 {#10-extensions}

- **AST 级别的增量调试**：不仅最小化输入，还对程序本身进行最小化，以隔离矛盾点。
- **反例差异对比**：当某个证明开始失败时，将新反例与最后一次已知成功的记录进行对比。
- **反例回放**：将反例作为基于属性的测试（property-test）种子；将其接入 `verum run` 在真实机器上执行。
- **重度量化目标的反例**：改进 Skolem 化报告，使 `exists x` 失败时直接命名量词绑定变量，而非合成的 Skolem 常量。
- **IDE 集成**：在 VS Code 中以行内悬停提示（hover tooltips）形式展示反例（参见 [LSP](../tooling/lsp.md)）。

---

## 另请参阅 {#see-also}

- [SMT 路由](./smt-routing.md) —— 哪个后端产生了 `sat` 判定结果。
- [证明](./proofs.md) —— 当你编写证明脚本时，系统会改而显示失败的策略及其剩余目标。
- [性能调优](./performance.md) —— 如何剖析并加速验证过程。
- [CLI 工作流](./cli-workflow.md) —— 上下文中的反例命令行标志。
