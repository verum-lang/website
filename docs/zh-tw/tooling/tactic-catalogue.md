---
sidebar_position: 11
title: 策略目錄
description: "Verum 文件：策略目錄。"
locale: "zh-tw"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/zh-tw/docs/tooling/tactic-catalogue"
---

# `verum tactic` — 工業級策略組合子目錄 {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

本頁是 Verum 策略系統的完整參考文件——專為從未證明過定理的開發者撰寫。我們將從第一原理開始（什麼*是*策略？為什麼需要策略？），建立目標堆疊心智模型，然後才深入探討 15 個標準組合子及其代數定律。

讀完本頁後，您將會了解：

- 什麼是證明目標，以及 Verum 如何表示它。
- 為何證明是一步一個策略建構出來的，並由證明核心檢查每一個步驟。
- 可組合成任何 Verum 證明的 15 個標準組合子。
- 證明簡化器用來規範化策略運算式的 12 條代數定律。
- `verum tactic list / explain / laws` 如何以程式化方式提供此目錄。

如果您已經熟悉 Coq / Lean / Isabelle，可以直接跳至**[15 個標準組合子](#the-15-canonical-combinators)**。如果您從未撰寫過證明，請從這裡開始。

---

## 快速開始 {#quick-start}

在同一個含有可執行 `fn main()` 的模組中，使用 `proof by auto` 消解兩條代數恆等式定理：

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## 什麼是策略？ {#what-is-a-tactic}

**定理（theorem）**是一個斷言：「對於每一個整數 `x`，如果 `x > 0`，那麼 `succ(x) > 0`」。**證明（proof）**則是為這個斷言提供理據的建構過程。

在沒有證明支援的程式語言中，這類斷言只是一段註解。而在 Verum 中，您可以將定理與其證明寫在一起，且**證明核心（kernel）**——Verum 小型、受信任的核心——只會在每一個推論步驟都有效時才接受該證明。一旦核心接受，該定理便會永久成為語料庫的一部分，任何未來的修改都無法破壞它。

但您該如何*建構*證明呢？您可以手動撰寫完整的證明項（proof term）——包括每一個變數繫結、每一次型別提升、每一次核心規則呼叫。對於單行定理而言這樣或許可行；但對於真正的語料庫而言幾乎不可能手寫。一個典型的 Verum 定理在底層會產生數十次的證明核心規則套用。

**策略（tactic）**是一條簡短的指令，代表「在目前目標上執行此證明步驟」。例如：

- `intro` — 「如果目標是 `forall x. P(x)`，引入 `x` 並將目標化簡為 `P(x)`。」
- `apply succ_pos` — 「引理 `succ_pos` 所證明的結論與我的目標相符；套用它。」
- `auto` — 「嘗試標準自動化：簡化、反身性（reflexivity）、決策程序（decision procedures）等。」

您會將證明寫成**一連串的策略**。證明核心會走訪每一個策略、驗證其效果，然後決定接受（目標已結案）或拒絕（透過錯誤告訴您哪裡出了問題）。您永遠無須直接建構核心項——策略會為您完成這件事。

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // 引入 x 與假設 x > 0
        apply add_pos_pos        // succ(x) = x + 1；兩個被加數皆為正數
        auto                     // 結案任何剩餘的顯然目標
    };
