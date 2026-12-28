---
sidebar_position: 4
title: 語言比較
description: "Verum 與 Rust、OCaml、Swift、Idris、Dafny 及 F* 的定位比較。"
locale: "zh-tw"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/zh-tw/docs/foundations/comparisons"
---

# Verum 與其他語言的比較 {#how-verum-compares}

這份文件說明 Verum 相對於其借鏡理念的語言，以及最有可能被 Verum 吸引的開發者族群之間的定位。我們的立場保持誠實：當某項任務更適合使用其他競爭語言時，本頁會直接指出。

## 快速入門 {#quick-start}

在一段精簡的程式中體驗 Verum 的獨特組合——語意型別、精化約束以及明確的 `using [...]` 相依性注入：

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## 快速選型：不同工作負載適合哪種語言 {#which-language-for-which-workload}

| 工作負載 | 最適合的選擇 | 原因 |
|---|---|---|
| 需經驗證的系統服務、API、剖析器、資料庫／加密引擎（且無需生命週期標註） | **Verum** | 原生 LLVM AOT + CBGR 記憶體安全 + 一等精化型別、上下文與漸進式 SMT 驗證 |
| 目前就需要成熟借用檢查生態系的硬即時／核心程式碼 | **Rust** | 成熟的 `crates.io` 生態系與經過實戰驗證的借用檢查器工具鏈 |
| Apple 平台應用程式與 UI 框架 | **Swift** | 原生 Cocoa/SwiftUI 整合與 Apple SDK 工具鏈 |
| 以機器檢查純數學與互動式定理證明為首要目標 | **Lean 4 / Idris 2 / F\*** | 專用的證明輔助工具生態系與策略（tactic）程式庫 |
| 無需原生系統 I/O 的教學或獨立演算法驗證 | **Dafny** | 針對託管執行期設計的輕量級驗證優先語言 |

## 速覽比較表 {#tl-dr-table}

| 特性 / 關注點                        | Verum             | Rust          | Swift             | OCaml           | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|-------------------|---------------|-------------------|-----------------|--------------|--------------|--------------|-------------|
| 精化型別                             | 一等支援          | 無            | 無                | 無              | 透過 TH/LH   | 無           | 有           | 有          |
| 相依型別                             | Σ/Π；路徑†        | const generics| 無                | GADT            | 提升的 kind / 型別族 | 有   | 有限支援     | 有          |
| SMT 驅動                             | 有（路由器派送）  | 透過 kani     | 無                | 無              | LH（外部工具）| 無          | 有           | 有          |
| 所有權 / 借用                        | 三層參考 + CBGR   | 借用檢查器    | ARC               | 無              | 無           | 線性選項     | GC           | F\*→C       |
| 簽章中的生命週期                     | 無                | 有            | 無                | 無              | 無           | 無           | 無           | 無          |
| 簽章中的副作用／相依性               | 上下文（`using`）+ `throws` + 推斷的計算屬性（無代數效應） | 無\* | throws | effects（OCaml 5） | IO / effect 型別 | effects | 規格 | effects |
| 一等非同步                           | 有                | 有            | 有                | 有（OCaml 5）   | IO           | 無           | 無           | 無          |
| 結構化並行（nursery）                | 內建              | tokio crate   | task groups       | lwt / eio       | stm          | 無           | 無           | 無          |
| 基於權能的衰減                       | 內建              | 無            | 無                | 無              | 無           | 無           | 無           | 無          |
| 語意誠實的標準程式庫名稱             | 有                | `Vec` 等      | `Array` 等        | `list` / `array`| `[]`         | `List`       | `seq` 等     | `list`      |
| 保留關鍵字                           | 3 個核心（繫結位置有 54 個不可繫結）‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| 標籤字面值（`sql#`、`rx#`）          | 內建 40+ 種§      | 無            | 無                | 無              | TH           | 無           | 無           | 無          |
| 預設安全性的零成本選項               | Tier 1 自動化     | debug_assert  | ARC 消除          | —               | —            | 線性選項     | —            | —           |
| 透過 LLVM 產生原生二進位檔           | 有                | 有            | 有                | 有（flambda）   | GHC→LLVM     | LLVM 後端    | —            | 擷取→C      |
| 證明憑證                             | 有（cert 策略）   | 無            | 無                | 無              | LH（外部工具）| 有          | 無           | 有          |
| 立方 HoTT / 路徑                     | CoreTerm 片段†    | 無            | 無                | 無              | 無           | 無           | 無           | 無          |

