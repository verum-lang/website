---
sidebar_position: 3
title: 心智模型與語言對照表
description: "從 Rust、TypeScript、Go 或 C++ 轉來——並列語法對照與 Verum 的五個核心典範轉移。"
locale: "zh-tw"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/zh-tw/docs/getting-started/mental-model"
---

# 心智模型與語言對照表 {#mental-model-rosetta-stone}

如果你已經熟悉 Rust、TypeScript、Go 或 C++，那麼你幾乎已經掌握了 Verum 的所有控制流程與資料建模方式。最快上手的方式，就是先把表層語法對照一遍，並理解 Verum 刻意做出不同設計取捨的五個地方。

## 快速開始 {#quick-start}

在一個可執行的程式中，一次體驗 Verum 統一的 `type ... is` 語法（newtype、記錄、和型別）、語意集合（`List`、`Text`）、`is` 模式測試以及 `f"..."` 插值：

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## 並列語法對照表 {#side-by-side-syntax-rosetta-stone}

Verum 使用**統一的 `type ... is` 形式**來定義記錄、和型別、newtype、精化型別與協定；核心集合採用**語意化名稱**（`List`、`Map`、`Text`）；**沒有以 `!` 結尾的巨集**；並使用**以 `@` 開頭的編譯期結構**。

| 概念 | Rust | TypeScript | Go | Verum |
|------|------|------------|----|-------|
| 記錄 / struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| 和型別 / 標籤聯集 | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | tagged struct / interface | `type Opt<T> is None \| Some(T);` |
| 協定 / trait / 介面 | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| 實作區塊 | `impl Show for Point { ... }` | `class Point implements Show { ... }` | 隱式接收者 `func (p Point) Show() string` | `implement Show for Point { ... }` |
| 泛型與約束 | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| 串列、映射與文字 | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| 堆積配置 | `Box::new(x)` | 自動 GC | 自動 GC / `&T{}` | `Heap.new(x)` |
| 字串插值 | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| 可選與可失敗值 | `Option<T>`, `Result<T, E>` | `T \| null`, 例外 | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| 匯入與套件根模組 | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| 可見性 | `pub fn`, `pub(crate)` | `export function` | 首字大寫 `Exported` | `public fn`, `public(cog)` |
| 編譯期屬性 | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | 裝飾器 / 建置外掛 | struct 標籤 / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| 印出與斷言 | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="從 C++ 轉來"}
將 `struct` 與 `std::variant` 對應到 `type ... is`，`std::vector` / `std::unordered_map` / `std::string` 對應到 `List<T>` / `Map<K, V>` / `Text`，`std::unique_ptr<T>` 對應到 `Heap<T>`，而 C++20 的 `concept` 對應到 `protocol`。離開作用域時的清理使用明確的 `defer` 與 `errdefer` 陳述式；安全參考預設為經過世代檢查的 `&T`，而原始指標（`*const T`、`*mut T`）仍可在 `systems` 設定檔的 `unsafe` 區塊中使用。
:::

## 五個典範轉移 {#the-five-paradigm-shifts}

### 1. 預設可複製，選擇性啟用 `affine` 與 `linear` {#1-copy-by-default-opt-in-affine-and-linear}

Verum 中的一般值都是**無限制的（unrestricted）**——到處傳遞記錄或數值不會在第一天就讓你和借用檢查器搏鬥。當某個型別模型化了真正的單次使用資源（例如檔案描述子、鎖定防護、socket 或資料庫交易）時，再於 `type` 宣告本身選擇啟用子結構規則（substructural rules）：

```verum
type Point is { x: Float, y: Float };          // unrestricted: copy/use freely
type affine FileHandle is { fd: Int };         // at-most-once: move-only, may drop
type linear Transaction is { tx_id: Int };     // exactly-once: must be consumed
```

- **`affine`** 防止意外複製（如同 Rust 的僅移動型別），同時仍允許值被捨棄（drop）。
- **`linear`** 更進一步：編譯器會拒絕任何未將該值傳遞給消耗函式（例如 `commit(tx)` 或 `rollback(tx)`）便直接捨棄它的控制路徑。
- 線性性質會自動透過包含它們的記錄與和型別傳播，而借用（`&handle`）永遠不會消耗擁有者。

請參閱[線性與仿射型別](/zh-tw/docs/language/linearity)與[記憶體模型](/zh-tw/docs/language/memory-model)。

### 2. 三層參考模型（`&T` → `&checked T` → `&unsafe T`） {#2-three-tier-references-t-checked-t-unsafe-t}

Verum 的記憶體安全建立在 **CBGR（基於權能與世代的參考，Capability-Based Generational References）**之上，而非要求每個簽章都加上繁瑣的生命週期標註。你可以自行決定每個參考要承載多少檢查：

| 層級 | 語法 | 目標開銷 | 安全性的建立方式 |
|------|------|----------|------------------|
| Tier 0（預設） | `&T`, `&mut T` | `< 15 ns` | 解參考時進行世代檢查；不需生命週期標註。 |
| Tier 1 | `&checked T` | `0 ns` | 逃逸分析在靜態期證明被參考者的生命週期長於參考。 |
| Tier 2 | `&unsafe T` | `0 ns` | 在 `unsafe` 程式碼中需提供手動安全證明（`systems` 設定檔）。 |

先寫一般的 `&T`。當效能分析指出熱路徑內迴圈時，再將已被證明的參考升級為 `&checked T`，完全不需要為了生命週期參數去重寫資料結構；至於 `&unsafe T` 則保留給底層 FFI 或配置器邊界。

