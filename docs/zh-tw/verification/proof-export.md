---
sidebar_position: 9
title: "證明匯出"
description: "verum export 的支援匯出格式、外部證明目標拒絕行為、輸出路徑、出處輔助檔與准入條件。"
locale: "zh-tw"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/zh-tw/docs/verification/proof-export"
---

# 證明匯出 {#proof-export}

`verum export`（及其別名 `verum export-proofs`）提供兩個已啟用的匯出目標——**版本化有型別 IR**（`typed-ir`）與 **OWL 2 函數式語法**（`owl2-fs`）——同時會在探尋或建立任何輸出檔案之前，以失效關閉（fail-closed）方式**拒絕**外部證明目標（`lean`、`coq`、`dedukti`、`agda` 與 `metamath`）。

:::warning{title="外部證明目標會在檔案 I/O 之前遭到拒絕"}
專案匯出器尚未能將確切的有型別原始碼陳述保留並傳遞至外部證明輔助器轉譯器中。印出 `axiom name : Prop`、`sorry`、`Admitted`、`postulate` 或 `$= ? $.` 並無法確立原始陳述，而來源引用或出處（provenance）輔助檔也無法彌補缺失的轉譯。請求 `lean`、`coq`、`dedukti`、`agda` 或 `metamath` 會以結束代碼 `106`（`FeatureNotImplemented`）結束，並使任何使用者選定的既有輸出保持原封不動。
:::

## 快速開始 {#quick-start}

在使用 `verum export --to typed-ir`（或別名 `verum export-proofs`）匯出有型別證明 IR 之前，先於本機驗證一個簡潔的算術定理：

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## 指令語法總覽 {#command-synopsis}

`verum export` 與 `verum export-proofs` 皆會路由至 `crates/verum_cli/src/commands/export.rs` 中的同一份實作：

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| 旗標 / 引數 | 是否必填 | 行為 |
|---|---|---|
| `--to <FORMAT>` | 是 | 選擇目標格式（見下方目標表）。 |
| `[FILE]` | 僅限 `typed-ir` | 要進行型別檢查並匯出的單一 `.vr` 原始碼檔案。`owl2-fs` 不使用此引數，它會走訪以 `Verum.toml` 為根目錄的專案。 |
| `-o`, `--output <PATH>` | 否 | 目的檔案路徑。`typed-ir` 預設為 `<source>.vtir`，`owl2-fs` 預設為 `certificates/owl2-fs/export.ofn`。系統會自動建立父目錄。 |
| `--with-provenance` | 否 | 對 `owl2-fs` 而言，會在 `<output>.provenance.json` 寫入歸屬輔助檔。`typed-ir` 會忽略此旗標。此旗標不會啟用遭拒絕的外部證明目標，亦不具任何證明權威。 |

## 目標格式 {#target-formats}

| 目標（`--to`） | 接受的別名 | 副檔名 | 狀態 | 預設輸出路徑 | 結束行為 |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`、`vtir` | `.vtir` | 已啟用 | `<source>.vtir` | 檢查後匯出成功回傳 `0`；若型別檢查失敗或省略 `<FILE>` 則回傳非零值 |
| `owl2-fs` | `owl2_fs`、`ofn` | `.ofn` | 已啟用 | `certificates/owl2-fs/export.ofn` | 匯出成功回傳 `0`；若找不到清單檔或檔案 I/O 失敗則回傳非零值 |
| `lean` | `lean4` | `.lean` | 拒絕 | 不寫入檔案 | `106`（`FeatureNotImplemented`） |
| `coq` | `v` | `.v` | 拒絕 | 不寫入檔案 | `106`（`FeatureNotImplemented`） |
| `dedukti` | `dk` | `.dk` | 拒絕 | 不寫入檔案 | `106`（`FeatureNotImplemented`） |
| `agda` | — | `.agda` | 拒絕 | 不寫入檔案 | `106`（`FeatureNotImplemented`） |
| `metamath` | `mm` | `.mm` | 拒絕 | 不寫入檔案 | `106`（`FeatureNotImplemented`） |

任何未辨識的格式名稱（例如 `isabelle`）都會在引數剖析階段遭到拒絕，並輸出無效引數診斷訊息及結束代碼 `1`。

## 匯出有型別 IR（`--to typed-ir`） {#exporting-typed-ir-to-typed-ir}

`typed-ir` 會在前端型別檢查之後、位元組碼或原生降階之前，將單一已檢查的 Verum 模組輸出為正準、版本化且自我描述的 JSON 序列化格式（`verum_compiler::typed_export`，結構描述 `verum-typed-ir` 版本 `2.0.0`）。

```bash
# 預設輸出：src/main.vtir
verum export --to typed-ir src/main.vr

