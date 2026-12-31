---
sidebar_position: 4
title: "架構"
description: "ATS-V 架構型別系統程式庫 — 正準原語、智慧建構子、CVE 規格型別、46 項反模式目錄、MTAC、反事實推理、伴隨、米田等價、組合、語料庫、能力本體與階段編排。"
status: partial
status_detail: "core-tests/architecture 中全部 11 個子模組測試套件（types、parse、capability_ontology、anti_patterns、mtac、counterfactual、adjunction、yoneda、composition、corpus 與 phase）的直譯器一致性測試皆已通過。核心卸載橋接與原生 AOT 一致性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/zh-tw/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V 架構型別系統 {#core-architecture-ats-v-architectural-type-system}

`core.architecture` 是**架構型別系統（Architectural Type System, ATS-V）**的 Verum 原生側介面。它透過 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的跨側釘選測試（pin test），鏡像反映 `crates/verum_kernel/src/arch*.rs` 中的核心側原語，以防止兩側出現偏移。

- **Ring 層級：** 位於 `core/rings.toml` 中的 Ring 5（`domain`）。
- **掛載路徑：** `core.architecture`（自 `types`、`capability_ontology`、`anti_patterns`、`mtac`、`counterfactual`、`adjunction`、`yoneda`、`composition`、`corpus`、`phase` 與 `parse` 重新匯出型別、純輔助函式以及核心卸載橋接）。
- **何時選擇 `core.architecture` 與替代方案：** 使用 `@arch_module(...)` 與 `core.architecture` 來宣告及檢查 cog 層級的架構邊界、能力、基礎體系（foundation）、生命週期與重構不變量。若需要執行期依賴注入請使用 [`core.context`](./context.md)；若需要證明憑證與策略卸載請使用 [`core.proof`](./proof.md)。

## 重用優於重新發明的紀律 {#reuse-over-invention-discipline}

ATS-V 不會引入獨立的型別系統或新的文法產生式，而是建構於三項現有的 Verum 機制之上：

1. **單一具型別屬性** — `@arch_module(...)` — 透過 `grammar/verum.ebnf` 中的標準屬性引數語法進行剖析。
2. **本程式庫** — 鏡像反映核心側原語的一般 Verum 和型別（sum types）、記錄（records）與純函式。
3. **核心卸載橋接（kernel-discharge bridges）** — `@kernel_discharge("<intrinsic>")` 公理，將不可判定的靜態分析繫結至證明核心，遵循與 `core.verify.separation_soundness` 及 `core.verify.codegen_soundness` 相同的模式。

子結構使用紀律（`Linear`、`Affine`、`Relevant`、`Unrestricted`）是透過 `@quantity(...)` 以正交方式附加於繫結處，而非複製 `Capability` 變體。

## 選擇 ATS-V 子模組 {#choosing-an-atsv-submodule}

| 需求 | 選用模組 | 主要介面 |
| --- | --- | --- |
| 宣告模組能力、邊界、層級、階層與生命週期 | `core.architecture.types`、`core.architecture.parse` | `Capability`、`capability_*`、`Boundary`、`Foundation`、`Tier`、`MsfsStratum`、`Lifecycle`、`arch_module_canonical_fields`、`ArchParseError` |
| 登錄自訂能力或檢視 46 項反模式目錄 | `core.architecture.capability_ontology`、`core.architecture.anti_patterns` | `CapabilityRegistration`、`ATS_V_CANONICAL_CAPABILITIES`、`AntiPatternCode`、`AntiPatternViolation`、`anti_pattern_code_str` |
| 建立架構演進、反事實權衡與伴隨重構模型 | `core.architecture.mtac`、`core.architecture.counterfactual`、`core.architecture.adjunction` | `ArchEvolution`、`ModalAssertion`、`CounterfactualReport`、`Refactoring`、`AdjunctionVerdict`、`RefactoringChain` |
| 驗證五觀察者米田等價、具型別 `A ⊗ B` 組合與語料庫不變量 | `core.architecture.yoneda`、`core.architecture.composition`、`core.architecture.corpus`、`core.architecture.phase` | `YonedaVerdict`、`CompositionResult`、`CorpusInvariant`、`CorpusReport`、`ArchPhaseReport` |
| 執行期依賴注入或形式化證明憑證卸載 | [`core.context`](./context.md)、[`core.proof`](./proof.md) | `context` / `provide` / `using [...]`、`ProofCertificate` |

