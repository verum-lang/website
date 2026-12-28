---
sidebar_position: 14
title: "雙重受眾介面"
description: "每項 ATS-V 產物皆同時為兩類受眾呈現：簡潔的開發者人因工程介面 + 詳盡的機器可讀稽核員介面。"
slug: "/zh-tw/docs/architecture-types/dual-audience"
locale: "zh-tw"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# 雙重受眾介面 {#dual-audience-surface}

ATS-V 同時服務兩類需求截然不同的受眾：

- **開發者** — 需要簡潔、符合人因工程的語法、單行回饋與快速迭代。他們每天會反覆閱讀並撰寫程式碼數百次。
- **稽核員** — 需要詳盡、機器可讀的 JSON、附帶穩定識別碼的可列舉宣告，以及封存等級的報告。他們會在數週或數月後的簽核（sign-off）事件中審視同一份程式碼。

若只用單一註解介面來同時滿足兩者，對日常開發而言會過於冗長，對正式簽核而言又會過於單薄。ATS-V 透過*從同一來源為兩類受眾呈現每項產物*來消除此不對稱性。本頁說明此設計規範。

## 1. 同一 Shape 的兩種檢視 {#1-two-views-of-the-same-shape}

一個 cog 只需宣告其 `Shape` 一次。工具鏈會將該 Shape 與推斷出的能力介面呈現為兩種檢視：

### 1.1 開發者檢視 — 原始碼 {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

該註解即為開發者在編輯時所閱讀的內容。每個欄位皆具名、省略的選用欄位會隱式套用預設值，而嚴格模式（strict mode）會檢查 CVE 閉包與 CVE-AH 宣告是否齊備。

### 1.2 稽核員檢視 — JSON {#1-2-auditor-view-the-json}

