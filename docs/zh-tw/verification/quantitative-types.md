---
sidebar_position: 22
title: "定量型別（Atkey QTT）"
description: "Verum 文件：定量型別（Atkey QTT）。"
locale: "zh-tw"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/zh-tw/docs/verification/quantitative-types"
---

# 定量型別 —— Verum 中的 Atkey QTT {#quantitative-types-atkey-qtt-in-verum}

> Verum 中的每一個綁定器（binder）都可以宣告一個**數量（quantity）** `q ∈ {0, 1, ω}`，用來控制其主體可以使用該綁定變數的次數。這三個層級——*抹除*（0）、*線性*（1）、*無限制*（ω）——在單一型別系統中同時涵蓋了幻影索引（phantom indices）、權能追蹤、檔案控制代碼線性性，以及零成本幽靈狀態（ghost state）。


---

## 快速開始 {#quick-start}

透過將值移動（move）至一個會回傳全新收據的消耗函式，來為單次消耗的資源所有權建模：

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. 三種數量 {#1-the-three-quantities}

Atkey 2018 / McBride 2016 定量型別理論（Quantitative Type Theory）將綁定器劃分為三個**資源類別**：

| 數量 | 語法表層 | 使用次數 | 執行期存在性 | 使用情境 |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | 恰好 0 次 | 已抹除 | 幻影索引、幽靈狀態、僅限規格的參數 |
| `One` | `@quantity(1)` | 恰好 1 次 | 執行期存在 | 檔案控制代碼、互斥鎖、權能、交易 |
| `Many` | `@quantity(omega)` | 任意（≥0） | 執行期存在 | 標準函式式程式設計預設值 |

Verum 核心的預設值為 `Many`——若沒有明確的數量標註，綁定器即為無限制，因此所有既有程式碼都能繼續運作。數量屬於*選擇性加入（opt-in）*；不需要線性性的使用者無須負擔任何語法或心智成本。

---

## 2. 語法表層形式 {#2-surface-forms}

### 2.1 `@quantity(...)` 型別化屬性 {#2-1-quantity-typed-attribute}

標準形式為 `@quantity(...)` 屬性，附加於參數之前：

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

`@quantity` 屬性剖析器接受三種表層形式：

| 形式 | 範例 | 降階結果 |
|---|---|---|
| 整數常值 | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| 路徑識別字 | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | 透過 `Quantity.parse` 剖析 |
| 字串常值 | `@quantity("omega")` | 透過 `Quantity.parse` 剖析 |

`Quantity.parse` 可辨識的別名：

| 拼寫 | 解析目標 |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

未知的拼寫（`@quantity(2)`、`@quantity(affine)`、`@quantity(infinity)`）會被 `QuantityAttr::from_attribute` **拒絕**（回傳 `Maybe.None`），而不會靜默強制轉型成其他數量。

### 2.2 拒絕路徑 {#2-2-reject-paths}

| 輸入 | 結果 |
|---|---|
| `@quantity(2)` | 拒絕 —— `2` 不在 `{0, 1, omega}` 之中 |
| `@quantity(affine)` | 拒絕 —— `affine` 是*型別層級*修飾詞（見 §6），而非 Atkey QTT 中的綁定器數量 |
| `@quantity`（無引數） | 拒絕 —— 缺少必要引數 |
| `@quantity(0, 1)` | 拒絕 —— 恰好需要一個引數 |
| `@inline(0)` | 不生效 —— 由於屬性名稱不是 `quantity`，`from_attribute` 回傳 `Maybe.None` |

上述每條拒絕路徑都涵蓋在編譯器屬性處理測試套件的剖析器測試固件（fixture）中，因此新增別名（或接受新語法形式）都需要同時修改程式碼並補上配套測試。

---

## 3. 實例演練 {#3-worked-examples}

### 3.1 檔案控制代碼線性性（q=1） {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f 恰好使用一次 —— 合法
    bytes
}

// 由 QTT 使用檢查器標記（`ViolationKind::OverUse`）：
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse —— f 使用了兩次
    (a, b)
}