## 快速入門 {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## 模組宣告、屬性語法與涵蓋範圍 {#module-declarations-attribute-syntax-and-coverage}

### 強制檢查範圍 {#enforcement-scope}

- **標準程式庫涵蓋率閘道：** 整個 `core/` 的 `@arch_module(...)` 證明涵蓋率已臻完整——每個帶有 `module core;` 或 `module core.<path>;` 檔案標頭的 `.vr` 檔案皆宣告了單一且通過剖析的有效 `@arch_module(...)` 模組邊界，並由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的跨側對齊測試 `pin_universal_arch_module_coverage_in_core` 持續強制檢查。
- **排除或拒絕的項目：** 沒有 `module core...;` 標頭的檔案不會受該標準程式庫涵蓋率閘道檢查。提及 `@arch_module` 的註解、置於函式上的屬性，以及置於內聯子模組上的屬性，皆不算作檔案層級的宣告。同一模組邊界上重複的 `@arch_module(...)` 屬性，或單一屬性內重複的欄位名稱，皆會被視為重複宣告而遭拒絕。
- **未加註解的使用者模組：** 在編譯期間，沒有 `@arch_module(...)` 宣告的模組會取得 `shape_default_for_unannotated()`，並在寬鬆模式（`strict: false`）下無條件通過檢查。
- **檢查範圍：** 涵蓋率閘道僅驗證屬性是否存在及其引數語法；它並不建立模組架構分析的功能正確性或完備性。

### 屬性引數語法（`:` 與 `=`） {#attribute-argument-syntax-vs}

正準的 `@arch_module(...)` 語法採用以冒號分隔的具名引數（`field: value`）：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

核心屬性剖析器（`crates/verum_kernel/src/arch_parse.rs`）亦接受以等號分隔的具名引數（`field = value`），例如：

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

兩種形式皆會映射至相同的 13 欄位剖析器分派。沒有欄位名稱的位置引數一律會以 `ArchParseError.InvalidValue` 遭到拒絕。

### 作者意圖與 `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` 標示的是定義，而非已證明的定理。切勿僅為了滿足涵蓋率而添加定理標籤、保留不變量或證明見證。請僅加入該模組實際提供的約束與證據。特別是，省略 `requires` 或 `exposes` 欄位會在 `ModuleShape.capability_fields`（`CapabilityFieldPresence`）中記錄 `false` 且不會施加任何人為撰寫的約束，而明確指定空清單（`requires: []`）則會記錄 `true` 並將該介面約束為空。

宣告仍必須搭配編譯器已解析的操作、可用的分析輸入以及任何經獨立檢查的證據來一同解讀。關於宣告、推斷相依性與證明義務各自的職責，請參閱[推斷與釘選的架構](../architecture-types/ats-v2-direction.md)。

## 模組名冊 {#module-roster}

| 檔案 | 角色 |
| --- | --- |
| `types.vr` | 正準原語（`Capability`、`Boundary`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、`VerifyStrategy`、`CveClosure`、`CveAxisMode`、`ModuleShape`、`CapabilityFieldPresence`、`CapabilitySchema`、`ShapeDeclarations`）、`capability_*` 智慧建構子、CVE 規格型別與純輔助函式 |
| `parse.vr` | `@arch_module(...)` 剖析錯誤型別（`ArchParseError`）與 13 欄位正準名冊（`arch_module_canonical_fields`） |
| `capability_ontology.vr` | 自訂能力登錄表（`CapabilityRegistration`、`ATS_V_CANONICAL_CAPABILITIES`） |
| `anti_patterns.vr` | 46 項反模式目錄（`AntiPatternCode`、`AntiPatternViolation`、`Severity`、`DiagnosticContext`）、純名冊輔助函式與核心卸載橋接 |
| `mtac.vr` | 模態時序架構演算（Modal-Temporal Architectural Calculus：`TimePoint`、`Decision`、`DecisionOption`、`Observer`、`ArchProposition`、`ModalAssertion`、`ArchEvolution`、`ComplexityClass`、`Reversibility`、`CounterfactualPair`、`AdjunctionWitness`） |
| `counterfactual.vr` | 非破壞性反事實推理（`ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport`） |
| `adjunction.vr` | 重構伴隨分析器（`CanonicalAdjunction`、`RefactoringDirection`、`Refactoring`、`AdjunctionVerdict`、`PreservedCoverage`、`GainedCoverage`、`AdjunctionAnalysis`、`RefactoringChain`、`ChainAnalysis`） |
| `yoneda.vr` | 米田等價檢查器（`ShapeObservation`、`AgreementStatus`、`ObserverAgreement`、`YonedaVerdict`） |
| `composition.vr` | 具型別 `A ⊗ B` 組合（`CompositionResult`）與結合律橋接 |
| `corpus.vr` | 跨 cog 不變量（`CorpusInvariant`、`CorpusViolation`、`CorpusReport`） |
| `phase.vr` | 編譯階段編排器介面（`ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport`） |
| `mod.vr` | 傘狀模組根節點與重新匯出 |

