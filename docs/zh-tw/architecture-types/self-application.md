---
sidebar_position: 15
title: "自套用 — 以 ATS-V 標註的 ATS-V"
description: "ATS-V 為自身定型。架構型別系統的每一個基本型別都宣告於一個 Verum cog 之中，且該 cog 自身的 ModuleShape 也由同一個架構型別檢查器進行檢查。"
slug: "/zh-tw/docs/architecture-types/self-application"
locale: "zh-tw"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# 自套用 — 以 ATS-V 標註的 ATS-V {#self-application-ats-v-annotated-by-ats-v}

當一個負責分類其他系統的系統能*經受住自身分類的檢驗*時，其健全性主張就更具說服力。一個無法標註自身基本型別的架構型別系統，其表達能力便弱於它聲稱要規範的產物。

ATS-V 具備**自套用性**。架構型別系統的每一個基本型別——`Capability`、`Boundary`、`Composition`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum` 與 `CveClosure`，並彙整為 `ModuleShape`（對應核心中的 `verum_kernel::arch::Shape`）——皆宣告於 Verum 模組中，而這些模組自身的 `@arch_module(...)` 形狀同樣由同一個架構型別檢查器進行檢查。

本頁記錄此自套用機制：由哪個 cog 宣告 ATS-V 的型別、其形狀主張了什麼、遞迴如何在不落入循環論證的前提下建立根基，以及 `verum audit --arch-corpus` 會記錄哪些資訊。

## 1. 宣告 ATS-V 的 cog {#1-the-cog-that-declares-ats-v}

ATS-V 的基本型別位於 `core.architecture.types`。它在 `core/architecture/types.vr` 中的實際 `@arch_module(...)` 宣告與掛載如下：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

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

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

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

`core.architecture.types`——如同 `core/architecture/` 下的同層模組（`mod`、`types`、`capability_ontology`、`mtac`、`counterfactual`、`adjunction`、`yoneda`、`composition`、`corpus`、`phase`、`parse`）——都將自身宣告為 `Lifecycle.Definition`、`Foundation.ZfcTwoInacc` 與 `MsfsStratum.LFnd`（`anti_patterns` 撰寫 `@arch_module(lifecycle = Lifecycle.Definition)`，並從 `Shape::default_for_unannotated()` 繼承預設的 `Foundation.ZfcTwoInacc` 與 `MsfsStratum.LFnd`）。這項自我認證紀律延伸至整個標準程式庫：`core/` 底下 **100%** 帶有模組宣告的 `.vr` 檔案皆包含 `@arch_module(...)` 宣告，並由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_universal_arch_module_coverage_in_core` 在結構層級強制把關。編譯器會依據各個模組檢查這些主張，方式與檢查任何其他已標註的 cog 完全相同。

## 2. 紀律 —— 沒有特權逃生口 {#2-the-discipline-no-privileged-escape}

這裡**沒有特權逃生通道**。驗證應用程式碼的架構型別檢查器，同時也驗證 `core.architecture.types` 及其同層的 `core.architecture.*` 模組。標準程式庫中 ATS-V 模組的任何形狀違規，都會透過與使用者程式碼相同的診斷管線呈現。

三項具體結果：

1. **定義層級的生命週期誠實性。** 由於 `core.architecture.types` 定義的是型別與純資料輔助函式，而非針對外部證明主體主張獨立定理，因此它宣告為 `Lifecycle.Definition`（`[D]`）——符合 CVE 分類法中「定義具有建構性、可執行且驗證為平凡」的規範。
2. **相對於掛載項的基礎一致性。** 其 `Foundation.ZfcTwoInacc` 宣告會針對其掛載的對等模組（`core.io`）進行檢查，而後者同樣位於 `ZfcTwoInacc`。
3. **跨 cog 圖紀律。** `core.architecture` 中的下游模組——包括 `anti_patterns`、`composition`、`corpus`、`phase`、`mtac`、`counterfactual`、`adjunction` 與 `yoneda`——皆能乾淨地掛載 `core.architecture.types`，不產生循環（`AP-003`）或生命週期倒退（`AP-009`）。

## 3. 為何自套用不只是美學問題 {#3-why-self-application-is-more-than-aesthetics}

若存在某個 ATS-V 自身需要卻無法在其表面語法中表達的基本型別，便意味著這套詞彙表並不完整。自套用正是用來檢驗：這些規範性基本型別是否足以描述 ATS-V 自身的模組。

三項具體檢驗：

### 3.1 測試：ATS-V 能否表達自身的基礎特性？ {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` 宣告了 `Foundation.ZfcTwoInacc` 與 `MsfsStratum.LFnd`。為 ATS-V 自身的模組定型並不需要任何特例的基礎或分層變體。

### 3.2 測試：ATS-V 能否表達自身的權能紀律？ {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` 定義了純資料型別與全函式輔助函式（`tier_tag`、`tier_compatible_with`、`lifecycle_rank`、`stratum_is_admissible`、`foundation_directly_subsumed_by` 以及健全性釘選），且不公開也不要求任何環境權能。省略 `exposes` 與 `requires`（在 `CapabilityFieldPresence` 中預設為帶有未撰寫存在旗標的空清單）便直接表達了此一特性。

