---
sidebar_position: 5
title: 证明
description: "Verum 文档：证明。"
locale: "zh"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/zh/docs/verification/proofs"
---

# 证明 {#proofs}

当 SMT 无法消解某项验证义务时——因为所在理论不可判定、量词结构过于复杂，或者不变式需要归纳法——就需要编写**证明项（proof term）**。

Verum 的证明 DSL 受到 Coq 策略（tactics）和 Lean 项模式证明（term-mode proofs）的启发，但被直接集成到了语言之中。

## 快速开始 {#quick-start}

在与可运行 `fn main()` 相同的文件中声明并用 `proof by auto` 消解一条 `theorem`：

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## 定理、引理与公理 {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** —— 用于后续验证的具名证明。
- **`lemma`** —— 局部辅助证明（与 `theorem` 相同，但可见性更低）。
- **`axiom`** —— 未经检查的断言。应谨慎使用。
- **`corollary`** —— 表示“由 X 推出”的语法糖。

## 选择策略 {#choosing-a-tactic}

| 目标形态 | 推荐策略 | 示例用法 |
|---|---|---|
| 线性整数算术 / 不等式 | `omega` | `a <= b => 2 * a <= 2 * b`、数组边界 |
| 环 / 多项式等式 | `ring` | `a * (b + c) == a * b + a * c` |
| 代数与定义化简 | `simp` / `unfold` | 展开纯辅助函数定义 |
| 针对列表、树、自然数的结构归纳 | `induction x { ... }` | `reverse_reverse`、长度保持 |
| 逐步等式推理 | `calc { a == { by ... } b }` | 可读的多步代数推导 |
| 通用一阶逻辑 / 混合理论 | `auto` / `smt` | 组合不等式、数组与引理 |
| 反驳不可能的分支 | `contradiction` | 消解不可达的 `match` 分支 |

## 策略 {#tactics}

语法中的 `tactic_name` 产生式列出了以下名称：

### 判定过程 {#decision-procedures}

| 策略 | 作用 |
|--------|------|
| `auto`    | 尝试 SMT 与常用判定过程 |
| `smt`     | 直接分发给能力路由器（capability router） |
| `simp`    | 化简重写 |
| `ring`    | 环公理重写（用于算术） |
| `field`   | 域公理重写 |
| `omega`   | 线性整数 / 有理数算术 |
| `blast`   | 激进的同余闭包与重写 |
| `trivial` | 通过自反性或立即可得性消解 |

### 证明结构 {#proof-structure}

| 策略 | 作用 |
|--------|------|
| `assumption`    | 从当前作用域内的假设关闭目标 |
| `contradiction` | 从假设集合中导出矛盾 |
| `induction x`   | 对 `x` 进行结构归纳 |
| `cases x`       | 对 `x` 进行分情况讨论 |
| `rewrite lemma` / `rewrite < lemma` | 使用引理进行重写（可选的 `<` 反转方向；可选的 `at h` 针对特定假设；`rw` 为简写） |
| `unfold name`   | 展开定义 |
| `apply lemma`   | 应用具名引理 |
| `exact term`    | 用给定的证明项直接关闭目标 |
| `intro` / `intros` | 引入假设 |

### 立方体同伦 / 同伦类型论（Cubical / HoTT）专用 {#cubical-hott-specific}

| 策略 | 作用 |
|--------|------|
| `cubical`         | 路由至立方体正规化器（cubical normaliser） |
| `category_simp`   | 范畴论重写 |
| `category_law`    | 在目标上自动应用范畴律（`category_law<C>()`，不带定律名称参数） |
| `descent_check`   | 验证下降（descent）风格的性质 |

### 组合子 {#combinators}

```
try { T } [else { T' }]      // 尝试 T，失败时回退到 T'
repeat { T }                 // 应用 T 直至不动点（有界形式 repeat(n) 在 EBNF 中为保留语法）
first { T1; T2; ... }        // 按顺序尝试备选策略，在首次成功时停止
all_goals { T }              // 对所有剩余目标应用 T
focus { T }                  // 对当前聚焦的目标应用 T（focus(n) 在 EBNF 中为保留语法）
```

### 结构化证明关键字 {#structured-proof-keywords}

```
have   h : T by ...          // 引入带有证明的局部假设
show   goal                  // 断言当前正在证明的目标
suffices T by ...            // 归约为证明 T
obtain (a, b) from ex        // 解构存在量词
qed                          // 关闭当前目标（终结符）
```

用户可以通过 `tactic` 声明关键字扩展此策略集（参见下方的**策略可扩展性**）。

## `calc` —— 等式推理 {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## 机器检查 {#machine-checking}

