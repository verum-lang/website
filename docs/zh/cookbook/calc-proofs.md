---
title: "使用 `calc` 编写小型证明"
description: 像代数演算一样清晰可读的等式证明——一步步推导。
locale: "zh"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "8cdd6a1e121817b9"
slug: "/zh/docs/cookbook/calc-proofs"
---

# `calc` 证明 {#calc-proofs}

`calc` 代码块通过展示一系列推导步骤来证明等式成立，每一步都由一个策略（tactic）或引理（lemma）给出依据。它读起来就像代数作业一样直观。

### 最简单的推导链 {#the-simplest-chain}

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a*a + 2*a*b + b*b {
    calc {
        (a + b) * (a + b)
      == { by distributivity }   (a + b) * a + (a + b) * b
      == { by distributivity }   a*a + b*a + a*b + b*b
      == { by commutativity }    a*a + a*b + a*b + b*b
      == { by arithmetic }       a*a + 2*a*b + b*b
    }
}
```

每个 `==` 代表一步推导。`{ by … }` 为该重写步骤提供依据。

### 混合关系 {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by refinement_bound } 10 + 1
      == { by arithmetic }       11
    }
}
```

一条推导链可以混合使用 `==`、`<=`、`<`、`>=`、`>`（需沿同一方向保持单调）。最终得出的关系取整条链中**最宽松**的那个关系。

### 结合具名引理 {#with-a-named-lemma}

```verum
lemma reverse_reverse<T>(xs: List<T>): xs.reversed().reversed() == xs {
    proof by induction xs {
        case []            => qed
        case [head, ..tail] => {
            calc {
                [head, ..tail].reversed().reversed()
              == { by unfold reversed }        (tail.reversed().concat([head])).reversed()
              == { by reverse_append_lemma} [head].concat(tail.reversed().reversed())
              == { by ih }                  [head].concat(tail)
              == { by unfold concat }          [head, ..tail]
            };
            qed
        }
    }
}
```

`by ih` 用于引用归纳假设——在 `induction` 块内部可用。

### 前 n 项和证明 {#sum-of-first-n-proof}

```verum
lemma sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum(0..=0)
              == { by unfold sum }    0
              == { by arithmetic } 0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum }    sum(0..=k) + (k+1)
              == { by ih }         k*(k+1)/2 + (k+1)
              == { by ring }       (k+1)*(k+2)/2
              == { by arithmetic } (k+1) * ((k+1) + 1) / 2
            }
        }
    }
}
```

### 具名策略 {#named-tactics}

常用 `by` 策略：

| 策略 | 用途 |
|---|---|
| `by auto` | 尝试 SMT 及其他所有可用策略 |
| `by omega` | 线性整数算术 |
| `by ring` | 环公理重写 |
| `by simp [rules]` | 化简重写 |
| `by arithmetic` | `omega + ring` 的别名 |
| `by def NAME` | 展开 `NAME` 的定义 |
| `by distributivity`、`by commutativity`、`by associativity` | 代数律 |
| `by ih` | 归纳假设（在 `induction` 内部使用） |
| `by <lemma_name>` | 引用先前已证明的引理 |

### 为什么使用 `calc`？ {#why-calc}

相比单独写一个 `by auto`：

- **可读性强**：每一步都清晰记录了*原因*——非常适合代码审查。
- **稳健性高**：如果某一步失败，你能立刻定位到具体是哪一步。
- **可组合性好**：具名引理可以成为可复用的证明积木。
- **速度快**：SMT 会分别求解每一步；拆分成小步往往比求解一个庞大的整体验证目标快得多。

### 当 `calc` 不足以应对时 {#when-calc-isn-t-enough}

- 证明需要分情况讨论 → 在证明块内部对被审查值使用 `match`。
- 需要归纳法 → 将其包裹在 `by induction x { case ... => calc { ... } }` 中。
- 需要使用函数外延性 → `by ext; calc { ... }`。
- 需要高阶推理 → 回退到显式证明项。

### 另见 {#see-also}

- **[验证 → 证明](/zh/docs/verification/proofs)** — 完整的策略 DSL。
- **[已验证数据结构教程](/zh/docs/tutorials/verified-data-structure)** — 循环不变量与 SMT 验证实战。
