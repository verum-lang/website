---
sidebar_position: 9
title: "Shape — 聚合載體"
description: "Shape 記錄：承載 cog 所宣告之所有架構原語的聚合體。透過 @arch_module 讀取與撰寫 Shape。"
slug: "/zh-tw/docs/architecture-types/primitives/shape"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — 聚合載體 {#shape-aggregate-carrier}

在 ATS-V 中，**Shape** 是聚合載體——一個包含 13 個欄位的記錄型別，將 cog 所宣告的*每一個*架構原語打包成單一的型別化數值。Shape 是架構型別檢查器讀取的對象、稽核閘門取用的資料，也是專案組合代數進行推理的基礎。

如果您只閱讀一篇 ATS-V 深入說明文件，這篇正是串聯其餘文件的一篇——它將每一個原語緊密結合在一起。

## 1. Shape 記錄 {#1-the-shape-record}

標準程式庫載體為 `core.architecture.types.ModuleShape`，編譯器則使用 `verum_kernel::arch::Shape`。兩者皆獨立保留權能欄位的存在旗標與所儲存的權能清單，並同步維護全部 13 個欄位：

| 欄位 | 型別 | 承載內容 |
|------|------|----------|
| `exposes` | `List<Capability>` | 提供給其他元件的權能 |
| `requires` | `List<Capability>` | 與主體使用推斷結果相互約束的必要權能 |
| `capability_fields` | `CapabilityFieldPresence` | 是否明確撰寫了 `requires` 與 `exposes`（包含空清單） |
| `preserves` | `List<BoundaryInvariant>` | cog 宣告其遵守的邊界不變量 |
| `consumes` | `List<Text>` | 有界資源消耗項目（`<resource>/<positive_int> <unit>`） |
| `at_tier` | `Tier` | 執行配置層級 |
| `foundation` | `Foundation` | 後設理論設定檔 |
| `stratum` | `MsfsStratum` | 邏輯可允許性階層 |
| `cve_closure` | `CveClosure` | C / V / E 履行三元組 |
| `lifecycle` | `Lifecycle` | CVE 七符號成熟度狀態 |
| `composes_with` | `List<Text>` | 出向組合對等 cog 名稱 |
| `strict` | `Bool` | 是否套用嚴格模式剖析與反模式規則 |
| `declarations` | `Maybe<ShapeDeclarations>` | 選用的 CVE 宣告（`purpose`、`substrate`、`anchoring`、`e_sense`、`self_reference`） |

第八個 ATS-V 原語——*Boundary*（`core.architecture.types.Boundary`）——將 `ModuleShape` 上的 `preserves` 與 cog 的訊息型別（`messages_in`、`messages_out`）、`capability_handoff`、`wire_encoding` 及 `physical_layer` 配對起來。

## 2. CveClosure 三元組 {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` 以記錄型別彙整 cog 的 CVE 軸履行引用：

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

三個欄位各自皆為 `Maybe` 型別：

- **`constructive`** —— `Maybe.Some(path)`，指定產生建構性見證（witness）的函式或建構子；若無則為 `Maybe.None`。
- **`verifiable_strategy`** —— `Maybe.Some(strategy)`，從[驗證階梯](../../verification/gradual-verification.md)的九個有序 `VerifyStrategy` 階級（`Runtime`、`Static`、`Fast`、`Formal`、`Proof`、`Thorough`、`Reliable`、`Certified`、`Synthesize`）中擇一；否則為 `Maybe.None`。
- **`executable`** —— `Maybe.Some(entry_or_command)`，指定可執行進入點或建置／稽核指令；否則為 `Maybe.None`。

在 `@arch_module(...)` 內部，`verum_kernel::arch_parse::parse_arch_module` 同時接受記錄型別寫法 `cve_closure: CveClosure { ... }` 以及三個扁平欄位 `cve_closure_C`、`cve_closure_V_strategy` 與 `cve_closure_E`。輔助函式 `cve_closure_degree(cve) -> Int`（0..=3）與 `cve_closure_is_fully_closed(cve) -> Bool` 可直接檢查該三元組。在 `strict: true` 模式下或於 `Lifecycle.Theorem(...)` cog 上缺少任一軸，將觸發 [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)。

## 3. strict 旗標 {#3-the-strict-flag}

`ModuleShape.strict: Bool` 控制是否啟用嚴格架構強制執行。預設值為 `false`。

在 `strict: true` 模式下：

- **剖析期 CVE 封閉檢查**：`parse_arch_module` 要求提供全部三個 CVE 封閉欄位（`cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E`，或完整的 `cve_closure: CveClosure { ... }`）；省略任何一項會引發 `ArchParseError.MissingRequired`。
- **禁止過渡狀態**：`Lifecycle.Interpretation` 會透過 [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) 遭到拒絕。
- **強制 CVE 宣告**：省略 `declarations.purpose` 會觸發 [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)；對 `Lifecycle.Theorem(...)` 而言，省略 `declarations.substrate` 會觸發 [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)。
- **嚴重性升級**：在寬鬆模式下僅發出 `Warning` 的四項檢查——`AP-001 CapabilityEscalation`、`AP-034 HypothesisWithoutMaturationPlan`、`AP-039 AnchoringOverextension` 與 `AP-040 SelfReferenceWithoutOperator`——會升級為 `Error`。

對於成熟的正式環境 cog，建議設定 `strict: true`；程式碼庫可以一次一個 cog 的方式漸進啟用。

## 4. `@arch_module(...)` 屬性——完整語法介面 {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

在寬鬆模式下，每個欄位皆為選填，且會回退至 `shape_default_for_unannotated()`（核心 `verum_kernel::arch::Shape::default_for_unannotated()`）：

| 欄位 | 預設值 |
|------|--------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | 省略約束（`capability_fields.exposes == false`）；儲存清單 `[]` |
| `requires` | 省略約束（`capability_fields.requires == false`）；儲存清單 `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]`（未宣告任何出向組合對等方） |
| `cve_closure` | 全部為 `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` 釘選了 13 個基礎屬性欄位名稱（`exposes`、`requires`、`preserves`、`consumes`、`at_tier`、`foundation`、`stratum`、`lifecycle`、`cve_closure_C`、`cve_closure_V_strategy`、`cve_closure_E`、`composes_with`、`strict`），而 `parse_arch_module` 另外接受記錄欄位 `cve_closure` 與 `declarations`。重複欄位名稱或於同一個模組邊界附掛兩個 `@arch_module` 屬性時，會在 `parse_arch_module` 中以 `ArchParseError.DuplicateDeclaration`（核心端剖析器錯誤）失敗。

剖析器會保留每個權能欄位是否實際出現。明確撰寫 `requires: []` 會將必要權能約束為空集合；省略該欄位則不做任何此類主張。`exposes` 亦擁有其獨立的存在旗標。Verum 的 `ModuleShape` 載體將這兩個旗標保留於 `capability_fields` 中；推斷得到的清單不會變成作者宣告的意圖。

沒有 `@arch_module(...)` 的 cog 會無效通過（vacuously pass）架構檢查，而 `verum audit --arch-coverage` 會將其報告為註解覆蓋率缺口。

## 5. Shape 如何被檢查 {#5-how-the-shape-is-checked}

ATS-V 階段（`crates/verum_compiler/src/pipeline/ats_v_phase.rs` 呼叫 `verum_kernel::arch_phase::run_arch_phase_one_with`）分五個階段對照 cog 主體與同儕註冊表驗證 Shape：

1. **屬性剖析。** `parse_arch_module` 驗證每個欄位名稱（附拼寫提示的 `UnknownField`）、值形狀（`InvalidValue`）、變體拼寫（`UnknownVariant`）、唯一性（`DuplicateDeclaration`）以及嚴格模式 CVE 存在性（`MissingRequired`）。
2. **主體對照 Shape。** 基於列（row-based）的傳遞權能推斷會將推斷出的主體權能與明確撰寫的 `requires` 約束進行比較（`AP-001 CapabilityEscalation`）。省略的 `requires` 維持不受約束；`exposes` 描述對外提供的介面，絕不會放寬主體權限。未解析的呼叫會保持可見而非被猜測。AT-5 驗證 `consumes` 格式（`<resource>/<positive_int> <unit>`，其中 `unit ∈ {bytes, ops, ms, ns}`，否則為 `AP-025 DeclarationDrift`），且證明誠實性收集器會檢查 `AP-041`..`AP-046`。
3. **跨 cog 同儕與傳遞性檢查。** 已解析的 `composes_with` 同儕與工作階段形狀註冊表會饋入 `AP-004`（層級混合）、`AP-005` / `AP-019`（直接與傳遞基礎設定檔相容性）、`AP-009` / `AP-024`（直接與傳遞生命週期排序）、`AP-026`（`phase_ats_v` 中的外部基礎主體建構體）與 `AP-033`（已撤回引用）。循環偵測（`AP-003`）則在 `verum audit --arch-corpus` 中於已解析的 `mount` 邊上執行（尚未接線至 `phase_ats_v`）。
4. **CVE 封閉與闡述衛生。** `AP-010` 檢查 CVE 封閉完整性（對 `Lifecycle.Theorem` 無條件檢查，且對所有 `strict: true` 的 cog 皆檢查）；在 `phase_ats_v` 中，`AP-034`（因 `@plan` 尚未接線，目前對每個 `Lifecycle.Hypothesis` 皆會觸發）、`AP-035`（`strict: true`）、`AP-037`（`Purpose`）與 `AP-038`（`CognitiveSubstrate`）會直接執行，而 `AP-036`（`observer_role_register_mismatches`）、`AP-039`（非 CHL 基礎）與 `AP-040`（`self_module_path`）則位於 `verum_kernel::arch_anti_pattern` 中，尚未由 `phase_ats_v` 填入資料。
5. **階層與證明誠實性。** `AP-011` 拒絕 `MsfsStratum.LAbs`，而 `AP-041`..`AP-046` 拒絕無效（vacuous）合約、靜默 admit、裸 `Bool` 見證、缺少非空洞性見證（non-vacuity witness）、未經認證的公理以及缺少負面控制項。

每項違規皆帶有穩定的 `ATS-V-AP-NNN` RFC 代碼、人類可讀訊息以及建議修正方式。

## 6. 讀取專案的 Shape {#6-reading-a-project-s-shapes}

四種 CLI 介面可供檢查個別檔案與整個語料庫的 Shape：

- **`verum arch query --at FILE [--json]`** —— 印出推斷的權能列、已撰寫的 `requires` 釘選值、`exposes`、權限提升（escalation）、無效權利（dead rights）以及未解析的區域呼叫。
- **`verum arch check FILE [--strict] [--format json]`** —— 對 `.vr` 檔案執行 ATS-V 階段。
- **`verum audit --arch-coverage`** —— 統計各 `.vr` 檔案的 `@arch_module(...)` 採用密度，並寫入 `target/audit-reports/arch-coverage.json`。
- **`verum audit --arch-corpus [--format json]`** —— 遍歷每個已標註的 cog，執行跨 cog 分析，並寫入 `target/audit-reports/arch-corpus.json`：

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. 程式化存取 {#7-programmatic-access}

兩側皆公開對齊的存取函式（由 [`cross-side-pin`](../cross-side-pin.md) 釘選）：

**核心側（`verum_kernel::arch::Shape`）：**

- `Shape::default_for_unannotated()` —— 建構未標註的基準形狀。
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —— 若明確撰寫了 `requires: []` 則回傳 `Some(&[])`；省略時回傳 `None`。
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —— 已撰寫的 `exposes` 約束（絕不授予主體使用權）。
- `shape.lifecycle.meta()`、`.cve_glyph()`、`.tag()`、`.rank()`、`.is_mature_corpus_forbidden()` —— 生命週期投影函式。

**Verum 側（`core.architecture.types`）：**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`、`lifecycle_cve_glyph`、`lifecycle_rank`、`lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`、`cve_closure_is_fully_closed`
- `capability_tag`、`foundation_tag`、`stratum_tag`、`tier_tag`

取用稽核報告的工具應使用這些存取函式，而非自行重新推導標籤字串或等級。

## 8. Shape 抹除與 AOT 清單檢查 {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` 在編譯期靜態檢查——在函式呼叫上**沒有任何每次呼叫的執行期表示**，且執行期分派額外負擔為零。

針對沒有原始碼的供應鏈稽核，AOT 程式碼產生器（`verum_codegen`）會在已編譯的 AOT 二進位檔專用區段中內嵌唯讀的 `VERUM_SHAPE_MANIFEST_v1` JSON 清單（包含 `schema_version`、`tool_version`、已釘選的模組以及推斷的權能介面）。可直接使用下列指令檢查任何已編譯的 AOT 二進位檔：

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

這讓稽核人員無須原始 `.vr` 來源檔案，即可驗證已編譯產物宣告了什麼以及從中推斷出哪些權能，同時維持零每次呼叫執行額外負擔。

## 9. 交叉參考 {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) · [Composition](./composition.md) · [Lifecycle](./lifecycle.md) · [Foundation](./foundation.md) · [Tier](./tier.md) · [Stratum](./stratum.md) —— Shape 所聚合的七個型別化原語。
- [CVE 原語](./cve.md) —— `ShapeDeclarations` 與 `CveClosure`。
- [Corpus 原語](./corpus.md) —— 跨越 Shape 的跨 cog 不變量。
- [CVE 總覽](../cve/overview.md) —— CveClosure 三元組背後的底層框架。
- [反模式總覽](../anti-patterns/overview.md) —— 取用 Shape 的 46 種模式（`AP-001`..`AP-046`）。
- [稽核協定](../audit-protocol.md) —— 閘門執行工具。
- [三個正交軸](../orthogonality.md) —— 權能（capability）vs 計算屬性（property）vs 上下文（context）。
