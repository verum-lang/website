---
sidebar_position: 13
title: 證明修復
description: "Verum 文件：證明修復。"
locale: "zh-tw"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/zh-tw/docs/tooling/proof-repair"
---

# `verum proof-repair` — 結構化修復建議 {#verum-proof-repair-structured-repair-suggestions}

當證明核心拒絕某個項（term）或型別檢查器在驗證義務上失敗時，下游工具（IDE / REPL / CLI）需要的不僅僅是一條錯誤訊息——它需要依可能性排序的**可操作修復建議**，並附帶相關定理提示、深層文件連結，以及適合 IDE 程式碼動作（code-action）的結構化欄位。

`verum proof-repair` 即為該引擎的 CLI 介面。

## 快速開始 {#quick-start}

以下經過驗證的函式展示了當減法合約驗證失敗時，`verum proof-repair` 所建議的強化前置條件：

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## 心智模型 {#mental-model}

每一次證明／核心失敗都會被歸類為九種具型別的**失敗類型（failure kinds）**之一：

| 類型 | 原因 |
|---|---|
| `refine-depth`  | K-Refine 拒絕：深度嚴格概括（depth-strict comprehension）未能滿足 `dp(P) < dp(A) + 1`。 |
| `positivity`    | K-Pos 拒絕：歸納型別中的嚴格正性（strict-positivity）違規。 |
| `universe`      | K-Univ 拒絕：宇宙層級（universe-level）不一致。 |
| `fwax-not-prop` | K-FwAx 拒絕：框架公理（framework-axiom）主體不在 `Prop` 中。 |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit 拒絕：往返（round-trip）失敗。 |
| `type-mismatch` | 型別合一（unification）失敗。 |
| `unbound-name`  | 未繫結名稱參考。 |
| `apply-mismatch`| 套用目標的簽章與目標不相符。 |
| `tactic-open`   | 策略回傳 `Open` — 無法結案該驗證義務。 |

針對每種類型，引擎會輸出 1 到 4 筆經排序的**修復建議**。每筆建議包含：

- `snippet` — 可直接套用的程式碼片段（IDE 可作為程式碼動作套用）。
- `rationale` — 一行簡明理由說明。
- `applicability` — 適用性：`machine_applicable` / `maybe_incorrect` / `has_placeholders` / `speculative`。
- `score` — 位於 `[0, 1]` 區間的可能性評分。
- `doc_link` — 選用的符號參考 URI（省略時為 `null`）。

## 子命令 {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` 可重複指定。每種類型所需的必要欄位會預先進行驗證，錯誤訊息會明確指出缺少的鍵值。

### 各類型的欄位結構描述 {#field-schema-per-kind}

| 類型 | 必要的 `--field` 鍵值 |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side`（必須為 `unit` 或 `counit`） |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### 範例 {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="佔位 doc_link URI"}
`DefaultRepairEngine` 所輸出的 `doc_link` 字串（例如 `https://docs.verum.lang/kernel/k-refine`）屬於符號性的規則參考 URI，而非本網站上的實際網頁 URL。關於 Verum 核心規則的線上文件，請參閱[驗證 → 可信核心](/zh-tw/docs/verification/trusted-kernel)。
:::

## 驗證契約 — `verum proof-repair` {#validation-contract}

