---
sidebar_position: 7
title: "詞彙表"
description: "Verum 文件：詞彙表。"
locale: "zh-tw"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/zh-tw/docs/reference/glossary"
---

# 詞彙表 {#glossary}

貫穿 Verum 文件的各個術語及其精確定義。

## 快速開始 {#quick-start}

在單一可執行的程式碼片段中一次檢視四個基礎 Verum 術語：精化型別（`Score`）、和型別（`Outcome`）、模式測試（`is`）以及純函式求值器：

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**Affine type（仿射型別）** — 其值最多只能使用一次的型別；編譯器禁止複製，但允許捨棄。使用 `type affine T is ...` 宣告。

**AOT** — 預先編譯（Ahead-of-Time compilation）。Verum 產生原生二進位檔的 LLVM 後端。雙層級執行模型中的 Tier 1。

**Aliasing（別名）** — 指向同一值的多個參考。Verum 的規則為：可擁有任意數量的不可變參考（`&T`），或僅有一個可變參考（`&mut T`）。

**Attribute（屬性）** — 以 `@` 前綴撰寫的編譯期註記，例如 `@derive(Clone)` 或 `@verify(formal)`。

## C {#c}

**Capability（權能）** — (1) 在上下文系統中，指透過 `provide` 提供並透過 `using [...]` 請求的已宣告執行時期相依性或權限（例如 `Database` 或 `Database with [Read]`）。(2) 在 CBGR（基於權能與世代的參考）中，指八個位元之一，用以標示參考所允許的操作（`READ`、`WRITE`、`EXECUTE`、`DELEGATE`、`REVOKE`、`BORROWED`、`MUTABLE`、`NO_ESCAPE`），並受單調遞減（monotonic attenuation）規範。

**CBGR（基於權能與世代的參考，Capability-Based Generational References）** — Verum 的預設記憶體安全機制，設計目標為每次解參考的執行時期檢查開銷 `< 15 ns`。

**Cog** — Verum 的套件（package）。包含 VBC（Verum 位元組碼）、中繼資料以及選用證明憑證的可散佈封存檔。