\* Rust 透過 `async fn` 標示非同步、透過 `const fn` 標示純度，但沒有涵蓋 IO、狀態等的一等 *effect* 標註。

† Verum 較廣義的 `CoreTerm` 可表示立方／路徑操作。極簡的 `.vproof` 演算僅支援 Π/Σ 及其等式型別片段，並不檢查任意的立方推導。原始碼細化、證明匯出與執行覆蓋範圍必須分開評估。請參閱[可信核心邊界參考](../architecture/trusted-kernel.md)。

‡ 僅有 3 個關鍵字（`let`、`fn`、`is`）在所有地方皆為核心保留字，但剖析器會在變數繫結位置拒絕 54 個關鍵字詞符。請參閱[關鍵字參考](/zh-tw/docs/reference/keywords)。

§ 現行的複合字面值表（`LiteralKind::Composite`）將 70 種標籤拼法對應至 43 個不同的目標型別，其中目前有 16 個在 `core/` 中有宣告；請見 [Verum vs Rust](#verum-vs-rust) 底下的警告。

---

## Verum vs Rust {#verum-vs-rust}

**共同基因**：著重系統程式設計、強型別、無 GC 暫停、所有權模型、零成本抽象化、LLVM 程式碼產生。

### Verum 的差異之處 {#where-verum-differs}

**精化型別是一等公民。** `Int { self > 0 }` 本身就是一個型別，而不是在執行期檢查的新型別（newtype）。Rust 中最接近的做法是 `typed-builder`、執行期的 `assert!`，或外部工具如 [`kani`](https://model-checking.github.io/kani/) 與 [`creusot`](https://github.com/creusot-rs/creusot)。

**相依型別。** `type SizedVec is n: Int, data: [Int; n];` 表達「長度為 `n`，酬載正好包含 `n` 個 `Int`」——編譯器能證明索引存取是安全的。Rust 雖有 const generics，但限制頗多（不支援相依回傳型別，也無法與精化型別互動）。

**將 SMT 支援的驗證作為編譯階段。** Verum 將 SMT 後端整合為一等編譯階段；`@verify(formal)` 屬於語言文法本身，而非外部工具的掛鉤。（實作上會透過權能路由器將驗證義務派送至各求解器配接器。）在 Rust 中，基於 SMT 的驗證存在於需要重新剖析原始碼的外部工具中。

**三層參考。** Verum 提供 `&T`（受管理、由 CBGR（基於權能與世代的參考）檢查，**`< 15 ns` 設計預算**）、`&checked T`（由編譯器證明安全，0 ns）、`&unsafe T`（由程式設計師證明安全，0 ns）。Rust 則有 `&T`（借用檢查器驗證，0 ns）與 `unsafe`（程式設計師證明）。Rust 的單一層級在原始碼層面限制較多——CBGR 允許許多 Rust 借用檢查器會拒絕的模式。另一方面，Rust 的單一層級也較單純。

**簽章中沒有生命週期標註。** CBGR 的世代計數器吸收了大部分原本需要由生命週期編碼的資訊。`fn head<T>(xs: &List<T>) -> &T`——不需要 `'a`。這簡化了函式簽章，也讓高階泛型程式碼更容易撰寫。代價則是（Tier 0 的）CBGR 執行期檢查。

**語意誠實的標準程式庫名稱。** `List`、`Text`、`Map`——而不是 `Vec`、`String`、`HashMap`。請參閱[語意誠實](/zh-tw/docs/foundations/semantic-honesty)。

**`@` 前綴巨集，沒有 `!` 後綴。** `@derive(Clone)` 取代了 `#[derive(Clone)]`。`print("x")` 是普通函式。`f"{x}"` 是字面值，而非巨集。請參閱[超程式設計](/zh-tw/docs/language/meta/overview)。

**顯式上下文。** `using [Database, Logger]` 取代了隱含環境狀態、執行緒區域變數與 `once_cell` 全域變數。請參閱[上下文系統](/zh-tw/docs/language/context-system)。

**權能型別。** `Database with [Read]` 是 `Database` 的子型別——只需要讀取權限的函式無法執行寫入操作，且這點在型別層級即獲證明。Rust 中沒有對等機制。

**內建於語言中的標籤字面值，而非事後外掛。** `sql#"..."`、`json#"..."`、`rx#"..."`、`url#"..."`、`d#"2026-04-17"` 由編譯器本身直接進行詞法分析與型別檢查；Rust 中最接近的等價機制是依賴各別 crate 提供的外部巨集與 `proc-macro` 驅動的驗證。

:::warning{title="大多數標籤字面值目前尚未產生可用值"}

在現行的 `LiteralKind::Composite` 路徑上，編譯器能辨識 70 種標籤拼法並對應至 43 個不同的型別，其中**有 16 個型別存在於 `core/` 中，另外 27 個並不存在**。`d#"2026-04-17"` 的型別為 `DateTime`，而 `url#"..."` 的型別為 `Uri`，兩者皆未在 `core/` 中宣告，因此無法在其上呼叫任何方法；`sql#"..."` 的型別為 `SqlQuery`，同樣尚未宣告。在具備底層型別的標籤中，`sh#"..."`（`sh`/`shell`/`bash`）會直接降階為帶有引數跳脫的 `ShellCommand.new(...)`，而大多數其他標籤在執行期仍儲存純文字——這在 [cookbook/regex](/zh-tw/docs/cookbook/regex) 上已有明確記錄的後果。

本段提及的五種形式中有三種屬於該缺少型別的群組。你可以用同樣的方式檢查任何一種形式——這幾行指令就是完整的測試：

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

第一行不會印出任何結果，第二行則會印出一筆宣告。上述數量與詞法分析皆屬真實，但其背後對應的具型別值多半尚未實作完成。
:::

### 何時適合選擇 Rust {#when-rust-is-the-right-call}

- 你現在就需要 crates.io 生態系。
- 你正在開發 `no_std` 嵌入式系統，而 Rust 在該領域已有成熟的解決方案。
- 你的團隊已經深度投入 Rust，且專案不會從精化型別中獲得顯著收益。
- 你偏好較單純、但仍能捕捉所有權錯誤的型別系統。

---

## Verum vs Swift {#verum-vs-swift}

**共同基因**：提供類似 ARC 的參考計數機制（`Shared<T>`）、函式上的 `throws` 子句、模式比對、協定（protocol）。

### Verum 的差異之處 {#where-verum-differs-1}

- **三層參考 vs 統一的 ARC。** Verum 的 Tier 0 是 CBGR（而非 ARC）；`Shared<T>` 存在但屬於選擇性使用。
- **精化型別。** Swift 沒有精化型別。
- **型別抽象與相依性。** Swift 的 `some P` 在保留具體型別身分的同時將其隱藏；`any P` 則是一個底層型別可變動的生存型容器（existential container）。兩者都不應與 Verum 的值索引 Π/Σ 建構子混為一談。它們屬於不同的機制，而非能力強弱的階級關係。請參閱 [Swift 的不透明與裝箱協定型別](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/)。
- **SMT 驗證。** Swift 沒有 SMT 驗證。
- **語意誠實的標準程式庫。** Swift 的 `Array`、`String`、`Dictionary` 較偏向操作性誠實。
- **3 個核心保留關鍵字。** Swift 有超過 70 個；Verum 保留 3 個核心關鍵字（`let`、`fn`、`is`），但在變數繫結位置有 54 個關鍵字詞符不可繫結（見[關鍵字參考](/zh-tw/docs/reference/keywords)）。

### 何時適合選擇 Swift {#when-swift-is-the-right-call}

- iOS / macOS 開發。
- 你希望擁有 ARC 的可預測性以及 Apple 生態系。

---

## Verum vs OCaml {#verum-vs-ocaml}

**共同基因**：ML 家族的語法骨架、搭配模式比對的變體、型別推論、快速編譯、函式優先的表達力。

### Verum 的差異之處 {#where-verum-differs-2}

- **所有權與參考。** OCaml 採用統一的 GC；Verum 則使用三層參考，且沒有 GC。
- **精化型別。** OCaml 沒有精化型別。
- **相依型別。** OCaml 有 GADT，但沒有 Σ/Π／路徑型別。
- **代數效應 vs 上下文。** OCaml 5 具備帶有可恢復處理器（resumable handlers）與基於纖程的堆疊切換之代數效應（algebraic effects）。Verum 則採用**基於權能的上下文**（`using [...]`）搭配顯式 `throws`——這是刻意設計得更輕量的替代方案。上下文是在工作區域儲存（task-local storage）上的 vtable 派送（約 5–30 ns）；它不支援 `resume`，但也不必在每次呼叫時付出效應操作的成本。此權衡的詳細說明請見[語言 → 上下文系統 → 上下文*不是*什麼](/zh-tw/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects)。
- **並行處理。** Verum 原生提供結構化並行（`nursery`）與 `select`；OCaml 則依賴 `eio` / `lwt` 等程式庫。
- **證明 DSL。** OCaml 沒有內建證明 DSL；Verum 則整合了定理與策略（tactics）。

### 何時適合選擇 OCaml {#when-ocaml-is-the-right-call}

- 你需要 OCaml 聞名於世的極速原生碼編譯迴圈。
- 你希望將代數效應作為程式庫原語來使用。
- 你的問題能自然地透過 GC 拆解，且不需要精細的記憶體控制。

---

## Verum vs Haskell {#verum-vs-haskell}

**共同基因**：強大且具表達力的型別系統；預設純粹的傾向；型別類別（在 Verum 中稱為*協定*）。

### Verum 的差異之處 {#where-verum-differs-3}

- **效應與相依性。** Haskell 的 `IO` 以顯式定序來表示動作；Verum 的 `using [...]` 則揭露所需的上下文權能。相依性存取與效應組合屬於不同的契約。若要宣稱兩者具備同等的表達能力，必須定義出能保留行為、效應與處理器的轉換；此處並未建立此類對應關係。請參閱 [Haskell I/O 語意](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html) 與 [Verum 上下文系統](/zh-tw/docs/language/context-system)。
- **惰性求值。** Haskell 預設為惰性求值。Verum 則是嚴格求值；惰性資料結構為選擇性使用。
- **記憶體模型。** Haskell 有 GC。Verum 採用三層參考。
- **SMT / 驗證。** Haskell 依賴 LiquidHaskell（外掛工具）；Verum 將 SMT 整合為一等編譯階段。
- **證明 DSL。** Haskell 沒有整合的證明語言；Verum 則具備定理與策略。
- **型別層級程式設計。** GHC 的 `DataKinds` 將合適的資料型別提升為 kind，而型別族（type families）支援型別層級的函式。Verum 則提供相依函式與相依對（dependent-pair）建構子；其更廣義的立方表示法具有前文所述的片段邊界。單憑這些事實並不能建立兩個完整語言之間的包含關係。請參閱 [GHC 資料型別提升](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html)。

### 何時適合選擇 Haskell {#when-haskell-is-the-right-call}

- 你的團隊在惰性函式語言的世界中如魚得水。
- 你需要現有的 Hackage 生態系。

---

## Verum vs Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

這些系統都具備相依型別，並將證明建構與證明檢查分離。它們的演算、執行期模型與支援程式庫各不相同；功能核對清單並不等同於數學強度的排名。

### Lean 的實際基準線 {#lean-s-actual-baseline}

Lean 將程式語言與形式推理結合在一起。它的核心會檢查顯式項（explicit terms），且在 Rust 與 Lean 中都存在獨立的檢查器實作。因此，多重檢查器是一項共享的工程技術，並非 Verum 獨有的優勢。[Lean 核心參考](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/)。

Lean 也支援可執行的 `partial` 與 `unsafe` 定義，並對它們在證明中的使用施加顯式限制。應用程式碼中的一般遞迴並不要求每個程式都必須被證明為全函式（total）。[Lean 遞迴參考](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/)。

對這兩套系統而言，接受一份證明，與確立其敘述是否符合原作者本意，是兩項分開的檢查。匯入的公理以及原生求值（native evaluation）的可信度也屬於所選設定檔（profile）的一部分。[驗證 Lean 證明](https://lean-lang.org/doc/reference/latest/ValidatingProofs/)。

### Verum 的具體方向 {#verum-s-concrete-direction}

Verum 的目標是在單一語言平台內，將系統程式設計、記憶體／參考紀律、契約與證明產物連結起來。其有用的擴充點相當明確：

| 機制 | 目前表面 | 必要邊界 |
|---|---|---|
| 證明項重播 | 封閉的 Π/Σ／等式型別憑證 | 明確標示演算、已檢查的敘述及支援的原始碼橋接 |
| 多重檢查策略 | 直接檢查與 NbE 檢查，外加清單（manifest）政策 | 保留共享相依性與未完成結果 |
| 基礎清冊 | 引文分類與已知衝突檢查 | 分類並不構成解釋，也不證明一致性 |
| 理論互通性 | 匯出與框架歸因 | 將敘述骨架與轉換後的推導分開 |
| 應用程式驗證 | 契約、求解器路由與執行工具 | 標明求解器信任邊界與執行期保留義務 |

[可信核心邊界參考](../architecture/trusted-kernel.md)規範了這些介面所確立的保證。[原始碼橋接](../verification/knowledge-systems.md#source-to-goal-boundary)會顯式拒絕無法忠實轉換其型別與作用域的 AST 形式；這與接受手動提供的形式項是分開的。兩者的結合對於[知識系統整合](../verification/knowledge-systems.md)極具價值：假設、證據與可執行行為可以同時保持可見。這並不表示它在可靠性、基礎強度、效能或完整功能對等性上超越其他證明器。

### 選擇合適的工具 {#choosing-a-tool}

請使用已經形式化你專案所依賴數學理論的證明器與程式庫。當 Verum 的應用語言整合能力與顯式驗證介面能解決具體工程問題時，再來評估 Verum；並在你自己的工作負載上驗證相關後端與證明片段。無論選擇哪一方，都不需要將另一個系統視為理論上的極限。

---

## Verum vs F\* {#verum-vs-f}

**共同基因**：精化型別、SMT 驅動的驗證、著重於實務驗證。

### Verum 的差異之處 {#where-verum-differs-4}

- **自動化介面。** Verum 提供了求解器路由與驗證模式。F\* 則結合了 SMT 自動化與可程式化的 Meta-F\* 策略；單靠求解器選擇無法評比兩者的證明能力。應比較兩者支援的目標、保留的證據與信任邊界。請參閱 [F\* 策略](https://fstar-lang.org/tutorial/book/part5/part5_meta.html)。
- **系統整合。** Verum 在語言平台內部發展其三層參考模型。F\* 則擁有多條擷取（extraction）路徑與已驗證的指令式程式設計設施，包含用於並行程式碼的 Pulse。它們的記憶體與並行保證取決於所選的原始碼片段與擷取路徑，而非單純取決於輸出語言。
- **立方表示法。** Verum 較廣義的 `CoreTerm` 包含立方操作。這是一個具體的擴充介面；它並不表示任意的立方 HoTT 證明都能被極簡檢查器接受，或能透過每個後端進行轉換。
- **工具鏈。** Verum 提供 LSP 與互動式工具。F\* 同時支援 Emacs 與 VS Code，包含增量式互動開發。請直接評估相關的編輯器與工作流程。[官方 F\* 概覽](https://github.com/FStarLang/FStar/blob/master/README.md)說明了編輯器支援、擷取與 Pulse。

### 何時適合選擇 F\* {#when-f-is-the-right-call}

- 你正在撰寫以 Low\* 為目標的系統程式碼（密碼學、網路堆疊），且高度依賴現有的 F\* 標準程式庫與證明。
- 你已經深度投入 F\* 生態系。

---

## Verum vs Dafny {#verum-vs-dafny}

**共同基因**：精化型別、SMT 驅動的驗證、以開發者為導向的驗證體驗。

### Verum 的差異之處 {#where-verum-differs-5}

- **執行期整合。** Dafny 使用其選定的編譯後端；Verum 則發展具備三層參考的執行期。應針對目標工作負載比較具體的記憶體配置與驗證契約。
- **集合型別。** Dafny 的序列（sequences）、集合（sets）與映射（maps）是具有語言定義語意的數學值型別。它們在編譯後的表示法並不會簡化為宿主集合的薄包裝。Verum 的命名選擇屬於 API 偏好，而非更強的數學保證。
- **餘歸納（Coinduction）。** Dafny 支援餘歸納資料型別與最大引理（greatest lemmas）。這些機制與 Verum 較廣義表示法中的立方／路徑建構子不同；兩者互不可替代。
- **證明開發。** Dafny 結合了 SMT 消解與顯式引理、歸納法、斷言、`assert ... by` 區塊以及 `calc` 證明。Verum 的驗證模式用來設定檢查政策與自動化程度；單靠計算模式名稱數量無法衡量證明表達力。更有意義的比較方式，是追蹤相同驗證義務下的證明結構、假設與可重現的證據。

這些 Dafny 機制均定義於其[參考手冊](https://dafny.org/dafny/DafnyRef/DafnyRef)。

### 何時適合選擇 Dafny {#when-dafny-is-the-right-call}

- 你需要與 .NET 或 JVM 緊密整合。
- 你希望使用該語言經過實戰檢驗的教學工具組——它的線上遊樂場非常適合驗證入門。

---

## Verum vs Zig {#verum-vs-zig}

**共同基因**：著重系統程式設計、顯式控制、comptime（對應 Verum 的 `meta`）、無隱藏記憶體配置。

### Verum 的差異之處 {#where-verum-differs-6}

- **型別。** Verum 支援精化型別與相依型別；Zig 不支援。
- **驗證。** Verum 將 SMT 驗證作為編譯階段；Zig 則依賴執行期測試與 `unreachable`。
- **所有權。** Zig 沒有所有權模型；程式設計師需顯式管理配置器（allocator）。Verum 則具備 CBGR + 三層參考。
- **非同步。** Zig 在 0.11 版移除了 async；Verum 的 async 以結構化並行為優先。
- **保留關鍵字。** Verum 保留 3 個核心關鍵字（繫結位置有 54 個不可繫結；見[關鍵字參考](/zh-tw/docs/reference/keywords)），Zig 約 40 個。

### 何時適合選擇 Zig {#when-zig-is-the-right-call}

- 你希望在每個邊界上都能手動控制配置器。
- 你希望使用比 Verum 更小巧的語言。
- 你需要 Zig 的 C 相容性能力。

---

## Verum vs Go / Java / Kotlin / 伺服器端 Swift / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum 並非直接與這些語言競爭。這些語言鎖定的是不同的優先順序——快速迭代、受管理的執行期、龐大的生態系、工業級工具鏈。Verum 的學習門檻較高，初期撰寫速度也較慢。

真正的問題在於：你隨程式交付的不變量，是否值得付出這筆學習成本。一個未經形式驗證的 CRUD 服務，並不一定比經過驗證的 CRUD 服務慘烈到哪裡去；但一個未經驗證的共識演算法，有時卻*真的會*鑄成大錯。請依此做出選擇。

---

## 何時適合選擇 Verum {#when-verum-is-the-right-call}

- **安全關鍵系統**：作業系統核心、虛擬機器管理程式（hypervisor）、密碼學、共識協定、交易處理器。
- **協定實作**：只要出現一個差一錯誤（off-by-one）就可能導致 CVE 漏洞的場景。
- **金融系統**：正確性比上市時間更重要的場合。
- **研究專案**：既需要真實的編譯效能，*又*需要真實的證明。
- **資料管線與 ETL**：形狀不變量（shape invariants）為關鍵支撐的場景（見 [cookbook/shape-safe](/zh-tw/docs/cookbook/shape-safe)）。
- **任何你目前會寫下** `// SAFETY: ...` **並希望有求解器幫你檢查的地方。**

## 何時不適合選擇 Verum {#when-verum-is-the-wrong-call}

- 你需要某個 Verum 生態系中尚未存在的 crate / 套件，且自行移植的成本過高。
- 團隊尚未準備好運用精化型別進行推論（雖然可以跳過不用，但那會失去一半的價值）。
- 領域的正確性預算不足以支撐學習投資（快速原型、指令碼、一次性工具）。
- 你需要特定於 .NET / JVM / JS 平台的受管理執行期功能。

---

## 延伸閱讀 {#see-also}

- **[工程原則](/zh-tw/docs/foundations/principles)** — Verum 所強制執行的十項工程原則。
- **[語意誠實](/zh-tw/docs/foundations/semantic-honesty)** — 塑造標準程式庫的命名哲學。
- **[漸進式驗證](/zh-tw/docs/foundations/gradual-verification)** — 讓 Verum 有別於 Rust 與 Coq 的十三種策略階梯。
- **[從 Rust / TypeScript / Go 遷移](/zh-tw/docs/migrating/from-rust)** — 具體的轉換指南。