## 正準 `@arch_module` 欄位與剖析器錯誤（`parse.vr`） {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` 會回傳 `@arch_module(...)` 內所接受的精確 13 個欄位名稱，並由 `arch_module_field_count_invariant()` 加以釘選固定。

| 欄位 | 接受的值形狀 | 意義 |
| --- | --- | --- |
| `exposes` | `List<Capability>` | 模組對外公開的能力 |
| `requires` | `List<Capability>` | 對同儕模組所要求的能力 |
| `preserves` | `List<BoundaryInvariant>` | 在內部呼叫之間遵守的邊界不變量 |
| `consumes` | `List<Text>` | 線性／仿射資源預算，格式為 `<resource_kind>/<positive_int> <unit>`（`bytes`、`ops`、`ms` 或 `ns`） |
| `at_tier` | `Tier` | 允許的執行層級（`Interp`、`Aot`、`Gpu`、`Check` 或 `MultiTier([...])`） |
| `foundation` | `Foundation` | 後設理論基礎設定檔（預設為 `Foundation.ZfcTwoInacc`） |
| `stratum` | `MsfsStratum` | 在 MSFS 模態空間中的位置（預設為 `MsfsStratum.LFnd`；禁止使用 `LAbs`） |
| `lifecycle` | `Lifecycle` | 認識論成熟階段 |
| `cve_closure_C` | `Text` | 建構性見證路徑（`CveClosure` 的 K/C 軸） |
| `cve_closure_V_strategy` | `VerifyStrategy` | 驗證階梯步驟（`CveClosure` 的 V 軸） |
| `cve_closure_E` | `Text` | 可執行進入點或稽核指令（`CveClosure` 的 E 軸） |
| `composes_with` | `List<Text>` | 與此 cog 組合的同儕模組路徑 |
| `strict` | `Bool` | 嚴格模式切換（`true` 會將缺失的 CVE 閉包與軟性警告轉為硬性錯誤） |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` 公開了實作 `Display`、`Debug`、`PartialEq` 與 `Eq` 的五變體列舉型別 `ArchParseError`，以及 `arch_parse_error_tag(e: ArchParseError) -> Text`：

| 變體 | `arch_parse_error_tag` | 觸發時機 |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | 欄位名稱不在 13 欄位名冊之中（若有近似拼寫建議則一併包含） |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | 引數值的 AST 形狀錯誤或以位置引數傳入 |
| `MissingRequired { field: Text }` | `"missing_required"` | 在嚴格模式下省略了必要欄位 |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | `ResourceTag`、`ExecTarget`、`PrivilegeRealm`、`Tier` 等出現未辨識的變體名稱 |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | 傳入剖析器的運算式並非 `@arch_module(...)` 呼叫 |

在核心側（`crates/verum_kernel/src/arch_parse.rs`），重複的 `@arch_module` 屬性或單一屬性內重複的欄位名稱，亦會以重複宣告錯誤遭到拒絕。

## 正準原語與智慧建構子（`types.vr`） {#canonical-primitives-and-smart-constructors-types-vr}

### 能力與標籤家族 {#capabilities-and-tag-families}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

支援的標籤型別：

- `ResourceTag`：`Database(Text)`、`File(Text)`、`Memory(Text)`、`Config(Text)`、`Logger`、`Random`、`CustomResource(Text)`。
- `ExecTarget`：`Ffi(Text, Text)`、`Syscall(Int)`、`Program(Text)`、`CustomTarget(Text)`。
- `PrivilegeRealm`：`Admin`、`Root`、`Audit`、`CustomRealm(Text)`。
- `TaskLifetime`：`ScopedToParent`、`Detached`、`Deadlined(Int)`。
- `ExpirationPolicy`：`AtUnixTime(Int)`、`AfterDuration(Int)`（毫秒）、`OnEvent(Text)`，附帶輔助函式 `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` 與 `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`。
- `PersistenceMedium`：`Disk(Text)`、`DatabaseMedium(Text)`、`DistributedLog(Text)`。
- `NetProtocol`：`Tcp`、`Udp`、`Unix`、`Tls`、`Quic`、`Http`、`Http2`、`Http3`、`Grpc`、`WebSocket`、`Mqtt`、`Amqp`。
- `NetDirection`：`Inbound`、`Outbound`、`Bidirectional`。
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }`，具備保守退回預設值 `capability_schema_inferred_default()`。

