---
title: "使用 calc 撰寫小型證明"
description: "如同代數演算般易讀的等式證明——一步一步推導。"
locale: "zh-tw"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/zh-tw/docs/cookbook/calc-proofs"
---

# `calc` 證明 {#calc-proofs}

`calc` 區塊透過展示一連串步驟來證明等式或序關係（ordering relation），每個步驟皆由一個策略（tactic）或引理（lemma）提供依據。讀起來就像代數作業一樣直觀。

## 快速入門 {#quick-start}

在 `calc` 定理區塊中逐步證明二項式展開，並在 `fn main()` 中以具體整數驗證該恆等式：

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

### 最簡單的推導鏈 {#the-simplest-chain}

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

每個 `==` 都是一個步驟。`{ by ... }` 區塊為該次改寫提供依據（你也可以寫成後綴形式 `== target by justification`）。

### 混合關係 {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

一條推導鏈可以混合使用 `==`、`<=`、`<`、`>=`、`>`（須維持單方向單調性）。整條推導鏈最終建立的關係是其中所使用**最寬鬆**的那個關係。

### 搭配具名引理 {#with-a-named-lemma}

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

`by IH`（或 `by induction_hypothesis`）會在 `induction` 證明內部參考歸納假設（inductive hypothesis）。

### 前 n 項總和證明 {#sum-of-first-n-proof}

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

`calc` 步驟中常見的 `by` 證明依據：

| 策略 | 用途 |
|---|---|
| `by auto` | 執行完整的自動化驗證階梯（包含平凡、結構化與形式化消解） |
| `by omega` | 線性整數算術 |
| `by ring` | 環公理（ring-axiom）改寫 |
| `by field` | 體公理（field-axiom）改寫 |
| `by simp [rules]` | 搭配選用引理清單的簡化改寫 |
| `by arithmetic` | 透過自動化證明器消解整數算術 |
| `by unfold NAME` | 展開 `NAME` 的定義（或不帶引數的裸 `by definition` / `by def`） |
| `by distributivity`、`by commutativity`、`by associativity` | 代數運算律 |
| `by precondition`、`by assumption` | 從目前作用域的前置條件或假設直接結束步驟 |
| `by IH` | 歸納假設（用於 `induction` 內部；別名：`by induction_hypothesis`） |
| `by <lemma_name>` | 參考先前已證明的引理（`by apply <lemma_name>` 的簡寫） |

### 為何使用 `calc`？ {#why-calc}

相較於單一的 `by auto`：

- **可讀性高**：每一步都清楚記錄了*原因* —— 在程式碼審查（code review）時非常實用。
- **穩健性佳**：如果某個步驟失敗，你能精確知道是哪一步出了問題。
- **可組合性強**：具名引理會成為可重複使用的基礎建構塊。
- **速度快**：形式化驗證引擎會個別消解每個步驟；小型的局部步驟比單一龐大目標驗證得更快。

### 當 `calc` 不足時 {#when-calc-isn-t-enough}

- 證明需要分情況討論 → 使用 `proof by cases x { case ... => ... }`。
- 需要歸納法 → 包裝在 `proof by induction x { case ... => calc { ... } }` 之中。
- 需要中間事實 → 在 `calc` 區塊前以 `have h: P by ...;` 引入。
- 需要路徑等式（path equality）或高階推理 → 結合 `by cubical`、結構化證明步驟，或顯式證明項（`proof = ...`）。

### 延伸閱讀 {#see-also}

- **[驗證 → 證明](/zh-tw/docs/verification/proofs)** —— 完整的策略 DSL。
- **[已驗證資料結構教學](/zh-tw/docs/tutorials/verified-data-structure)** —— 迴圈不變式與形式化驗證實務。
