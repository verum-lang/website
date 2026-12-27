---
title: 调试 SMT 验证失败
description: "当求解器无法证明你的义务时——一份诊断排障手册。"
locale: "zh"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/zh/docs/cookbook/smt-debug"
---

# 调试 SMT 验证失败 {#debugging-smt-failures}

你为函数添加了 `@verify(formal)`，编译器提示求解器无法证明后置条件，而你不知道原因。本页就是为此准备的排障手册。

## 快速开始 {#quick-start}

对比失败的反例与修正后可在 SMT 下顺利通过验证的 `@verify(formal)` 后置条件（`result >= 0`）：

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### 四种状态 {#the-four-states}

| 求解器返回 | 含义 | 应对措施 |
|---|---|---|
| `unsat` | 义务为真 | 无需操作——继续编译 |
| `sat` + 反例 | **为假**——该义务可能被违反 | 修复代码或放宽契约 |
| `unknown` | 无法在时限内判定 / 难度过高 | 降低该义务的复杂度 |
| timeout | 未能在 `solver_timeout_ms` 内完成 | 简化条件或提高超时预算 |

### 解读反例 {#read-the-counter-example}

`verum verify` 打印的是按函数分组的报告，而非锚定到源码行号的诊断信息。例如，验证 `fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` 会生成：