#### `Capability` 智慧建構子（`capability_*`） {#capability-smart-constructors-capability}

| 建構子 | 簽章 | 等效 `Capability` 值 |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### 邊界、基礎體系、層級、階層與生命週期 {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

- **邊界輔助型別：** `MessageType`（`TypedMessage(Text, Text)`、`CapabilityTransfer(Text)`、`ControlFrame(Text)`、`RawMessage`）、`BoundaryInvariant`（`AllOrNothing`、`DeterministicSerialisation`、`AuthenticatedFirst`、`BackpressureHonoured`、`CustomInvariant(Text)`）、`WireEncoding`（`VerumNative`、`ProtoBuf(Text)`、`JsonEncoding(Text)`、`MsgPack`、`RawBytes`）與 `BoundaryPhysicalLayer`（`Intracrate`、`Intracess`、`Ipc`、`NetworkLayer`）。
- **基礎體系包含關係（`foundation_directly_subsumed_by`）：** 對所有非自訂變體具自反性，另加兩項無需橋接即可成立的正準包含關係——`Mltt` 包含於 `Cic` 以及 `Hott` 包含於 `Cubical`。跨典範配對（例如 `ZfcTwoInacc` 與 `Hott`）則需要明確的 `@framework(bridge_corpus, ...)`。在以標準 Verum（`ZfcTwoInacc`）實作的程式碼上標註 `Foundation.Hott` 或 `Foundation.Cubical` 會觸發 `FoundationForgery`（`ATS-V-AP-023`）。
- **層級相容性（`tier_compatible_with`）：** 對 `Interp`、`Aot` 與 `Gpu` 具自反性，並支援對 `MultiTier` 的集合成員檢查。`Tier.Check`（僅限型別檢查）與所有可執行層級皆不相容。
- **階層可容許性（`stratum_is_admissible`）：** 對 `LFnd`、`LCls` 與 `LClsTop` 為 `true`；僅對 `LAbs` 為 `false`（宣告 `LAbs` 會觸發 `ATS-V-AP-011`）。
- **生命週期等級偏序集（`lifecycle_rank` 與 `lifecycle_cve_glyph`）：**
  `Theorem`（等級 6，`"T"`）`>` `Definition` / `Conditional`（等級 5，`"D"` / `"C"`）`>` `Postulate`（等級 4，`"P"`）`>` `Plan`（等級 3，`"Plan"`）`>` `Hypothesis`（等級 2，`"H"`）`>` `Interpretation`（等級 1，`"I"`，在成熟語料庫中會被 `lifecycle_is_mature_corpus_forbidden` 拒絕）`>` `Retracted` / `Obsolete`（等級 0，`"✗"` / `"O"`）。
- **CVE 閉包（`VerifyStrategy`、`CveClosure`、`CveAxisMode`）：** `VerifyStrategy` 透過 `verify_strategy_rank` 將九種策略依序排列：從 `Runtime`（0）經由 `Static`、`Fast`、`Formal`、`Proof`、`Thorough`、`Reliable`、`Certified` 至 `Synthesize`（8）。`cve_closure_degree(cve)` 計算已填入的軸數（`0..=3`），且若且唯若三個軸皆已設定時 `cve_closure_is_fully_closed(cve)` 才成立。`CveAxisMode`（`Positive`、`Partial`、`Absent`）與 `seven_configurations_closure_witness(c, v, e)` 會將 27 格組態空間中的每個三元組映射至其正準生產性生命週期符號（`"[T]"`、`"[C]"`、`"[H]"` 或 `"[I]"`）。

### `ModuleShape` 與純健全性釘選 {#moduleshape-and-pure-soundness-pins}

