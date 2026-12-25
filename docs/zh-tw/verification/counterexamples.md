---
sidebar_position: 8
title: 反例
description: "Verum 文件：反例。"
locale: "zh-tw"
canonicalId: "verification/counterexamples"
canonicalSha256: "76b8e2785694fa44"
slug: "/zh-tw/docs/verification/counterexamples"
---

# 反例 {#counterexamples}

> 當求解器無法證明一項義務時，它會在否定後的目標上回傳 `sat`——也就是一組違反該主張的具體賦值。Verum 會將這些原始模型轉換為**可操作的反例**，直接指向使用者程式碼中的真實值。

反例在證明系統中相當於附帶已記錄輸入的測試失敗。了解反例包含哪些內容、如何萃取以及如何最小化，決定了您是能快速修正問題，還是整個早上都在費力解讀求解器的原始模型傾印。

---

## 1. 何時發出反例 {#1-when-a-counterexample-is-emitted}

下列策略在失敗時會產生反例：

| 策略 | 失敗時是否發出反例？ |
|--------------|--------------------------------------------------------------------------|
| `Runtime`    | 否——執行期斷言會直接以違反條件的值觸發 panic。 |
| `Static`     | 是——產生附帶反例的建置錯誤。 |
| `Formal`     | 是——產生附帶反例的建置錯誤。 |
| `Fast`       | 是——但會略過最小化階段（維持較短的建置時間）。 |
| `Thorough`   | 是——執行最小化與假設縮減（hypothesis-reduction）階段。 |
| `Certified`  | 是——執行最小化，並附註說明哪些後端達成一致。 |
| `Synthesize` | 合成器不會回傳候選程式；此處的「反例」是一類不存在封閉形式主體的輸入。 |

回傳 `unknown` 的義務（求解器逾時或觸及資源上限）**不會**產生反例——求解器無法做出判定，因此並未建構出違反實例。`unknown` 結果會另外透過診斷訊息回報，以將其與 `sat` 區分。

---

## 2. 反例的結構解剖 {#2-anatomy-of-a-counterexample}

完整的反例（於 `--counterexample=full`）包含以下項目：

```text
error<E500>: contract violation — ensures clause failed
  --> core/math/arith.vr:42:5
   |
40 | fn safe_div(a: Int, b: Int) -> Int
41 |     requires b != 0
42 |     ensures result == a / b
   |     ^^^^^^^^^^^^^^^^^^^^^^^ this ensures clause is falsifiable
43 | {
44 |     a / b
45 | }
   |

Counterexample:
    a = -3
    b = 2
    result = -1   (expected: -2 for floor division, got -1 for truncation)

Contradiction:
    a / b computes via truncation: -3 / 2 == -1
    The ensures clause reads a / b symbolically as floor: -3 / 2 == -2
    The two disagree at negative dividends.

Source chain:
    - `result == a / b`   at line 42:13 (ensures clause)
    - body evaluates `a / b` via Int.div(a, b)  at line 44
    - Int.div is truncating; floor_div available as separate intrinsic

Suggested fixes:
  1. Use `a.floor_div(b)` if you meant floor division.
  2. Weaken the ensures to `a / b == result && (a < 0 && b > 0 ⇒ result * b >= a)`.
  3. Extract a pure helper that models truncation correctly, so it
     reflects.

help: run `verum verify --counterexample=minimal core/math/arith.vr`
      for the single-page version without source-chain detail.
```

這四個欄位（自由變數賦值、矛盾描述、原始碼追蹤鏈、建議修正）是由管線中的不同階段依序產生的；實作路徑請參閱第 4 節。

---

## 3. 模式 {#3-modes}

### 3.1 `none` {#3-1-none}

隱藏反例列印，但仍會發出錯誤。適用於另外收集產物的 CI 管線。

### 3.2 `minimal`（`Fast` 模式的預設值） {#3-2-minimal-default-in-fast}

僅顯示自由變數賦值。每個變數佔一至兩行：

```text
Counterexample:
    a = -3, b = 2, result = -1
```

