---
sidebar_position: 20
title: "SMT 憑證檢查"
description: "Verum 文件：SMT 憑證檢查 —— 格式、結構化重播管線、後端、JSON 結構描述與權威邊界。"
locale: "zh-tw"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/zh-tw/docs/tooling/cert-replay"
---

# `verum cert-replay` — SMT 憑證檢查 {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` 用於檢查 SMT 憑證封套（`SmtCertificate`）、執行 Verum 的內建結構檢查器（`kernel_only`），並跨已辨識的驗證器插槽收集各後端的重播判定結果。

`kernel_only` 配接器（adapter）會檢查內容完整性（BLAKE3 `body_hash`）、SMT-LIB 理論成員資格、特定格式的步驟拆解，以及規則名稱是否在標準規則登錄表中。它**不會**驗證從前提到結論之每一步推論的邏輯有效性。因此其成功結果為 `StructuralOnly`，而非 `Accepted`。

一份憑證可能包含錯誤的結論，卻同時配有一個新鮮計算且相符的 BLAKE3 雜湊值。同樣地，辨識出規則名稱（例如 `refl`）並不能證明該步驟結論中的兩個項相等。完整性與規則名稱涵蓋率是捕捉損毀或格式錯誤之求解器輸出的實用診斷工具，但兩者皆無法將 SMT 求解器從可信計算基（TCB）中移除。

若需要由 Verum 可信原生檢查器針對精確陳述進行檢查的原生證明項，請使用[原生證明重播](./native-proof-replay.md)。

## 快速開始 {#quick-start}

在呼叫外部重播後端之前，先建立 `verum cert-replay` 所傳回之 `StructuralOnly` 與 `Rejected` 封套判定結果模型：

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## 子命令參考 {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### 輸入模式（`--cert` 與行內旗標） {#input-modes-cert-vs-inline-flags}

`replay` 與 `cross-check` 皆支援以下兩種互斥的憑證輸入方式：

- **檔案輸入（`--cert <FILE>`）**：從磁碟讀取 JSON 序列化的 `SmtCertificate`，並檢查其儲存的 `body_hash` 是否與 `body` 的 BLAKE3 摘要相符。建議用於持久化憑證與竄改偵測。
- **行內輸入（`--format`、`--theory`、`--conclusion`、`--body`）**：在記憶體中建構 `SmtCertificate`，並自動從 `--body` 計算 `body_hash`。`--format`、`--theory`、`--conclusion` 與 `--body` 皆必須提供且不可為空。

當傳入 `--cert` 時，行內旗標會被忽略。

### 通用選項 {#common-options}

| 旗標 | 預設值 | 意義 |
| --- | --- | --- |
| `--backend <BACKEND>` | *（在 `replay` 為必填；在 `cross-check` 為選填且可重複指定）* | 要調用的後端插槽。在 `cross-check` 中省略 `--backend` 時，會連同始終啟用的 `kernel_only` 基準線一併執行所有外部後端插槽。 |
| `--cert <FILE>` | — | JSON `SmtCertificate` 檔案的路徑（例如 `proof.cert.json`）。 |
| `--format <FMT>` | `""` | 行內憑證格式標籤（省略 `--cert` 時為必填）。 |
| `--theory <TH>` | `""` | 行內 SMT-LIB 理論名稱（省略 `--cert` 時為必填）。 |
| `--conclusion <C>` | `""` | 行內定理形態的結論字串（省略 `--cert` 時為必填）。 |
| `--body <BODY>` | `""` | 行內原始憑證主體文字（省略 `--cert` 時為必填）。 |
| `--require-consensus` | `false` | 在 `cross-check` 中，額外斷言每一個非 `ToolMissing` 的後端皆傳回 `Accepted`。 |
| `--output <FMT>` | `plain` | 報告格式：`plain`、`json` 或 `markdown`。 |

## 憑證 JSON 結構描述（`proof.cert.json`） {#certificate-json-schema-proof-cert-json}

傳給 `--cert` 的檔案會直接反序列化為 `verum_verification::cert_replay::SmtCertificate`：

