---
title: 除錯 SMT 驗證失敗
description: "當求解器無法證明你的驗證義務時 — 一份診斷作戰手冊。"
locale: "zh-tw"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e498a9611cf152aa"
slug: "/zh-tw/docs/cookbook/smt-debug"
---

# 除錯 SMT 驗證失敗 {#debugging-smt-failures}

你在函式上加上了 `@verify(formal)`，編譯器卻告訴你求解器無法證明後置條件，而你不知道原因為何。本頁就是你的作戰手冊。

### 四種狀態 {#the-four-states}

| 求解器回報 | 含義 | 你的下一步 |
|---|---|---|
| `unsat` | 義務成立 | 無須處理 — 編譯繼續進行 |
| `sat` + 反例 | **不成立** — 該義務可能被違反 | 修正程式碼或放寬合約 |
| `unknown` | 無法在時限內決定 / 過於困難 | 讓義務更容易求解 |
| timeout | 未能在 `solver_timeout_ms` 內完成 | 簡化義務或提高預算 |

### 閱讀反例 {#read-the-counter-example}

`verum verify` 印出的是逐函式報告，而非錨定至原始碼行號的診斷訊息。以下直接擷取（非重構）自 `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }` 的最小後置條件違反輸出：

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

輸出中沒有原始碼行號或插入符號 — 反例是 `Counterexample:` 底下的一份平面繫結清單，而且它是求解器透過符號檢查該函式所找到的*最弱*違反輸入，未必對應到任何特定呼叫點的數值。對於 `push` 風格的義務，你會看到相同形狀的輸出，只是以 `self` 的欄位和推入的值取代 `result`/`x`。

反例往往能揭露你先前未曾考慮到的邊界情況（溢位、空集合、NaN）。

### 診斷旗標 {#diagnostic-flags}

要求證明器說明它的推導過程：

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

每一行都會標示策略（tactic）、面對的目標以及結果；`apply` 還會額外回報引理（lemma）是如何實例化的，並在失敗時顯示合一（unification）的兩側。這能區分從外部看起來一模一樣的兩種失敗：一種是目標*很難*，另一種則是因為述詞（predicate）從未被反射而使目標*毫無約束*。

使用 `verum verify --dump-smt <DIR>` 可儲存產生的 SMT-LIB 查詢以便離線檢視，並使用 `--check-smt-formula <FILE>` 重播單一查詢。

測量每個義務的耗時：

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### 作戰手冊 —「求解器無法證明為真的義務」 {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. 它真的為真嗎？ {#1-is-it-actually-true}

這點看似顯而易見卻至關重要。請手動追蹤邏輯，並撰寫性質測試（property test）：

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

如果性質測試找到了反例，代表該主張本身就是錯的。

#### 2. 缺少不變量 {#2-missing-invariant}

對於迴圈：`invariant` 子句與結束條件結合後，必須足以推導出後置條件。常見的遺漏包含：

- 迴圈變數邊界（`0 <= i && i <= n`）。
- 累加器不變量（`sum == i * (i+1) / 2`）。
- 結構性不變量（`xs.iter().take(i).all(|x| pred(x))`）。

將迴圈結束後的狀態寫成合取式（conjunction）；每一個合取項都需要有不變量給予明確支撐。

#### 3. 缺少 `decreases` {#3-missing-decreases}

複雜迴圈的終止性不會自動獲得證明。請提供明確的 `decreases measure;` 子句。

#### 4. 量詞問題 {#4-quantifier-trouble}

`forall x: Int. P(x)` — 無界量詞 — 會迫使求解器自行合成實例化。請為其加上邊界：