### 3.3 `standard`（`Static`、`Formal` 模式的預設值） {#3-3-standard-default-in-static-formal}

自由變數賦值加上一行矛盾陳述。不包含原始碼追蹤鏈，也不包含修正建議。

### 3.4 `full`（`Thorough`、`Certified` 模式的預設值） {#3-4-full-default-in-thorough-certified}

包含第 2 節所示的全部四個欄位。

### 3.5 `json` {#3-5-json}

機器可讀格式。輸出結構跨版本保持穩定（具有結構描述版本控管），適合 IDE 整合與 CI 儀表板使用。

```json
{
  "schema_version": 1,
  "file": "core/math/arith.vr",
  "span": { "start": { "line": 42, "col": 5 }, "end": { "line": 42, "col": 28 } },
  "clause": "ensures",
  "assignments": [
    { "name": "a", "value": -3, "type": "Int" },
    { "name": "b", "value": 2, "type": "Int" },
    { "name": "result", "value": -1, "type": "Int" }
  ],
  "contradiction": "a / b computes via truncation; ensures reads a / b as floor division",
  "source_chain": [
    { "file": "core/math/arith.vr", "line": 42, "col": 13, "reason": "ensures clause body" },
    { "file": "core/math/arith.vr", "line": 44, "col": 5,  "reason": "body evaluates via Int.div" }
  ],
  "suggested_fixes": [ "use .floor_div", "weaken ensures", "extract a pure helper" ]
}
```

---

## 4. 萃取管線 {#4-extraction-pipeline}

反例的建構分為三個步驟。本節中的所有元件皆位於 `verum_smt::counterexample`。

### 4.1 步驟 1 與步驟 2 — 模型萃取與命名 {#4-1-steps-1-and-2-model-extraction-and-naming}

當 SMT 層回傳 `sat` 時，`CounterExampleExtractor::new` 會接收求解器的模型，並由 `extract(var_names, constraint)` 走訪一次，保留宣告名稱符合所請求變數之一的常數，將每個詮釋結果轉換為 `CounterExampleValue`（`Int`、`Bool`、`Float`、`Text`、陣列）。

萃取與命名是**同一個**階段，而非兩個階段：`extract_value` 會直接依據其 Verum 名稱在模型宣告中尋找常數，因此不存在需要從原始形式轉譯回來的獨立階段。

實作：`verum_smt::counterexample::CounterExampleExtractor` —— 先呼叫 `new(&model)`，再呼叫 `extract(&var_names, constraint)`。

### 4.2 步驟 3 — 矛盾描述行 {#4-2-step-3-the-contradiction-line}

`CounterExample::new` 會依據賦值與違反的約束推導出其 `description`：若賦值映射為空，則產生 `Constraint '<c>' is always false`；否則該描述會依排序順序列出 `name = value` 配對以及該約束。

這是針對模型進行的格式化步驟，而非對目標進行抽象解譯。

實作：`CounterExample::new`（其私有函式 `generate_description`）；並由 `CounterExample::format_with_suggestions` 呈現給使用者。

### 4.4 階段 4 — 最小化 {#4-4-stage-4-minimization}

Verum 分為兩個階段執行最小化——一個為純粹處理，另一個由求解器支援：

**階段 4a：語法最小化**（一律套用）。純粹且無需回呼的階段，會捨棄所有變數名稱未出現在違反約束字串中的賦值。SMT 求解器經常會回報使用者從未撰寫過的輔助述詞常數；語法階段會移除這些項目，使反例僅提及違反條件實際相依的變數。

單字邊界比對：只有當約束中包含作為完整識別字權杖（identifier token）的 `x` 時，才會保留 `x`——出現在 `xyz` 中的子字串比對**不**算數。這讓修剪器在面對偽陰性時保持保守（偽陽性成本很低——我們只是保留了一個未使用的變數；偽陰性則是錯誤——我們會隱藏真正相關的變數）。

**階段 4b：差異除錯（delta-debugging）最小化**（`CounterExampleMinimizer::minimize`，透過 `CounterExampleAnalyzer::minimize` 觸及）。它接受呼叫端提供的 `is_failing` 述詞，並逐一捨棄賦值，僅在移除某個變數會使義務停止失敗時才保留該變數。該述詞正是重新求解發生的地方，因此其成本歸屬於呼叫端，而非本階段。

