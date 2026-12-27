---
title: "適合反射的述詞"
description: "撰寫可由求解器展開的純函式，以及當述詞超出片段範圍時的處理方式。"
locale: "zh-tw"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/zh-tw/docs/cookbook/logic-functions"
---

# 適合反射的述詞 {#reflection-friendly-predicates}

當精化型別與定理目標能直接呼叫程式中已經定義的述詞時，它們的實用性會大幅提升。這仰賴述詞被**反射（reflected）**— 也就是轉換成求解器能夠展開的 SMT 定義。反射是自動進行的，無須撰寫任何屬性；你能控制的，是讓函式*符合資格*。

關於背後的機制、確切轉譯的片段以及輸出的 SMT-LIB 內容，已記錄於 **[驗證 → 精化反射](/zh-tw/docs/verification/refinement-reflection)**。本頁聚焦於如何撰寫能順利落入該支援片段的程式碼。

## 快速入門 {#quick-start}

定義符合 SMT 精化反射資格且無上下文相依（context-free）的純述詞，並直接於執行期進行求值：

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## 符合條件的形式 {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

共有四項要求，全數由工具機械式檢查：

- **無上下文相依（Context-free）** — 不得包含 `using [...]` 上下文。結果可能受注入狀態影響的函式，沒有固定語意可供公理化。
- **具參數與主體** — 無參數函式本質上是常數而非可展開的定義，而沒有主體的宣告則無內容可展開。
- **可摺疊為單一運算式** — 函式主體必須是單一運算式，或是一個以尾端運算式結尾的區塊，且其中陳述式僅包含直線式的 `let` 繫結、對區域導入變數的一般 `=` 重新指派、提早返回守衛（`if c { return e; }`），以及常數迴圈次數的 `while` 迴圈（會在摺疊的陳述式與節點預算上限內展開）。
- **位於支援片段之內** — 算術運算、64 位元整數位元運算（`&`、`|`、`^`）、比較運算、布林連接詞、`if`/`else`、呼叫其他已反射函式、對無負載與帶負載變體的無守衛 `match`、擴寬轉型（widening casts）、記錄欄位存取、元組／新型別位置存取（`a.0`）、索引存取（`xs[i]`），以及協定／實作方法呼叫。

宣告為 `pure`（且非 `async`、生成器、`extern` 或 `throws`）、具參數與主體但超出此片段範圍的函式，並不會遭到拒絕 — 它會取得一個沒有定義公理的**不透明宣告（opaque declaration）** `(declare-fun f …)`，因此同餘性（`f(x) == f(x)`）依然成立，提到它的目標也保持結構良構（well-formed），只是其主體不會被展開。至於非 `pure`、無參數、無主體或帶有上下文的函式，則會被完全拒絕。需要留意的正是這種無聲跳過的情況。

直線式的 `let` 繫結與提早返回守衛會自動摺疊進尾端運算式：

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## 針對記錄的述詞 {#predicates-over-records}

欄位存取支援反射，因此見證（witness）記錄的述詞可以寫成一般函式：

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

兩者皆可反射：前者透過欄位投影，後者則透過該投影加上對前者的呼叫。

## 針對協定接收者的述詞 {#predicates-over-protocol-receivers}

方法呼叫同樣支援反射，包含鏈式呼叫 — 外層呼叫的接收者型別即為內層呼叫的回傳型別：

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## 組合 {#composing}

你可以自由組合；每個已反射的函式都是一個獨立定義，從求解器的角度來看，組合函式就只是一次函式呼叫。

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

請讓葉節點（leaf）函式保持精簡。若某個葉節點超出支援片段，會連帶使所有呼叫它的函式一起失效 — 詳見下文。

## 當葉節點失敗時，聚合函式會被回報 {#when-a-leaf-fails-the-aggregate-is-reported}

反射登錄表會在其呼叫圖（call graph）下取封閉集合：只要有某個葉節點無法反射，所有呼叫它的函式也會一併被捨棄，因為只要 SMT 區塊中出現未宣告的符號，求解器就會拒絕整個區塊。警告訊息會指出該**葉節點**：

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

請將此警告解讀為指向 `helper` 的線索，而非對 `chain_predicate` 的否定。只要讓葉節點符合資格，上層聚合函式就會隨之通過。

## 遞迴 {#recursion}

目前**不**支援反射遞迴述詞：現階段尚未提供受 `decreases` 檢查的遞迴編碼，因此呼叫自身的函式會保持為未解譯（uninterpreted）。針對遞迴資料的結構性質（例如串列的已排序性、樹的平衡性），應改以協定方法或記錄欄位來表達，並透過其投影進行推理。

當你確實需要遞迴形式的定義時，請保留該函式不進行反射，並在消費它的定理上以明確的 `requires` / `ensures` 陳述其所保證的性質。這樣更為誠實：驗證義務會被移動到讀者清楚可見的位置，而不是依賴根本不會發生的展開動作。

## 當目標無法證畢時 {#when-a-goal-will-not-close}

你可以直接詢問證明器它做了什麼：

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

追蹤輸出會列出每個策略（tactic）、它面對的目標、引理如何被實例化，以及合一失敗時的左右兩側。有兩種失敗從外部看起來一模一樣，內部原因卻截然相反：一種是述詞根本未被反射（導致目標缺乏約束），另一種則是某個前提確實不在假設集合之中。使用 `VERUM_LOG=debug` 執行，即可查看是哪一道反射閘門拒絕了函式或將其宣告為不透明。

## 常見陷阱 {#pitfalls}

- **執行期函式與邏輯定義是同一個東西。**
  由於反射是自動進行並直接讀取你撰寫的主體，兩者絕不會產生落差 — 但這也意味著修改 `pure fn` 就等於修改一條公理。請將這類編輯視為會影響證明結果的變更。
- **高階述詞。** 已反射函式無法接受函式作為參數；請將其特化（specialise）。
- **負向位置的無界存在量詞。** `!exists x: Int. P(x)` 會要求求解器證明某性質對所有整數皆不成立；請為搜尋加上邊界，或直接提供證明。
- **量詞下的非線性算術。** 請升級驗證策略 — 關於策略階梯以及每一階的成本，請參閱 **[漸進式驗證](/zh-tw/docs/verification/gradual-verification)**。

## 延伸閱讀 {#see-also}

- **[驗證 → 精化反射](/zh-tw/docs/verification/refinement-reflection)** — 支援片段、sorts、輸出的 SMT-LIB，以及封閉性閘門。
- **[證明誠實性](/zh-tw/docs/verification/proof-honesty)** — 驗證結論可以宣稱什麼，以及必須如何說明其來源。
- **[proof](/zh-tw/docs/stdlib/proof#refinement-reflection-reflection-vr)** — 內部資料型別。
