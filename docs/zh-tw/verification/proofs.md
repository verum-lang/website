---
sidebar_position: 5
title: "證明"
description: "Verum 文件：證明。"
locale: "zh-tw"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/zh-tw/docs/verification/proofs"
---

# 證明 {#proofs}

當 SMT 無法解除一項驗證義務時——例如該理論屬於不可判定、量詞結構過於困難，或是不變量需要歸納法——你就需要撰寫**證明項（proof term）**。

Verum 的證明 DSL 靈感來自 Coq 的策略（tactic）與 Lean 的項模式（term-mode）證明，並直接整合至語言本身。

## 快速開始 {#quick-start}

在同一個檔案中以 `proof by auto` 宣告並解除一項 `theorem`，同時搭配可執行的 `fn main()`：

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

## 定理、引理與公理 {#theorem-lemma-axiom}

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

- **`theorem`** —— 用於後續驗證的具名證明。
- **`lemma`** —— 區域輔助定理（與 `theorem` 相同，但可見性較低）。
- **`axiom`** —— 未經檢查的斷言，應謹慎使用。
- **`corollary`** —— 「由 X 推得」的語法糖。

## 選擇策略 {#choosing-a-tactic}

| 目標形狀 | 建議策略 | 使用範例 |
|---|---|---|
| 線性整數算術／不等式 | `omega` | `a <= b => 2 * a <= 2 * b`、陣列邊界 |
| 環／多項式等式 | `ring` | `a * (b + c) == a * b + a * c` |
| 代數與定義簡化 | `simp` / `unfold` | 展開純輔助函式定義 |
| 串列、樹、自然數上的結構歸納 | `induction x { ... }` | `reverse_reverse`、長度守恆 |
| 逐步等式推導 | `calc { a == { by ... } b }` | 易於閱讀的多步驟代數推導 |
| 一般一階／混合理論 | `auto` / `smt` | 結合不等式、陣列與引理 |
| 反駁不可能的分支 | `contradiction` | 解除不可達的 `match` 分支 |

## 策略 {#tactics}

文法中的 `tactic_name` 產生式列出了以下名稱：

### 決策程序 {#decision-procedures}

| 策略 | 作用 |
|------|------|
| `auto`    | 嘗試 SMT 與常見決策程序 |
| `smt`     | 直接分派至能力路由器 |
| `simp`    | 簡化改寫 |
| `ring`    | 環公理改寫（用於算術） |
| `field`   | 體公理改寫 |
| `omega`   | 線性整數／有理數算術 |
| `blast`   | 積極的同餘閉包與改寫 |
| `trivial` | 透過自反性／顯然成立來解除目標 |

### 證明結構 {#proof-structure}

| 策略 | 作用 |
|------|------|
| `assumption`    | 從作用域內的假設關閉目標 |
| `contradiction` | 從假設集合推導出矛盾（false） |
| `induction x`   | 對 `x` 進行結構歸納 |
| `cases x`       | 對 `x` 進行分情況討論 |
| `rewrite lemma` / `rewrite < lemma` | 使用引理進行改寫（可選的 `<` 可反轉方向；可選的 `at h` 可鎖定特定假設；`rw` 為簡寫） |
| `unfold name`   | 展開定義 |
| `apply lemma`   | 套用具名引理 |
| `exact term`    | 使用給定項關閉目標 |
| `intro` / `intros` | 引入假設 |

### 方體型別論與同倫型別論專用 {#cubical-hott-specific}

| 策略 | 作用 |
|------|------|
| `cubical`         | 路由至方體正規化器 |
| `category_simp`   | 範疇論改寫 |
| `category_law`    | 在目標上自動套用範疇律（`category_law<C>()`，無律名稱引數） |
| `descent_check`   | 驗證下降（descent）風格的性質 |

### 組合子 {#combinators}

```
try { T } [else { T' }]      // 嘗試 T，失敗時回退至 T'
repeat { T }                 // 套用 T 直到不動點（有界 repeat(n) 在 EBNF 中為保留語法）
first { T1; T2; ... }        // 依序嘗試替代方案，於首次成功時停止
all_goals { T }              // 對所有剩餘目標套用 T
focus { T }                  // 對焦點目標套用 T（focus(n) 在 EBNF 中為保留語法）
```

### 結構化證明關鍵字 {#structured-proof-keywords}

```
have   h : T by ...          // 引入帶有證明的區域假設
show   goal                  // 斷言正在證明的目標
suffices T by ...            // 歸約為證明 T
obtain (a, b) from ex        // 解構存在量詞
qed                          // 關閉目前目標（終結）
```

使用者可透過 `tactic` 宣告關鍵字擴充此集合（見下文**策略擴充性**）。

## `calc` —— 等式推導 {#calc-equational-reasoning}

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

## 機器檢查 {#machine-checking}