`ModuleShape` 是由 `@arch_module(...)` 建構而成的彙總指紋（`exposes`、`requires`、`capability_fields: CapabilityFieldPresence`、`preserves`、`consumes`、`at_tier`、`foundation`、`stratum`、`cve_closure`、`lifecycle`、`composes_with`、`strict` 與 `declarations: Maybe<ShapeDeclarations>`）。純標籤輔助函式（`tier_tag`、`stratum_tag`、`foundation_tag`、`lifecycle_tag`、`verify_strategy_tag`、`capability_tag`、`cve_axis_mode_tag`）與可判定的不變量釘選函式（`lifecycle_rank_strict_order_holds`、`stratum_l_abs_unique_inadmissible`、`foundation_canonical_inclusions_hold`、`tier_check_runs_nothing`、`seven_configurations_closure_exhaustive`）皆直接在 Verum 中執行，無需跨入證明核心。

## CVE 規格型別（`types.vr`） {#cve-specification-types-types-vr}

`core.architecture.types` 將可選地封裝於 `ShapeDeclarations`（透過 `shape_declarations_empty()` 建構為空）中的 CVE 架構法則原語予以操作化。

| 型別 | 變體／欄位 | 純輔助函式與語意 |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`、`executability_sense_is_canonical_e`、`executability_sense_canonical_unique`。僅 `StructuralReadiness` 是 CVE-E 軸的正準內容。 |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`、`cognitive_substrate_default`（`AnalyticDecompositional`）、`cognitive_substrate_default_is_analytic`。未明確揭露的嚴格模式 `[T]` cog 會觸發 `ATS-V-AP-038`。 |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`、`formal_anchoring_default`（`CurryHowardLawvere`）、`formal_anchoring_default_is_chl`。沒有錨定的非 CHL 主張會觸發 `ATS-V-AP-039`。 |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — 充足的建構軸門檻 |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — 充足的驗證軸門檻 |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — 充足的結構就緒門檻 |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`、`purpose_default_is_complete()`。一旦滿足門檻即終止嚴格稽核；在嚴格模式下省略它會觸發 `ATS-V-AP-037`（`BoundlessAudit`）。 |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag`（`L4Revision` 修改架構法則；`L2Refinement` 精煉方法論） |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | 用於記錄針對架構本身所提報缺陷的結構化溯源記錄 |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | 泛性質不動點分類器，附帶智慧建構子 `fixpoint_class_banach()`、`fixpoint_class_tarski()`、`fixpoint_class_adamek()`、`fixpoint_class_custom_fixpoint(citation)`、`fixpoint_class_tag`、`fixpoint_class_is_canonical`、`fixpoint_class_tags_distinct`、`fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | 將自我參照模組形狀重新闡述為 `(T_X, Fix(T_X))`；在自我參照形狀上缺少此見證會觸發 `ATS-V-AP-040`（`SelfReferenceWithoutOperator`）。測試佔位函式：`self_reference_witness_unspecified()`。 |

`FixpointCategory` 具備變體 `CompleteMetricSpace`、`CompleteLattice`、`CocompleteCategory` 與 `CustomCategory(Text)`；`EndomorphismClass` 具備 `Contracting`、`Monotone`、`ContinuousFunctor` 與 `CustomEndomorphismClass(Text)`；`FixpointTheorem` 具備 `Banach`、`Tarski`、`Adamek` 與 `Custom(Text)`。

## 自訂能力本體（`capability_ontology.vr`） {#custom-capability-ontology-capabilityontology-vr}

`@arch_module(...)` 宣告中使用的每個 `Capability.CustomCapability(name)` 都必須出現在 `ATS_V_CANONICAL_CAPABILITIES`（或經語料庫擴充的登錄表）中。未登錄的自訂名稱無法通過能力本體檢查，使 cog 無法內聯偽造特權標籤。

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | 說明 |
| --- | --- | --- |
| `"logger"` | `false` | 用於發出日誌記錄的結構化日誌接收端 |
| `"metrics"` | `false` | 計數器、儀表與直方圖的指標發送器 |
| `"tracing"` | `false` | 分散式追蹤 span 發送器 |
| `"config_read"` | `false` | 對組態儲存區的唯讀存取 |
| `"config_admin"` | `true` | 管理員層級的組態修改 |
| `"supervisor_spawn"` | `false` | 在結構化監督樹中生成子任務 |
| `"kernel_intrinsic"` | `true` | 透過 `@kernel_discharge` 叫用核心內建函式 |

所有正準項目目前皆帶有 `deprecation: Maybe.None`。

