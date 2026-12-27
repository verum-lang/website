---
sidebar_position: 1
title: "架構總覽"
description: "Verum 編譯器的分層架構 —— VBC 優先（VBC-first）、基於能力路由的 SMT，以及釐清「層級（tier）」的兩種不同含義。"
locale: "zh-tw"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/zh-tw/docs/architecture/overview"
---

# 架構總覽 {#architecture-overview}

Verum 是一個 **VBC（Verum 位元組碼）優先** 的編譯器：每個程式都會降階（lower）為 Verum 位元組碼，而 VBC 透過 **兩種生產級執行層級** 執行 —— **Tier 0 VBC 直譯器** 或 **Tier 1 LLVM AOT 原生碼**。伴隨的 **MLIR AOT** 路徑會將 `@device(gpu)` 核心預先編譯為嵌入最終可執行檔中的 GPU 二進位碼。實驗性質的 JIT 進入點（位於 `verum_compiler::pipeline` 中的 `execute_llvm_jit` 與 `run_mlir_jit`，受限於 `CompilationMode::Jit` 與 `CompilationMode::MlirJit` 旗標）是為了互動式開發與熱重載而存在，但 JIT 並非生產級執行層級。

**「層級（Tier）」在本程式碼庫中有兩種截然不同的含義，混淆兩者是閱讀本頁時最常見的誤解。** 執行層級指的是 Tier 0（VBC 直譯器）與 Tier 1（LLVM AOT 原生編譯器）。CBGR（基於權能與世代的參考）層級則是指三種參考種類 —— `&T`（於執行期檢查）、`&checked T` 與 `&unsafe T`（在 AOT 下達成零解參考檢查負擔）—— 它們也是 `verum_vbc` 中 `CbgrTier::Tier0/1/2` 所命名的對象。編譯器是一個由 43 個成員組成的 Rust 工作區，組織為五個主要層級，外加一層輕薄的 Layer 1.5（共用協定型別定義），用來打破型別系統與 SMT 後端之間原本會產生的循環相依性。

## 快速開始 {#quick-start}

執行一個簡短且自包含的程式，走訪完整的編譯器堆疊 —— 詞法分析器、剖析器、精化型別檢查器、CBGR 借用檢查與 VBC 執行：

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## 閱讀路徑 {#reading-paths}

依據你的目的選擇閱讀路徑：

- **只想使用 Verum？** 跳過本節。請前往 [language/overview](/zh-tw/docs/language/overview)。
- **對內部原理好奇？** 先閱讀本頁，接著閱讀 [編譯管線](/zh-tw/docs/architecture/compilation-pipeline)，然後閱讀 [VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)。
- **想為編譯器做出貢獻？** 先閱讀本頁，接著參閱 [Crate 地圖](/zh-tw/docs/architecture/crate-map)，然後深入你打算修改的 crate。
- **正在除錯編譯器問題？** 在 [Crate 地圖](/zh-tw/docs/architecture/crate-map) 中找出對應的 crate，並循著其 `Key files` 欄位追蹤。
- **正在開發工具（模糊測試器、靜態分析器、轉譯器）？** 請閱讀 [VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode) —— VBC 是穩定的中間表示。

## 整體架構圖 {#the-big-picture}

```mermaid
flowchart TD
    SRC[["原始碼 (.vr)"]]

    subgraph L0["Layer 0 — 基礎層"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Layer 1 — 語法剖析層"]
        L1A["編譯路徑：verum_lexer (原生掃描器) → verum_fast_parser → verum_ast"]
        L1B["IDE 路徑：verum_parser · verum_syntax (無損紅綠樹)"]
    end

    subgraph L15["Layer 1.5 — 共用協定型別"]
        L15A["verum_protocol_types<br/>共用型別定義（無邏輯）"]
    end

    subgraph L2["Layer 2 — 型別系統 + 驗證"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>參考分析套件（逃逸 · NLL · Polonius · …）"]
        L2C["verum_smt<br/>基於能力路由的 SMT 層"]
        L2D["verum_verification<br/>VCGen · Hoare · tactics"]
        L2E["verum_modules<br/>resolver · coherence · 平行載入器"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>可攜式 verum-native/1 檢查器 · LCF 可信核心"]
        L2G["verum_core<br/>具型別管線 IR"]
    end

    subgraph L3["Layer 3 — 執行層（VBC 優先）"]
        L3A["verum_vbc<br/>位元組碼 · Tier 0 直譯器 · codegen"]
        L3B["verum_codegen<br/>Tier 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Layer 4 — 編排與工具鏈"]
        L4A["verum_compiler<br/>pipeline · derives · hygiene"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio 工作區 · 代理工具"]
        L4D["verum_stdlib_precompiler<br/>建置期標準程式庫封存檔"]
    end

    OUT[["可執行檔 / 直譯結果"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "具型別 IR" --> L3
    L3 --> L4 --> OUT
```