**Computational property（計算屬性）** — 由型別檢查器推斷的編譯期副作用分類（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Divergent`），零執行時期開銷。與執行時期上下文（`using [...]`）不同；Verum 沒有代數效應（algebraic effects）。

**Context（上下文）** — 透過 `using [...]` 請求並透過 `provide` 提供的已宣告執行時期相依性介面。用來取代全域變數與執行緒區域變數（thread-local）。

**Contract（合約）** — 函式或迴圈規格：`requires`、`ensures`（或 `where ensures`）、迴圈 `invariant` 與 `decreases`。

**Cubical（立方型別理論）** — 立方型別理論（Cubical type theory）。Verum 針對路徑型別與具計算性單價公理（computational univalence）之高階歸納型別的理論基礎。

## D {#d}

**Dependent type（依賴型別）** — 取決於值的型別。Π-型別（回傳型別取決於引數的函式型別）、Σ-型別（第二個元素取決於第一個元素的序對）、路徑型別。

**Derive（衍生）** — 透過 `@derive(P)` 自動產生協定（protocol）實作。

## E {#e}

**Epoch（紀元）** — 在 CBGR（基於權能與世代的參考）快照中，針對配置中繼資料進行檢查的額外版本號。紀元透過明確操作推進，而非週期性時鐘。配置世代（allocation-generation）耗盡則另行處理。請參閱[記憶體管理](/zh-tw/docs/stdlib/mem)。

**Escape analysis（逃逸分析）** — 編譯期推斷參考是否會比產生它的作用域存活更久。用於將 `&T` 提升為 `&checked T`。

**Execution mode（執行模式）** — 直譯器（Interpreter，直接直譯 VBC，即時啟動）或 AOT（將 VBC 透過 LLVM 降階為 CPU 程式碼，或透過 MLIR 降階為 `@device(gpu)` 程式碼）。Verum 沒有 JIT 層級。請參閱**[執行時期層級](/zh-tw/docs/architecture/runtime-tiers)**。

**Execution tier（執行層級）** — Verum 兩個編譯與執行層級之一：**Tier 0**（直接 VBC 位元組碼直譯器）與 **Tier 1**（LLVM AOT 原生二進位檔編譯）。獨立於參考層級之外。請參閱**[執行時期層級](/zh-tw/docs/architecture/runtime-tiers)**。

## F {#f}

**FatRef** — 用於非固定大小型別（切片、`dyn`）的 32 位元組參考。

**FFI** — 外部函式介面（Foreign Function Interface）。帶有契約的 `ffi Name { ... }` 區塊與 `@extern(...)` 宣告，支援 `"C"`、`"stdcall"`、`"fastcall"`、`"sysv64"`、`"system"`、`"interrupt"` 與 `"naked"` 呼叫慣例。請參閱**[語言 → FFI](/zh-tw/docs/language/ffi)**。

## G {#g}

**Generation（世代）** — 配置的 CBGR 標頭中的 32 位元計數器，於釋放時遞增。持有過時世代的參考將被拒絕。

**Generic（泛型）** — 由型別、常數值、生命週期、種類（kinds）或上下文所參數化的型別或函式。

## H {#h}

**HIT** — 高階歸納型別（Higher-Inductive Type）。具有路徑建構子（path constructors）的和型別 — 亦即不只產生值，也產生等式（equalities）的建構子。

**HoTT** — 同倫型別理論（Homotopy Type Theory）。將路徑型別與單價公理（univalence）視為一等公民的型別理論家族。Verum 實作了一個立方片段（cubical fragment）。

## I {#i}

**Incremental compilation（增量編譯）** — 僅重新編譯原始碼或其相依性有變更的函式。這是 Verum 的預設模式。

**Invariant（不變量）** — 在迴圈的每一次疊代中皆成立的性質，以 `invariant` 子句陳述。

**`is`** — 保留關鍵字。用於 `type T is ...`，並作為模式／型別測試運算子。

## L {#l}

**Linear type（線性型別）** — 其值必須精確使用一次的型別。比仿射型別（affine type）更嚴格。

**LSP** — 語言伺服器協定（Language Server Protocol）。`verum lsp` 實作 LSP 3.17。

## M {#m}

**Meta function（元函式）** — `meta fn` — 在編譯期執行的函式。

**Module（模組）** — 一個 `.vr` 檔案或包含 `mod.vr` 的目錄。使用 `mount` 匯入。

## N {#n}

**Nursery（託育作用域）** — 結構化並行（structured-concurrency）作用域。擁有一組任務；直到所有任務皆已會合（joined）或取消前不會返回。

## O {#o}

**Obligation（驗證義務）** — 由驗證器產生的證明需求，例如「證明 `xs[i]` 在邊界內」或「證明後置條件成立」。

**Orphan rule（孤兒規則）** — 跨 cog 的協定實作一致性規範：僅當 `P` 或 `T` 來自定義中的 cog 時，`implement P for T` 才有效。

## P {#p}

**Path type（路徑型別）** — `Path<A>(a, b)` — 證明 `a` 與 `b` 在型別 `A` 中相等的證明，並被視為可傳輸（transport）的資料。

**Portfolio (verification)（組合驗證）** — 針對同一驗證義務並行執行多個求解器配接器並進行交叉驗證。

**Protocol（協定）** — Verum 對其他語言所謂 trait 或 interface 的稱呼。宣告方式為 `type P is protocol { ... };`。

## R {#r}

**Reference tier（參考層級）** — Verum 三個 CBGR 參考安全層級之一：**Tier 0**（`&T` / `&mut T`，預設受管 CBGR 參考，驗證目標 `< 15 ns`）、**Tier 1**（`&checked T` / `&checked mut T`，編譯器證明逃逸安全的參考，執行時期檢查為 `0 ns`）與 **Tier 2**（`&unsafe T` / `&unsafe mut T`，`0 ns` 開銷的未檢查參考，需要手動安全性證明）。獨立於執行層級之外。

**Refinement type（精化型別）** — 型別加上每個值都必須滿足的謂詞：`Int { self > 0 }`。

**Refinement reflection（精化反射）** — 透過將純（pure）使用者謂詞提供為 SMT 定義，藉以擴展精化詞彙。

## S {#s}

**Semantic honesty（語意誠實）** — Verum 的原則，主張型別名稱應描述語意而非實作細節：`List`（而非 `Vec`）、`Text`（而非 `String`）。

**SMT** — 可滿足性模理論（Satisfiability Modulo Theories）。Verum 驗證後端所分派的求解器類別。語言層級的 Verum 不綁定特定 SMT 求解器；實作會將驗證義務分派給權能路由器背後的求解器配接器。

**SSA** — 靜態單賦值形式（Static single assignment form）。用於 CBGR 分析。

**Structured concurrency（結構化並行）** — 將並行任務組織於擁有其生命週期的詞法作用域（nurseries）中。

## T {#t}

**Task（任務）** — 非同步執行的基本單位。以 `spawn` 生成；透過 `JoinHandle` 會合。

**Theorem（定理）** — 使用 `theorem` 關鍵字宣告的已證明陳述。

**Theory interop（理論互通）** — `core.theory_interop`，面向研究的標準程式庫模組，將形式化表示的理論組織為 ∞-topos 中的物件，透過 Kan 擴展（Kan extensions）在理論之間進行轉換，並透過下降條件（descent conditions）稽核一致性。

**ThinRef** — 用於固定大小型別的 16 位元組參考。

**Tier（層級）** — 請參閱「Execution tier（執行層級）」與「Reference tier（參考層級）」。

**Transport（傳輸）** — 沿著型別層級路徑移動值。立方型別理論中的關鍵運算。

## U {#u}

**Univalence（單價公理）** — 「型別等價即型別相等」之公理。Verum 在其立方片段中以計算方式實作此公理。

## V {#v}

**V-LLSI** — Verum 低階系統介面（Verum Low-Level System Interface）。無 FFI 核心層（zero-FFI kernel layer）。

**VBC** — Verum 位元組碼（Verum ByteCode）。編譯器的統一中間表示。所有層級皆執行於 VBC 之上。

**VCS** — Verum 一致性測試套件（Verum Conformance Suite）。位於 `vcs/` 的完整語言測試套件。
