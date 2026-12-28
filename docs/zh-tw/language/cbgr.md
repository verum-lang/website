---
sidebar_position: 12
title: CBGR
description: "Verum 文件：CBGR（基於權能與世代的參考）。"
locale: "zh-tw"
canonicalId: "language/cbgr"
canonicalSha256: "f46ad7be4a29bcd9"
slug: "/zh-tw/docs/language/cbgr"
---

# CBGR — 基於權能與世代的參考 {#cbgr-capability-based-generational-references}

**CBGR（基於權能與世代的參考）** 是 Verum 針對 `&T` 參考的預設記憶體安全機制。它能在執行期偵測釋放後使用（use-after-free）與重複釋放（double-free），每次解參考的負擔位於 **`< 15 ns` 設計預算**內（在熱標頭上實測為 **~1.2–1.7 ns**）— 比一次 malloc 快，比一次暫存器存取慢。

本頁說明其核心概念。關於資料結構細節，請參閱**[CBGR 內部架構](/zh-tw/docs/architecture/cbgr-internals)**。

## 問題背景 {#the-problem}

手動記憶體管理會在物件被釋放後又解參考指標時崩潰。垃圾回收機制透過「在無人能觸及物件前拒絕釋放」來解決這個問題；代價則是延遲尖峰與失去控制權。

Verum 同時想要控制權_與_安全性。CBGR 正是兩者之間的權衡之道。

## 一段話掌握核心構想 {#the-idea-in-one-paragraph}

每一次堆積配置（heap allocation）都會攜帶一個帶有**世代計數器（generation counter）**的小型**標頭（header）**。每一個參考則會包含一份在核發該參考當時的世代複本。當你進行解參考時，執行期會比對這兩者。如果相符，代表該物件仍然是你當初取得參考的那個物件，存取隨即放行；如果不同，則代表該物件已被釋放（或遭到撤銷），存取便會被拒絕。

## 參考的外觀結構 {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 位元組：**

| 位移量 | 大小 | 欄位 | 用途 |
|-------:|------:|-----------------|--------------------------------------|
| 0 | 8 B | `pointer` | 物件位址 |
| 8 | 4 B | `generation` | 核發當時的計數器 |
| 12 | 4 B | `epoch / caps` | 作用域紀元（epoch）+ 權能位元向量 |

針對未定大小型別（unsized types）、切片（slices）、協定物件與內部參考，執行期會使用 `FatRef<T>` — 總計 32 位元組。它在 `ThinRef` 之上疊加了三個欄位：一個 8 位元組的中繼資料字組（切片為長度，`dyn` 為 vtable 指標）、一個 4 位元組的位移量（用於內部參考），以及一個用於對齊與未來用途的 4 位元組保留欄位。

## 標頭的外觀結構 {#what-a-header-looks-like}

**`AllocationHeader` — 32 位元組，`@repr(C, align(32))`，緊鄰放置於物件酬載之前（`core/mem/header.vr`）：**

| 位移量 | 型別 | 欄位 | 用途 |
|-------:|------|-------|---------|
| 0 | `UInt32` | `size` | 以位元組計的酬載大小（不含標頭） |
| 4 | `UInt16` | `alignment` | 請求的使用者對齊（已驗證 ≤ 4096） |
| 6 | `UInt16` | `base_offset` | 標頭位址 − malloc 基底位址（前端對齊填充空間） |
| 8 | `UInt32` | `generation` | 目前的世代計數器（原子操作；釋放／撤銷時遞增） |
| 12 | `UInt32` | `epoch_and_caps` | 緊密打包的原子字組：`UInt16` 紀元（位移量 12，低 16 位元）+ `UInt16` 權能（位移量 14，高 16 位元） |
| 16 | `UInt32` | `type_id` | 執行期型別識別碼 |
| 20 | `UInt32` | `flags` | 配置狀態旗標 |
| 24 | `UInt32` | `ref_count` | 原子參考計數（初始值為 1） |
| 28 | `UInt32` | `total` | 完整 malloc 範圍（前端填充空間 + 32 位元組標頭 + 使用者大小） |