請參閱[參考與 CBGR](/zh-tw/docs/language/references)與 [CBGR 內部機制](/zh-tw/docs/architecture/cbgr-internals)。

### 3. 上下文（`using [...]`）與計算屬性 {#3-contexts-using-vs-computational-properties}

Verum 將**執行期相依性注入**與**編譯期副作用追蹤**拆分為兩個截然不同的機制：

| 機制 | 語法 | 追蹤對象 | 階段 |
|------|------|----------|------|
| **上下文系統** | `context`, `provide`, `using [...]` | 可替換的執行期相依性（`Database`、`Logger`、`Clock`、`FileSystem`、自訂服務） | 執行期（明確 DI） |
| **計算屬性** | 自動推論（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`） | 函式本體及其呼叫對象中觀察到的副作用 | 編譯期（`0 ns` 執行期成本） |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

呼叫端透過 `provide` 提供具體實作（例如正式環境中使用真正的結構化記錄器，單元測試中則使用記憶體內的 spy）。像 `print`、`assert` 與 `panic` 這類編譯器內建函式不需要 `using [...]` 子句。

:::info{title="為什麼 Verum 沒有代數效應"}
Verum 刻意**不**支援代數效應（algebraic effects）或可恢復的界定續體（resumable delimited continuations），且絕不將計算屬性稱為「效應」。將明確的執行期 DI（`using [...]`）與自動推論的計算屬性分開，能讓原生 AOT 程式碼產生的呼叫堆疊保持可預測性、消除隱藏的非區域性控制轉移，並給團隊直觀的心智模型：`using [...]` 列出的是*必須提供哪些服務*，而計算屬性描述的是*該函式做了什麼*。
:::

請參閱[上下文系統](/zh-tw/docs/language/context-system)。

### 4. 漸進式驗證（`check` → `verify` → `run --tier`） {#4-gradual-verification-check-verify-run-tier}

Verum 的驗證是依型別與依函式選擇性啟用的。你不需要先寫出形式化證明就能開始交付程式碼：

1. **快速型別檢查（`verum check`）** — 先用一般的記錄、和型別與協定快速迭代。
2. **加入精化型別與合約（`verum verify`）** — 在正確性至關重要的地方，用 `{ self > 0 }` 精化型別或 `requires` / `ensures` 子句約束領域不變量，並透過 Verum 的 SMT 管線進行解除。
3. **選擇執行層級（`verum run --tier`）** — 立即在 VBC（Verum 位元組碼）直譯器（Tier 0）上執行，或透過 LLVM AOT 編譯為原生機器碼（Tier 1）：

```bash
verum check app.vr                     # fast type checking
verum verify app.vr                    # discharge refinements & contracts via SMT
verum run --tier interpret app.vr      # Tier 0: VBC interpreter (shortcut: --interp)
verum run --tier aot app.vr            # Tier 1: LLVM native binary (shortcut: --aot)
```

在 `application` 設定檔中先從執行期檢查起步，將關鍵模組升級為 `@verify(static)` 或 `@verify(formal)`，且僅針對需要證明憑證的邊界才升級至 `@verify(certified)`。

請參閱[漸進式驗證](/zh-tw/docs/verification/gradual-verification)與[執行期層級](/zh-tw/docs/architecture/runtime-tiers)。

### 5. 54 個無法作為繫結名稱的關鍵字注意事項 {#5-the-54-unbindable-keywords-gotcha}

Verum 的語言規格僅保留了 **3 個核心關鍵字**（`let`、`fn`、`is`），使大多數語法詞彙保持脈絡相關。然而在實務上，剖析器目前在變數繫結位置會拒絕 **54** 個關鍵字詞彙。

將常見英文單字如 `view`、`checked`、`match`、`in`、`as`、`async`、`move`、`with`、`type`、`try`、`defer`、`static`、`const`、`unsafe`、`public`、`private`、`mount`、`extern`、`unknown`、`typeof`、`affine`、`linear`、`tensor`、`throws`、`finally`，或控制流程關鍵字（`if`、`else`、`for`、`while`、`loop`、`break`、`continue`、`return`）用於繫結名稱時，會產生 `error<E071>`：

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

此外，`mut`、`ref`、`self`、`Self`、`true` 與 `false` 也不能作為變數名稱使用。每當遇到 `E071` 時，請將繫結重新命名為更具體的名詞，或在字尾加上底線（`view_`）。

完整語法分類請參閱[關鍵字參考](/zh-tw/docs/reference/keywords)，錯誤說明請參閱[診斷資訊](/zh-tw/docs/reference/diagnostics)。

## 接下來要去哪裡 {#where-to-go-next}

- **[你的第一個小時](/zh-tw/docs/getting-started/first-hour)** — 開啟 Studio、執行程式與指令碼，並端到端驗證有界合約。
- **[Hello, World](/zh-tw/docs/getting-started/hello-world)** — 用 `verum new` 建立專案骨架、證明精化型別並執行測試。
- **[語言導覽](/zh-tw/docs/getting-started/tour)** — 全面概覽型別、協定、上下文、並行、驗證與超程式設計（metaprogramming）。
- **語言遷移指南：**
  - [從 Rust 遷移](/zh-tw/docs/migrating/from-rust)
  - [從 TypeScript 遷移](/zh-tw/docs/migrating/from-typescript)
  - [從 Go 遷移](/zh-tw/docs/migrating/from-go)
- **[標準程式庫概覽](/zh-tw/docs/stdlib/overview)** — 探索集合、I/O、網路、並行與驗證模組。
