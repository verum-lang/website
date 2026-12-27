---
sidebar_position: 17
title: LLM 策略協定
description: "Verum 文件：LLM 策略協定。"
locale: "zh-tw"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/zh-tw/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — LCF 風格的失敗即關閉 LLM 證明提議器 {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum 是第一個在**建構上即保證（by construction）**LLM 輔助正確健全的
證明輔助系統。LLM 可以針對任何目標提議策略序列，但該提議在提交之前
**永遠會經過核心重新檢查**。若核心拒絕任何步驟，整份提議就會被捨棄，
稽核軌跡也會記錄該次拒絕。

LLM 永遠無法繞過核心。這正是通用化後的 LCF 原則：無論誰／什麼提出了項（term），
每一個項都必須經由核心檢查。

## 快速入門 {#quick-start}

一個已驗證的算術目標，其證明紀錄可透過 `verum llm-tactic` 進行提議、稽核與重播：

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## 心智模型 {#mental-model}

該協定包含四個部分：

1. **目標摘要（Goal summary）** — 聚焦證明狀態的具型別投影
   （定理名稱 + 命題 + 假設 + 作用域內的引理 + 近期策略歷史 + 作用域內的框架公理）。
2. **LLM 配接器（LLM adapter）** — 針對目標提議一組策略序列。
   傳回模型 ID + 提示雜湊 + 補全雜湊 + 剖析後的策略序列。
3. **核心檢查器（Kernel checker）** — 依據目標重新檢查每一個提議的步驟。
   採取失敗即關閉（fail-closed）原則：任何檢查器無法*證明*健全的步驟一律拒絕。
4. **稽核軌跡（Audit trail）** — 只附加不修改的事件記錄，以模型 ID +
   提示雜湊 + 補全雜湊為鍵，使每一份證明都能從記錄檔重現。

`verum llm-tactic propose` 負責端對端編排一輪完整的協定流程。

## 子命令參考 {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

執行一輪流程：向設定的配接器請求一組策略序列；透過閘門重新檢查每一個步驟；
輸出判定結果。傳入 `--hint <TEXT>` 會執行 `echo` 配接器（以 `--model` 標記，
預設為 `mock`）；省略 `--hint` 則會以預設序列（`intro`、`auto`）執行 `mock` 配接器。

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

無效的提議範例：

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

（核心拒絕會產生非零結束碼；CI 會自動捕捉此情況。）

### `audit-trail` {#audit-trail}

從磁碟讀取每一筆已記錄的事件：

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

每筆事件都攜帶 **model_id + prompt_hash + completion_hash**，
讓證明得以重現：使用相同提示重新執行配接器應產生相同的補全結果，
而核心會以完全相同的方式重新檢查它。

### `models` {#models}

列出可用的配接器：

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## 四種事件類型 {#the-four-event-kinds}

每輪協定會產生 1–2 筆稽核事件：

| 事件 | 時機 |
|---|---|
| `LlmInvoked` | 已查詢配接器並取得提議（無論核心結果為何）。 |
| `KernelAccepted` | 核心已成功重新檢查每一個步驟。 |
| `KernelRejected` | 核心拒絕了至少一個步驟（附帶 `failed_step_index` + `reason`）。 |
| `ProtocolError` | 配接器本身發生錯誤（傳輸／組態／拒絕回應）。 |

成功的回合會發出 `LlmInvoked` + `KernelAccepted`。遭拒絕的回合會發出
`LlmInvoked` + `KernelRejected`。配接器失敗則僅發出 `ProtocolError`。

## 驗證契約 — `verum llm-tactic propose` {#validation-contract}

| 規則 | 錯誤訊息 |
|---|---|
| `--theorem` 為空 | `--theorem must be non-empty` |
| `--goal` 為空 | `--goal must be non-empty` |
| `--format` 非 `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` 格式錯誤（缺少 `:::`） | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` 名稱或簽章為空 | `--lemma name + signature must be non-empty` |
| `--hyp` 格式錯誤（缺少 `:`） | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` 名稱或型別為空 | `--hyp name + type must be non-empty` |
| 核心拒絕該提議 | 非零結束碼，`kernel rejected the LLM proposal` |

## 持久化 {#persistence}

預設情況下，稽核軌跡僅在單次 `propose` 呼叫期間留存於記憶體中。
傳入 `--persist` 即可將事件寫入磁碟：

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

未指定 `--audit` 時，預設路徑為
`target/.verum_cache/llm-proofs.jsonl`（相對於專案的資訊清單目錄）。

## 失敗即關閉契約 {#the-fail-closed-contract}

此協定的決定性不變量：**核心判定具最終權威性**。不論 LLM 提議了什麼，
也不論稽核軌跡記錄了什麼，將策略序列提交到證明主體的唯一方式，
就是讓核心接受每一個步驟。

這意味著：

- 有缺陷的 LLM（產生不存在策略的幻覺）永遠只會產生 `KernelRejected` 事件。
  證明主體保持不變。
- 惡意配接器（試圖注入 `apply axiom_of_choice` 來證明 `False`）無法成功，
  除非 `axiom_of_choice` 已經是作用域內的合法框架引用 — 而此時該信任責任由使用者自行承擔。
- 網路故障（雲端 LLM 無法連線）會產生 `ProtocolError` 事件。
  證明主體保持不變；使用者可重試或切換配接器。

在所有失敗模式下，**核心都是唯一的事實來源**。

### 檢查邊界 {#checking-boundary}

在 CLI 中，`verum llm-tactic propose` 會執行來自
`verum_verification::llm_tactic` 的 `PatternKernelChecker`，依據標準策略名冊
驗證每個步驟的策略標頭，並確認每一個 `apply NAME` 目標都出現在所提供的
`--lemma` 清單中。持有即時 `verum_kernel::AxiomRegistry` 的程式庫與編譯器取用端，
可以使用 `KernelInferChecker` 針對已註冊的公理與定義強制執行經核心認證的
`apply NAME` 解析；完整的語意證明消解則透過 `verum verify` 與
`verum elaborate-proof` 執行。

## 本機與雲端 {#local-vs-cloud}

CLI 目前內附兩個參考配接器（用於決定性測試執行的 `mock`，以及用於透過
`--hint` 手動輸入序列的 `echo`）。外部本機裝置端或遠端 HTTP 配接器
透過相同的 `verum_verification::llm_tactic::LlmTacticAdapter` Rust 介面整合，
並經由相同的 `KernelGate` 重新檢查與 JSONL `AuditTrail` 記錄
（`model_id`、`prompt_hash` 與 `completion_hash`）。

## CI 用法 {#ci-usage}

固定迴歸測試語料庫的稽核軌跡事件數量，讓未來的提議迴歸能立即浮現：

```bash
# 使用 `verum llm-tactic propose --persist` 記錄提議後：
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

稽核軌跡同時也是**證明歷史稽核**的基礎：審查者可執行
`verum llm-tactic audit-trail` 查看哪些步驟是由哪個模型提議的，
從而對語料庫中由 LLM 輔助的證明做出明智的信任決策。

## 交叉參考 {#cross-references}

- **[策略目錄](/zh-tw/docs/tooling/tactic-catalogue)** — 每項提議策略都必須遵守的組合子介面。
- **[證明草擬](/zh-tw/docs/tooling/proof-drafting)** — 非 LLM 的排序建議路徑；
  適合不希望有模型介入迴圈的 IDE 懸停面板。
- **[證明修復](/zh-tw/docs/tooling/proof-repair)** — 當核心拒絕時，
  向修復引擎請求排序後的結構化修正。
- **[驗證 → 反例](/zh-tw/docs/verification/counterexamples)**
  — 當 SMT 對核心拒絕的步驟傳回 SAT 時，該模型即為失敗詳細資訊。
