---
title: "為現有函式加上 `@verify(formal)`"
description: "逐步將一般函式提升至更高的驗證層級。"
locale: "zh-tw"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "642fb694b3cd98a3"
slug: "/zh-tw/docs/cookbook/adding-verification"
---

# 加上 `@verify(formal)` {#adding-verify-formal}

現有程式碼預設已經享有 `@verify(static)` —— 包含資料流分析、CBGR（基於權能與世代的參考）以及基本的精化型別檢查。以下說明如何將單一函式進一步提升至 SMT 形式驗證層級。

### 起點 {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### 步驟 1 —— 宣告跨參數不變式 {#step-1-state-the-cross-parameter-invariant}

`clamp` 必須滿足 `hi >= lo` 才有意義。將這項條件編碼進型別中：

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

無法證明 `hi >= lo` 的呼叫端現在會在編譯期收到錯誤。

### 步驟 2 —— 加上後置條件 {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### 步驟 3 —— 開啟 SMT 驗證 {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

建置輸出：

```
[verify] clamp   ✓ (formal, 6 ms)
```

完成了 —— 能力路由器（capability router）已將任務分派至 SMT 層，且後置條件在每個分支上皆獲得證明。

### 提升迴圈驗證層級 —— 加上不變式 {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

三個關鍵要素：

- **`invariant`** 在進入迴圈時及每次疊代結束後皆須成立。
- **`decreases`** 在每次疊代都嚴格遞減 —— 用於證明終止性。
- 不變式加上迴圈結束條件 `!(i < n)` 共同推導出後置條件。

### 提升至組合式驗證（portfolio） {#graduating-to-portfolio}

針對程式碼中最關鍵的 1% 部分：

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

這會並行執行多個求解器配接器（solver adapter），並確認它們的結果一致。該函式的編譯成本約為原本的 2 倍；若出現不一致 → 觸發 CI 失敗並提供詳細診斷資訊。

### 當 SMT 驗證失敗時 {#when-smt-fails}

常見的失敗模式與修正方式：

**「Timed out after 5000 ms」（逾時 5000 毫秒）**：無界量詞、高度非線性運算，或求解器無法拆解的述詞。

- 加入中間斷言：`assert(helper_lemma());` —— 將證明拆分為較小步驟。
- 將複雜的述詞移至具名的反映函式（reflected function），讓求解器能夠重複使用。
- 升級至 `@verify(thorough)` —— 並行競跑可用的求解器配接器與基於策略（tactic-based）的證明搜尋；不同配接器在處理非線性算術與字串時各有強項，因此並行競跑往往能突破棘手的目標。
- 為量詞加上邊界：`forall x: Int. P(x)` → `forall x in 0..n. P(x)`。

**「Counter-example: …」（反例）**：求解器找到了違反合約的輸入。

- 仔細檢視反例 —— 有時候問題出在合約本身有誤，而非程式碼。
- 或者程式碼在某個未曾考量的極端情況下確實有錯。

**「Cannot prove termination」（無法證明終止性）**：缺少 `decreases` 或指定的量度不正確。

- 任何良基量度（well-founded measure）皆可使用：`n - i`、`xs.len()`，或字典序配對 `(xs.len(), ys.len())`。
- 針對較特殊的遞迴形式，可提供 `decreases measure_fn(&inputs)`。

### 工作流程建議 {#workflow-tip}

從嚴格開始，必要時再適度放寬：

```
@verify(runtime)      →   原型開發；僅執行斷言檢查
@verify(static)       →   預設層級；零額外驗證開銷
@verify(formal)       →   標註不變式；由 SMT 層進行證明
@verify(thorough)     →   安全關鍵程式碼；多重配接器交叉驗證
@verify(certified)    →   核心等級（kernel-class）；必須產生證明項（proof term）
```

隨著程式碼逐漸成熟，持續將重要項目往下清單推進。

### 延伸閱讀 {#see-also}

- **[漸進式驗證](/zh-tw/docs/verification/gradual-verification)**
- **[SMT 路由](/zh-tw/docs/verification/smt-routing)** —— 求解器配接器的選擇機制。
- **[已驗證資料結構教學](/zh-tw/docs/tutorials/verified-data-structure)** —— 包含迴圈不變式的完整實戰演練。