`generation`（位於位移量 8 的 `UInt32`）與 `epoch_and_caps`（位於位移量 12 的 `UInt32`）相鄰配置於 8 位元組邊界上，使它們在熱路徑上能放進單一 64 位元的 `Acquire` 原子載入指令中；釋放或撤銷物件時會以 `Release`/`AcqRel` 記憶體排序更新它們。確切的位元配置請參閱
**[架構 → CBGR 內部架構](/zh-tw/docs/architecture/cbgr-internals#allocationheader)**。

## 檢查邏輯 {#the-check}

在使用者程式碼中，一般的 `&T` 與 `&mut T` 參考會自動攜帶 CBGR 驗證，而 `&checked T` 則會在逃逸分析證明安全後省略執行期檢查：

```verum
fn read_point(p: &Int) -> Int {
    *p
}

fn add_checked(a: &checked Int, b: &checked Int) -> Int {
    *a + *b
}

fn main() {
    let x = Heap.new(40);
    let y = 2;
    assert_eq(read_point(&*x) + add_checked(&checked y, &checked 0), 42);
}
```

在概念上，每次 Tier 0 解參考都會執行世代與紀元檢查：

```text
deref(r: ThinRef<T>) -> &T:
    hdr = allocation_header(r.pointer)
    if hdr.generation != r.generation || hdr.epoch != r.epoch:
        panic("use after free / expired reference")
    return &*r.pointer
```

三次載入、一次比對、一次條件分支——將 Tier 0 驗證維持在遠低於 Verum `< 15 ns` 設計預算的範圍內（三層參考模型）。該機制本身則描述於[架構 → CBGR 內部架構](/zh-tw/docs/architecture/cbgr-internals)。

在 Tier 1 原生 AOT 中，執行期驗證（`verum_cbgr_validate_ref`、`verum_cbgr_check`、`verum_cbgr_check_write`、`verum_cbgr_check_fat`）與撤銷（`verum_cbgr_invalidate`）會在配置登錄表的貯體鎖（bucket lock）保護下驗證存活配置成員資格，然後才讀取世代、紀元或權能欄位。這能防止存取未映射或已釋放的配置（包含大型由作業系統取消映射的分頁）時發生錯誤，並在無需訊號遮罩（signal masking）或未經檢查的驗證後標頭讀取下，消除並行回收時的 TOCTOU 競爭條件。

透過 `ThinRef<T>.try_deref` 或 `deref_thin` 進行的受檢解參考會回傳一個具作用域的 `affine` `ThinRefGuard<T>`（具備 `Deref<Target = T>`、`as_ref`、`as_ptr`、`release` 與 `Drop`）。在拒絕空指標與缺少讀取權能的情況後，它會以 `SeqCst` 記憶體排序發佈一個危害指標（hazard pointer），接著在包括 AOT 在內的每個執行分級上執行完整的世代與紀元驗證（絕無僅檢查空指標的旁路），並在整個讀取過程中保留危害指標槽位直到卸除（drop），藉此將衍生出的借用靜態繫結至該守衛的作用域。`Heap<T>.drop` 與 `cbgr_dealloc` 會立即撤銷世代，同時延後酬載銷毀與實體記憶體釋放，直到所有作用中的危害守衛都釋放為止，並在最後一個保護守衛卸除時決定性地回收。

## 為何不只做邊界檢查？ {#why-not-just-bounds-check}

邊界檢查能防止超出範圍的索引存取；但它對釋放後的過期指標無能為力。相對地，CBGR 能防止過期指標存取，但本身並不對索引進行邊界檢查。兩者是正交的安全機制 — 而 Verum 兩者並用。

## 世代計數器溢位繞回 {#generation-wraparound}

世代計數器為 32 位元。在每奈秒配置一個物件的速度下，繞回大約需要 4.3 秒。為了防止在舊參考仍指向某世代時重複使用該世代編號，配置器會使用**紀元（epochs）**：當 32 位元世代溢位繞回時，一次原子 CAS 會推進 16 位元紀元並重設世代（紀元是在繞回時顯式推進，而非依賴週期性的背景時鐘），藉此使標記為較早紀元的參考失效。這完全由執行期自動處理。

## 權能位元 {#capability-bits}

參考中的 `epoch / caps` 字組劃分為紀元識別碼與**八個權能位元**，取自一組固定集合並具備**單調衰減（monotonic attenuation）**特性（隨著參考四處傳遞，權能只能被移除，不能增加）：

| 位元 | 名稱 | 意義 |
|-----|------|---------|
| 0 | `READ` | 允許讀取（每個存活參考皆設定此位元） |
| 1 | `WRITE` | 允許寫入 |
| 2 | `EXECUTE` | 目標可被呼叫 |
| 3 | `DELEGATE` | 可交遞給另一個上下文 |
| 4 | `REVOKE` | 持有者可撤銷在外流通的複本 |
| 5 | `BORROWED` | 此為借用，而非擁有者 |
| 6 | `MUTABLE` | `&mut` 語意（獨佔存取） |
| 7 | `NO_ESCAPE` | 最佳化提示 — 不可逃逸 |

這正是 `Database with [Read]` 在執行期成為實際值的運作方式 — 該 `Database` 參考的 `Write` 位元已被清除，因此呼叫 `Database.write(...)` 時會在一次位元 AND 加上一次分支的權能檢查中失敗（約 1 奈秒）。

在編譯期，權能子型別化僅在單一方向上強制執行單調衰減：

    在需要 [Read] 處傳入 [ReadWrite] 值    接受
    在需要 [ReadWrite] 處傳入 [Read] 值    error<E411>

`ReadWrite` 授與 `Read` 與 `Write`，而 `Admin` 授與一切權能，因此放棄一項權能不需任何繁文縟節 — 直接傳值即可。反之，取得權能則會遭到拒絕：「權能只能讓渡，絕不可取得」。

在呼叫點，衰減會直接根據參數所宣告的權能集合進行。參考也可以透過 `r.attenuate(Capability.ReadOnly)` 或 `r.attenuate(Capability.ReadWrite)` 明確衰減，這會編碼權威性的 CBGR 權能位元遮罩（`READ` 或 `READ | WRITE`），並在 Tier 0（VBC 直譯器）與 Tier 1（原生 AOT）兩者上針對 `ThinRef`、`FatRef`、投影槽位（projected slots）以及公開的欄位借用強制執行單調非擴張（monotonic non-widening）原則。對唯讀或已衰減的參考使用 `Capability.ReadWrite` 進行衰減，永遠無法重新獲得寫入權限；且不支援的權能或偽造的線傳（wire）權能遮罩，會在程式碼產生、位元組碼解碼、Tier 0 分派與 Tier 1 降階期間遭到明確拒絕。區域性的唯讀借用授權亦會在定寬原始寫入（`store_byte`、`store_i32`、`store_i64` 與原始 `*ptr = value`）之間受原生層級強制執行，使從不可變借用衍生出的指標無法繞過唯讀保護。

## 何時會省略檢查 {#when-the-check-is-elided}

編譯器會為 `&T` 發出完整的 CBGR 檢查（目標為 `< 15 ns`）。對於 `&checked T` 則**不發出任何檢查** — 逃逸分析（`verum_cbgr` 中十一項編譯期分析之一）已經證明不需要該項檢查。此證明會記錄於編譯產物中；你可以透過以下指令檢視哪些參考獲得了提升：

```bash
$ verum analyze --escape
CBGR Escape Analysis Report
  Functions analyzed: 12
  Tier 1 (0ns):       47 references promoted (94.0%)
  Tier 0 (~1.5ns):     3 references retained (6.0%)
```

或者使用 `verum analyze --all` 傾印完整的分析套件結果。在符合慣例的程式碼上，典型的提升率為 60–95%。

## 分級執行 {#tiered-execution}

在 VBC（Verum 位元組碼）直譯器中，CBGR 檢查是以軟體執行。在 LLVM AOT 後端中，檢查會降階為原生指令，且當它們相鄰或位於緊湊迴圈內時，經常會被 LLVM 的最佳化器折疊合併。在 GPU 核心中，CBGR 在設計上即為停用（核心在具有靜態受檢存取的獨立記憶體區域上運作）。

## 效能數據 {#performance-numbers}

Verum 對 Tier 0 CBGR 驗證的架構設計預算為每次檢查 `< 15 ns`。位於 `crates/verum_cbgr/benches/production_targets.rs` 的 Criterion 微基準測試測得熱路徑驗證常式遠低於該預算：

| 操作 | 實測／目標 | 備註 |
|-----------|-------------------|-------|
| `&checked T` / `&unsafe T` 解參考 | `0 ns` 檢查開銷 | 編譯期已驗證或手動證明；無需載入 CBGR 標頭 |
| `&T` 有效 CBGR 檢查 | `~1.6 ns`（目標 `< 15 ns`） | 於熱標頭上的世代 + 紀元驗證 |
| `&T` 無效 CBGR 檢查 | `~1.2 ns` | 世代不匹配時的快速路徑拒絕 |
| `&T` 100 次檢查批次 | `~1.25 ns` / 次 | 攤銷後的熱快取標頭驗證 |

請使用 `cargo bench -p verum_cbgr --bench production_targets` 在您的目標硬體上重新量測。標頭緊鄰配置配置於相鄰位置，因此在典型存取模式下它會與酬載位於同一條快取行中。

## 心智模型 {#mental-model}

把 CBGR 想成是：**在每次參考解參考上付出微小的常數倍負擔，藉此徹底消滅一整類的 CVE 安全漏洞**。在每次檢查僅幾奈秒的開銷下，這在大多數程式碼中幾乎無感。對於熱迴圈，逃逸分析會自動省略檢查。對於無法自動省略的程式碼，你可以明確指定需要 `&checked T`，讓編譯器告訴你哪些地方需要重構。

## 延伸閱讀 {#see-also}

- **[參考](/zh-tw/docs/language/references)** — 從使用者視角看三級參考模型。
- **[CBGR 內部架構](/zh-tw/docs/architecture/cbgr-internals)** — 執行期、逃逸分析演算法與實作細節。
- **[工具 → analyze](/zh-tw/docs/tooling/cli)** — 執行 CBGR 提升報告。
