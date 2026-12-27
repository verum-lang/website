---
sidebar_position: 12
title: 證明草擬
description: "Verum 文件：證明草擬。"
locale: "zh-tw"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/zh-tw/docs/tooling/proof-drafting"
---

# `verum proof-draft` — 零阻力證明草擬 {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` 是 Verum **排序策略建議引擎（ranked tactic-suggestion engine）**的 IDE / REPL / CI 介面。只要提供定理名稱、聚焦目標（focused-goal）描述以及可用引理清單，它就會輸出附帶理由、評分與分類的下一步策略建議排序清單——這正是您將游標懸停在未完成證明目標上時，IDE 所顯示的完整資料。

## 快速開始 {#quick-start}

這份可執行檔案包含一個有界引理與定理，其未結案目標可直接送入 `verum proof-draft`：

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## 心智模型 {#mental-model}

一個聚焦的證明狀態包含：

- **目標（goal）** — 您目前正在嘗試證明的命題。
- **定理名稱（theorem name）** — 證明主體的擁有者，用於診斷歸屬。
- **作用域內可用引理集合（available lemmas）** — 每個引理皆包含名稱、簽章與譜系（lineage：`core` / `corpus` / 專案本地）。

建議引擎會將此狀態投影為一組經過排序的**建議（suggestions）**。每筆建議包含：

- `snippet` — 可直接插入的策略呼叫（例如 `apply succ_pos`）。
- `rationale` — 一行簡明理由說明。
- `score` — 位於 `[0, 1]` 區間的可能性評分。
- `category` — 分類：`lemma` / `tactic` / `navigation` / `rewrite` / `llm`。

CLI 作為傳輸層使用：您的編輯器、建置指令碼或 shell 可透過外部呼叫讀取結構化輸出。相同的建議也會出現在 IDE 懸停面板、程式碼動作（code-action）清單與自動補全項目中。

## 子命令 {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

`--lemma` 旗標可重複指定，並使用 `:::` 作為多元件分隔符號（選用此符號是為了避免與識別字、型別及任何常見 shell 中介字元衝突）：

```text
--lemma name:::signature[:::lineage]

  name      — 穩定識別字（您透過 `apply name` 引用的名稱）
  signature — 易讀格式的型別／命題呈現
  lineage   — 來源標記，若省略則預設為 "corpus"
```

範例：

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` 用於截斷排序清單（預設為 5）。`--format json` 則會輸出適合 IDE 整合的結構化 JSON 負載：

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## 排序契約 {#ranking-contract}

預設引擎遵循三項規則：

1. **直接合一優先。** 結論在結構上與目標相符的引理將獲得 1.0 分並排在第一位。
2. **Π 型目標提供 `intro`。** 當目標為量詞或蘊涵式時，引擎會以 ≥ 0.6 的評分浮現對應的導覽步驟（`intro h`、`witness e` 等）。
3. **固定提供備援建議。** 即使沒有任何直接吻合的項目，引擎仍會輸出備援策略候選（0.20 的 `apply auto;`、0.18 的 `apply lia;` 與 0.16 的 `apply decide;`），確保使用者永遠不會收到空白清單。

零分建議會被過濾：簽章與目標沒有任何共同結構元素的引理將被排除（不會出現 `apply unrelated_lemma;` 這類雜訊）。

## 驗證契約 — `verum proof-draft` {#validation-contract}

處理常式會預先驗證輸入內容，並回報可據以修正的錯誤訊息：

| 規則 | 錯誤訊息 |
|---|---|
| `--theorem` 為空 | `--theorem must be non-empty` |
| `--goal` 為空 | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` 非 `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` 格式錯誤（缺少 `:::`） | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` 的 `name` 為空 | `--lemma name component must be non-empty` |
| `--lemma` 的 `signature` 為空 | `--lemma signature component must be non-empty` |

每項規則違規都會產生非零結束碼，讓 CI 管線能可靠依賴此契約。

## 典型 IDE 整合 {#typical-ide-integration}

從任何編輯器的「顯示建議」勾點中呼叫的簡易 shell 迴圈範例：

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

各 IDE 的快取策略由取用端自行處理；CLI 本身是無狀態（stateless）的。

## 在證明中使用建議 {#using-suggestions-in-your-proofs}

當 IDE 回傳排序清單後，自然的工作流程是將排名第一的建議套用到未完成的證明主體中並重複此過程：

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // 建議 #1：apply succ_pos;
        apply succ_pos
    };
```

如果建議 #1 未能結案該目標，請記得引擎當時是依據**原始**狀態運作的——針對部分證明所產生的新目標重新呼叫 `verum proof-draft` 即可。大多數 IDE 整合會在每次按鍵輸入時自動重新整理建議。

## 組合自訂建議引擎 {#composing-custom-suggestion-engines}

`verum proof-draft` CLI 執行的是 `DefaultSuggestionEngine`。程式庫與 IDE 整合可以實作並組合額外的 `verum_verification::proof_drafting::SuggestionEngine` 後端——例如提案配接器或策略登錄表搜尋模糊比對器——並在呈現給使用者之前，依評分合併與重新排序其 `Suggestion` 清單。

## 交叉參考 {#cross-references}

- **[策略目錄](/zh-tw/docs/tooling/tactic-catalogue)** — 所有建議所建構於其上的底層組合子介面。
- **[證明修復](/zh-tw/docs/tooling/proof-repair)** — 當目標*失敗*時，向修復引擎請求排序後的結構化修正方案。
- **[驗證 → 策略 DSL](/zh-tw/docs/verification/tactic-dsl)** — 建議最終編譯而成的證明指令碼語法。
- **[驗證 → 證明](/zh-tw/docs/verification/proofs)** — 完整的證明主體文法與執行模型。