以下為同一份已編譯 `Shape` 的正規化 JSON 投影範例（實際的單檔能力查詢 JSON 契約由 `verum arch query --at FILE --json` 輸出，並記錄於 [ATS-V-2 查詢契約](./ats-v2-direction.md#what-ships-today)）：

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

該 JSON 即為稽核員所取用的內容。每個欄位皆為顯式、每個預設值皆已具體化，且每個變體皆攜帶其關聯中繼資料（層級 rank、符號 glyph、穩定標籤 tag）。

## 2. 同一診斷訊息的兩種檢視 {#2-two-views-of-the-same-diagnostic}

以下示範呈現方式展示了能力診斷訊息所須保留的資訊。目前的機器可讀能力查詢已記錄於[查詢契約](./ats-v2-direction.md#what-ships-today)。

### 2.1 開發者檢視 — 訊息 {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

精簡、指向程式碼區間（span），並附帶修復指引與穩定的文件連結。開發者可在數秒內完成修正。

### 2.2 稽核員檢視 — JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

每個欄位皆可列舉。稽核員可依代碼、cog 或階段進行篩選，計算各修訂版之間的差異，並將 JSON 封存為永久紀錄。

## 3. 同一稽核關卡的兩種檢視 {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` 會同時產生兩種檢視（使用 `--format json` 可將 JSON 套件包酬載直接列印至標準輸出）。

### 3.1 開發者檢視 — 摘要 {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

一行摘要搭配各關卡的通過／失敗列，可直接用於 PR 描述。

### 3.2 稽核員檢視 — 套件 {#3-2-auditor-view-the-bundle}

`verum audit --bundle` 會寫入 `bundle.json`，並於 `target/audit-reports/` 下呼叫底層關卡執行器：

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # 彙總執行收據
```

獨立稽核旗標（例如 `--arch-coverage`、`--framework-axioms`、`--kernel-rules`、`--kernel-recheck`，以及會在 `kernel-soundness/` 下輸出 Coq 與 Lean 結構描述檔的 `--kernel-soundness`）在直接呼叫時，會將額外報告寫入同一目錄。

該套件包攜帶目前的執行收據，並依執行次與關卡加以識別。個別關卡的檔案為獨立的診斷結果；由於缺乏精確的輸入／執行綁定，套件包不會將它們解讀為證明證據。其 `l4_load_bearing` 欄位為 `false`。信任邊界請參閱[稽核協定](./audit-protocol.md)。

## 4. 規範原則 — 單一來源，兩種呈現 {#4-the-discipline-one-source-two-renderings}

有三項原則讓雙重受眾介面得以運作：

1. **單一真實來源。** 兩種檢視皆從*同一份*已編譯 `Shape` 與列求解（row-solved）推斷摘要計算而得。不存在可能彼此漂移的平行「開發者格式」與「稽核員格式」。
2. **穩定代碼。** 每項診斷訊息、每個 Lifecycle、每項能力與每種反模式皆攜帶穩定的 RFC 代碼或變體標籤（`ATS-V-AP-001` .. `ATS-V-AP-046`）。即使文字說明改寫，代碼依然維持不變；工具鏈依賴它們作為永久識別碼。
3. **帶結構描述版本的 JSON。** 每份機器可讀報告皆帶有 `schema_version` 欄位（或如 `verum arch query --at <FILE> --json` 採用僅附加契約）。結構描述變更皆會顯式遞增版本，而非在無預警下破壞下游取用端。

其結果為：開發者閱讀精簡文字、稽核員讀取結構化 JSON，且兩種檢視所描述的是*完全相同*的底層產物。

## 5. 呈現器 {#5-the-renderers}

編譯器與 CLI 針對同一組核心型別（`verum_kernel::arch::Shape`、`verum_kernel::arch_anti_pattern::AntiPatternViolation` 與 `verum_compiler::arch_query::ArchQueryReport`）同時提供兩種受眾介面：

- **純文字 / 開發者介面** — 由 `phase_ats_v` 發出的編譯器診斷訊息、能力的標準 `Display` 拼寫形式（可直接往返寫回 `@arch_module(...)`），以及 `verum arch check` / `catalog` / `explain` 與 `verum audit` 的 `--format plain` 輸出（`verum arch query --at FILE` 預設列印純文字，並使用 `--json` 而非 `--format` 來輸出 JSON）。
- **JSON / 稽核員介面** — 跨 `verum audit` 與 `verum arch check` / `catalog` / `explain` 的 `--format json`，外加 `verum arch query --at FILE --json`。

兩者皆為針對已編譯 `Shape`、推斷列與違規結構的純投影（pure projection）。兩者之間沒有共用的可變呈現狀態：純文字輸出的排版調整不可能改變 JSON 結構描述，反之亦然。

## 6. CI 整合模式 {#6-ci-integration-patterns}

兩種善用雙重介面的推薦 CI 模式：

### 6.1 PR 描述取得開發者檢視 {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

PR 描述會取得摘要列與各關卡裁決。審查者一目了然即可掌握結果。

### 6.2 稽核編年史取得稽核員檢視 {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

結構化 JSON 會依每次提交進行封存。稽核編年史構成專案裁決的時間序紀錄；稽核員可比對不同修訂版之間的差異，以追蹤專案宣告的演變歷程。

## 7. 為何不採用單一格式？ {#7-why-not-a-single-format}

設計時很自然會產生一個直覺疑問：*「為何不使用單一格式搭配選用的詳細程度旗標就好？」* 原因有二：

- **不同的取用者。** 對開發者輸出加上 `--verbose` 旗標，呈現出來的依然是純文字；而稽核員需要的是 JSON。對 JSON 輸出加上 `--format json` 旗標，則無法滿足開發者；JSON 對於行內診斷來說過於冗長。
- **不同的穩定性保證。** 純文字格式針對人類可讀性最佳化，且可能在各版本之間重新排版（字體排版、色彩、程式碼區間指標樣式）。JSON 格式則為*結構描述鎖定（schema-locked）*——欄位皆受版本控管或僅供附加，未經結構描述版本遞增不得移除或更名。

兩種格式在*穩定性保證*上是刻意區分的。開發者檢視可自由演進；稽核員檢視則僅能伴隨顯式的結構描述版本變更來演進。

## 7.5. CVE 區域邊界 {#7-5-the-cve-zone-boundary}

雙重受眾介面將每項產物的**可傳遞可表述輪廓（transmissible articulable contour）**予以機制化。每項知識產物皆包含一部分可在執行者之間轉移而不失其身份認同的部分（**CVE 區域**），以及一部分僅產生於個別大師的工作之中、無法透過指令傳遞的部分（**CVE 區域之外**）；標準區分請參閱 [CVE — CVE 區域 vs CVE 區域之外](./cve/overview.md#cve-zone)。

| | CVE 區域 | CVE 區域之外 |
|---|----------|--------------|
| **基底（Substrate）** | `AnalyticDecompositional`（預設）；外加 `HolisticRelational`、`ActionCentric`、`TraditionTransmitting` 的可表述輪廓 | 這些基底的非可表述表面——美學品味、獨特個人風格、前所未見情境下的獨斷決策 |
| **ATS-V 所稽核的內容** | 能力規範、生命週期、CVE 閉包、宣告目的、宣告基底、宣告錨定 | 無——這些面向具有正當性，但依建構即位於 ATS-V 稽核範圍之外 |
| **可傳遞性** | 第二位執行者可根據已宣告的 `Shape` 與文件化程序重現該產物 | 重現需要個別大師的修為功力；無法單憑產物本身推導而出 |
| **成熟實務的立場** | 清楚區分何者可傳遞（CVE 區域）與何者受限於修為（CVE 區域之外），且不混淆兩者語域 | — |

若一個技藝 cog 宣告的生命週期為 `[T]` Theorem，則其 CVE 區域必須完全閉合（協定、可量測指標、認證介面）。位於 CVE 區域之外的面向（大師獨特的時機掌握、獨一無二的美學調校）具有**正當性**，但不屬於 ATS-V 的稽核對象。雙重受眾介面僅呈現 CVE 區域——稽核員檢視未納入不可表述的修為並非有所缺漏，而是經過正確界定。

將兩個語域混為一談——在產物身份實際位於 CVE 區域之外時仍宣稱 `[T]`——將會觸發 [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)（若省略基底）或 [`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)（若雖宣稱 `[T]`，實質上卻為 `[I]`）。

## 8. 交叉參考 {#8-cross-references}

- [稽核協定](./audit-protocol.md) — 同時產生兩種檢視的關卡執行器。
- [ATS-V-2 查詢契約](./ats-v2-direction.md#what-ships-today) — 機器可讀的 `verum arch query --at <FILE> --json` 契約。
- [反模式概覽](./anti-patterns/overview.md) — 診斷訊息採雙重呈現的 46 項反模式目錄。
- [自我應用](./self-application.md) — 同樣採雙重呈現的 ATS-V 自我證明。
- [CVE 概覽 — 認知基底揭露](./cve/overview.md#substrate-disclosure) — 界定 CVE 區域的規格原語。