# 明確指定輸出路徑
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### 合約與正準位元組 {#contract-and-canonical-bytes}

1. **匯出前必經檢查。** 前端會在建置產物之前執行完整的剖析、註冊與型別推論（`check_only`）。任何包含型別錯誤的檔案皆會遭到拒絕，不會寫出 `.vtir` 檔案。
2. **明確的結構描述邊界。** 傳輸型別（wire types）是透過明確轉換產生，而非直接序列化內部 AST 結構。
3. **位元組決定性。** 映射表採用已排序鍵值、宣告依名稱排序、巢狀項目保留原始碼順序，且輸出為附帶結尾換行符號的排版 JSON。檔案中不會寫入任何時間戳記、絕對檔案系統路徑或環境值。
4. **具無損退回的結構化運算式。** 合約（`requires`、`ensures`、`decreases`）、屬性與函式主體在涵蓋範圍內皆以結構化形式輸出，未涵蓋的形式則退回為由正準美化輸出器呈現的明確 `Opaque { source }` 節點。
5. **原樣保留屬性。** 屬性會連同其名稱與原始碼呈現的引數一併保留，供外部後端作為鍵值索引。

具代表性的頂層封套範例：

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## 匯出 OWL 2 本體（`--to owl2-fs`） {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` 會走訪目前專案清單檔目錄下的所有 `.vr` 檔案（略過隱藏目錄、`target/` 與 `node_modules/`），建構與 `verum audit --owl2-classify` 共用的正準 `Owl2Graph`，並寫出為具決定性 CI diff 而排序的 W3C OWL 2 函數式語法 `.ofn` 文件。

