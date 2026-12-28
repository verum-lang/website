---
sidebar_position: 7
title: "Tier — 執行配置層級"
description: "Tier 原語：cog 程式碼的執行位置（Interp、Aot、Gpu、Check、MultiTier）。未加上明確橋接的跨層級不匹配將觸發 AP-004。"
slug: "/zh-tw/docs/architecture-types/primitives/tier"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — 執行配置層級 {#tier-execution-placement}

在 ATS-V 中，**層級（tier）**代表 cog 程式碼的執行配置：執行期究竟在何處實際執行位元組碼？Verum 的執行模型支援多個層級，它們共用 VBC（Verum 位元組碼）作為規範性中間表示（IR），但在編譯與分派方式上有所區別：

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

五個變體如下：

- **Interp** —— Tier 0 直譯器。即時啟動，無須編譯。
- **Aot** —— 透過 LLVM 產生之 Tier 1 預先編譯（AOT）原生二進位檔。
- **Gpu** —— 透過 GPU 降階後端編譯之 GPU 目標程式碼。
- **Check** —— 僅進行型別檢查與靜態分析；不產生可執行碼。
- **MultiTier(...)** —— 同時鎖定多個列出層級的程式碼。

cog 透過 `@arch_module(at_tier: Tier.Aot)` 宣告其層級。不相容的層級組合與跨層級呼叫會觸發 [`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004)。

:::note{title="跨側對齊"}
僅檢查變體在 `core.architecture.types.Tier` 與 `verum_kernel::arch::Tier::Check` 兩側皆拼寫為 `Tier.Check`，並由 `verum_kernel::arch_parse::parse_tier` 進行剖析。任何未識別的變體名稱都會以 `ArchParseError.UnknownVariant` 剖析失敗。相關對齊紀律請參閱[跨側釘選測試](../cross-side-pin.md)。
:::

## 1. 執行層級全貌 {#1-the-execution-tier-landscape}

Verum 的各條執行期路徑共用 VBC（Verum 位元組碼）作為規範性中間表示：

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (GPU)      (no exec)
```

位元組碼表示方式為各路徑共用，而分派機制、啟動延遲與執行期特性則依後端而異。請參閱[執行期層級與設定檔](../../architecture/runtime-tiers.md)，以了解目前的後端執行邊界與已知的直譯器／AOT 一致性落差。

## 2. `Tier.Interp` —— 直譯器 {#2-tier-interp-the-interpreter}

Tier 0 直譯器直接執行 VBC 位元組碼：

- **啟動時間：** 即時啟動，無須經過 LLVM 編譯步驟。
- **穩態速度：** 直譯器吞吐量，適合互動式作業。
- **適用場景：** 開發疊代、REPL、指令碼以及快速回饋迴圈。

宣告為 `Tier.Interp` 的 cog 會明確表達以直譯方式執行作為其架構配置。

## 3. `Tier.Aot` —— AOT 編譯器 {#3-tier-aot-the-aot-compiler}

Tier 1 路徑會將 VBC 位元組碼降階為 LLVM IR 並產生原生二進位檔：

- **啟動時間：** 預先進行 LLVM 編譯，並藉由增量建置攤提成本。
- **穩態速度：** 原生 C 同等效能目標（1× 基準）。
- **適用場景：** 正式環境二進位檔、長期執行的服務以及對效能敏感的程式碼。

未標註的 cog 預設為 `Tier.MultiTier([Tier.Interp, Tier.Aot])`（符合 `shape_default_for_unannotated()`），而絕不可回退至直譯執行的正式環境模組則會明確釘選為 `Tier.Aot`。AOT 執行期必須遵守[無 libc 合約](/zh-tw/docs/architecture/no-libc-architecture)：在 Linux/FreeBSD 上直接發出系統呼叫、在 macOS 上使用 `libSystem`、在 Windows 上使用 `kernel32`/`ntdll`，並在嵌入式目標上使用裸機設施。單純選擇 `Tier.Aot` 本身並不能證明合規性：執行期與連結器仍可能存在落差，產出的產物必須經過檢查。

## 4. `Tier.Gpu` —— GPU 降階 {#4-tier-gpu-gpu-lowering}

GPU 層級指定以 GPU 為目標的編譯與執行：

- **啟動時間：** GPU 後端編譯時間。
- **穩態速度：** 平行化、向量化、GPU 原生執行。
- **適用場景：** 張量運算、平行模擬以及資料平行工作負載。

GPU 層級支援 VBC 操作的子集。在 Tier 0 直譯器中，`GpuSubOpcode::Launch` 與 `GpuSubOpcode::LaunchCooperative` 會作為回傳 `0` 的 CPU 回退存根（stub）運作，`GpuSubOpcode::LaunchMultiDevice` 會執行 CPU 執行緒模擬器，而未知的 GPU 子操作碼則會回傳 `NotImplemented`；原生 GPU 工作負載須透過 AOT/GPU 後端路徑編譯（`verum run --aot --gpu` 或 `verum build`）。

## 5. `Tier.Check` —— 僅限抽象直譯 {#5-tier-check-abstract-interpretation-only}

Check 層級僅對 cog 進行靜態檢查，不產生可執行碼。適用於：

- 職責僅為記錄介面或理論的規格 cog。
- 等待實作執行期程式碼的存根（stub）cog。
- 永遠不會在執行期運作的靜態驗證鷹架（scaffolding）。

`Tier.Check` 的 cog 在檢查與稽核期間屬於可允許項目，但不會產生執行期產物。由於 `tier_compatible_with(Tier.Check, other)` 對每個可執行層級（`Interp`、`Aot`、`Gpu`）皆回傳 `false`，將 `Tier.Check` 的 cog 與可執行的 cog 組合將會觸發 `AP-004`。

## 6. `Tier.MultiTier([...])` —— 多層級目標 {#6-tier-multitier-multi-tier-targets}

合理鎖定多個層級的 cog——例如同時在 Tier 0（用於 REPL 求值）與 Tier 1（用於正式環境）使用的數學程式庫——應宣告 `Tier.MultiTier([Tier.Interp, Tier.Aot])`。

在 `tier_compatible_with`（與核心中的 `verum_kernel::arch::Tier::compatible_with`）規則下，`MultiTier` cog 可與其允許清單內所列任一層級的 cog 直接組合，而不會觸發 `AP-004`。當兩個 `MultiTier` 形狀在 `A ⊗ B` 下組合時，它們的允許層級清單會取交集。

## 7. 層級混用檢查 {#7-the-tier-mixing-check}

當位於層級 `T1` 的 cog 相依於或組合了不相容層級 `T2` 的 cog 時（亦即 `!tier_compatible_with(T1, T2)`），將觸發 `AP-004 TierMixing`（`ATS-V-AP-004`）：

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // 當 repl_helpers 為 Tier.Interp 時觸發 AP-004
}
```

當 `AP-004` 觸發時，可透過下列方式解決不匹配：

1. 移除跨層級相依性（正式環境程式碼不應相依於僅供直譯器使用的輔助程式）。
2. 若兩個層級皆確實受支援，將被呼叫的 cog 提升為 `Tier.MultiTier([Tier.Interp, Tier.Aot])`。
3. 使用 `@bridge_tier(...)` 記錄明確的橋接邊界（關於目前的編譯器接線情況，請參閱下方第 8 節）。

## 8. `@bridge_tier(...)` 屬性 {#8-the-bridgetier-attribute}

當跨層級邊界屬於刻意設計時，Verum 可識別型別化屬性 `@bridge_tier(from: ..., to: ...)`：

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

屬性剖析器（`verum_kernel::arch_parse::parse_bridge_tier`）會依 `Tier` 驗證兩個必填具名引數（`from` 與 `to`），並產生一個 `verum_kernel::arch::BridgeTier` 值（目前僅於核心單元測試中驗證，尚無編譯器或 CLI 呼叫端）。

:::caution{title="目前限制"}
`parse_bridge_tier` 尚未接線至編譯器或 CLI 驅動程式，編譯器並不會在呼叫端自動合成執行期的 AOT 至直譯器轉換 thunk，且 `check_tier_mixing` 會針對已宣告的模組形狀與已解析的同儕 `callee_tiers` 檢查 `verum_kernel::arch::Tier::compatible_with`，而不會參考 `@bridge_tier(...)`。對於在直譯器與原生建置間共用的程式碼，建議優先使用 `Tier.MultiTier([Tier.Interp, Tier.Aot])`。
:::

## 9. Tier 與 CVE Lifecycle 的互動 {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` 不會產生任何可執行碼，而 `Lifecycle.Theorem(...)` 則承諾跨三個軸——建構性（`C`）、可驗證性（`V`）與可執行性（`E`）——達成完整的 CVE+ 封閉。

兩項獨立檢查強制執行此邊界：

- **`AP-004 TierMixing`：** `Tier.Check` 與 `Tier.Interp`、`Tier.Aot` 及 `Tier.Gpu` 皆不相容，防止僅供檢查的規格模組靜默進入可執行的組合之中。
- **`AP-010 CveIncomplete`（`check_theorem_cve_required_v`）：** 任何宣告 `Lifecycle.Theorem(...)` 的 cog 無論 `strict` 旗標為何，皆必須提供全部三個 CVE 軸（`constructive`、`verifiable_strategy` 與 `executable`）。

因此，沒有可執行產物的僅檢查規格模組應使用 `Lifecycle.Definition` 或 `Lifecycle.Postulate(...)`：

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Tier 與 Foundation 的正交性 {#10-tier-and-foundation-orthogonality}

Tier 與 [Foundation](./foundation.md) 彼此正交——所有組合皆為可允許：

| Foundation | Tier | 典型用途 |
|------------|------|----------|
| ZfcTwoInacc | Aot | 正式環境程式碼 |
| ZfcTwoInacc | Interp | 開發指令碼 |
| Hott | Check | 僅含定理的研究 |
| Cic | Aot | 經正式驗證的正式環境程式碼 |
| Cubical | Interp | 立方求值器 REPL |

Foundation 與 Tier 的相容性表格彼此獨立。位於 `(Foundation.Hott, Tier.Aot)` 的 cog 仍須受 HoTT 的 AOT 擷取限制約束（僅建構性片段支援擷取）。所產生之 AOT 執行期的無 libc 合約則是額外的實作與產物要求；單靠型別檢查本身並無法證明連結後的輸出符合該合約。

## 11. 交叉參考 {#11-cross-references}

- [Stratum 原語](./stratum.md) —— 由 `AP-011 AbsoluteBoundaryAttempt`（與 `CorpusInvariant.NoLAbsClaim`）強制執行的邏輯可允許性階層。
- [Lifecycle 原語](./lifecycle.md) —— 與 Tier 互動的 CVE 七符號分類法。
- [Foundation 原語](./foundation.md) —— 與 Tier 正交的後設理論設定檔。
- [反模式 AP-004 TierMixing](../anti-patterns/classical.md#ap-004)。
- [Architecture → runtime tiers](../../architecture/runtime-tiers.md) —— 各層級的實作層級細節。
- [Architecture → VBC bytecode](../../architecture/vbc-bytecode.md) —— 共用的中間表示（IR）。