```

三個策略 → 經核心接受的定理。完全不見繁瑣的原始證明項。

---

## 目標堆疊模型 {#the-goal-stack-model}

當核心開始檢查證明時，它會呈現給您一個**目標（goal）**：您正嘗試證明的定理（將 `ensures` 子句與本地上下文——作用域內的變數、假設與引理——結合在一起）。

每個策略會執行以下三種動作之一：

1. **關閉目標（Closes the goal）** — 核心將此目標標記為證明完成。無須進一步工作。
2. **以較小的目標取代原目標** — 例如對 `P -> Q` 執行 `intro` 會將目標化簡為 `Q`（並將 `P` 移入假設上下文）。
3. **將目標拆分為多個目標** — 例如對 `A ∧ B` 執行 `split` 會產生兩個目標：`A` 與 `B`。每個目標都必須分別結案。

因此，在任何時刻您的證明狀態都是一個**未完成目標的堆疊（stack of open goals）**。證明主體結束時堆疊必須為空。如果一個策略關閉了三個目標中的其中一個，您還剩下兩個；下一個策略會作用於堆疊頂端的目標。

這正是下方**聚焦組合子（focus combinators）**（`all_goals`、`index_focus`、`named_focus`、`per_goal_split`）的基礎：它們讓您能將注意力導向未完成目標堆疊中的特定目標，而不僅限於堆疊頂端。

---

## 「經核心檢查」代表什麼？ {#what-does-kernel-checked-mean}

Verum 遵循 **LCF 原則**：只有一個小型核心（kernel）受信任來建構證明項。無論策略多麼聰明，最終都會發出一個核心規則呼叫交由核心檢查。如果核心拒絕，策略就會失敗——沒有任何方法能提交一個錯誤的證明。

這意味著：

- 即使使用者自訂的策略含有錯誤，也只會明確失敗而報錯，絕不可能產生錯誤的定理。
- LLM 產生的證明步驟（參閱 **[LLM 策略協定](/zh-tw/docs/tooling/llm-tactic)**）會由核心重新檢查；LLM 的幻覺不會污染語料庫。
- 設定錯誤的自動化程序（例如 `auto` 回傳錯誤的項）會在邊界被攔截，而不會在證明提交後才發現。

核心非常小巧（一組固定數量的推論規則——可攜式原生 `proof_checker` 中的 17 條型別檢查與轉換規則、`verum audit --kernel-rules` 所呈現的 25 條受稽核規則，以及 `verum_kernel::proof_tree::KernelRule` 中的 38 個具型別變體；請參閱**[可信核心](/zh-tw/docs/verification/trusted-kernel)**）。您在本頁讀到的一切都在核心**之外**：策略、組合子、簡化器與證明搜尋。核心不在乎是由哪個策略產生了這個項；它只檢查該項是否格式良好（well-formed）。正是這種分離使得 Verum 的信任邊界保持緊密。

---

## 為何需要組合子？ {#why-combinators}

一組小型策略可以處理單一目標，但您還需要將它們組合起來：「先做這個，再做那個」、「嘗試這個；若失敗就嘗試那個」、「重複執行此策略直到目標不再改變」、「對每個剩餘目標執行此策略」。這些組合方式就是**組合子（combinators）**。

Verum 內建不多不少正好 15 個標準組合子，因為它們毫無重疊且毫無遺漏地涵蓋了所有組合模式：

| 需求 | 組合子 |
|---|---|
| 依序執行兩個策略 | `seq`（`a ; b`） |
| 嘗試 `a`；若失敗則嘗試 `b` | `orelse`（`a \|\| b`） |
| 嘗試多個選項，保留第一個可行的方案 | `first_of`（`first { … }`） |
| 反覆執行某個策略直到達不動點 | `repeat` |
| 同上但以次數限制上限 | `repeat_n` |
| 嘗試某個策略；若失敗則什麼都不做 | `try` |
| 承諾完全關閉目標 | `solve` |
| 永遠成功且不做任何事的策略 | `skip` |
| 永遠失敗的策略 | `fail` |
| 對每個未完成目標執行某個策略 | `all_goals` |
| 聚焦於第 i 個未完成目標 | `index_focus` |
| 依標籤聚焦於某個目標 | `named_focus` |
| 將分支一對一分配至各個未完成目標 | `per_goal_split` |
| 引入前向推理風格的中繼事實 | `have` |
| 以明確引數套用引理 | `apply_with` |

它們共同構成了一個小巧而完整的代數體系。證明簡化器會使用下方的代數定律，在核心看到策略運算式之前先將其規範化——`skip ; t` 會變成 `t`，`(t || u) || v` 會變成 `t || (u || v)`，依此類推。

---

## 端對端實作範例 {#end-to-end-worked-example}

讓我們僅使用標準組合子，從頭證明一個定理。

該斷言為：**對於每一個整數 x，如果 x 為正數，則 x + 1 也是正數**。

```verum
mount core.proof.tactics.*;          // 將標準策略引入作用域

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // 步驟 1：將假設 `x > 0` 引入本地上下文，
        // 並命名為假設 `h`。
        intro h

        // 步驟 2：使用簡單算術改寫目標。
        // `linarith` 是整數線性算術的決策程序——
        // 它看見作用域內的 `h : x > 0`，進而證明 `x + 1 > 0`。
        linarith
    };
