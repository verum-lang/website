---
title: "為現有函式加上 @verify(formal)"
description: "逐步將一般函式提升至更高的驗證層級。"
locale: "zh-tw"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/zh-tw/docs/cookbook/adding-verification"
---

# 加上 `@verify(formal)` {#adding-verify-formal}

現有程式碼預設已經享有 `@verify(static)` —— 包含資料流分析、CBGR（基於權能與世代的參考）以及基本的精化型別檢查。以下說明如何將單一函式進一步提升至 SMT 形式驗證層級。

## 快速入門 {#quick-start}

透過參數精化（`hi: Int { self >= lo }`）與後置條件子句（`where ensures ...`），將輔助函式 `clamp` 提升至 `@verify(formal)` 驗證層級：

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## 驗證層級與迴圈子句 {#verification-levels-summary}

| 標註／子句 | 檢查內容 | 典型耗時 | 適用時機 |
|---|---|---|---|
| `@verify(runtime)` | 僅產生執行時期斷言（不呼叫 SMT） | 0 ms 編譯 | 早期原型開發與動態邊界 |
| `@verify(static)` | 資料流、CBGR 與結構型別檢查 | &lt; 1 ms | 日常函式（預設快速路徑） |
| `@verify(fast)` | 具短逾時的能力路由 SMT（unknown 結果不會阻斷） | ~1–10 ms | 需即時回饋的快速疊代編輯 |
| `@verify(formal)` | `requires`、`ensures` 與精化約束的完整 SMT 證明 | ~5–100 ms | 正式環境不變式與商業邏輯 |
| `@verify(thorough)` / `reliable` / `certified` | 組合求解器競速、跨求解器一致性驗證，以及核心檢查的憑證 | 50 ms – 數秒 | 安全關鍵剖析器、密碼學與配置器 |
| `invariant <pred>` / `decreases <expr>` | 迴圈歸納不變式＋嚴格終止性度量 | 與 `@verify(formal)`+ 一併證明 | 經形式驗證函式內的每個迴圈 |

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

建置與驗證：

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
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

### 進階至徹底與跨求解器驗證 {#graduating-to-thorough-and-cross-solver-verification}

針對程式碼中最關鍵的 1% 部分，從 `@verify(formal)` 再往上推進一層：

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** 將完整 SMT 驗證與更深入的迴圈及型別不變式檢查配對。
- **`@verify(reliable)`** 會跨多個求解器配接器檢查該驗證義務並要求其結果一致；若出現不一致則驗證失敗並提供診斷資訊。

### 當 SMT 驗證失敗時 {#when-smt-fails}

常見的失敗模式與修正方式：

**「Timeout after 10000ms (limit 10000ms)」**（預設逾時為 `10_000` ms）：無界量詞、高度非線性運算，或求解器無法拆解的述詞。

- 加入中間斷言：`assert(helper_lemma());` —— 將證明拆分為較小步驟。
- 將複雜的述詞移至具名的反映函式（reflected function），讓求解器能夠重複使用。
- 升級至 `@verify(thorough)`（形式驗證＋完整不變式檢查）或 `@verify(reliable)`（跨求解器一致性），或透過 `@verify(proof)` 提供明確的 `lemma` 提示與策略證明。
- 為量詞加上邊界：`forall x: Int. P(x)` → `forall x in 0..n. P(x)`。

**「Counter-example: …」（反例）**：求解器找到了違反合約的輸入。

- 仔細檢視反例 —— 有時候問題出在合約本身有誤，而非程式碼。
- 或者程式碼在某個未曾考量的極端情況下確實有錯。

**「Cannot prove termination」（無法證明終止性）**：缺少 `decreases` 或指定的量度不正確。

- 任何良基量度（well-founded measure）皆可使用：`n - i`、`xs.len()`，或以逗號分隔的字典序量度（`decreases xs.len(), ys.len()`）。
- 針對較特殊的遞迴形式，可提供 `decreases measure_fn(&inputs)`。

### 工作流程建議 {#workflow-tip}

從嚴格開始，必要時再適度放寬：

```
@verify(runtime)      →   原型開發；僅執行期斷言檢查
@verify(static)       →   預設層級；保守的資料流分析
@verify(fast)         →   有界 SMT
@verify(formal)       →   完整 SMT 投資組合
@verify(proof)        →   使用者策略證明
@verify(thorough)     →   形式驗證＋完整不變式
@verify(reliable)     →   跨求解器一致性
@verify(certified)    →   由核心重新檢查的證明憑證
```

隨著程式碼逐漸成熟，持續將重要項目往下清單推進。

### 延伸閱讀 {#see-also}

- **[漸進式驗證](/zh-tw/docs/verification/gradual-verification)**
- **[SMT 路由](/zh-tw/docs/verification/smt-routing)** —— 求解器配接器的選擇機制。
- **[已驗證資料結構教學](/zh-tw/docs/tutorials/verified-data-structure)** —— 包含迴圈不變式的完整實戰演練。