```verum
forall i in 0..n. P(i)               // 具備邊界
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. 非線性算術 {#5-nonlinear-arithmetic}

不同的求解器配接器在非線性算術上的能力各有差異。能力路由器已會將非線性目標派送至最強的可用配接器，但如果這樣仍不足夠，請升級驗證策略：

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`thorough` 會平行競速所有可用的求解器配接器與基於策略的證明搜尋，並採用最先成功的結果。否則，請提供能將推理線性化的引理。

#### 6. 輔助函式從未被反射 {#6-the-helper-never-reflected}

如果述詞呼叫了某個輔助函式，該輔助函式必須符合反射（reflection）條件（純函式、單一運算式、已參數化）。否則求解器只會看到一個無法展開的未解釋函式（uninterpreted function）— 進而導致目標毫無約束，而非真的難以求解。反射警告會點名失敗的葉節點函式。

請參閱[邏輯函式](/zh-tw/docs/cookbook/logic-functions)。

#### 7. 單一函式中的義務過多 {#7-too-many-obligations-in-one-function}

請拆分函式。每個義務都是獨立求解的；較小的目標更容易證明。

### 作戰手冊 —「求解器逾時」 {#playbook-solver-times-out}

1. **提高預算**（暫時調高，以確認是否屬於硬性上限問題）：

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **簡化函式主體**。將中間計算抽離成帶有各自合約的輔助函式，並拆分合取形式的後置條件。

3. **升級驗證策略**：

   ```verum
   @verify(thorough)    // 讓 SMT 層與證明搜尋平行競速
   @verify(certified)   // thorough + 正交交叉驗證
   ```

   能力路由器已會將非線性 / 字串 / 有限模型尋找目標派送至最強的可用配接器，並將線性整數算術（LIA） / 位元向量 / 陣列目標派送至成本最低的配接器，因此你無須手動指定後端 — 升級驗證策略才是正確的調整手段。

4. **提供歸納提示**：

   ```verum
   // 單獨證明引理；在主證明中加以使用。
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **謹慎使用 `assume`** 來修剪搜尋空間：

   ```verum
   if !likely_to_help { return result; }
   assume(condition_that_holds);       // 給予求解器的提示
   // ... 函式其餘部分 ...
   ```

### 作戰手冊 —「反例很怪異」 {#playbook-counter-example-is-weird}

「怪異」通常意味著以下其中一種情況：

- **整數溢位**：`Int` 為 64 位元；反例可能涉及接近 `Int.MAX` 的值。請加上明確的邊界約束。
- **NaN / 無窮大**：浮點數允許 NaN，而 NaN 與任何值皆不相等（≠）。請使用 `is_finite()` 守衛條件。
- **空集合**：大小為零會破壞許多不變量。請加上 `self.len() > 0` 精化約束或明確處理空集合情況。
- **幽靈欄位（Ghost field）**：值未受約束的欄位。請加上將其與可觀察狀態連結起來的不變量。

### 作戰手冊 —「組合策略意見分歧」 {#playbook-portfolio-disagreement}

使用 `@verify(thorough)` 時，多個配接器會針對同一個義務競速。如果其中兩個回傳相互衝突的判定結果，這可能是潛在的求解器錯誤，而非你的程式碼缺陷。處理步驟：

1. **單獨重新執行每一種策略**，觀察是哪個配接器產出了哪個判定結果。
2. **檢查是否發生逾時** — 有時候由於資源限制，同一個 `unknown` 結果會被某個工具回報為 `sat`，卻被另一個工具回報為 `unsat`。
3. **提交錯誤報告**並附上最小重現範例 — 同時回報給 Verum 與上游求解器維護者。

### 一般技巧 {#general-tips}

- **從小處著手**：在整個專案全面加上 `@verify(formal)` 之前，先完整驗證一個簡短的函式。
- **增量證明**：將子主張證明為具名 `lemma`，讓主定理可以透過 `apply` 套用。
- **留意快取**：如果你只修改了函式主體，而求解器卻突然報錯，請嘗試執行 `verum smt-stats --reset`。
- **印出除錯資訊**：`verum verify --trace obligation_id=push_postcond#1` 會逐步顯示 SMT 互動過程。

### 延伸閱讀 {#see-also}

- **[驗證 → SMT 路由](/zh-tw/docs/verification/smt-routing)** — 哪個求解器負責處理哪類問題。
- **[驗證 → 證明](/zh-tw/docs/verification/proofs)** — 當 SMT 不足時，如何撰寫證明。
- **[架構 → 驗證管線](/zh-tw/docs/architecture/verification-pipeline)** — SMT 驗證子系統的內部架構。