```

兩個策略。核心逐一走訪它們：

- `intro h` — 看見 `forall x. x > 0 -> x + 1 > 0`（詳述後的目標）；引入 `x` 並將 `x > 0` 繫結為 `h`；新目標：`x + 1 > 0`。
- `linarith` — 看見目標 `x + 1 > 0` 且作用域內有 `h : x > 0`；執行線性算術決策程序；產生封閉證明；目標堆疊現在為空。

證明完成。核心發出憑證，閉包雜湊被記錄下來（參閱**[增量快取](/zh-tw/docs/tooling/incremental-cache)**），該定理從此永久成為語料庫的一部分。

如果您寫了錯誤的策略——例如 `apply some_nonsense_lemma`——核心會產生一個結構化拒絕，告訴您哪個步驟失敗以及原因。請參閱**[證明修復](/zh-tw/docs/tooling/proof-repair)**，了解將這些拒絕轉化為可操作修正方案的結構化建議引擎。

---

## 15 個標準組合子 {#the-15-canonical-combinators}

此目錄是 Verum 策略系統的**唯一真實來源（single source of truth）**。IDE 自動補全、文件產生器、證明簡化器與 CI 形式固定（shape-pinning）皆從這裡讀取資料。`verum tactic` 子命令則以程式化方式提供此目錄。

### 分類 {#categories}

這 15 個組合子分為 5 個概念類別：

| 分類 | 成員 | 角色 |
|---|---|---|
| **identity** | `skip`, `fail` | `seq` / `orelse` 的單位元素（代數中性元素）。 |
| **composition** | `seq`, `orelse`, `first_of` | 將多個策略組合成單一策略。 |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | 控制求值流程（迴圈、軟失敗、完全結案守護）。 |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | 在未完成目標堆疊中導引注意力。 |
| **forward** | `have`, `apply_with` | Lean / SSReflect 風格的前向鏈（forward chaining）。 |

`verum tactic list --category <C>` 可依分類過濾；`verum tactic explain <name>` 則提供單一組合子的完整文件。

### 單位元素（Identity） {#identity}

#### `skip` {#skip}

單位策略。永遠成功，且保持證明狀態不變。`seq` 的單位元素：`skip ; t ≡ t ≡ t ; skip`。

您不會單獨撰寫 `skip`，但它在條件式組合子中扮演關鍵支撐角色：

```verum
if has_hypothesis(h) { intro } else { skip }
```

如果 `h` 在作用域內，則執行 `intro`；否則條件式就會折疊為空操作（no-op）。

#### `fail` {#fail}

永遠失敗的策略。`orelse` 的單位元素：`fail || t ≡ t`。在若穿透變成「不做任何事」就會構成錯誤的選擇鏈中，它能強制使用者必須提供一個成功的分支：

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      必須關閉目標；沒有退路。
```

### 組合（Composition） {#composition}

#### `seq`（`t1 ; t2`） {#seq-t1-t2}

循序組合：先執行 `t1`，然後對所產生的每個子目標執行 `t2`。具結合律；簡化器會將其規範化為右結合。

```verum
intro ; split ; auto
```

這會先執行 `intro`，接著對每個未完成目標執行 `split`，再對產生的每個目標執行 `auto`。

#### `orelse`（`t1 || t2`） {#orelse-t1-t2}

二選一：嘗試 `primary`；若失敗則嘗試 `fallback`。第一個成功者勝出。廣泛用於分派鏈（dispatch chains）：

```verum
ring || nlinarith
```

`ring` 速度很快但僅能處理環恆等式（ring identities）；`nlinarith` 較慢但更具通用性。先嘗試 `ring`；失敗時再退回使用後者。

#### `first_of`（`first { t1; t2; … }`） {#firstof-first-t1-t2}

針對一組清單的首次成功選擇。等價於巢狀的 `orelse`，但在三個以上替代方案時更具可讀性。單元素形式會折疊：`first_of([t]) ≡ t`。

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// 亦接受以逗號分隔的清單形式：
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### 控制（Control） {#control}

#### `repeat` {#repeat}

無界重複。會在達到不動點，或當主體失敗／沒有進展時停止。終止性由證明狀態管理器的「目標未變（goal-unchanged）」偵測器保證——任何未推進狀態的策略都會中止迴圈。

```text
repeat { simp ; rewrite_with(assoc) }
```

這會持續進行簡化與改寫，直到項穩定為止。

#### `repeat_n`（`repeat_n(count, body)`） {#repeatn-repeatn-count-body}

有界重複；最多執行 `body` 共 `count` 次。簡化器會利用兩項代數捷徑：

- `repeat_n(0, t) ≡ skip` — 零次反覆運算無法執行任何工作，因此直接折疊。
- `repeat_n(1, t) ≡ t` — 單次反覆運算就是主體本身；迴圈開銷僅在 `n ≥ 2` 時才會顯現。

#### `try`（`try { t }`） {#try-try-t}

軟失敗（Soft-fail）。執行 `body`；若失敗，證明狀態維持不變且 `try` 仍然算作成功。解糖（desugar）為 `t || skip`。

```verum
try { norm_num } ; auto
```

若 `norm_num` 適用便執行它；否則保持狀態不變並繼續往下走。適合作為「有做更好」的前置步驟。