## 核心 Crate 一覽 {#key-crates-at-a-glance}

| Crate | 職責 |
|-------|------|
| `verum_common`         | 語意型別原語（`List`、`Text`、`Map` 等）與共用記憶體配置常數。 |
| `verum_fast_parser`    | 主要遞迴下降剖析器 —— 在編譯路徑上直接產出 AST。 |
| `verum_ast`            | AST 節點定義與詮釋函式（meta-function）登錄表。 |
| `verum_syntax`         | 供格式化工具與 IDE 使用的無損紅綠樹（不在編譯路徑上）。 |
| `verum_protocol_types` | 共用協定 / GAT / CBGR 述詞型別定義（不含邏輯）。 |
| `verum_types`          | 型別推論、合一（unification）、精化型別、立方（cubical）、相依型別、窮舉性檢查與計算屬性。 |
| `verum_cbgr`           | 參考層級分析套件（逃逸分析、NLL、Polonius、指向分析、SMT 別名分析等）。 |
| `verum_smt`            | 基於能力路由的 SMT 層 —— 具備在多個求解器配接器間交叉驗證的投資組合（portfolio）執行器。 |
| `verum_verification`   | Hoare 邏輯、驗證條件產生器（VCGen）、戰術評估器、相依型別驗證器與憑證重播。 |
| `verum_proof`          | 獨立的 `#![forbid(unsafe_code)]` 可攜式 `verum-native/1` 雙重代換 + NbE 憑證檢查器。 |
| `verum_kernel`         | LCF 風格的可信證明核心，封裝 `verum_proof` 並包含元檢查器、公理與證明器匯出工具。 |
| `verum_source_proof`   | 行程外的原始碼證明闡述與受限重播工作程式（`verum-source-replay`）。 |
| `verum_core`           | 具型別管線 IR —— AST 與證明核心之間的穩定契約。 |
| `verum_modules`        | 模組解析、連貫性（coherence）檢查、平行載入器與 cog 解析器。 |
| `verum_vbc`            | 位元組碼、直譯器（Tier 0）、VBC 程式碼產生、單態化（monomorphisation）與封存格式。 |
| `verum_codegen`        | LLVM AOT（CPU，Tier 1）與 MLIR AOT（GPU）後端。 |
| `verum_compiler`       | 階段編排、derive 展開、衛生性（hygiene）、內嵌標準程式庫與增量編譯器。 |
| `verum_lsp`            | LSP 3.17 伺服器。 |
| `verum_dap`            | 除錯配接器協定（Debug Adapter Protocol）伺服器。 |
| `verum_workbench`      | Verum Studio 宿主、共用專案分析與受審查的代理操作。 |
| `verum_cli`            | 命令列前端（執行檔 `verum`）。 |

上表列出主要元件。輔助 crate 包含：

- `verum_lexer`、`verum_ast_derive` 與 `verum_stdlib_precompiler`；
- `verum_error` 與 `verum_diagnostics` —— 錯誤與診斷型別；
- `verum_parser` —— 由 `verum_lsp`、`vtest` 與整合測試使用的無損增量式 IDE 剖析器（不在編譯路徑上，編譯路徑直接透過 `verum_fast_parser`）；
- `verum_test_support`、`verum_integration_tests`；
- `crates/llvm/` 底下的七個樹內 LLVM / MLIR 繫結 crate（`verum_llvm{,_sys,_derive}`、`verum_mlir{,_sys,_macro}`、`verum_tblgen`）—— 本專案不使用 `inkwell` 或 `melior`；
- 位於 `verum_smt` 後方的兩個內部 SMT 求解器繫結 crate（`cvc5-sys`、`z3-src`）；
- `vcs/` 底下的五個執行器 crate：`vtest`、`vbench`、`verum_vfuzz`（`vfuzz`）、`isabelle_graph_import`、`meta_engines`。