每一個證明項——無論是手動撰寫、由策略產生，或是從 SMT 憑證生成——都會送達 **`verum_kernel`**，也就是 LCF 風格的可信檢查器。可信核心會針對每個 `CoreTerm` 建構子使用對應的型別規則重新檢查該證明項是否符合其宣告型別——包含 Var / Universe / Pi / Lam / App / Sigma / Pair / Fst / Snd / PathTy / Refl / PathOver / HComp / Transport / Glue / Refine / Quotient / QuotIntro / QuotElim / Inductive / Elim / Axiom，再加上 Diakrisis ε/α 與模態及凝聚（cohesive，∫ ⊣ ♭ ⊣ ♯）算子。完整的規則分類列舉了 38 條具名核心規則（`proof_tree.rs::full_list()` 中的 `KernelRule`）；完整清單與確切的強制執行邊界請參閱[可信核心](/zh-tw/docs/architecture/trusted-kernel)（具名的 `HComp` 與 `Glue` 目前會回傳 `UnsupportedCubical`，而 `replay_smt_cert` 在逐規則檢查重建尚未就緒前，會先驗證憑證封套與驗證義務雜湊，再回傳 `Err(KernelError.UnsupportedSmtCertificate)`——SMT 憑證在核心內不會獲得信任或重播）。可攜式閉合證明重播（`verum-native/1` 以及可選啟用的 `verum-native-funext/1`）會透過 `verum_proof` 的雙重替換＋正規化求值（NbE）檢查器執行，而精確的頂層定理（包含透過 `law(j)` 實例化的僅限 meta 之二階相依律假設 `fn<i: meta X>() -> E(...)`）則透過 `verum_source_proof` 進行繁飾。

正因如此，策略位於 Verum 可信計算基（TCB）的*外部*——有缺陷的策略要麼無法建構證明項，要麼會建構出型別錯誤的證明項而被核心拒絕；它絕不可能讓錯誤的定理蒙混過關。

`@verify(certified)` 還會透過正交驗證技術執行交叉驗證（透過 `verum_smt::portfolio_executor` 中的 `solve_cross_validate`）以及核心形成檢查。封閉的原生證明憑證使用透過 `verum check-proof` 重新檢查的 `.vproof` / `verum-native/1` 格式。請注意 `verum export` 支援 `typed-ir` 與 `owl2-fs`，並會在寫入任何檔案之前以結束代碼 `106` 拒絕外部證明輔助器格式（Lean、Coq、Agda、Dedukti、Metamath）——請參閱[證明匯出](./proof-export.md)。完整規則集合請參閱**[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)**，而假設結果如何在語料庫間進行稽核則請參閱**[框架公理](/zh-tw/docs/verification/framework-axioms)**。

## 攜帶證明位元組碼 {#proof-carrying-bytecode}

Verum 的 VBC（Verum 位元組碼）格式可選擇將證明憑證與位元組碼一同嵌入（透過 `verum_smt::proof_carrying_code`）。模組的使用端可以：

- 獨立驗證這些證明（無需重新執行編譯器）；
- 信任該憑證並略過驗證；
- 若憑證無效則拒絕該模組。

這使得已驗證程式庫的散布成為可能，使用端能夠離線稽核其證明。

## 由下而上建構證明 {#building-a-proof-bottom-up}

1. 先從 `by auto` 開始，看看 SMT 能推進到什麼程度。
2. 若失敗，檢視反例。
3. 引入引理（`have h: T by ...`）來拆解問題。
4. 在需要的地方使用歸納法。
5. 抵達 `qed`。

有經驗使用者的典型工作流程：60% 的驗證義務可由 `by auto` 解決，30% 可由 `by induction X; auto` 解決，僅 10% 需要真正花工夫撰寫證明。

## 常見模式 {#common-patterns}

### 串列上的結構歸納法 {#structural-induction-on-lists}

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

### 和型別上的分情況討論 {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### 反證法 {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ……從 len() 的定義推導出矛盾
        qed
    }
}
```

## 策略擴充性 {#tactic-extensibility}

使用者可以使用 `tactic` 宣告關鍵字（`grammar/verum.ebnf` 的 `tactic_decl`）定義可重用的自訂策略。請注意，從 `proof by custom_tactic()` 直接分派自訂具名策略的證明搜尋目前尚未接入 `verum verify`（請參閱[策略 DSL](./tactic-dsl.md)）：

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

關於參數化策略、組合子代數、後設程式設計原語與標準策略程式庫（`core.proof.tactics`），請參閱**[策略 DSL](./tactic-dsl.md)**。

## 延伸閱讀 {#see-also}

- **[漸進式驗證](/zh-tw/docs/verification/gradual-verification)** —— 何時該動用證明；雙層策略分派機制。
- **[方體型別論與同倫型別論](/zh-tw/docs/verification/cubical-hott)** —— 路徑型別的證明技巧。
- **[框架公理](/zh-tw/docs/verification/framework-axioms)** —— 以明確引用文獻的方式假設外部結果（Lurie HTT、Connes、Petz……），並在證明主體內透過 `apply` 使用。
- **[架構 → SMT 整合](/zh-tw/docs/architecture/smt-integration)** —— 策略如何呼叫求解器。
- **[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)** —— 負責重新驗證策略所輸出每一個證明項的 LCF 檢查迴圈；文法中的 22 個策略全數位於 TCB 之外，因為核心的檢查是唯一的閘門。