#### `solve`（`solve { t }`） {#solve-solve-t}

**完全結案守護（Total-discharge guard）。** 執行 `body`；如果仍有任何目標未關閉，整個策略即視為**失敗**。這是組合子所能宣告的最強契約：它承諾徹底關閉聚焦的目標。

```verum
solve { intro ; auto }   // 承諾完全關閉該目標
```

代數定律：只要仍有非空目標，`solve { skip } ≡ fail`。在預期應完全結案的證明葉節點使用 `solve`——如果您的「自動化」不慎留下了一個未完成目標，`solve` 會立即將問題浮現出來，而非讓證明靜悄悄地半途而廢。

### 聚焦（Focus） {#focus}

#### `all_goals`（`all_goals { t }`） {#allgoals-allgoals-t}

對每個未完成目標獨立套用 `body`。只要 `body` 在任一目標上失敗便會整體失敗。常與分支策略搭配使用：

```verum
split ; all_goals { auto }
```

在 `split` 產生兩個目標（`A` 與 `B`）之後，`all_goals { auto }` 會分別對它們執行 `auto`。

`all_goals { skip } ≡ skip` — 對每個目標套用 skip 在操作上等同於空操作。

#### `index_focus`（`i: t`） {#indexfocus-i-t}

聚焦於第 `i` 個目標（以 1 為起始索引）。僅在該目標上執行 `body`；其餘目標則保留至稍後處理。

```text
split ; 1: { auto } ; 2: { ring }
```

在 `split` 產生兩個目標後，對第一個目標執行 `auto`，對第二個目標執行 `ring`。

#### `named_focus`（`case label => t`） {#namedfocus-case-label-t}

聚焦於標記為 `label` 的目標。目標標籤來自 `intro_as` / `case` 的引入操作。

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

當 `destruct h` 產生兩個具名目標（`left` 與 `right`）時，每個處理常式只會在其對應標籤的分支上執行。

#### `per_goal_split`（`[t1; t2; t3]`） {#pergoalsplit-t1-t2-t3}

將各個分支一對一分配到未完成目標上。若目標數量與分支數量不同則會失敗——此嚴格比對是刻意設計的：當目標數量少於預期時若靜默捨棄分支，容易掩蓋邏輯錯誤。

```verum
split ; [ auto ; ring ]
```

第一個分支處理第一個目標，第二個分支處理第二個目標。如果 `split` 產生了三個目標而非兩個，策略會立即失敗。

### 前向推理（Forward） {#forward}

前向風格的組合子會引入中繼事實，讓證明的其餘部分可依名稱引用。這與從目標逆推回來的反向鏈（`intro` / `apply`）形成對比。

#### `have`（`have h : T := { proof }`） {#have-have-h-t-proof}

前向風格的假設引入。透過 `proof` 證明 `T`，將其繫結為 `h`，並繼續處理原始目標。

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

在此之後，`h` 即成為您在證明後續部分可以引用的假設。若 `proof` 未能結案 `T` 則會失敗——該繫結名稱僅在成功時才會進入作用域。

#### `apply_with`（`apply X with [a, b, …]`） {#applywith-apply-x-with-a-b}

明確實例化引理套用。用於當型別推論無法選出正確的見證（witness）時。引數會依宣告順序代入引理的型別變數中；引數數量不符時會立即失敗。

```text
apply add_comm with [a, b]
```

精神上等價於 `apply add_comm; instantiate(a); instantiate(b)`，但寫成單一行即可完成。

---

## 12 條代數定律 {#the-12-algebraic-laws}

證明簡化器會利用這些恆等式，在求值前將策略運算式規範化。在閱讀或除錯證明項時理解這些定律會很有幫助——簡化器可能已經改寫了您原本寫下的內容。

| 定律 | 陳述 |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

每一條定律在下方的 JSON 結構描述中都有對應到其參與的組合子。

:::note{title="這些定律中「成立（holds）」的涵義"}
這十二條定律中有八條具有專屬述詞（位於 `crates/verum_smt/src/tactic_laws.rs` 中的 `check_andthen_left_identity` 及其同類函式），依據組合子樹的結構相等性進行判定；其餘四條則透過 `normalize()` 加以驗證。一套單元測試套件針對原始策略涵蓋了這些定律，其中兩項測試更將清單本身固定下來——確保 `SIMPLIFIER_APPLIES` 恰好有十二個條目，且目錄中的每條定律都出現在其中——因此任何定律都不可能悄悄淪為僅存在於文件中的條文。