管線組合：`extract → minimize_syntactic → minimize`。語法階段會縮減差異除錯階段的輸入域；未提供述詞的呼叫端僅會執行語法階段（無重新求解成本）。

縮減是以「單一賦值」為單位進行的（捨棄一個變數並重新測試）。針對單一變數內部的值縮窄——例如將整數以二分搜尋逼近零，或逐一縮減 `List<T>` 元素——目前尚未實作，且此階段亦未設定逾時。

### 4.5 步驟 4 — 修復建議 {#4-5-step-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample, constraint)` 會讀取約束文字與賦值，並輸出自然語言建議。目前具備的規則如下：

- 若反例見證違反了數值比較——「Add precondition: require `x > 0`」，並點出該變數與取自約束的邊界值；
- 若約束包含 `/`——檢查是否有除以零的情況；
- 若約束提及 `length` 或 `size`——確認索引是否在邊界之內；
- 其餘情況則給出單一後備建議：「Add stronger preconditions to rule out this case」。

輸出由 `CounterExample::format_with_suggestions` 負責呈現。

該規則庫是針對約束字串撰寫的固定 `if` 鏈，並非外掛程式介面，也不是以 AST 驅動；目前沒有可擴展的規則模組。

### 4.6 失敗類別分類 {#4-6-failure-category-classification}

每個反例都帶有一個結構化的 `FailureCategory` 標籤，用以分類執行期安全性的失敗模式。該類別會驅動 IDE 快速修復派發、遙測計數器與文件連結——使用端會根據該類別進行分支判斷，而非剖析人類可讀的矛盾字串。

此分類法是**封閉的**（共六個標籤，新增標籤屬於語言版本事件），並透過分類器旗標劃分為三個正交軸向。完整表格如下：

| 類別 | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

`verum_smt::counterexample` 中的 `meta_pin_failure_category_round_trip_and_partitions` 飄移測試釘住了兩個橫跨不變量，一旦兩者發生分歧就會觸發測試失敗：

* **算術 ⊕ 記憶體**——一個類別要麼是算術、要麼是記憶體、要麼兩者皆非（即萬用類別），絕不同時屬於兩者。此限制確保未來若要加入混合類別（例如「指標算術溢位」）時，必須進行明確的重新分類。
* **`has_quickfix_pattern ⇔ ¬is_catch_all`**——嚴格等價。每一個具名類別都有結構化的防範條件可供 IDE 提供快速修復（`DivisionByZero` 對應 `x != 0`，`IndexOutOfBounds` 對應邊界檢查等）；只有萬用類別 `Other` 沒有。若新增了缺乏快速修復模式的具名類別，將會在此處被攔截。

每個變體都帶有一個 `display_name` 欄位（例如 `"Division by Zero"`、`"Index Out of Bounds"`），由 JSON 傳輸格式與人類可讀輸出器共用——成為人類可讀類別標籤的單一事實來源。先前在程式碼內硬編碼這六個顯示字串的舊版 `Display` 實作，現已簡化為從 `FailureCategory::meta()` 表格讀取的單行實作。

此類別會作為 `category` 欄位與每個變體的旗標集一併揭露於 JSON 傳輸格式中：

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

若 IDE 外掛程式希望提供「僅顯示記憶體安全性失敗」的篩選器，或 CI 儀表板希望分別統計算術領域的回歸問題，皆可依據分類器旗標進行分支判斷，而無須列舉變體名稱。新類別會隨附以 `core_metadata` 風格事實包表格預先決定的分類器旗標答案，這意味著使用端永遠不需要處理「未知類別」的後備路徑——執行期發出的每一個 `FailureCategory` 值都具備完整的事實包。

---

## 5. 量化義務的反例 {#5-counterexamples-for-quantified-obligations}

全稱主張（`forall x in domain. P(x)`）需要特別處理。求解器會回傳單一個使 `P` 為假的 `x`；反例框架會將其展開細化：

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

