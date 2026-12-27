---
sidebar_position: 18
title: 證明 REPL
description: "Verum 文件：證明 REPL。"
locale: "zh-tw"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/zh-tw/docs/tooling/proof-repl"
---

# `verum proof-repl` — 具備逐步回饋的即時證明 REPL {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` 是證明 REPL 狀態機的非互動式批次驅動程式。套用策略、使用復原（undo）／重做（redo）導覽、請求提示，以及將產生的證明樹輸出為 Graphviz DOT——全部皆可在 shell 中完成，且每一步都具備核心等級的回饋。

它的設計對象涵蓋三類使用者：

- **數學家**：在指令碼檔案中一步一步推導證明，並以確定性方式重播。
- **IDE / TUI 整合**（主要的正式環境取用端）：內嵌相同的狀態機並將其呈現為面板。
- **CI 指令碼**：將證明記錄（transcript）固定作為回歸測試。

## 快速開始 {#quick-start}

以下是一個小型的算術引理與可執行檢查，可直接用於 `verum proof-repl` 中逐步推導：

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## 心智模型 {#mental-model}

一個 REPL 工作階段包含三項要素：

1. **定理**（名稱 + 聚焦命題）與證明核心檢查器用來驗證 `apply NAME` 步驟的**引理範疇（lemma scope）**。
2. **已接受策略的歷史堆疊** — 每次 `apply` 成功皆會推入堆疊。`undo` 會將頂端項目彈出至重做堆疊；在 `undo` 之後執行新的 `apply` 則會清空重做堆疊。
3. **證明樹** — 由已接受步驟構成的有向無環圖，適合視覺化為 Graphviz DOT。

每個命令都會產生一個具型別的回應，其中包含新狀態的快照以及步驟判定結果（Accepted / 附帶原因的 Rejected / NoOp / Hints / Tree）。被拒絕的步驟**不會變動狀態**——徹底貫徹 LCF 失敗關閉（fail-closed）契約。

批次 CLI 工作階段（`DefaultReplSession`）會透過 `PatternKernelChecker` 驗證每個策略步驟（檢查標準策略形式，並依所提供的 `--lemma` 範疇解析 `apply NAME`）。完整的語意證明結案則由 `verum verify` 與 `verum elaborate-proof` 執行。

## 子命令參考 {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

以非互動方式執行一連串 REPL 命令。命令可來自檔案（`--commands`）及／或重複的 `--cmd` 旗標；兩股串流會依 CLI 順序串接（檔案優先，接著為行內命令）。

#### 命令指令碼語法 {#command-script-syntax}

每行一個命令。空白行與 `#` 開頭的註解會被略過。

| 行內容 | 命令 |
|---|---|
| `apply <tactic>`（或單寫 `<tactic>`） | 套用策略。 |
| `undo` | 復原上一個已接受的步驟。 |
| `redo` | 重新套用最近一次復原的步驟。 |
| `status` | 印出未完成目標的快照。 |
| `show-goals` | 與 `status` 相同（別名）。 |
| `show-context` | 與 `status` 相同（作用域內的假設 + 引理）。 |
| `visualise`（或 `visualize`） | 將目前的證明樹轉繪為 DOT。 |
| `hint` | 最多 5 筆經排序的下一步建議。 |
| `hint <N>` | 最多 `N` 筆建議。 |
| `# anything` | 註解，略過。 |

為了符合操作直覺，不符合關鍵字的裸行（bare lines）會被視為 `apply <line>`——`intro` 與 `apply intro` 完全等價。

#### 純文字輸出 {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### JSON 輸出 {#json-output}

結構化負載適合供 IDE / CI 取用：

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### 結束代碼 {#exit-code}

只要發生**任何核心拒絕**，`batch` 就會以非零結束碼結束——這正是對 CI 友善的契約：任何會破壞先前已接受記錄的回歸都會使建置失敗。