| 欄位 | 型別 | 必填 | 說明 |
| --- | --- | --- | --- |
| `format` | string | 是 | 標準 `snake_case` 格式識別碼（見 `verum cert-replay formats`）。 |
| `theory` | string | 是 | 宣告的 SMT-LIB 理論標籤（依 20 項 `KNOWN_THEORIES` 白名單驗證）。 |
| `conclusion` | string | 是 | 憑證所宣稱的定理形態結論（不可為空）。 |
| `body` | string | 是 | 特定格式的原始證明追蹤酬載（不可為空）。 |
| `body_hash` | string | 是 | `body` 的小寫 64 字元十六進位 BLAKE3 摘要。由 `kernel_only` 檢查以偵測發出後的修改。 |
| `source_solver` | string \| `null` | 否 | 選填的自由格式來源字串，用以識別產出該憑證的驗證器建置版本。 |

使用與後端無關的 `verum_canonical` 格式之 `proof.cert.json` 範例：

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## 支援的憑證格式（`verum cert-replay formats`） {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` 會列舉結構拆解器所辨識的 **6** 種憑證格式：四種與後端無關或跨求解器的追蹤格式，加上兩種分別對應主要與次要 SMT 後端的原生證明格式。

| 格式／別名 | `decompose_cert` 所剖析的追蹤語法 | 註解語法 |
| --- | --- | --- |
| `verum_canonical`（別名：`canonical`、`verum`） | 導向行（line-oriented）：`step <id> <rule> [<premise>...] : <conclusion>` | `;` 至行尾 |
| `alethe` | 括號形式：`(assume <id> <expr>)`、`(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`、`(anchor ...)` | `;` 至行尾 |
| `lfsc_pattern`（別名：`lfsc`） | 巢狀 S-expression，其串列頭部原子可解析於標準規則登錄表中 | `;` 至行尾 |
| `open_smt`（別名：`opensmt`、`opensmt2`） | 導向行：`<id> := <rule> [<premise>...] : <conclusion>` | `;` 至行尾 |
| `mathsat`（別名：`mathsat5`） | 導向行：`<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` 至行尾 |
| 主要求解器原生證明格式 | 以深度優先走訪的巢狀 S-expression 樹 `(rule_name <subproof>* <conclusion>)` | `;` 至行尾 |

執行 `verum cert-replay formats --output json` 可檢視您工具鏈建置中登錄的確切 6 個格式識別碼：

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

列出某種格式僅表示結構拆解器能剖析其步驟語法並檢查規則名稱 —— 並**不**代表支援語意推論重播。

## 已辨識的重播後端（`verum cert-replay backends`） {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` 會列舉 **6** 個已辨識的後端插槽：

- **`kernel_only`**（別名：`kernel`，`is_intrinsic: true`）：Verum 內建的結構檢查基準線。在 `replay` 與 `cross-check` 中一律最先執行。傳回 `StructuralOnly` 或 `Rejected`（絕不傳回 `Accepted`）。
- **外部配接器插槽**（`is_intrinsic: false`）：`verit`、`open_smt`（別名：`opensmt`、`opensmt2`）、`mathsat`（別名：`mathsat5`），以及由 `verum cert-replay backends` 印出的主要與次要 SMT 求解器插槽。

:::warning{title="外部推論重播配接器尚未實作"}

選取任何外部後端都會產生帶有訊息 `certificate inference replay adapter for <backend> is not implemented` 的 `ReplayVerdict::Error`。在 `PATH` 上安裝求解器執行檔並**不會**實作該配接器。測試替身（`MockReplayEngine`）僅存在於 crate 單元測試中，無法透過 CLI 選取。

:::

`verum cert-replay backends --output json` 的輸出範例結構：

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## 結構檢查階段與 `Rejected` 診斷訊息 {#structural-inspection-stages-and-rejected-diagnostics}

每一次執行 `replay` 與 `cross-check` 都會先透過 `KernelOnlyReplayEngine` 依序執行六項檢查。若任一檢查失敗，便會傳回帶有階段專屬 `reason` 的 `ReplayVerdict::Rejected`：