## 反模式名冊（`anti_patterns.vr`） {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` 列舉了橫跨五個區段的 46 項正準反模式，每項皆由 `anti_pattern_code_str` 映射至穩定的 `ATS-V-AP-NNN` 代碼，並由 `anti_pattern_name` 映射至簡短識別碼。`anti_pattern_full_roster()` 會回傳全部 46 個項目（由 `anti_pattern_roster_size_invariant()` 釘選固定），而 `anti_pattern_is_proof_honesty` 則用來識別證明誠實性區段。

| 區段 | 代碼 | 代表性模式 |
| --- | --- | --- |
| 能力與組合核心 | `ATS-V-AP-001`..`010` | `CapabilityEscalation`、`CapabilityLeak`、`DependencyCycle`、`TierMixing`、`FoundationDrift`、`RegisterMixing`、`TxStraddling`、`ResourceStraddling`、`LifecycleRegression`、`CveIncomplete` |
| 邊界、生命週期與本體擴充 | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`、`InvariantViolation`、`DanglingMessageType`、`UnauthenticatedCrossing`、`DeterministicViolation`、`CapabilityDuplication`、`OrphanCapability`、`MissingHandoff`、`FoundationDowngrade`、`TimeBoundLeakage`、`PersistenceMismatch`、`CapabilityLaundering`、`FoundationForgery`、`TransitiveLifecycleRegression`、`DeclarationDrift`、`FoundationContentMismatch` |
| MTAC 模態時序分支 | `ATS-V-AP-027`..`032` | `TemporalInconsistency`、`CounterfactualBrittleness`、`MissedAdjoint`、`UniversalPropertyViolation`、`PhantomEvolution`、`YonedaInequivalentRefactor` |
| CVE 闡述衛生區段 | `ATS-V-AP-033`..`040` | `RetractedCitationUse`、`HypothesisWithoutMaturationPlan`、`InterpretationInMatureCorpus`、`ObserverImpersonation`、`BoundlessAudit`、`ImplicitSubstrate`、`AnchoringOverextension`、`SelfReferenceWithoutOperator` |
| 證明誠實性與反獎勵駭客區段 | `ATS-V-AP-041`..`046` | `VacuousContract`、`SilentAdmitLeak`、`BareBoolWitnessField`、`MissingNonVacuityWitness`、`UncertifiedBuiltinOrAxiom`、`MissingNegativeControl` |

每個 `AntiPatternViolation` 皆攜帶 `code`、`severity: Severity`（`Error`、`Warning` 或 `Hint`，由 `severity_tag` 標記）、`summary`、`human_message` 與 `auto_fix_suggestion: Maybe<Text>`。`DiagnosticContext` 提供 `cog_name` 與 `parent_module: Maybe<Text>`（預設值透過 `diagnostic_context_default()` 取得）。

## 模態時序架構演算（`mtac.vr`） {#modal-temporal-architectural-calculus-mtac-vr}

MTAC 使用 `TimePoint`（`Past(Int)`、`Now`、`Future(Int)`、`Counterfactual(Text)`）、`Decision` / `DecisionOption`、`Observer`（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）、`ArchProposition`（`HasCapability(Text)`、`FoundationStable`、`PublicApiUnchanged`、`CustomProposition(Text)`）、`ModalAssertion`、`ArchEvolution`（`ComplexityClass`、`Reversibility`）、`CounterfactualPair` 與 `AdjunctionWitness`，將架構模型化為從時間、決策與觀察者映至模組形狀的函子。

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

純輔助函式與健全性釘選：`time_point_tag`、`time_point_precedes`（非線性晶格；不同的反事實分支彼此不可比較）、`decision_is_resolved`、`observer_tag`、`observer_full_canonical_roster`（精確的五觀察者名冊，由 `observer_roster_size_invariant` 釘選）、`modal_assertion_tag`、`modal_is_temporal`、`modal_is_modal`（`modal_temporal_disjoint`）、`arch_proposition_tag`、`adjunction_witness_is_adjoint_of`（`adjunction_mirror_symmetry`）以及 `time_counterfactual_branches_isolated`。

## 反事實推理（`counterfactual.vr`） {#counterfactual-reasoning-counterfactual-vr}

非破壞性的「假設（what if）」評估會在 11 項基準 `ArchMetric` 投射加上 `CustomMetric(Text)`（`MetricValue`：`IntegerMetric`、`FloatMetric`、`CategoricalMetric`、`UnknownMetric`）上比較基準與替代 `ModuleShape` 決策，並將每個穩定性命題求值為 `InvariantStatus`（`HoldsBoth`、`HoldsBaseOnly`、`HoldsAltOnly`、`HoldsNeither`）。

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

純輔助函式與釘選：`arch_metric_tag`、`metric_value_tag`、`invariant_status_tag`、`invariant_status_is_stable`、`report_overall_stable_predicate`（若且唯若 `invariant_evaluations` 非空且每個項目皆為 `InvariantStatus.HoldsBoth` 時回傳 `true`）、`report_diverging_metric_count_predicate`、`invariant_status_uniqueness_pin` 以及 `empty_invariants_unstable_pin`。

## 伴隨分析器（`adjunction.vr`） {#adjunction-analyzer-adjunction-vr}

將重構模型化為四種正準辨識器（`InlineExtract`、`SpecialiseGeneralise`、`DecomposeCompose`、`StrengthenWeaken`）加上 `CustomAdjunction(Text)` 與 `RefactoringDirection`（`Forward` 或 `Backward`）上的伴隨函子對 `F: Old → New ⊣ G: New → Old`。分析會回傳攜帶 `PreservedCoverage`、`GainedCoverage` 與 `AdjunctionVerdict`（`Accepted`、`BrokenAdjointPair`、`PreservationFailure`、`GainClaimFailure`）的 `AdjunctionAnalysis`。循序重構鏈透過 `RefactoringChain` 與 `ChainAnalysis` 組合；空鏈會被 `chain_acceptance_predicate` 拒絕（由 `empty_chain_rejected_pin` 與 `verdict_acceptance_uniqueness_pin` 釘選）。純輔助函式：`canonical_adjunction_tag`、`refactoring_direction_tag`、`adjunction_verdict_tag`、`adjunction_verdict_is_accepted`、`all_preservation_holds` 與 `all_gain_holds`。

## 米田等價檢查器（`yoneda.vr`） {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` 會彙總 `ObserverAgreement` 記錄（`AgreementStatus`：`Agree` 或 `Disagree`），比較橫跨正準五觀察者名冊的 `ShapeObservation` 投射（`EndUserView`、`PeerCogView`、`StakeholderView`、`AuditorView`、`AdversaryView`）：

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` 若且唯若 `agreements` 非空且 `all_agreements_agree` 成立時回傳 `true`；`count_disagreements` 統計 `Disagree` 項目數，而核心橋接 `kernel_arch_yoneda_canonical_roster_complete` 要求完整的五觀察者名冊皆必須存在。支援輔助函式與釘選：`observation_observer_tag`、`agreement_status_tag`、`empty_agreements_not_equivalent_pin` 與 `agreement_status_disjoint_pin`。

## 組合（`composition.vr`） {#composition-composition-vr}

具型別的 `A ⊗ B` 組合會回傳 `CompositionResult`（`Composed(ModuleShape)` 或 `Rejected(List<AntiPatternViolation>)`），附帶輔助函式 `composition_result_is_composed`、`composition_result_tag` 與 `composition_result_violation_count`。良構（well-formed）的組合會檢查能力流（`B.requires ⊆ A.exposes`）、基礎體系相容性、層級相容性、階層可容許性（不得有 `LAbs`）以及無環性；結合律 `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` 則由 `kernel_arch_composition_associative` 支撐。

## 語料庫不變量（`corpus.vr`） {#corpus-invariants-corpus-vr}

跨 cog 驗證會針對已掛載的相依性圖譜檢查四項正準 `CorpusInvariant` 規則（由 `corpus_invariant_full_list` 回傳，並由 `corpus_invariant_roster_size_invariant` 釘選）：

- `NoCircularDependencies`（`"no_circular_dependencies"`）— 組合圖譜在所有 cog 之間為無環圖。
- `FoundationConsistency`（`"foundation_consistency"`）— 各 cog 共用同一基礎體系，或宣告明確的 `@framework(bridge_corpus, ...)`。
- `NoLAbsClaim`（`"no_l_abs_claim"`）— 沒有 cog 宣告 `MsfsStratum.LAbs`。
- `CapabilityClosure`（`"capability_closure"`）— 每項所需能力皆由某個生產者 cog 公開，或在 `capability_ontology` 中登錄為 `transfers_privilege: true`。

`CorpusReport` 會彙總 `total_cogs` 與 `violations: List<CorpusViolation>`，附帶輔助函式 `corpus_invariant_tag`、`corpus_invariant_name`、`corpus_report_empty()` 與 `corpus_report_is_load_bearing`。

## 階段編排器（`phase.vr`） {#phase-orchestrator-phase-vr}

`core.architecture.phase` 鏡像反映 `crates/verum_kernel/src/arch_phase.rs` 中的核心階段驅動程式（透過 `crates/verum_compiler/src/pipeline/ats_v_phase.rs` 串接於編譯器管線的型別推論與 VBC 程式碼產生之間）。此階段會走訪每個模組而不提早退出，使所有剖析錯誤與反模式違規能在單次掃描中全數顯現。

公開 `ModuleArchResult`、`ArchPhaseReport`、`CompositionStep`、`CompositionVerificationReport` 以及純輔助函式 `module_arch_result_is_load_bearing`、`arch_phase_report_empty`、`arch_phase_report_is_load_bearing`、`arch_phase_report_total_violations`、`arch_phase_report_total_parse_errors`、`arch_phase_report_annotated_count` 與 `composition_verification_is_load_bearing`。

## 核心卸載橋接（`@kernel_discharge`） {#kernel-discharge-bridges-kerneldischarge}

`core.architecture` 中每項不可判定的架構檢查，皆宣告為帶有 `@kernel_discharge("<intrinsic>")` 註解的 `@framework(ats_v, ...)` 公理，並直接路由至證明核心：

| 子模組 | `@kernel_discharge` 公理 | 所卸載的關注點 |
| --- | --- | --- |
| `anti_patterns.vr`（基礎核心） | `kernel_arch_capability_discipline`、`kernel_arch_boundary_check`、`kernel_arch_composition_check`、`kernel_arch_lifecycle_check`、`kernel_arch_foundation_consistency`、`kernel_arch_anti_pattern_check`、`kernel_arch_cve_closure`、`kernel_arch_soundness_v0` | 核心能力、邊界、組合、生命週期、基礎體系、CVE 閉包、完整 46 項反模式分派與端對端健全性見證 |
| `anti_patterns.vr`（強化閉包） | `kernel_arch_capability_ontology_check`、`kernel_arch_yoneda_canonical_roster_complete`、`kernel_arch_theorem_cve_required`、`kernel_arch_consumes_format_check` | 已登錄的自訂能力驗證、完整五觀察者米田完備性、`Lifecycle.Theorem` 的無條件 CVE 閉包與 `consumes` 資源文法驗證 |
| `anti_patterns.vr`（CVE 闡述衛生） | `kernel_arch_retracted_citation_check`、`kernel_arch_hypothesis_plan_check`、`kernel_arch_interpretation_in_mature_check`、`kernel_arch_observer_impersonation_check`、`kernel_arch_boundless_audit_check`、`kernel_arch_implicit_substrate_check`、`kernel_arch_anchoring_overextension_check`、`kernel_arch_self_reference_check` | 針對 `ATS-V-AP-033` 至 `ATS-V-AP-040` 的逐項模式卸載 |
| `mtac.vr` | `kernel_arch_mtac_calculus` | 模態時序結構不變量與 `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | 非破壞性反事實指標與不變量引擎 |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | 伴隨重構分類與鏈式分析 |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | 五觀察者米田等價檢查器 |
| `composition.vr` | `kernel_arch_composition_engine`、`kernel_arch_composition_associative` | `A ⊗ B` 良構性與結合律釘選 |
| `corpus.vr` | `kernel_arch_corpus_verify` | 跨 cog 語料庫不變量走訪器（`verify_corpus`） |
| `phase.vr` | `kernel_arch_phase_orchestrator` | 編譯器 ATS-V 階段驅動程式（`run_arch_phase`） |

## 跨側對齊 {#cross-side-alignment}

核心側原語位於 `crates/verum_kernel/src/arch*.rs`，而 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 會將兩側釘選在一起，因此任何變體、欄位、標籤或輔助函式的偏移都會在合併前的 CI 階段失敗。這遵循與 `crates/verum_common/src/well_known_types.rs` 及 `core/base/primitives.vr` 相同的單一事實來源紀律。

## 狀態 {#status}

| 檔案 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `mod.vr` | **partial** | —（已驗證子模組的傘狀重新匯出） |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## 另請參閱 {#see-also}

- [推斷與釘選的架構](../architecture-types/ats-v2-direction.md) — 作者宣告、推斷相依性與證明義務的各自職責。
- [Stdlib → proof](./proof.md) — 證明核心卸載與憑證。
- [Stdlib → math](./math.md) — `@arch_module` 所參照的 MSFS 階層與框架登錄表。
- [Stdlib → action](./action.md) — DC 端施行與一致性驗證。