完整的工作區 crate 地圖（含關鍵檔案與進入點），請參閱 **[Crate 地圖](/zh-tw/docs/architecture/crate-map)**。

## 編譯管線摘要 {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · parse (verum_fast_parser)"]
    P2["2 · meta registry"]
    P3["3 · expand"]
    P3A["3a · contracts (SMT)"]
    P4["4 · semantic + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · context"]
    P5["5 · VBC codegen"]
    P6["6 · monomorphization"]
    P7["7 · execute<br/>Tier 0 interp · Tier 1 AOT"]
    P75["7.5 · link (僅限 AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR **不在** 主管線中 —— 它僅用於服務 SMT 驗證器與進階最佳化階段。完整階段細節請參閱 **[編譯管線](/zh-tw/docs/architecture/compilation-pipeline)**。

## 能力成熟度 {#capability-maturity}

### 生產就緒 {#production}

- 具備資料流敏感型別窄化（dataflow-sensitive narrowing）的雙向型別推論。
- 搭配 SMT 卸載（discharge）的精化型別。`@verify(...)` 接受 27 種寫法，並投影至三個等級 —— `runtime`、`static` 與 `proof`。`formal`、`thorough`、`certified`、`fast`、`synthesize`、`complexity_typed` 以及三種 `coherent_*` 變體全都會收斂為 `proof`；它們所指名的細粒度策略會在下游由 `VerifyStrategy` 分派，而非由等級本身決定（`verum_verification::level`、`VerificationLevel::from_annotation`）。
- 相依型別 —— Π 型別、Σ 型別、路徑型別（path types）與計算單價性（computational univalence）。
- 具備 HoTT 原語與高階歸納型別（HITs）的立方正規化器（cubical normaliser）。
- 基於能力路由的 SMT 層，依據理論簽章分類驗證義務並挑選最佳求解器配接器；標記為高保證（high-assurance）的義務可透過並行執行多個配接器進行交叉驗證。
- VBC 位元組碼與分派表式 Tier 0 直譯器。
- 具備層級感知 CBGR 降階（`Ref` / `RefChecked` / `RefUnsafe`）的 Tier 1 LLVM AOT 程式碼產生，以及零專案自寫 C/C++ 墊片（shims）的直接 LLVM IR / `.ll` 內建函式模組。
- CBGR 記憶體安全 —— 一套多模組分析套件（逃逸分析、NLL、Polonius、指向分析、SMT 別名分析、所有權、生命週期、並行分析等），為每個參考提供層級決策依據。
- 模組系統：七種可見性 —— `public`、`public(cog)`、`public(super)`、`public(in path)`、`internal`、`protected` 與預設私有（`verum_ast::decl::Visibility`）—— 外加連貫性檢查（孤兒規則 + 重疊 + 特化）、破除循環策略排序與平行載入。
- 結構化並行：`async`、`await`、`spawn`、`nursery` 與工作竊取（work-stealing）執行器。
- 編譯器計數的資源型別：`type affine T`（至多使用一次）與 `type linear T`（恰好使用一次）。恰好一次的義務會在每個 `return` 以及函式主體結束處檢查；函式自身的參數可豁免，因為參數是透過移入（move in）進入函式，且其作用域結束即是銷毀點。
- 以型別表示的能力衰減（capability attenuation）：`T with [Read, Write]` 可傳遞給要求 `T with [Read]` 的位置，反之則不行（`error<E411>`）。未受限的 `T` 可滿足任何限制 —— 它未宣告限制，因此傳遞它本身即是一種衰減。請注意此處的「能力（capability）」一詞與「基於能力路由的 SMT（capability-routed SMT）」不同，後者指的是 SMT 求解器的理論路由能力。
- LSP 3.17 伺服器、DAP 除錯伺服器、Verum Studio 工作區與 REPL。
- 涵蓋完整專案生命週期的 CLI（`build`、`run`、`test`、`check`、`lint`、`fmt`、`audit`、`bench`、`doc`、`doctor`、`publish` 等）。

### 已驗證 {#validated}

- 由 `@device(gpu)` 觸發的 MLIR GPU AOT 路徑（`verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal）。
- 具備 `verum-native/1` 雙重代換 + NbE 重播（`verum_proof`）的攜帶證明 VBC 封存檔。`verum export` 支援 `typed-ir` 與 `owl2-fs`，並對外部證明輔助器定理匯出執行 fail-closed 拒絕（結束碼 `106`）；而 `verum audit --kernel-soundness` 與 `--external-prover-replay` 則會針對 Lean、Coq、Isabelle（結構片段）與 Agda（清單）匯出抽象的 38 條規則核心健全性結構描述目錄。
- 針對 `@differentiable` 函式的自動微分（VJP）產生。
- 具備生產力分析（productivity analysis）的餘歸納型別（coinductive types）。

### 實驗性質 {#experimental}

- 供互動式熱重載工作流程使用的實驗性質 JIT 執行模式（透過 LLVM `ExecutionEngine` 的 `CompilationMode::Jit`，以及透過 MLIR `ExecutionEngine` 的 `CompilationMode::MlirJit`）—— 非生產級執行層級。
- 透過 MLIR 的 CPU 路徑（LLVM 仍為生產級 CPU 後端）。
- 搭配量詞實例化提示的進階精化反射。
- `verum_verification` 中的分離邏輯擴充。

## 系統不變量 {#invariants-of-the-system}

這些不變量在每條程式碼路徑與每個階段中皆成立。若你發現例外，幾乎可以確定是程式錯誤：

### 1. VBC 是唯一的中間表示 {#1-vbc-is-the-single-intermediate}

每個原始碼程式都會編譯為 VBC。無論是 Tier 0 直譯器或 Tier 1 LLVM AOT 後端，都不會直接消耗原始 AST 來執行程式。繞過 VBC 會導致各執行層級之間的語意分裂，是嚴格禁止的設計方向。

### 2. 驗證沿階梯單調遞增 {#2-verification-is-monotone-up-the-ladder}

若一個函式通過 `@verify(proof)`，它必然也會通過所有較寬鬆的等級（`static`、`runtime`）。升級驗證等級絕不會讓原本無效的函式突然變為有效 —— 只可能使其變為無效 —— 因此呼叫端可以仰賴被呼叫端所提供的更嚴格保證。

這是一項設計性質，而非執行期重新檢查。`VerificationLevel`（`Runtime`、`Static`、`Proof`）並未衍生 `Ord`，管線中也不會以較寬鬆的等級重跑函式來確認此蘊涵關係。它之所以成立，是因為這些等級在建構上本就呈現巢狀包含 —— 較寬鬆的分析是針對同一組驗證條件所施加的嚴格較弱義務 —— 且每個驗證階段都維持這項單調性。

### 3. CBGR 降級必須顯式宣告 {#3-cbgr-demotions-are-explicit}

當逃逸分析成功時，編譯器可將 `&T` 靜默**升級（promote）**為 `&checked T`。但絕不可靜默**降級（demote）**—— Tier 2 的 `&unsafe T` 在原始碼層級一律需要 `unsafe` 區塊。

編譯 `fn read(r: &unsafe Cell) -> Int { r.n }` 並在 `unsafe` 區塊之外以 `read(&unsafe c)` 呼叫將會被拒絕：

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. 上下文必須顯式傳遞，絕非隱式環境狀態 {#4-contexts-propagate-they-are-never-ambient}

函式的 `using [...]` 子句具有權威性。被呼叫端無法取得呼叫端未提供的上下文。透過 `spawn` 建立的任務預設會繼承父任務的上下文堆疊，而顯式轉發（`spawn using [...]`）則會捨棄其餘所有上下文。

### 5. 無隱藏的記憶體配置 {#5-no-hidden-allocation}

使用 `Heap.new(value)` 建立唯一擁有者，並使用 `Shared.new(value)` 建立參考計數擁有者。集合型別可透過 `with_capacity(n)` 預先保留儲存空間。Arena 記憶體池則公開各自的配置 API。

### 6. 在可判定的範圍內檢查窮舉性 {#6-exhaustiveness-is-checked-where-it-can-be-decided}

針對變體型別或 `Bool` 進行、且沒有任何分支帶有守衛條件（guard）的 `match`，必須涵蓋每一個情況；遺漏情況會產生 `error<E0601>`，而非執行期 panic。主動模式（active patterns）是不透明的 —— 當它們是唯一的選項時，必須加上全包分支 `_ => …`。

以下列出刻意不檢查窮舉性的情況：

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // 接受 —— 有分支帶有守衛條件，
}                            // 且完全未涵蓋 Shade.Blue

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // 接受 —— Int 沒有有限的
}                            // 建構子集合可供窮舉檢查
```

守衛條件會使靜態覆蓋範圍變得不精確（檢查器在一般情況下無法判定 `Red if n > 0` 是否涵蓋 `Red`），而 `Int`、`Float` 與 `Text` 則沒有有限的建構子集合可供列舉。窮舉性檢查專門適用於針對有限和型別與 `Bool` 的無守衛 `match`。

### 7. 計算屬性與上下文皆在型別中可見 {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum 區分兩個正交機制，並在每個函式簽章中揭露兩者：

- **上下文系統（執行期相依性注入）** —— 以 `context` 宣告、以 `provide` 安裝，並透過 `using [Logger, Database, ...]` 請求。位於 `core/context/standard.vr` 中的標準程式庫上下文（`Logger`、`Database`、`Auth`、`Config`、`Cache`、`Metrics`、`Tracer`、`Clock`、`FileSystem`，外加從 `core/context/random.vr` 重新匯出的 `Random`）以及使用者自訂上下文絕非隱式環境狀態；呼叫端可在簽章中看見每項所需的執行期相依性。
- **計算屬性（編譯期副作用追蹤）** —— `Pure`、`IO`、`Async`、`Fallible` 與 `Mutates` 在編譯期追蹤，達成零執行期負擔（`verum_types/src/computational_properties.rs`），並呈現在諸如 `async fn` 與 `throws(E)` 等簽章中。

諸如 `print`、`assert` 與 `panic` 等內建原語不需要 `using [...]` 子句，而使用者自訂與標準程式庫上下文則一律需要。

### 8. 資源義務是精確計數，而非僅僅建議 {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` 代表至多使用一次，而 `type linear T` 代表恰好使用一次，兩者皆由編譯器強制執行，而非僅作為 lint 警告。捨棄一個 `linear` 值 —— 在仍持有該值的情況下抵達函式結尾或 `return` —— 會產生 `error<E303>: linear value '...' must be consumed exactly once`。函式自身的參數可豁免：參數是透過移入進入函式，且其作用域結束即是銷毀點，這使得諸如 `fn close(h: Handle) { }` 等典型消耗函式得以成立。

在 `match` 的每個分支中分別消耗該值是可接受的，因為恰好只會執行其中一個分支；僅在其中一個分支消耗，而在 `match` 之後再次使用該值則會被拒絕。

### 9. 能力只能讓渡，絕不可憑空取得 {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` 可傳遞給需要 `T with [Read]` 的位置。反之則會產生 `error<E411>`，並明確指出該值所持有的能力與所需的能力。未受限的 `T` 可滿足任何限制 —— 它未宣告限制，即擁有完整權限，因此傳遞它本身即是一種衰減。

能力限制的是能對一個值執行的操作，並不會改變該值的本質，因此受限的記錄仍是一個記錄，且其欄位依然可存取 —— `fn narrow(s: Store with [Read]) -> Int { s.n }` 可通過編譯，而呼叫端傳入 `Store with [Read, Write]` 或未受限的 `Store` 皆能順利滿足此限制。

## 跨層資料流 {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr 原始碼"]
    RG["紅綠樹<br/>無損語法 (verum_parser · verum_syntax)"]
    AST["抽象語法樹<br/>(verum_lexer · verum_fast_parser)"]
    NR["名稱解析後的 AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["展開後的 AST"]
    VBC["VBC 模組"]
    OUT["可執行檔 / .cog 封存檔"]
    LSP[["verum_lsp · 重新命名 · 格式化 ·<br/>結構化編輯"]]
    CBGR[["CBGR 分析<br/>(平行執行)"]]
    MONO[["單態化<br/>(平行執行)"]]
    T0[["Tier 0: VBC 直譯器"]]
    T1[["Tier 1 AOT: LLVM IR → 原生碼 · MLIR → GPU"]]

    SRC -- "直接剖析為 AST（編譯路徑）" --> AST
    SRC -. "無損增量剖析（IDE 路徑）" .-> RG
    RG -.-> LSP
    AST -- "解析 + 模組" --> NR
    NR -- "型別推論" --> TA
    TA -.-> CBGR
    TA -- "精化 + SMT" --> VA
    VA -- "巨集展開<br/>+ 衛生性" --> EA
    EA -.-> MONO
    EA -- "VBC 降階" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

編譯路徑透過 `verum_lexer` 與 `verum_fast_parser` 將 `.vr` 原始碼直接剖析為 AST，不配置任何紅綠樹記憶體。無損紅綠樹（`verum_parser` / `verum_syntax`）則運行在專供 `verum_lsp`、格式化工具與增量式編輯器操作使用的獨立 IDE 分支上。編譯管線內的虛線箭頭標示會回饋給降階階段的平行處理路徑。

## 關鍵設計決策（及其原因） {#key-design-decisions-and-why}

### 為何選擇 VBC 作為穩定的 IR？ {#why-vbc-as-the-stable-ir}

穩定的位元組碼提供以下優勢：
- 從原始碼到執行的 **單一降階路徑**；直譯路徑與編譯路徑之間不會分歧。
- 供檢測器、反組譯器、模糊測試器與跨 cog 快取使用的 **統一工具介面**。
- **攜帶證明的散佈機制** —— cog 以包含 VBC 與選用證明憑證的 `.cog` 封存檔形式散佈；驗證器無須重新剖析 Verum 原始碼即可重新檢查。

### 為何採用基於能力路由的 SMT？ {#why-capability-routed-smt}

不同的求解器實作各有長處 —— 有些擅長線性算術與無量詞片段，有些則擅長字串、帶直譯語意的位元向量、有限模型搜尋或特定的理論組合。能力路由器依據每個驗證義務的理論簽章進行分類，並分派給最適合的配接器。對於高保證義務，投資組合執行器還可透過平行執行多個配接器來進行交叉驗證。該介面與具體求解器無關，因此無須更動驗證管線即可替換配接器。

### 為何設計三種 CBGR 層級？ {#why-three-cbgr-tiers}

單一層級會迫使開發者面臨兩難：要嘛處處支付每次解參考的檢查成本，要嘛將手動生命週期安全性推卸給原始指標。三種層級讓編譯器能在逃逸分析證明安全時自動升級，在參考逃逸時預設保留執行期世代檢查，並且只為真正需要安全性的地方付出成本。

### 為何採用統一的 `verum_compiler` 階段編排器？ {#why-unified-verumcompiler-phase-orchestrator}

各階段之間存在非平凡的相依關係 —— CBGR 需要型別資訊，同時也需要來自守衛條件的窄化型別；巨集展開可能會產生新型別並重新觸發型別推論。採用單一編排器搭配宣告式階段 DAG（有向無環圖），比分散在各 crate 中的階段實作更容易推論與維護。

## 本節文件 {#documents-in-this-section}

- **[編譯管線](/zh-tw/docs/architecture/compilation-pipeline)** —— 詳細說明階段 0 至階段 7.5。
- **[VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)** —— 操作碼對照表、模組格式與直譯器。
- **[執行期層級與設定檔](/zh-tw/docs/architecture/runtime-tiers)** —— Tier 0 直譯器與 Tier 1 AOT 的比較、GPU 雙路徑與非同步排程器。
- **[CBGR 內部機制](/zh-tw/docs/architecture/cbgr-internals)** —— 標頭配置、權能位元、VBC 層級操作碼與 MLIR 方言。
- **[程式碼產生](/zh-tw/docs/architecture/codegen)** —— LLVM AOT（CPU）與 MLIR AOT（GPU）後端。
- **[內建函式與 ABI 契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts)** —— VBC 內建函式分派權威、零 C 墊片降階、回傳參考與 FFI 位元組緩衝區契約。
- **[標準程式庫環狀架構](/zh-tw/docs/architecture/stdlib-ring-architecture)** —— 分層的 `core/` 標準程式庫環與相依邊界。
- **[無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)** —— Tier 1 AOT 作業系統邊界與連結稽核規則。
- **[可信核心](/zh-tw/docs/architecture/trusted-kernel)** —— `verum_proof`、`verum_kernel` 與可信計算基（TCB）邊界。
- **[SMT 整合](/zh-tw/docs/architecture/smt-integration)** —— 求解器配接器如何接入系統。
- **[驗證管線](/zh-tw/docs/architecture/verification-pipeline)** —— 階段 3a 與階段 4 的求解器內部機制。
- **[增量編譯](/zh-tw/docs/architecture/incremental-compilation)** —— 指紋識別與快取策略。
- **[執行環境 (θ+)](/zh-tw/docs/architecture/execution-environment)** —— 單一任務統一的記憶體 / 權能 / 復原 / 並行模型。
- **[Crate 地圖](/zh-tw/docs/architecture/crate-map)** —— 全部 43 個工作區 crate 及其關鍵檔案與建置順序。