存在主張（`exists x. P(x)`）會回報「在搜尋深度內找不到見證（no witness found within search depth）」，並附上所使用的搜尋深度；該主張在超越該深度後仍可能為真——報告會明確指出這一點。

---

## 6. 反例與框架公理 {#6-counterexamples-and-framework-axioms}

如果證明使用了 `@framework(id, "citation")` 公理且證明失敗，診斷訊息會列出該框架相依性：

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan_hda::aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

這有助於使用者區分「我遺漏了一個步驟」與「我引用了錯誤的公理」。

請參閱[框架公理](./framework-axioms.md)。

---

## 7. 當求解器回傳 `unknown` 時 {#7-when-the-solver-returns-unknown}

這不是反例：代表求解器無法判定。常見原因與診斷對策如下：

| 原因 | 緩解方式 |
|------------------------------------|-------------------------------------------------------------------|
| 逾時 | 使用 `--timeout 120`（或 `Thorough` 策略）。 |
| 非線性算術組合爆炸 | 切換至 `--solver portfolio` 或 `--mode thorough`；或手動拆解問題。 |
| 無界量詞實例化 | 加上 `@trigger` 以協助求解器挑選模式。 |
| 述詞從未反射 | 檢查反射警告——被略過的項目會點出葉節點名稱。 |
| 困難邊界上的理論組合 | 使用 Certified 策略讓兩個後端競速求解。 |

`unknown` 的診斷訊息與反例截然不同——它**不會**斷言主張為假，僅表示求解器無法得出任一方向的結論。

---

## 8. 互動式反例探索 {#8-interactive-counterexample-exploration}

`verum verify --interactive` 會掃描專案、列出存在驗證問題的檔案，並針對它們提供一個簡易互動提示字元：

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

因此該迴圈是以單一檔案為單位並提高逾時預算來重新驗證，外加證明策略提示。針對單一義務與反例的互動式子命令（如 `show failed`、`explain <n>`、`reduce <var>`、`trace`）尚未實作。

實作：`verum_cli::commands::verify::execute_interactive`。

---

## 9. 反例不是什麼 {#9-what-counterexamples-are-not}

- **不是測試。** 以反例的值執行函式不一定會當機；反例是針對*規格*的邏輯反例，未必代表執行期崩潰。
- **不保證最小化。** 最小化具有時間上限（預設 30 秒）。對於大型義務，回報的實例仍可能可以進一步縮減。
- **不是對所有其他 `x` 成立 `P(x)` 的證明。** 反例證明的是 `¬∀ P`，亦即存在一個證偽者。它**並不**代表「幾乎所有輸入都會證偽」。
- **不保證跨求解器版本穩定。** 對於同一個可滿足（即目標否定後可滿足）查詢，不同的求解器配接器可能會選出不同的模型；回報的反例只是在組合競速（portfolio race）中率先取得的那一個。

---

## 10. 擴充功能 {#10-extensions}

- **AST 層級的差異除錯**：不只最小化輸入，而是最小化程式本身以隔離矛盾。
- **反例差異比對（diffing）**：當一個證明開始失敗時，將新反例與最後一次已知通過的狀態進行比對。
- **反例重播（replay）**：將反例視為屬性測試種子；將其代入 `cargo run` / `verum run` 以在真實機器上執行驗證。
- **針對大量量詞目標的反例**：改善 Skolem 化（Skolemization）回報，使「exists x」失敗能直接指出受約束的量詞名稱，而非合成出的 Skolem 常數。
- **IDE 整合**：在 VS Code 中以行內懸浮提示顯示反例（參閱 [LSP](../tooling/lsp.md)）。

---

## 延伸閱讀 {#see-also}

- [SMT 路由](./smt-routing.md) — 說明是由哪個後端產出 `sat` 裁決。
- [證明](./proofs.md) — 當您撰寫證明時，失敗時會改為顯示失敗的證明策略與殘餘目標。
- [效能調校](./performance.md) — 如何剖析並加速驗證。
- [CLI 工作流程](./cli-workflow.md) — 反例旗標在實務中的使用情境。