### `tree` {#tree}

套用一連串 `--apply <STEP>` 旗標，並將產生的證明樹輸出為 Graphviz DOT。概念上相當於所有命令皆為 `apply` 並在最後執行一次 `visualise` 的 `batch`，但只會輸出 DOT——沒有執行記錄，也沒有摘要。可透過管線傳給 Graphviz：

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

發生任何核心拒絕時會以非零結束碼結束。

## 驗證契約 — `verum proof-repl batch` {#validation-contract}

| 規則 | 錯誤 |
|---|---|
| `--theorem` 為空 | `--theorem must be non-empty` |
| `--goal` 為空 | `--goal must be non-empty` |
| `--format` 非 `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` 格式錯誤（缺少 `:::`） | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` 的名稱或簽章為空 | `--lemma name + signature must be non-empty` |
| 單獨的 `apply` 未附帶策略 | `line <N>: apply: tactic must be non-empty` |
| 命令指令碼語法錯誤 | `line <N>: <error>` |
| `batch` 期間發生任何拒絕 | 非零結束碼，``REPL rejected `<tactic>`: <reason>`` |
| `tree` 期間發生任何拒絕 | 非零結束碼，``tree: kernel rejected `<tactic>`: <reason>`` |

## 引理範疇 {#lemma-scope}

`--lemma name:::signature[:::lineage]` 旗標與**[證明草擬](/zh-tw/docs/tooling/proof-drafting)**介面一致：作用域內的每個引理都會被證明核心檢查器辨識為有效的 `apply NAME` 目標。譜系（lineage）預設為 `repl`。

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## 證明樹 DOT 格式 {#the-proof-tree-dot-format}

每個已接受的步驟都會成為一個節點；邊線（edge）則將後繼步驟串接起來：

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

透過管線傳給 `dot -Tsvg` / `dot -Tpng` 即可視覺化；轉繪後的圖形可嵌入自動論文產生器輸出中（請參閱**[自動論文產生器](/zh-tw/docs/tooling/auto-paper)**）。

## CI 用法 {#ci-usage}

固定證明記錄，讓未來對語料庫所做的任何變動立即浮現：

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

任何核心層級的回歸或 `apply` 目標重新命名都會產生非零結束碼，使建置失敗。`.repl` 檔案是人類可讀的證明指令碼——易於比對差異（diff），也易於審查。

## 心智模型摘要 {#mental-model-summary}

- REPL 工作階段會一次執行一個 `apply`，將未完成目標堆疊從初始定理一路推導至空堆疊。
- 每個命令都會產生具型別的回應（Accepted / Rejected / Undone / Redone / NoOp / Hints / Tree / Status / Error）。
- 歷史堆疊（支援重做）讓互動式探索的成本極低：復原錯誤的步驟，嘗試另一個方向。
- 證明樹會記錄每一個已接受的步驟，以供視覺化與文件產出使用。
- `batch` 是非互動式驅動程式；互動式 TUI 則是同一套狀態機的獨立取用端。

## 交叉參考 {#cross-references}

- **[策略目錄](/zh-tw/docs/tooling/tactic-catalogue)** — 每個策略都必須遵守的組合子介面。
- **[證明草擬](/zh-tw/docs/tooling/proof-drafting)** — 當卡在某個目標時，REPL 的 `hint` 命令會呼叫同一套建議引擎。
- **[證明修復](/zh-tw/docs/tooling/proof-repair)** — 當步驟失敗時，修復引擎會產生排序後的結構化修正方案。
- **[LLM 策略協定](/zh-tw/docs/tooling/llm-tactic)** — 讓 LLM 得以提出策略的 LCF 風格失敗關閉迴圈；REPL 核心檢查器正是同一套介面。
- **[自動論文產生器](/zh-tw/docs/tooling/auto-paper)** — 每個轉繪後的定理皆可嵌入其證明樹（DOT）作為論文草稿內容。
