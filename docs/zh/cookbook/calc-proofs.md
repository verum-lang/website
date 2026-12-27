---
title: "使用 calc 编写小型证明"
description: 像代数演算一样清晰可读的等式证明——一步步推导。
locale: "zh"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/zh/docs/cookbook/calc-proofs"
---

# `calc` 证明 {#calc-proofs}

`calc` 代码块通过展示一系列推导步骤来证明等式或序关系，每一步都由一个策略（tactic）或引理（lemma）给出依据。它读起来就像代数作业一样直观。

## 快速开始 {#quick-start}

在 `calc` 定理块中逐步证明二项式展开恒等式，并在 `fn main()` 中使用具体整数验证该恒等式：

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a * a + 2 * a * b + b * b {
    calc {
        (a + b) * (a + b)
      == { by distributivity } (a + b) * a + (a + b) * b
      == { by distributivity } a * a + b * a + a * b + b * b
      == { by commutativity }  a * a + a * b + a * b + b * b
      == { by arithmetic }     a * a + 2 * a * b + b * b
    }
}

fn main() {
    let a = 3;
    let b = 5;
    assert_eq((a + b) * (a + b), a * a + 2 * a * b + b * b);
    print(f"calc ok: {(a + b) * (a + b)}");
}
```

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

每个 `==` 代表一步推导。`{ by ... }` 块为该重写步骤提供依据（你也可以写成后缀形式 `== target by justification`）。

### 混合关系 {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

一条推导链可以混合使用 `==`、`<=`、`<`、`>=`、`>`（需沿同一方向保持单调）。推导链最终确立的关系是其中使用的**最宽松**的关系。

### 结合具名引理 {#with-a-named-lemma}

```verum
pure fn rev<T>(xs: List<T>) -> List<T> {
    match xs {
        [] => [],
        [head, ..tail] => rev(tail).concat([head]),
    }
}

lemma rev_involutive<T>(xs: List<T>): rev(rev(xs)) == xs {
    proof by induction xs {
        case [] => qed
        case [head, ..tail] => {
            calc {
                rev(rev([head, ..tail]))
              == { by unfold rev }           rev(rev(tail).concat([head]))
              == { by reverse_append_lemma } [head].concat(rev(rev(tail)))
              == { by IH }                   [head].concat(tail)
              == { by unfold concat }        [head, ..tail]
            };
            qed
        }
    }
}
```

`by IH`（或 `by induction_hypothesis`）用于在 `induction` 证明内部引用归纳假设。

### 前 n 项和证明 {#sum-of-first-n-proof}

```verum
pure fn sum_to(n: Int { self >= 0 }) -> Int {
    if n == 0 { 0 } else { sum_to(n - 1) + n }
}

lemma sum_first_n(n: Int { self >= 0 }): sum_to(n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum_to(0)
              == { by unfold sum_to } 0
              == { by arithmetic }    0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum_to(k + 1)
              == { by unfold sum_to } sum_to(k) + (k + 1)
              == { by IH }            k * (k + 1) / 2 + (k + 1)
              == { by ring }          (k + 1) * (k + 2) / 2
              == { by arithmetic }    (k + 1) * ((k + 1) + 1) / 2
            }
        }
    }
}
```

### 具名策略 {#named-tactics}

`calc` 步骤中常用的 `by` 依据：

| 策略 | 用途 |
|---|---|
| `by auto` | 运行完整的自动验证阶梯（平凡、结构化与形式化消解） |
| `by omega` | 线性整数算术 |
| `by ring` | 环公理重写 |
| `by field` | 域公理重写 |
| `by simp [rules]` | 带可选引理列表的化简重写 |
| `by arithmetic` | 通过自动证明器进行整数算术消解 |
| `by unfold NAME` | 展开 `NAME` 的定义（或不带参数直接使用 `by definition` / `by def`） |
| `by distributivity`、`by commutativity`、`by associativity` | 代数律 |
| `by precondition`、`by assumption` | 从作用域内的前置条件或假设闭合当前步骤 |
| `by IH` | 归纳假设（在 `induction` 内部使用；别名：`by induction_hypothesis`） |
| `by <lemma_name>` | 引用先前已证明的引理（`by apply <lemma_name>` 的简写） |

### 为什么使用 `calc`？ {#why-calc}

相比单独写一个 `by auto`：

- **可读性强**：每一步都清晰记录了*原因*——非常适合代码审查。
- **稳健性高**：如果某一步失败，你能立刻定位到具体是哪一步。
- **可组合性好**：具名引理可以成为可复用的证明积木。
- **速度快**：形式化验证引擎会分别消解每一步；拆分成小的局部步骤往往比验证一个庞大的整体目标更快。

### 当 `calc` 不足以应对时 {#when-calc-isn-t-enough}

- 证明需要分情况讨论 → 使用 `proof by cases x { case ... => ... }`。
- 需要归纳法 → 将其包裹在 `proof by induction x { case ... => calc { ... } }` 中。
- 需要中间事实 → 在 `calc` 代码块之前使用 `have h: P by ...;` 引入。
- 需要路径相等或高阶推理 → 结合使用 `by cubical`、结构化证明步骤或显式证明项（`proof = ...`）。

### 另见 {#see-also}

- **[验证 → 证明](/zh/docs/verification/proofs)** — 完整的策略 DSL。
- **[已验证数据结构教程](/zh/docs/tutorials/verified-data-structure)** — 循环不变量与形式化验证实战。