```bash
# 預設輸出：certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# 自訂輸出路徑加上出處輔助檔（build/domain.ofn.provenance.json）
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

關於確切的屬性到公理映射、基礎 IRI 規則以及搭配 `verum import --from owl2-fs` 的往返工作流程，請參閱 [OWL 2 整合](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)。

### 出處輔助檔（`--with-provenance`） {#provenance-sidecar-with-provenance}

當 `--to owl2-fs` 搭配 `--with-provenance` 使用時，Verum 會在 `.ofn` 檔案旁寫入 `<output>.provenance.json`。每個項目都會記錄在專案走訪期間探索到的宣告歸屬資訊：

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

附屬檔案涵蓋在找到的原始碼檔案頂層宣告的公理、定理、引理和推論。使用 `--with-provenance` 時，如果走訪或剖析檔案發生錯誤、上述任一宣告中的 `@framework` 標記格式錯誤，或原始碼範圍不明確，匯出就會中止，兩個輸出檔案都不會寫入。

| 輔助檔欄位 | 意義 |
|---|---|
| `schema_version` | 只要有一項宣告包含多個 `@framework` 標記，整份檔案就使用版本 `2`，否則使用版本 `1`。 |
| `target_format` | 正準目標字串（`"owl2-fs"`）。 |
| `declaration_count` | 收集到的 `axiom`、`theorem`、`lemma` 與 `corollary` 宣告數量。 |
| `declarations[].name`、`kind`、`source_file` | 已宣告的識別碼、關鍵字種類與相對於清單檔的路徑。 |
| `declarations[].framework_name`、`framework_citation` | 只有一個標記時，這兩個欄位會記錄該標記的資訊。沒有標記或有多個標記時，兩者皆為 `null`。 |
| `declarations[].frameworks` | 僅版本 `2` 提供。每項宣告都依原始碼順序列出所有 `{name, citation}` 配對，保留重複項目和未知名稱。沒有標記時清單為 `[]`。 |
| `declarations[].discharge_strategy` | 固定為 `"statement_only"` —— 表示僅為沒有降階證明項的歸屬中繼資料。 |
| `declarations[].obligation_hash`、`proof_term` | 保留欄位（`null`）；出處資訊不會認證或重播證明。 |

## 拒絕外部證明目標 {#refusal-of-foreign-proof-targets}

以 `lean`、`coq`、`dedukti`、`agda` 或 `metamath` 呼叫 `verum export` 或 `verum export-proofs` 會在掃描專案檔案或修改檔案系統之前立即失敗：

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

重複執行指令絕不會覆寫既有產物，也絕不會將其替換為含承認缺口（admitted）的鷹架。儲存在其他位置的任何歷史鷹架皆屬於未經驗證的遷移輸入，而非證明憑證。

## 不同的產物類型 {#distinct-artifacts}

| 產物 | 意義 |
|---|---|
| `verum-native/1` 判定 | 由可攜式檢查器重播的確切原生陳述與憑證 |
| `verum-native-funext/1` 判定 | 在明確選擇相依函式外延性（dependent function extensionality）下的原生重播 |
| `verum-source-pi-id/1` 載體 | 實際原始碼加上選定的宣告，於明確的邏輯設定檔下進行推敲 |
| `verum-source-finite/1` 載體 | 實際有限函式主體與合約，推敲為全輸入的原生判定 |
| `.vproof` | 在自身輸入合約下可為 `verum check-proof` 接受的最小封閉憑證 |
| `SmtCertificate` | 攜帶不透明軌跡位元組與義務雜湊的不受信求解器封套；`replay_smt_cert` 會以 `UnsupportedSmtCertificate` 加以拒絕 |
| 有型別 IR（`.vtir`） | 正準的已檢查程式表示法（`verum-typed-ir` v`2.0.0`），而非外部定理證明 |
| OWL 2 輸出（`.ofn`） | 由 `@owl2_*` 屬性發出的本體論表示法，而非原始碼合約的證明 |
| 出處輔助檔（`.provenance.json`） | 來源與 `@framework(...)` 歸屬中繼資料，而非定理憑證 |

## 保留的外部轉譯器與已啟用的准入路徑 {#retained-foreign-renderers-vs-enabled-admission-paths}

程式碼庫中保留的內部外部轉譯器屬於供轉譯迴歸控制使用的實作元件，而非已啟用的專案證明准入路徑。受支援的應用項會保留每一個明確引數，而當遇到無法忠實轉譯的中間命題、作用域繫結或泛型實例化時，轉譯器會予以拒絕，而不會捨棄這些步驟來僅證明最終結論。

單靠格式檢查無法確立目標檢查器的接受度。一項鎖定目標的獨立 Lean 控制測試會檢查實際轉譯後的應用項，並拒絕帶有經竄改引數的同一應用項，但不對一般性轉譯健全性作任何宣稱。

針對原始碼與原生證明檢查，請使用[知識系統設定檔](./knowledge-systems.md)或明確的[有限原始碼函式設定檔](../tooling/native-proof-replay.md#finite-source-function-contracts)。

## 啟用證明目標的條件 {#conditions-for-enabling-a-proof-target}

要將外部證明目標啟用為專案憑證匯出器，必須同時滿足以下所有條件：

1. **完整保留陳述。** 繫結器（binders）、宇宙層級（universes）、相依型別、前提、定義以及獲准引入的公理都必須忠實轉譯，不得將陳述坍縮為裸露的 `Prop` 佔位符。
2. **具備居留的證明項（Inhabited proof terms）。** 證明項必須居於其轉譯後的陳述之中；命題陳述本身並不是自己的證明。
3. **目標檢查器重播。** 目標檢查器必須在不引入未宣告假設或認許缺口（admitted hole）的前提下重播輸出的項。
4. **保留出處與結果。** 來源識別資訊、目標識別資訊與檢查器結果必須連同憑證一併記錄。

證明保留性（proof preservation）弱於基礎理論之間的守恆性（conservativity）、忠實性（faithfulness）或等價性。每一項更強的後設理論性質皆需要各自獨立的證明；單一一個框架標籤無法確立其中任何一項。

## 實作與相關文件 {#implementation-and-related-documentation}

- 專案匯出准入閘道：[`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- 有型別 IR 序列化器：[`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- 獨立原始碼推敲器：[`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [CLI 驗證工作流程](./cli-workflow.md)：結束代碼（`101`、`105`、`106`）與指令合約。
- [知識系統設定檔](./knowledge-systems.md)：可重現的原生與原始碼連結重播。
- [OWL 2 整合](./owl2.md)：函數式語法匯出與匯入工作流程。