### 3.3 測試：ATS-V 能否表達自身的組合規則？ {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` 掛載 `core.io`，並被其他 `core.architecture.*` 子模組掛載。標準的無環組合圖、基礎相容性與生命週期排序規則能在不設例外的情況下為這些關係定型。

## 4. 在不落入循環的前提下為遞迴建立根基 {#4-the-recursion-grounded-by-lifecycle-theorem}

如果檢查器的健全性仰賴於執行正在受檢的 Verum 定義本身，自套用就會陷入循環。這層遞迴由兩道結構性邊界建立根基：

1. **`Lifecycle.Definition` 避免循環證明主張。** `core.architecture.types` 宣告為 `[D]` Definition，而非缺乏根基的自指 `[T]` Theorem。其純資料健全性釘選（`lifecycle_rank_strict_order_holds`、`stratum_l_abs_unique_inadmissible`、`foundation_canonical_inclusions_hold`、`tier_check_runs_nothing`）皆為針對這些定義的可判定全函式。
2. **可信檢查器基礎具備獨立性。** ATS-V 的表面型別位於 Verum（`core/architecture/*.vr`），而架構解析器、組合代數與反模式檢查器則以 Rust 實作於 `crates/verum_kernel/src/arch*.rs`。Rust 核心可獨立稽核，而 Verum 模組則是其型別的鏡像。

因此，此處的遞迴屬於*自我描述*（ATS-V 的表面模組帶有通過編譯器檢查的有效 ATS-V 標註），而非循環*自我啟動*（核心並不依賴 Verum 鏡像來驗證自身）。

## 5. CVE 七層視角 {#5-the-cve-seven-layer-perspective}

自套用是一個 CVE-L6 問題：*當此框架套用於自身時，是否仍滿足 C-V-E 紀律？* L6 語域禁令規則請參閱 [CVE — 表述衛生](./cve/articulation-hygiene.md)。

對於處於 `[D]` Definition 的 `core.architecture.types`：

- **C（建構性，Constructive）：** 基本型別與純資料輔助函式直接以 Verum 型別與函式實作。
- **V（可驗證性，Verifiable）：** 該模組在編譯期間由 ATS-V 檢查，並透過對齊測試與 Rust 核心釘選一致。
- **E（可執行性，Executable）：** 這些型別與純資料輔助函式可作為標準 Verum 標準程式庫程式碼進行編譯與執行。

## 6. 稽核編年史的紀錄 {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` 會遍歷整個專案與 `core/` 中每一個已標註的 `.vr` 檔案，建構全域跨 cog 掛載圖，針對每個 cog 執行 `check_all_anti_patterns`，並寫入 `target/audit-reports/arch-corpus.json`。`cogs` 中的每個 cog 項目皆採用 `audit_arch_corpus_with_format` 所輸出的結構描述（schema）：

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

外層報告記錄了 `schema_version`、`kernel_version`、`discipline`（`"ats_v_arch_corpus"`）、`load_bearing`（若且唯若 `total_violation_count == 0` 時為 `true`）、`annotated_cog_count`、`total_violation_count`、`violations_by_code` 與 `cogs`。語料庫報告對 `core.architecture.types` 採用與其他所有已標註 cog 完全相同的結構描述與違規檢查——沒有任何特殊豁免旗標。

## 7. 核心端鏡像 {#7-the-kernel-side-mirror}

Verum 端的 `core.architecture.*` 模組鏡像對應了 `crates/verum_kernel/src/arch*.rs` 下的 Rust 模組（`arch`、`arch_parse`、`arch_anti_pattern`、`arch_composition`、`arch_corpus`、`arch_phase`、`arch_mtac`、`arch_counterfactual`、`arch_adjunction`、`arch_yoneda`）。位於 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 的跨端對齊測試套件會驗證兩端之間的變體名冊、輔助函式、權能本體論項目與核心解除公理名稱。

核心端是執行架構檢查的*可信基礎*；Verum 端則是提供給 Verum 程式庫與稽核工具使用的*自套用介面*。兩者之間若出現任何分歧，皆會在 `k_arch_v_alignment` 中呈現為失敗。

## 8. 最終閉合 {#8-the-final-closure}

自套用使整個框架的紀律得以閉合：每一個已標註的 cog 都宣告自身的 `ModuleShape`，核心依據反模式目錄檢查該形狀，違規情形則以帶有 RFC 代碼的診斷（`ATS-V-AP-NNN`）呈現。ATS-V 將自身的標準程式庫模組納入這項檢查，而非予以豁免。

## 9. 交叉參考 {#9-cross-references}

- [Architecture-as-Types 概覽](./index.md) — 套用於使用者程式碼的框架。
- [八大架構基本型別](./primitives/overview.md) — 自套用所演練的規範集合。
- [CVE — 表述衛生](./cve/articulation-hygiene.md) — 自套用所滿足的 L6 語域禁令紀律。
- [稽核協定](./audit-protocol.md) — 稽核工作流程與語料庫報告。