// 由 QTT 使用檢查器標記（`ViolationKind::UnderUse`）：
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse —— 從未參考 f
}
```

### 3.2 幻影寬度（q=0） {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width 是編譯期 `meta` 參數（自動為 Quantity::Zero）——
    // 僅用於型別中，會從產生的程式碼中完全抹除。
    sha256_of(buf)
}

// 由 QTT 使用檢查器標記（`ViolationKind::ErasedUsedAtRuntime`）：
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime —— Width 的 q=0，
                                   // 不能出現在值層級（計算性）的位置。
}
```

### 3.3 預設值（q=ω） {#3-3-default-q-ω}

```verum
// 無限制 —— 等同於完全不加標註。
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// 預設值（無標註）同樣為 q=ω。既有函式依然合法：
public fn id<T>(x: T) -> T { x }    // x 隱含具有 q=ω
```

### 3.4 混合數量 {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // 已抹除
    @quantity(1) capability:      Capability, // 線性
    @quantity(omega) message:     Message,    // 無限制
) -> NewState {
    consume(capability);                       // 線性：使用一次
    log(message);                              // ω：任意次數
    log(message);                              // （依然合法）
    next(message)                              // （再次使用亦合法）
}
```

---

## 4. 強制執行與前端行為 {#4-enforcement-current-behavior-and-design}

:::warning{title="前端註冊與建議性使用檢查"}

`@quantity` 已註冊於剖析器的已知屬性表中（`crates/verum_fast_parser/src/attr_validation.rs`），因此 `@quantity(...)` 不會觸發未知屬性警告（`W0400`）。強制執行的邊界如下：

- **目標擺放位置在 `attr_validation.rs` 中不受限制。** 將 `@quantity(...)` 置於非參數項目上不會被屬性驗證拒絕。
- **無法辨識的引數會回退至 `Quantity::Omega`。** `QuantityAttr::from_attribute`（`crates/verum_ast/src/attr/typed.rs`）對於未知拼寫或錯誤的引數數量（arity）會回傳 `Maybe::None`；當型別推論呼叫 `extract_quantity_from_attrs`（`crates/verum_types/src/infer/helpers.rs`）時，沒有合法已剖析 `@quantity(...)` 的參數會預設為無限制（`Quantity::Omega`），而不會中止編譯。
- **裸數字形式無法剖析。** `@0` 與 `@1` 在剖析器中會以 `error<E013>: invalid attribute: missing attribute name after @` 失敗；請使用 `@quantity(...)` 屬性形式。
- **函式主體使用檢查會發出建議性警告。** 在函式主體型別推論（`crates/verum_types/src/infer/modules/function_scope.rs`）之後，編譯器會將 `meta` 泛型參數註冊為 `Quantity::Zero`、依 `@quantity(...)` 註冊一般參數，走訪陳述式與尾運算式（`walk_stmt_for_qtt_usage` 與 `qtt_walker::walk_expr`），並使用 `verum_types::qtt_usage::check_usage` 驗證使用情況。違規項目（`OverUse`、`UnderUse`、`BranchDisagreement`、`ErasedUsedAtRuntime`）會以建議性的追蹤警告（tracing warning）發出，而非硬性編譯錯誤。
:::

在內部，`verum_types::ty::Quantity` 與 `Type::Quantified { inner, quantity }` 一同表示 `Zero`、`One`、`Omega`、`AtMost(n)` 與 `Graded(n)`。位於 `crates/verum_types/src/qtt_usage.rs` 的獨立使用量追蹤器遵循 McBride 2016 的設計：循序組合會將觀測到的執行期次數相加，分支組合（`if` / `match`）會取各分支中的最壞情況最大值，而 `assert_branches_agree` 則會檢查線性（`One`）綁定是否在每個分支上都以相同次數被消耗。

---

## 5. 與其他型別系統特性的互動 {#5-interaction-with-other-type-system-features}

### 5.1 精化子型別 {#5-1-refinement-subtypes}

數量與精化子型別以正交方式組合——數量追蹤*使用次數*，而精化追蹤*值的述詞*。兩者可以同時裝飾同一個綁定器：

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

精化檢查（`verum_kernel` 中的 `K-Refine`）與 QTT 使用走訪（`verum_types::qtt_usage`）各自在同一個 AST 節點上運作，彼此互不干擾。

### 5.2 線性權能的精化 {#5-2-refinement-of-the-linear-capability}

帶有精化的 `q=1` 權能能將使用點進一步收窄：

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

線性紀律確保交易*恰好被消耗一次*（不會雙重花費）；精化則確保進入時狀態為 `TxState.Open`、離開時為 `TxState.Closed`。Verum 的組合同時提供了 F\* 與 Liquid Haskell 各自擅長的能力。

### 5.3 CBGR 記憶體安全 {#5-3-cbgr-memory-safety}

定量型別在不同層級上與 CBGR（基於權能與世代的參考）相輔相成：CBGR 強制執行*時間性*記憶體安全（無釋放後使用）；數量則強制執行*資源*紀律（恰好使用一次）。函式可以同時接收 CBGR 參考與線性值：

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 上下文系統 {#5-4-context-system}

數量與 `using [...]` 上下文系統彼此**獨立**。線性綁定器可以來自受上下文約束的函式呼叫：

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

執行期上下文圖與綁定器線性性圖完全分離。

---

## 6. 與 `affine` / `linear` 型別層級修飾詞的差異 {#6-difference-from-affine-linear-type-level-modifiers}

Verum 擁有*兩套*與線性性相關的表層語法，很容易混淆：

| 表層語法 | 層級 | 粒度 | 所追蹤的對象 |
|---|---|---|---|
| `type affine Foo is { ... };`（或 `type linear`） | 型別宣告 | 依型別（per-type） | `Foo` 型別的值可至多一次／恰好一次消耗 |
| `fn f(@quantity(1) x: T)` | 依綁定器（per-binder） | 依參數（per-parameter） | 此特定 `x` 綁定為恰好一次 |

型別層級修飾詞（`type affine Foo` 或 `type linear Foo`）約束的是*該型別的銷毀契約*——仿射型別的每一個值在其生命週期內都帶有相同的「至多一次」規則。

本頁所述的綁定器層級數量（`@quantity(N)`）約束的則是*這個特定的使用位置*——即使兩個參數的型別完全相同，同一個函式的不同參數仍可擁有不同的數量。

這兩個表層是**正交的**——函式可以接收帶有 `q=ω` 的仿射型別引數（函式可自由使用該值；*呼叫端*仍須滿足全域至多一次的規則），也可以接收帶有 `q=1` 的非仿射型別（僅在該函式中的這次出現是線性的；該型別的值在其他呼叫位置不受此約束）。

---

## 7. CLI 工作流程 {#7-cli-workflow}

```bash
verum check                          # 剖析 @quantity(...) 並執行推論後的 QTT 使用走訪
verum verify                         # 對專案中的契約與精化執行形式驗證
verum verify src/main.vr             # 驗證單一 .vr 檔案
verum audit --epsilon                # @enact (Actic) 獨立於數量之外
```

`verum audit --kernel-rules` 會列舉 `verum_kernel` 所實作的 38 條推論規則；數量使用檢查位於 `verum_types::qtt_usage`，屬於型別檢查器的一道通行（pass），而非獨立的核心推論規則。

---

## 8. 延伸閱讀書目 {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.* LICS 2018. —— Verum 表層語法所遵循的 QTT 演算。
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* —— `q ∈ {0, 1, ω}` 的操作處理方式，以及主體層級線性強制執行所使用的模式綁定規則。
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.* —— 與相依型別的互動。
- Mai, Y. 2017. *On Strict Linearity.* —— Verum 預設採用的嚴格線性紀律（嚴格 q=1，不放寬為仿射）。

---

## 9. 更多 Verum 相關文件 {#9-further-verum-reading}

- [可信核心](trusted-kernel.md) —— 與主體層級數量檢查整合的核心層級不變量層。
- [精化反射](refinement-reflection.md) —— 精化子型別如何與數量正交搭配。
- [CBGR](../language/cbgr.md) —— 執行期記憶體安全；在不同層級上與數量互補。
