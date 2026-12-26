---
sidebar_position: 1
title: 語言概覽
description: "Verum 語言介面的完整地圖——詞彙結構、型別、記憶體、上下文、計算屬性、元程式設計與證明。"
locale: "zh-tw"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/zh-tw/docs/language/overview"
---

# 語言參考 — 概覽 {#language-reference-overview}

本節是 Verum 語言介面的**規範性說明（normative description）**。若本節與[語法參考](/zh-tw/docs/reference/grammar-ebnf)有任何歧異，以語法參考為準——此處記錄的所有內容皆對應至語法中的一條產生規則（production）。

如果您剛接觸 Verum，可以先閱讀**[心智模型與羅塞塔石碑](/zh-tw/docs/getting-started/mental-model)**，花 5 分鐘透過並排對照了解核心典範轉移，或是進行動手實作的**[快速入門 → 導覽](/zh-tw/docs/getting-started/tour)**。每當需要確認某項特性背後的確切規則時，都可回到這裡查閱。

## 語言的七個同心層級 {#the-seven-concentric-layers-of-the-language}

Verum 的具體語法堆疊為**七個**概念層級（Layer 0 至 Layer 6）。每一層彼此正交，且每一層都賦予精確的語意。

| 層級 | 名稱 | 代表性語法形式 |
|------|------|----------------|
| **6** | 證明 DSL（Proof DSL） | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists` |
| **5** | 元程式設計（Meta） | `meta fn`, `quote { … }`, `@`-巨集, `@cfg`, 拼接（splices） |
| **4** | 上下文、屬性與權能 | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | 記憶體（Memory） | 預設值複製、`affine` / `linear`、`&T`、`&checked T`、`&unsafe T`、CBGR |
| **2** | 型別（Types） | 精化型別、相依型別、協定、HKT、泛型 |
| **1** | 運算式（Expressions） | 控制流程、模式匹配、閉包、推導式（comprehensions） |
| **0** | 詞彙（Lexical） | 字面值、識別字、運算子、3 個核心保留關鍵字 |

```mermaid
flowchart BT
    L0["Layer 0 — 詞彙層<br/><i>字面值 · 識別字 · 3 個核心保留關鍵字</i>"]
    L1["Layer 1 — 運算式層<br/><i>控制流程 · 模式匹配 · 閉包</i>"]
    L2["Layer 2 — 型別層<br/><i>精化 · 相依 · 協定 · HKT</i>"]
    L3["Layer 3 — 記憶體層<br/><i>值複製 · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["Layer 4 — 上下文、屬性與權能層<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["Layer 5 — 元程式設計層<br/><i>meta fn · quote · @-巨集 · @cfg</i>"]
    L6["Layer 6 — 證明 DSL 層<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

您可以在任何層級上寫出具有生產力的 Verum 程式碼。第 0–1 層提供簡潔、以運算式為導向的系統程式語言體驗，具備預設值複製語意，且不必在第一天就與借用檢查器搏鬥。加入第 2 層可獲得更強的不變量保證，加入第 3 層可取得零成本參考控制與 `affine`/`linear` 資源管理，而加入第 4 層則可運用明確的執行時期相依注入（`using [...]`）與權能衰減（`with [...]`）。第 5–6 層皆為選用——您只為自己實際使用的特性付出成本。

## 選擇合適的抽象 {#choosing-the-right-abstraction}

| 需求 | 建構方式 | 語法範例 |
|---|---|---|
| 具名資料欄位（struct） | 記錄型別（Record type） | `type User is { id: Int, name: Text };` |
| 封閉的替代方案集合（enum / ADT） | 和型別（Sum type） | `type State is Idle \| Running(Int);` |
| 零成本的區別領域包裝器 | 新型別（Newtype） | `type UserId is (Int);` |
| 受述詞約束的值 | 精化型別（Refinement type） | `type Port is Int { self >= 1 && self <= 65535 };` |
| 不可靜默複製或丟棄的資源 | `affine` / `linear` 型別 | `type affine FileHandle is { fd: Int };` |
| 多型行為契約 | 協定（Protocol） | `type Hash is protocol { fn hash(&self) -> Int; };` |
| 執行時期相依注入（可模擬、有作用域） | 上下文 + `using` / `provide` | `fn load() using [Database, Logger]` |
| 編譯時期方法／權限衰減 | 權能限制（Capability restriction） | `conn: Connection with [Read]` |

:::info{title="上下文 vs 計算屬性（非代數效應）"}
Verum 刻意將**執行時期相依注入**與**編譯時期副作用追蹤**分離，且**不使用**代數效應（algebraic effects）：

| 機制 | 語法 | 建模對象 | 階段 |
|------|------|----------|------|
| **上下文系統** | `context`, `provide`, `using [...]` | 可替換的執行時期相依項目（`Database`、`Logger`、`FileSystem`、`Clock`） | 執行時期（明確 DI） |
| **計算屬性** | 自動推斷（`Pure`、`IO`、`Async`、`Fallible`、`Mutates` 等）；由 `pure fn` 檢查 | 在函式主體及其被呼叫函式中觀察到的副作用 | 編譯時期（`0 ns`） |

切勿混淆兩者：`using [...]` 列出的是*執行時期必須提供哪些服務*，而計算屬性描述的則是*編譯器推斷函式執行了哪些操作*。
:::

## 本節頁面 {#pages-in-this-section}

### 詞彙與語法結構 {#lexical-syntactic-structure}

- **[語法](/zh-tw/docs/language/syntax)** — Verum 程式的詞彙與語法輪廓：關鍵字、字面值、運算子、路徑、契約與頂層項目。
- **[標籤字面值](/zh-tw/docs/language/tagged-literals)** — `sql#`、`json#`、`rx#` 及其他具備編譯時期語法驗證的標籤。

### 型別系統 {#the-type-system}

- **[型別](/zh-tw/docs/language/types)** — 統一的 `type ... is` 語法：基本型別、記錄、變體、元組、陣列、切片、函式、泛型與權能型別。
- **[精化型別](/zh-tw/docs/language/refinement-types)** — 述詞子型別化（predicate subtyping），於編譯時期由 SMT 檢查。
- **[相依型別](/zh-tw/docs/language/dependent-types)** — Σ-型別、相依函式參數、立方路徑型別（cubical path types）與值索引型別族。
- **[線性型別](/zh-tw/docs/language/linearity)** — `linear` 與 `affine` 型別，用於「恰好一次」與「至多一次」的資源管理，於編譯時期強制執行且零執行時期成本。
- **[宇宙層級](/zh-tw/docs/language/universes)** — `Type(n)` / `Prop` 階層、證明無關性（proof irrelevance）、宇宙多型性與層級運算（`max`）。
- **[列多型性](/zh-tw/docs/language/row-polymorphism)** — 開放記錄型別 `{ x: Int | r }` 與目前的實作邊界。
- **[張量型別](/zh-tw/docs/language/tensor-types)** — 具形狀型別的 CPU 張量（`tensor<3, 224, 224> Float32`），具備編譯時期形狀與廣播（broadcast）檢查，並與 `core.math.tensor` 中的動態執行時期形狀 `Tensor<Float32>` 並存。
- **[協定](/zh-tw/docs/language/protocols)** — Verum 的介面機制：方法、關聯型別、GAT、特化與負面界限（negative bounds）。
- **[泛型](/zh-tw/docs/language/generics)** — 型別參數、界限、種類（kind）標註、二階（rank-2）函式、HKT 與宇宙多型性。
- **[型別屬性](/zh-tw/docs/language/type-properties)** — 編譯時期型別中繼資料：`T.size`、`T.alignment`、`T.stride`、`T.name`。
- **[權能型別](/zh-tw/docs/language/capability-types)** — `Database with [Read]`，型別層級的存取控制衰減。

### 程式碼組織 {#code-organisation}

- **[函式](/zh-tw/docs/language/functions)** — 定義、修飾詞（`pure`、`meta`、`async`、`cofix`、`unsafe`）、計算屬性、產生器（`fn*`）、`throws(...)`、`using [...]` 與契約子句（`requires`、`ensures`、`where ensures`）。
- **[模式](/zh-tw/docs/language/patterns)** — 完整的模式語法：字面值、萬用字元、變體、記錄、切片、範圍、`is` 型別測試、or/and 模式與守衛模式。
- **[主動模式](/zh-tw/docs/language/active-patterns)** — 使用者自訂的模式匹配器：完全模式 `Even()`、參數化模式 `InRange(0, 100)()`、部分模式 `ParseInt()(n)`。
- **[解構](/zh-tw/docs/language/destructuring)** — 位於 `let` 左側、指派與參數中的模式；`let else` 與 `if let` 串鏈。
- **[推導式](/zh-tw/docs/language/comprehensions)** — 串列、串流、映射、集合與產生器推導式，採用統一的子句語法。
- **[量詞](/zh-tw/docs/language/quantifiers)** — 用於規格與證明的 `forall` 與 `exists` 運算式。
- **[餘模式與餘歸納](/zh-tw/docs/language/copatterns)** — `cofix` 函式、透過觀察定義的無限資料，以及生產力（productivity）。

### 記憶體 {#memory}

- **[記憶體模型](/zh-tw/docs/language/memory-model)** — 預設值複製、`Heap<T>` / `Shared<T>`、`affine` / `linear` 所有權、值複製深度與配置器架構。
- **[參考](/zh-tw/docs/language/references)** — 三層參考系統 `&T`、`&checked T`、`&unsafe T`。
- **[CBGR](/zh-tw/docs/language/cbgr)** — CBGR（基於權能與世代的參考）：Tier 0 背後的執行時期機制。

### 模組與上下文 {#modules-contexts}

- **[模組](/zh-tw/docs/language/modules)** — `mount`、可見度層級、一致性與 cog。
- **[上下文系統](/zh-tw/docs/language/context-system)** — `context`、`provide`、`layer` 與 `using [...]` 相依注入：負面上下文、條件式上下文、轉換上下文、別名上下文與上下文群組。

### 運算 {#computation}

- **[非同步與並行](/zh-tw/docs/language/async-concurrency)** — `async` / `.await`、`select`、`nursery`、`spawn`、`yield`、`for await`、串流組合子與結構化並行。
- **[錯誤處理](/zh-tw/docs/language/error-handling)** — `Result<T, E>`、具型別的 `throws(...)`、`try` / `recover` / `finally`、`defer` / `errdefer` 與 `let else`。
- **[元程式設計](/zh-tw/docs/language/meta/overview)** — `meta fn`、`quote { ... }`、N 階拼接、詞元樹（token trees）與透過 `@` 前綴定義的使用者巨集。
- **[證明 DSL](/zh-tw/docs/language/proof-dsl)** — 定理、引理、策略（tactics）、計算式證明（calculational proofs）與 `by auto` / `by smt`。

### 邊界 {#boundaries}

- **[屬性](/zh-tw/docs/language/attributes)** — `@derive`、`@verify`、`@repr`、`@cfg`、`@specialize` 及完整的屬性詞彙。
- **[FFI](/zh-tw/docs/language/ffi)** — `extern "C"` 區塊與具備記憶體存取契約（`memory_effects`）、執行緒安全、錯誤協定與所有權規範的 `ffi { ... }` 邊界。

## 頁面與語法的對應關係 {#relating-pages-to-grammar}

本節中的每個頁面皆對應至[語法參考](/zh-tw/docs/reference/grammar-ebnf)中的產生規則：

| 特性 | 頁面 | 語法章節與產生規則 |
|------|------|-------------------|
| 詞彙層 | 語法、標籤字面值 | §1（詞彙語法） |
| 核心型別 | 型別 | §2.3 (`type_def`)、§2.8 (`type_expr`) |
| 精化述詞 | 精化型別 | §2.3 (`type_refinement`) |
| Σ-型別、相依參數、路徑 | 相依型別 | §2.3 (`sigma_bindings`)、§2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| 線性度（`linear`、`affine`） | 線性型別 | §2.3 (`linearity_qualifier`) |
| 宇宙階層 | 宇宙層級 | §2.4.1 (`universe_type`, `universe_level_expr`) |
| 列多型性 | 列多型性 | §2.8 (`record_type`) |
| 張量型別與字面值 | 張量型別 | §2.8 (`generic_type`)、§2.12 (`tensor_literal_expr`) |
| 協定 | 協定 | §2.3 (`protocol_def`)、§2.5、§2.18 |
| 泛型、界限 | 泛型 | §2.4、§2.4.1–2.4.8 |
| `T with [Read]` | 權能型別 | §2.8 (`capability_type`) |
| 函式 | 函式 | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| 模式語法 | 模式 | §2.14 |
| 主動模式 | 主動模式 | §2.14 (`active_pattern`)、§2.14.1 (`pattern_def`) |
| `forall` / `exists` | 量詞 | §2.19.9 |
| 推導式與串流 | 推導式 | §2.11 (`stream_expr`)、§2.12 (`comprehension_expr`) |
| 餘模式 | 餘模式與餘歸納 | §2.4 (`copattern_body`) |
| 三層參考 | 參考、CBGR | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| 模組與可見度 | 模組 | §2.1、§2.2 |
| 上下文系統 | 上下文系統 | §2.1 (`layer_def`)、§2.4 (`context_clause`)、§2.6 |
| 非同步、nursery、select | 非同步與並行 | §2.12.1.1、§2.12.2、§2.12.3 |
| `try` / `recover` / `finally` | 錯誤處理 | §2.12.1、§2.13 |
| `meta fn`、`quote`、拼接 | 元程式設計 | §2.4、§2.12.0.1、§2.16 |
| 定理、策略、calc | 證明 DSL | §2.19 |
| `@derive`、`@verify` 等 | 屬性 | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`, `extern_block`) |

## 核心詞彙 {#core-vocabulary}

| 術語 | 意義 |
|------|------|
| **項目（Item）** | 頂層宣告：函式、型別、`implement`、`const`、`static`、`module`、`context`、`layer`、`ffi`、`pattern`、`theorem`、`axiom` 或帶有屬性的項目。 |
| **精化（Refinement）** | 附著於型別的述詞（`Int { self >= 0 }`）。該型別的每個值都必須滿足此述詞；進行驗證時會由 SMT 於靜態階段完成驗證。 |
| **協定（Protocol）** | 一種介面：一組方法、關聯型別、常數與公理簽章。透過 `implement ... for ...` 進行實作。 |
| **上下文（Context）** | 透過 `context` 宣告並藉由 `provide` / `using [...]` 注入的具型別執行時期相依項目。明確宣告，沒有隱藏的全域狀態。 |
| **計算屬性（Computational property）** | 於編譯時期自動推斷的副作用分類（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`、`Divergent` 等），以 `0 ns` 執行時期成本進行追蹤。與上下文系統截然不同。 |
| **權能（Capability）** | 型別層級的權限（`Database with [Read, Write]`），透過單調衰減（monotonic attenuation）限縮值上可呼叫的方法。 |
| **Cog** | 一個套件——附有 `verum.toml` 清單檔的可散佈 Verum 程式碼單位。 |
| **層級（Tier）** | 三層參考模型中的層級：`&T`（Tier 0）、`&checked T`（Tier 1）、`&unsafe T`（Tier 2）。 |
| **CBGR** | CBGR（基於權能與世代的參考）— Verum 的預設記憶體安全機制（檢查預算目標為 `< 15 ns`；當逃逸分析將其提升為 `&checked T` 時則可消去至 `0 ns`）。 |
| **VBC** | VBC（Verum 位元組碼）— 語言的統一中間表示（IR），可直接直譯執行，或透過 LLVM 降階為原生機器碼。 |
| **階段（Stage）** | 元程式設計層級：`0` = 執行時期、`1` = `meta fn`、`N` = `meta(N) fn`。每個 `quote` 的目標皆為階段 `N − 1`。 |
| **框架公理（Framework axiom）** | 透過 `@framework(identifier, "citation")` 假設引進的外部定理結果。每一次使用都會顯示於 `verum audit --framework-axioms` 中——沒有隱藏的公理。 |
| **核心（Kernel）** | `verum_kernel` — 採 LCF 風格的可信證明檢查器。每個策略、SMT 後端與精細化步驟都會產生一個證明項，並由核心重新檢查。除了主機工具鏈與已註冊的框架公理外，它是 **Verum 可信計算基底中的唯一驗證器**。 |
| **TCB** | 可信計算基底（Trusted Computing Base）— 若存在缺陷便可能接受錯誤定理的元件集合：主機工具鏈 + `verum_kernel` + 已註冊的框架公理（可透過 `verum audit --framework-axioms` 列舉）。 |

## 閱讀慣例 {#reading-conventions}

- `verum` 程式碼區塊僅供說明之用——為求精簡，部分範例省略了外圍宣告或上下文子句。完整範例會標註 `// complete`。
- 語法片段（以 EBNF 表示）皆摘自[語法參考](/zh-tw/docs/reference/grammar-ebnf)。
- `→` 表示編譯或求值方向。
- `⊢` 表示型別檢查判斷（judgement）。
- 層級標註（例如 `(layer 2)`）指出該特性在七層架構中所處的位置。

## 三種切入本節的方式 {#three-ways-to-enter-the-section}

- **系統開發導向的讀者**：從**[心智模型與羅塞塔石碑](/zh-tw/docs/getting-started/mental-model)** → **[語法](/zh-tw/docs/language/syntax)** → **[型別](/zh-tw/docs/language/types)** → **[記憶體模型](/zh-tw/docs/language/memory-model)** → **[參考](/zh-tw/docs/language/references)** 開始。
- **型別理論導向的讀者**：從**[型別](/zh-tw/docs/language/types)** → **[精化型別](/zh-tw/docs/language/refinement-types)** → **[相依型別](/zh-tw/docs/language/dependent-types)** → **[證明 DSL](/zh-tw/docs/language/proof-dsl)** 開始。
- **並行程式導向的讀者**：從**[非同步與並行](/zh-tw/docs/language/async-concurrency)** → **[上下文系統](/zh-tw/docs/language/context-system)** → **[餘模式與餘歸納](/zh-tw/docs/language/copatterns)** 開始。

各頁面之間皆有交叉參考，並沒有嚴格的線性閱讀順序。

## 每個層級的最小良構程式 {#a-smallest-well-formed-program-per-layer}

### 第 0–1 層 — 運算式與內建函式 {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` 是不需上下文的內建函式；執行時期相依項目（`Database`、`Logger`、`Clock` 等）則會在 `using [...]` 子句中明確宣告——請見下方的第 4 層。

### 加入第 2 層 — 精化型別 {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### 加入第 3 層 — 參考 {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### 加入第 4 層 — 上下文與權能 {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

在此處，`using [FileSystem]` 宣告了執行時期相依項目（上下文系統），`throws(IoError)` 宣告了具型別的錯誤邊界，而編譯器則另外以零執行時期額外開銷推斷編譯時期計算屬性（`IO`、`Fallible`）。

### 加入第 5 層 — 元程式設計 {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### 加入第 6 層 — 證明 {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

每個程式——從 `print("hi")` 到經過形式化驗證的系統——都是這七個層級中某個子集的組合。您可以依照專案需求的順序逐步學習。

## 準備好了嗎？ {#ready}

請先複習**[心智模型與羅塞塔石碑](/zh-tw/docs/getting-started/mental-model)**中的快速語法對照表，或直接進入**[語法](/zh-tw/docs/language/syntax)**開始學習。