| 階段 | 執行的檢查 | 拒絕 `reason` |
| --- | --- | --- |
| 1. 主體存在性 | `body` 不可為空 | `empty body` |
| 2. 結論存在性 | `conclusion` 不可為空 | `empty conclusion` |
| 3. 理論白名單 | `theory` 必須位於 `KNOWN_THEORIES` 中（20 種 SMT-LIB 邏輯：`QF_BV`、`QF_LIA`、`QF_LRA`、`QF_NIA`、`QF_NRA`、`QF_UF`、`QF_UFLIA`、`QF_UFLRA`、`QF_UFNIA`、`QF_UFNRA`、`LIA`、`LRA`、`NIA`、`NRA`、`UF`、`UFLIA`、`UFLRA`、`UFNIA`、`UFNRA`、`ALL`） | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. BLAKE3 完整性 | 重新計算 `body` 的 BLAKE3 十六進位摘要須等於 `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. 步驟拆解 | `decompose_cert` 針對 `format` 將 `body` 剖析為一筆或多筆 `InferenceStep` 記錄 | `cert body malformed (line N): <detail>` 或 `cert body decomposed to zero steps` |
| 6. 規則名稱登錄表 | 每個步驟的 `rule` 皆須對應至 `KERNEL_RULE_REGISTRY` 中的項目（命題／消解、De Morgan／ITE／XOR、等式、肯定前件／假設、量詞／繫結器、線性／非線性算術、陣列、重寫、定義與結束標記） | `rules not in canonical kernel-rule registry: <sorted list>` |

當全部六項檢查皆通過時，`kernel_only` 會發出帶有以下 `detail` 的 `StructuralOnly`：

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## 實作範例 {#worked-examples}

### 行內結構檢查（純文字） {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

此命令會印出完整報告並以非零結束碼退出，因為單靠結構檢查並不足以確立證明權威。

### JSON 報告（`--output json`） {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Markdown 報告（`--output markdown`） {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### 被拒絕的憑證（未登錄的規則） {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### 交叉檢查報告（`verum cert-replay cross-check`） {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## 結果權威與結束狀態 {#result-authority-and-exit-status}

| 結果 | 意義 | 是否確立證明權威？ |
| --- | --- | --- |
| `StructuralOnly` | 已檢查完整性、理論、語法與規則名稱；未檢查邏輯推論有效性。 | 否 |
| `Accepted` | 所選配接器已重新檢查證明步驟並接受該憑證（需要已實作且具明確信任邊界的推論重播配接器）。 | 視配接器而定 |
| `Rejected` | 檢查或重播已拒絕該產物；請檢視 `reason` 以了解失敗階段。 | 否 |
| `ToolMissing` | 所請求的外部重播執行檔在 `PATH` 上無法取得。 | 否 |
| `Error` | 重播配接器尚未實作，或發生內部／傳輸錯誤而失敗。 | 否 |

### 結束碼契約 {#exit-code-contract}

- 當 `--output` 有效時，`verum cert-replay formats` 與 `verum cert-replay backends` 會以結束碼 `0` 退出。
- `verum cert-replay replay` 與 `verum cert-replay cross-check` 在傳回狀態前一律會先印出報告（`plain`、`json` 或 `markdown`）。只要缺乏證明權威，兩者皆會以**非零**結束碼退出 —— 包含當 `kernel_only` 傳回 `StructuralOnly`、當外部後端傳回 `Error` 或 `ToolMissing`，或是當執行 `cross-check` 時未帶 `--require-consensus`。移除 `--require-consensus` 絕不會讓結構檢查或缺少的配接器變成通過的結束碼。

原生定理認證需要良構（well-formed）的陳述、針對該陳述檢查過的證明項、明確的假設，以及從原始碼忠實的詳盡化（elaboration）。跨格式認證額外需要保留陳述語意的轉譯，並由目標系統完成檢查。無論是憑證檔案名稱還是結構檢查通過，都無法取代這些義務。

## 驗證契約 {#validation-contract}

| 規則 | 錯誤 |
| --- | --- |
| `--output` 非 `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| 未知的 `--format` | 無效引數錯誤，列出可辨識的格式名稱與別名 |
| 未知的 `--backend` | 無效引數錯誤，列出可辨識的後端名稱 |
| 行內 `--theory`、`--conclusion` 或 `--body` 為空 | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| `--cert` 檔案無法讀取或非有效 JSON | I/O 失敗或 `cert file <path> must be valid SmtCertificate JSON: ...` |

## 另請參閱 {#see-also}

- **[原生證明重播](./native-proof-replay.md)** —— 經核心檢查的原生判斷（`verum-native/1`）與原始碼證明承載器。
- **[驗證 → 證明匯出](../verification/proof-export.md)** —— 產物區別對照表與目前匯出邊界。
- **[驗證 → 可信核心](../verification/trusted-kernel.md)** —— 可攜式原生 `proof_checker` 與可信計算基。
- **[CLI 參考](./cli.md#smt-certificate-replay)** —— 頂層 CLI 摘要。