```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

这里没有源码行号或脱字符指示——反例是 `Counterexample:` 下的一个扁平绑定列表，它是求解器通过符号化检查函数所找到的*最弱*违例输入，未必对应于某个特定调用点的值。对于 `push` 风格的义务，你会看到同样的格式，只是 `result`/`x` 会被替换为 `self` 的字段以及被压入的值。

反例往往能揭示你未曾考虑到的边界情况（溢出、空集合、NaN）。

### 诊断标志 {#diagnostic-flags}

让证明器输出它的推理过程：

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

每一行都会标出所使用的策略（tactic）、面对的目标以及结果；对于 `apply`，还会额外报告引理是如何实例化的，并在失败时打印合一（unification）的两侧表达式。这能区分两种在外部看起来一模一样的失败：一种是目标*很难*，另一种是目标*缺乏约束*（因为其谓词从未被反射）。

使用 `verum verify --dump-smt <DIR>` 可将生成的 SMT-LIB 查询保存到磁盘以供离线检查，使用 `--check-smt-formula <FILE>` 可重放单条查询。

统计每条义务的耗时：

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### 排障手册——“求解器无法证明本应为真的义务” {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. 它真的为真吗？ {#1-is-it-actually-true}

显而易见但至关重要。手动推演一遍，并编写一条属性测试：

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

如果属性测试找到了反例，说明该断言本身就是假的。

#### 2. 缺少循环不变量 {#2-missing-invariant}

对于循环：`invariant` 子句在与循环退出条件结合后，必须能够蕴含后置条件。常见遗漏包括：

- 循环变量边界（`0 <= i && i <= n`）。
- 累加器不变量（`sum == i * (i+1) / 2`）。
- 结构性不变量（`xs.iter().take(i).all(|x| pred(x))`）。

将循环结束后的状态写成合取式；其中的每一个合取项都需要某条不变量给出显式支撑。

#### 3. 缺少 `decreases` {#3-missing-decreases}

对于复杂循环，循环终止性不会自动证明。请提供一个显式的 `decreases measure;` 子句。

#### 4. 量词问题 {#4-quantifier-trouble}

`forall x: Int. P(x)`——无界量词——会迫使求解器自行合成实例化项。请为其加上边界：

```verum
forall i in 0..n. P(i)               // 带有边界
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. 非线性算术 {#5-nonlinear-arithmetic}

不同求解器适配器在非线性算术上的能力各不相同。能力路由器已经会将非线性目标路由到当前可用的最强适配器，但如果仍然不够，请提升验证等级：

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` 在形式化 SMT 组合求解之上增加了更深入的不变量合成，而 `@verify(reliable)` 会跨多个适配器交叉核验求解器结论。否则，请提供引理来将推理过程线性化。

#### 6. 辅助函数未被反射 {#6-the-helper-never-reflected}

如果谓词调用了某个辅助函数，该辅助函数必须满足反射条件（纯函数、单表达式、参数化）。否则求解器看到的将是一个无法展开的未解释函数（uninterpreted function）——此时目标问题不在于太难，而在于缺乏约束。反射警告信息会指明未能反射的叶子函数。

参见[逻辑函数](/zh/docs/cookbook/logic-functions)。

#### 7. 单个函数中包含过多义务 {#7-too-many-obligations-in-one-function}

拆分函数。每条义务都是独立求解的；目标越小越容易证明。

### 排障手册——“求解器超时” {#playbook-solver-times-out}

1. **提高超时预算**（临时调高，以确认是否只是硬性时间上限问题）：

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **简化函数体**。将中间计算提取为带有各自契约的辅助函数。拆分合取形式的后置条件。

3. **升级验证策略**：

   ```verum
   @verify(thorough)    // 形式化 SMT 组合求解 + 完整不变量检查
   @verify(reliable)    // 跨多个适配器的交叉求解器一致性校验
   @verify(certified)   // 由证明内核重新检查的证明证书
   ```

   能力路由器已经会将非线性 / 字符串 / 有限模型查找目标路由到最强的可用适配器，并将 LIA / 位向量 / 数组目标路由到开销最低的适配器，因此你无需手动固定后端——升级验证策略才是正确的调节手段。

4. **提供归纳提示**：

   ```verum
   // 单独证明一条引理；在主证明中应用它。
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **仅将 `assume` 用作最后的 `unsafe` 前提**（只要可能，始终优先使用已证明的 `lemma` 或受检的 `assert(...)` —— 虚假的 `assume` 在运行时属于未定义行为）：

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: 调用方不变量保证此处 `condition_that_holds` 成立。
   unsafe { assume(condition_that_holds); }
   // ... 函数的其余部分 ...
   ```

### 排障手册——“反例很奇怪” {#playbook-counter-example-is-weird}

“奇怪”通常意味着以下情况之一：

- **整数溢出**：`Int` 是 64 位整数；反例可能包含接近 `Int.MAX` 的值。请添加显式边界。
- **NaN / 无穷大**：浮点数允许 `NaN`，且它与任何值都不相等（≠）。请使用 `is_finite()` 守卫。
- **空集合**：长度为零会破坏许多不变量。请添加 `self.len() > 0` 精化约束或显式处理空集合分支。
- **幽灵字段（Ghost field）**：某个字段的值未受约束。请添加不变量将其与可观测状态关联起来。

### 排障手册——“求解器结论不一致” {#playbook-solver-disagreement}

使用 `@verify(reliable)` 时，多个求解器适配器会检查同一条义务且必须达成一致。如果其中两个返回了相互矛盾的结论，这可能是求解器本身的缺陷，而非你代码的问题。处理步骤：

1. **使用 `verum verify --dump-smt <DIR>` 与 `verum verify --solver-protocol` 检查原始查询与协议追踪**。
2. **检查是否超时**——有时由于资源限制，`unknown` 会在不同适配器间表现出不同的结果。
3. **提交缺陷报告**并附上最小复现用例——同时提交给 Verum 与上游求解器维护者。

### 通用建议 {#general-tips}

- **从小处着手**：在全项目启用 `@verify(formal)` 之前，先完整验证一个短小函数。
- **增量证明**：将子结论证明为具名 `lemma`，再在主定理中用 `apply` 引用。
- **留意缓存**：如果你只修改了函数体而求解器突然报错，尝试执行 `verum smt-stats --reset`。
- **打印调试信息**：运行 `VERUM_TRACE_PROOFS=1 verum verify <file>` 查看策略搜索追踪，运行 `verum verify --solver-protocol <file>` 在 stderr 上记录每条求解器命令与响应（`[→]` / `[←]`），或运行 `verum verify --profile-obligation --function <name> <file>` 对单个函数的每条契约子句进行耗时分析。

### 延伸阅读 {#see-also}

- **[验证 → SMT 路由](/zh/docs/verification/smt-routing)** — 哪个求解器负责哪类问题。
- **[验证 → 证明](/zh/docs/verification/proofs)** — 当 SMT 不足以完成证明时，如何手写证明。
- **[架构 → 验证流水线](/zh/docs/architecture/verification-pipeline)** — SMT 验证子系统的内部架构。