它們是以**組合子代數上的改寫規則恆等式**層級來檢查的，這正是簡化器取用它們的層級。它們並未作為證明狀態上的語意等價性進行機器驗證：目前策略組合子尚無 Verum 端的證明語料庫，且 `core/proof/tactics/` 中也不包含任何 `theorem`。
:::

---

## CLI 介面 {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

印出標準目錄中的每一個組合子並附上一行語意摘要。JSON 輸出具備穩定的結構描述：

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

未指定 `--category` 時，`count` 恆為 15。指定 `--category <C>` 時，`count` 為該分類的項目數。五個分類的項目總和為 15。

### `verum tactic explain <name>` {#verum-tactic-explain}

顯示單一組合子的完整文件：簽章、語意、範例、此組合子所參與的代數定律（附帶 `lhs ≡ rhs` 呈現與理由說明），以及供文件產生器使用的穩定 `doc_anchor`。

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

未知名稱會產生非零結束碼：

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

以結構化清單形式輸出 12 條標準代數定律。任何組合子條目所引用的每一條定律都必須出現在這份清單中——目錄同時是文件產生器與證明簡化器的唯一真實來源。

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## 標準程式庫掛載樹 {#standard-library-mount-tree}

Verum 標準程式庫在 `core.proof.tactics` 下提供八個依主題劃分的模組。每個模組皆匯出 `tactic` 宣告，將標準組合子包裝為特定領域的名稱：

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

使用萬用字元掛載即可將整個程式庫引入作用域：

```verum
mount core.proof.tactics.*;
```

每個包裝策略的底層組合子皆記載於本頁；至於包裝策略本身的說明，請參閱**[參考 → 策略](/zh-tw/docs/reference/tactics)**下的各模組參考文件。

---

## 組合自訂組合子 {#composing-your-own-combinators}

以 `tactic` 宣告的使用者自訂策略是一等公民——它們可以接受其他策略作為引數，並呼叫目錄中的任何組合子：

```verum
// 特定領域捷徑：依序嘗試 ring、linarith，然後 auto。
tactic algebra_try() {
    first { ring; linarith; auto }
}

// auto 的「必須結案否則失敗」變體。
tactic auto_solve() {
    solve { auto }
}

// 最多推論兩個引數以套用引理。
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

簡化器會在執行前將 12 條代數定律套用到每一個策略運算式上，因此 `algebra_try() ; skip` 會自動折疊為 `algebra_try()`。

---

## CI 用法 {#ci-usage}

固定目錄的結構形狀是標準的 CI 閘門：

```bash
# 阻擋任何新增或移除組合子卻未同步更新其餘工具鏈的提交。
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

這能捕捉當策略介面演進時，簡化器或文件管線卻未同步更新的這類錯誤。

---

## 心智模型摘要 {#mental-model-summary}

- **策略（tactic）**是用於執行單一證明步驟的小型指令。
- **證明主體（proof body）**是一連串策略，逐步將未完成目標堆疊消耗至空堆疊。
- **證明核心（kernel）**驗證每一步；核心之外的策略無法建構出錯誤的定理。
- **組合子（combinator）**用來組合策略：循序、選擇、反覆、聚焦與前向推理。
- Verum 提供 15 個標準組合子與 12 條代數定律，全部可透過 `verum tactic` 查詢。
- 目錄是唯一真實來源——IDE、文件、簡化器與 CI 皆從中讀取資料。

---

## 交叉參考 {#cross-references}

- **[驗證 → 策略 DSL](/zh-tw/docs/verification/tactic-dsl)** — *撰寫*自訂策略的表層語法與巨集層級語意。
- **[驗證 → 證明](/zh-tw/docs/verification/proofs)** — 證明主體文法，以及策略與核心之間的關聯。
- **[參考 → 策略](/zh-tw/docs/reference/tactics)** — `core.proof.tactics.*` 中每個 `tactic` 的完整逐項參考。
- **[自動論文產生器](/zh-tw/docs/tooling/auto-paper)** — 使用 `doc_anchor` 欄位來建立穩定的跨格式超連結。
- **[證明草擬](/zh-tw/docs/tooling/proof-drafting)** — 當卡在某個目標時，向建議引擎詢問下一步該套用哪個策略。
- **[證明修復](/zh-tw/docs/tooling/proof-repair)** — 當核心拒絕某個策略時，向修復引擎請求排序後的結構化修正方案。
- **[LLM 策略協定](/zh-tw/docs/tooling/llm-tactic)** — 讓 LLM 得以提出策略，同時不損害核心信任邊界的 LCF 風格失敗關閉迴圈。
- **[增量快取](/zh-tw/docs/tooling/incremental-cache)** — 一旦證明獲得接受，其閉包雜湊便會被快取，使後續執行可略過核心重檢。