每一个证明项——无论是手写的、由策略生成的，还是从 SMT 证书重建的——最终都会到达 **`verum_kernel`**，即 LCF 风格的可信检查器。内核针对每一个 `CoreTerm` 构造子（Var / Universe / Pi / Lam / App / Sigma / Pair / Fst / Snd / PathTy / Refl / PathOver / HComp / Transport / Glue / Refine / Quotient / QuotIntro / QuotElim / Inductive / Elim / Axiom，外加 Diakrisis ε/α、模态及凝聚（∫ ⊣ ♭ ⊣ ♯）算子）使用对应的类型规则，对其声明类型重新进行类型检查。完整的规则分类体系共列举了 38 条具名内核规则（`proof_tree.rs::full_list()` 中的 `KernelRule`）；完整列表与精确的执行边界请参阅[可信内核](/zh/docs/architecture/trusted-kernel)（具名 `HComp` 与 `Glue` 目前返回 `UnsupportedCubical`，而 `replay_smt_cert` 在校验完证书信封与义务哈希后会返回 `Err(KernelError.UnsupportedSmtCertificate)`——SMT 证书在内核中不被信任或回放）。可移植的封闭证明重放（`verum-native/1` 与可选启用的 `verum-native-funext/1`）由 `verum_proof` 的替换 + NbE 双检查器执行，精确顶层定理（包括通过 `law(j)` 实例化的纯元参数二阶依值定律假设 `fn<i: meta X>() -> E(...)`）则通过 `verum_source_proof` 繁饰。

正因如此，所有策略都位于 Verum 的可信计算基（TCB）*之外*——有缺陷的策略要么无法构造出证明项，要么构造出类型错误、被内核拒绝的证明项；它绝不可能把虚假的定理偷渡过这道门控。

`@verify(certified)` 还会通过正交验证技术额外执行交叉验证（经由 `verum_smt::portfolio_executor` 中的 `solve_cross_validate`）以及内核构造检查。闭合的原生证明证书使用可通过 `verum check-proof` 重新检查的 `.vproof` / `verum-native/1` 格式。请注意，`verum export` 支持 `typed-ir` 与 `owl2-fs`，并在写出任何文件前以退出码 `106` 拒绝外部证明助手格式（Lean、Coq、Agda、Dedukti、Metamath）——参见[证明导出](./proof-export.md)。完整规则集请参阅**[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)**，关于公设结果如何在语料库中接受审计请参阅**[框架公理](/zh/docs/verification/framework-axioms)**。

## 携带证明的字节码 {#proof-carrying-bytecode}

Verum 的 VBC（Verum 字节码）格式支持在字节码旁可选地嵌入证明证书（通过 `verum_smt::proof_carrying_code`）。模块的使用方可以：

- 独立验证这些证明（无需重新运行编译器）；
- 信任该证书并跳过验证；
- 在证书无效时拒绝该模块。

这使得分发经过验证的库成为可能，使用方可以离线审计证明。

## 自底向上构建证明 {#building-a-proof-bottom-up}

1. 先从 `by auto` 开始，观察 SMT 能推进到哪一步。
2. 如果失败，检查反例。
3. 引入引理（`have h: T by ...`）来分解问题。
4. 在需要的地方进行归纳。
5. 抵达 `qed`。

典型熟练用户的工作流中：60% 的验证义务只需 `by auto`，30% 只需 `by induction X; auto`，只有 10% 需要真正投入手工证明。

## 常见模式 {#common-patterns}

### 列表上的结构归纳 {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### 和类型上的分情况讨论 {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### 反证法 {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... 从 len() 的定义中导出矛盾
        qed
    }
}
```

## 策略可扩展性 {#tactic-extensibility}

用户可以通过 `tactic` 声明关键字（`grammar/verum.ebnf` 中的 `tactic_decl`）定义可复用的自定义策略。请注意，从 `proof by custom_tactic()` 直接进行自定义具名策略的证明搜索分发尚未接入 `verum verify`（参见[策略 DSL](./tactic-dsl.md)）：

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

关于带参数的策略、组合子代数、元编程原语以及标准策略库（`core.proof.tactics`），请参阅**[策略 DSL](./tactic-dsl.md)**。

## 另请参阅 {#see-also}

- **[渐进式验证](/zh/docs/verification/gradual-verification)**
  —— 何时应当使用证明；双层策略分发机制。
- **[立方体同伦与 HoTT](/zh/docs/verification/cubical-hott)** —— 路径类型的证明技巧。
- **[框架公理](/zh/docs/verification/framework-axioms)** —— 带有显式引用的外部公设结果（Lurie HTT、Connes、Petz……），在证明体内通过 `apply` 消费。
- **[架构 → SMT 集成](/zh/docs/architecture/smt-integration)**
  —— 策略如何调用求解器。
- **[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)**
  —— 重新验证策略所生成每一个证明项的 LCF 检查循环；全部 22 条语法级策略均位于 TCB 之外，因为内核检查是唯一的准入门控。