| 規則 | 錯誤訊息 |
|---|---|
| `--kind` 未知 | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| 缺少必要的 `--field` | `--kind X requires --field <key>=<value>` |
| `--field` 格式錯誤（缺少 `=`） | `--field must be 'key=value', got '...'` |
| `--field` 鍵值為空 | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` 非 `plain`/`json` | `--format must be 'plain' or 'json'` |

## 排序契約 {#ranking-contract}

建議依分數由高至低排序；同分時依來源順序決定先後。每種類型至少會產生 ≥ 1 筆建議，因此 IDE 取用端永遠不會收到空白清單。

## 各類型建議目錄 {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

當述詞的模態深度（modal depth）未嚴格小於承載型別深度 + 1 時，K-Refine 會拒絕深度嚴格精化（depth-strict refinement）。修復引擎提供：

1. **降低述詞深度**（評分 0.85，`has_placeholders`）— 遵循原則的修正方式；重新表述述詞使其滿足 `dp(P) < dp(A) + 1`。
2. **啟用 K-Refine-omega**（評分 0.45，`speculative`）— 當有限深度確實過於受限時，透過 `@require_extension(vfe_7)` 請求序數值深度規則。

### `positivity` {#positivity}

K-Pos 會拒絕非嚴格正性（non-strictly-positive）遞迴（Berardi 1998 證明任何負出現皆可推導出 `False`）。

1. **重新調整遞迴參考的位置**（評分 0.9，`has_placeholders`）— 將遞迴型別移動到嚴格正的位置（位於每個箭頭右側，絕不置於函式型別引數內部）。
2. **將型別宣告為共歸納（coinductive）**（評分 0.35，`speculative`）— 若您需要的是具生產性（productive）而非良基（well-founded）的自我參考，請改用 `coinductive` 關鍵字（`type T is coinductive { ... };`），而非歸納宣告。

### `universe` {#universe}

K-Univ 要求來源的宇宙層級必須 ≤ 預期層級。

1. **加入明確的宇宙層級提升**（評分 0.8）— 以 `Lift<T>(_)` 包裝或標註型別以提升宇宙層級。

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx 僅接受 `Prop` 型別的框架公理主體。允許任何其他型別將會讓使用者得以假設任意可計算函式。

1. **重新表述為 `Prop` 值的述詞**，或者
2. **使用一般定義性繫結**（`fn`、`const` 或 `type`）取代 `axiom` 宣告（若您需要的是可計算定義）。（註：`DefaultRepairEngine` 輸出的原始註解片段會使用 `@def` 作為簡稱文字；Verum 並無 `@def` 屬性。）

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit 強制執行 α ⊣ ε 往返恆等式。

1. **檢查往返恆等式**（評分 0.7）— 在規範等價（gauge equivalence）意義下驗證 `alpha_of(epsilon(α)) ≡ α`（或餘單位元側的對偶式）。

### `type-mismatch` {#type-mismatch}

推論出的型別與預期型別不同。

1. **加入明確轉換／強制轉型**（評分 0.75）或修正周圍的項。

### `unbound-name` {#unbound-name}

所引用的識別字無法在目前作用域中解析。

1. **加入 `mount`**（評分 0.8）— `mount <module>.{name};`。
2. **查詢 `verum proof-draft`**（評分 0.5，`speculative`），使用 `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>` 取得經排序的引理／策略候選（註：`DefaultRepairEngine` 輸出的原始註解片段會印出佔位提示 `verum proof-draft --suggest`，這並非有效的 CLI 旗標；請參閱[證明草擬](/zh-tw/docs/tooling/proof-drafting)）。

### `apply-mismatch` {#apply-mismatch}

所套用引理的結論無法與目前目標合一。

1. **以明確引數實例化引理**（評分 0.78，`has_placeholders`）— 參閱 `apply X with [a, b]`。
2. **退回使用 `apply auto;`**（評分 0.35，`maybe_incorrect`）— 組合式 SMT 搜尋可能會自動結案該目標。

### `tactic-open` {#tactic-open}

該策略無法結案目標；串聯替代方案或進入手動證明。

1. **串聯更嚴格的策略**（評分 0.55，`speculative`）— `apply <tactic> || apply auto || apply lia`。

## 典型 IDE 整合 {#typical-ide-integration}

```bash
# 當驗證執行因核心規則拒絕而失敗時，IDE 會以結構化失敗資料
# 呼叫外部命令，並將排名最前的建議呈現為程式碼動作。
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

每筆建議皆帶有 `doc_link` 欄位（`null` 或符號性規則參考 URI），以及 `snippet`、`rationale`、`applicability` 與 `score`，以供 IDE 程式碼動作呈現使用。

## 組合自訂修復引擎 {#composing-custom-repair-engines}

專案本地引擎可與預設目錄並存掛載——包含 LLM 修復配接器、MSFS 語料庫感知配接器、專案本地捷徑目錄。CLI 介面維持不變；合併後的建議會依評分重新排序，同分則依來源順序決定。

## 呼叫範圍 {#future-integration}

`verum proof-repair` 在命令列上明確接受 `--kind` 與結構化的 `--field key=value` 輸入，並以純文字或版本化 JSON（`schema_version: 1`）輸出排序後的修復建議。IDE 整合與自動化指令碼會直接使用從編譯器或驗證診斷中擷取的失敗中繼資料來呼叫此命令，而非在 `verum verify` 內部進行自動內嵌投影。

## 交叉參考 {#cross-references}

- **[驗證 → 反例](/zh-tw/docs/verification/counterexamples)** — 當 SMT 回傳 SAT 時，模型即為失敗細節；此修復引擎則是其*建設性（constructive）*互補。
- **[策略目錄](/zh-tw/docs/tooling/tactic-catalogue)** — 許多修復片段都會引用策略呼叫（`apply auto;`、`mount X;`）；目錄是策略格式的唯一權威來源。
- **[參考 → 詞彙表](/zh-tw/docs/reference/glossary)** — 交叉連結至錯誤代碼說明。
